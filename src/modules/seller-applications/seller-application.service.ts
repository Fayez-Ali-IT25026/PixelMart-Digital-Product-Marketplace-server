import mongoose, { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { escapeRegex } from '../../utils/query.js';
import type { UserRole } from '../users/user.interface.js';
import { User } from '../users/user.model.js';
import type {
  ApplicationStatus,
  ISellerApplication,
  PublicSellerApplication,
} from './seller-application.interface.js';
import { SellerApplication } from './seller-application.model.js';
import type {
  ListApplicationsQuery,
  SubmitApplicationInput,
} from './seller-application.validation.js';

type ApplicationRecord = Pick<
  ISellerApplication,
  | 'userId'
  | 'status'
  | 'businessName'
  | 'businessDescription'
  | 'phone'
  | 'address'
  | 'website'
  | 'submittedAt'
  | 'reviewedAt'
  | 'reviewedBy'
  | 'rejectionReason'
> & { _id: Types.ObjectId };

type ApplicantInfo = { name: string; email: string } | null | undefined;

function toApplicationId(id: string) {
  if (!Types.ObjectId.isValid(id)) throw new AppError(400, 'Invalid application id');
  return new Types.ObjectId(id);
}

function serializeApplication(
  application: ApplicationRecord,
  applicant?: ApplicantInfo,
  reviewerName?: string | null
): PublicSellerApplication {
  return {
    id: application._id.toString(),
    userId: application.userId.toString(),
    applicantName: applicant?.name ?? 'Unknown user',
    applicantEmail: applicant?.email ?? '',
    status: application.status,
    businessName: application.businessName,
    businessDescription: application.businessDescription,
    phone: application.phone,
    address: application.address,
    website: application.website ?? null,
    submittedAt: application.submittedAt.toISOString(),
    reviewedAt: application.reviewedAt ? application.reviewedAt.toISOString() : null,
    reviewedBy: application.reviewedBy ? application.reviewedBy.toString() : null,
    ...(reviewerName === undefined ? {} : { reviewedByName: reviewerName }),
    rejectionReason: application.rejectionReason ?? null,
  };
}

async function applicantMap(userIds: Types.ObjectId[]) {
  const unique = [...new Set(userIds.map((id) => id.toString()))].map(
    (id) => new Types.ObjectId(id)
  );
  if (unique.length === 0) return new Map<string, ApplicantInfo>();

  const users = await User.find({ _id: { $in: unique } })
    .select('name email')
    .lean<Array<{ _id: Types.ObjectId; name: string; email: string }>>();

  return new Map(users.map((user) => [user._id.toString(), user]));
}

/** POST /seller-applications - a buyer applies to become a seller. */
export async function submitApplication(
  userId: string,
  role: UserRole,
  input: SubmitApplicationInput
) {
  if (role !== 'buyer') {
    throw new AppError(403, 'Only buyers can apply to become sellers');
  }

  const applicantId = new Types.ObjectId(userId);

  const approved = await SellerApplication.exists({
    userId: applicantId,
    status: 'approved',
  });
  if (approved) throw new AppError(409, 'You are already an approved seller');

  const pending = await SellerApplication.exists({
    userId: applicantId,
    status: 'pending',
  });
  if (pending) throw new AppError(409, 'You already have a pending seller application');

  try {
    const application = await SellerApplication.create({
      userId: applicantId,
      ...input,
      website: input.website || undefined,
    });

    const applicant = await User.findById(applicantId)
      .select('name email')
      .lean<{ name: string; email: string } | null>();

    return serializeApplication(application, applicant);
  } catch (error) {
    // Unique partial index: two submissions raced.
    if ((error as { code?: number }).code === 11000) {
      throw new AppError(409, 'You already have a pending seller application');
    }
    throw error;
  }
}

/** GET /seller-applications/me - latest application for the signed-in user. */
export async function getMyApplication(userId: string) {
  const applicantId = new Types.ObjectId(userId);

  const application = await SellerApplication.findOne({ userId: applicantId })
    .sort({ submittedAt: -1 })
    .lean<ApplicationRecord | null>();

  if (!application) return null;

  const applicant = await User.findById(applicantId)
    .select('name email')
    .lean<{ name: string; email: string } | null>();

  return serializeApplication(application, applicant);
}

/** GET /admin/sellers - paginated, searchable, filterable applications. */
export async function listApplications(query: ListApplicationsQuery) {
  const { search, status, page, limit } = query;

  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;

  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    const matchingUsers = await User.find({
      $or: [{ name: pattern }, { email: pattern }],
    })
      .select('_id')
      .lean<Array<{ _id: Types.ObjectId }>>();

    filter.userId = { $in: matchingUsers.map((user) => user._id) };
  }

  const [applications, total] = await Promise.all([
    SellerApplication.find(filter)
      .sort({ submittedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<ApplicationRecord[]>(),
    SellerApplication.countDocuments(filter),
  ]);

  const applicants = await applicantMap(
    applications.map((application) => application.userId)
  );

  return {
    applications: applications.map((application) =>
      serializeApplication(application, applicants.get(application.userId.toString()))
    ),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/** GET /admin/sellers/:applicationId - full application for review. */
export async function getApplication(applicationId: string) {
  const application = await SellerApplication.findById(toApplicationId(applicationId))
    .lean<ApplicationRecord | null>();

  if (!application) throw new AppError(404, 'Seller application not found');

  const [applicant, reviewer] = await Promise.all([
    User.findById(application.userId)
      .select('name email')
      .lean<{ name: string; email: string } | null>(),
    application.reviewedBy
      ? User.findById(application.reviewedBy)
          .select('name')
          .lean<{ name: string } | null>()
      : Promise.resolve(null),
  ]);

  return serializeApplication(application, applicant, reviewer?.name ?? null);
}

/**
 * PATCH /admin/sellers/:applicationId/approve
 * Marks the application approved and promotes the applicant to seller in one
 * transaction, so the two can never disagree.
 */
export async function approveApplication(applicationId: string, adminId: string) {
  const applicationObjectId = toApplicationId(applicationId);
  const adminObjectId = new Types.ObjectId(adminId);

  const session = await mongoose.startSession();
  try {
    let result: PublicSellerApplication | undefined;

    await session.withTransaction(async () => {
      const application = await SellerApplication.findById(
        applicationObjectId
      ).session(session);

      if (!application) throw new AppError(404, 'Seller application not found');
      if (application.status !== 'pending') {
        throw new AppError(409, 'This application has already been processed');
      }
      if (application.userId.equals(adminObjectId)) {
        throw new AppError(403, 'You cannot review your own application');
      }

      const applicant = await User.findById(application.userId).session(session);
      if (!applicant) throw new AppError(404, 'Applicant account not found');
      if (applicant.status === 'blocked') {
        throw new AppError(409, 'A blocked applicant cannot be approved');
      }
      if (applicant.role === 'admin') {
        throw new AppError(409, 'Admin accounts cannot be approved as sellers');
      }

      application.status = 'approved';
      application.reviewedAt = new Date();
      application.reviewedBy = adminObjectId;
      application.rejectionReason = undefined;
      await application.save({ session });

      applicant.role = 'seller';
      await applicant.save({ session });

      result = serializeApplication(application, applicant);
    });

    if (!result) throw new AppError(500, 'Approval did not complete');
    return result;
  } finally {
    await session.endSession();
  }
}

/** PATCH /admin/sellers/:applicationId/reject - no role change. */
export async function rejectApplication(
  applicationId: string,
  adminId: string,
  reason: string
) {
  const applicationObjectId = toApplicationId(applicationId);
  const adminObjectId = new Types.ObjectId(adminId);

  const target = await SellerApplication.findById(applicationObjectId)
    .select('userId status')
    .lean<{ userId: Types.ObjectId; status: ApplicationStatus } | null>();

  if (!target) throw new AppError(404, 'Seller application not found');
  if (target.userId.equals(adminObjectId)) {
    throw new AppError(403, 'You cannot review your own application');
  }

  const application = await SellerApplication.findOneAndUpdate(
    { _id: applicationObjectId, status: 'pending' },
    {
      $set: {
        status: 'rejected',
        reviewedAt: new Date(),
        reviewedBy: adminObjectId,
        rejectionReason: reason,
      },
    },
    { returnDocument: 'after' }
  );

  if (!application) {
    throw new AppError(409, 'This application has already been processed');
  }

  const applicant = await User.findById(application.userId)
    .select('name email')
    .lean<{ name: string; email: string } | null>();

  return serializeApplication(application, applicant);
}
