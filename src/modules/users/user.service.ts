import mongoose, { Types, type ClientSession } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { escapeRegex } from '../../utils/query.js';
import { AdminOperationLock } from './admin-lock.model.js';
import type { IUser, PublicUser, UserRole } from './user.interface.js';
import { User } from './user.model.js';
import type { ListUsersQuery } from './user.validation.js';

const ADMIN_GUARD_ID = 'admin-user-management';

/** Only non-sensitive profile fields ever leave the API. */
const PUBLIC_FIELDS =
  'name email role status image emailVerified createdAt updatedAt';

type UserRecord = Pick<
  IUser,
  | 'name'
  | 'email'
  | 'role'
  | 'status'
  | 'image'
  | 'emailVerified'
  | 'createdAt'
  | 'updatedAt'
> & { _id: Types.ObjectId };

function serializeUser(user: UserRecord): PublicUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role ?? 'buyer',
    status: user.status === 'blocked' ? 'blocked' : 'active',
    image: user.image ?? null,
    emailVerified: Boolean(user.emailVerified),
    createdAt: user.createdAt ? user.createdAt.toISOString() : null,
    updatedAt: user.updatedAt ? user.updatedAt.toISOString() : null,
  };
}

function toObjectId(id: string) {
  if (!Types.ObjectId.isValid(id)) throw new AppError(400, 'Invalid user id');
  return new Types.ObjectId(id);
}

function isActiveAdmin(user: Pick<IUser, 'role' | 'status'>) {
  return user.role === 'admin' && user.status !== 'blocked';
}

/**
 * Rejects an operation that would remove the last active admin.
 * Must run inside the guarded transaction so the count cannot go stale.
 */
async function assertAnotherActiveAdmin(
  excludedId: Types.ObjectId,
  session: ClientSession
) {
  const remaining = await User.countDocuments({
    _id: { $ne: excludedId },
    role: 'admin',
    status: { $ne: 'blocked' },
  }).session(session);

  if (remaining < 1) {
    throw new AppError(409, 'At least one active admin account must remain.');
  }
}

async function ensureAdminGuardDocument() {
  try {
    await AdminOperationLock.updateOne(
      { _id: ADMIN_GUARD_ID },
      { $setOnInsert: { version: 0 } },
      { upsert: true }
    );
  } catch (error) {
    // A concurrent request created it first - the document exists, which is
    // all the transaction needs.
    if ((error as { code?: number }).code !== 11000) throw error;
  }
}

/**
 * Runs an admin mutation in a MongoDB transaction. Every transaction first
 * increments one shared lock document: concurrent requests conflict there and
 * MongoDB retries the transaction, so two operations can never both observe
 * "2 active admins" and each remove one.
 */
async function withAdminGuard<T>(
  work: (session: ClientSession) => Promise<T>
): Promise<T> {
  await ensureAdminGuardDocument();

  const session = await mongoose.startSession();
  try {
    let result: T | undefined;

    await session.withTransaction(async () => {
      await AdminOperationLock.updateOne(
        { _id: ADMIN_GUARD_ID },
        { $inc: { version: 1 } },
        { session }
      );

      result = await work(session);
    });

    if (result === undefined) {
      throw new AppError(500, 'Admin operation did not complete');
    }
    return result;
  } finally {
    await session.endSession();
  }
}

export async function listUsers(query: ListUsersQuery) {
  const { search, role, status, page, limit } = query;

  const clauses: Record<string, unknown>[] = [];
  if (role) clauses.push({ role });
  // Existing accounts have no status field yet - treat them as active.
  if (status === 'blocked') clauses.push({ status: 'blocked' });
  else if (status === 'active') clauses.push({ status: { $ne: 'blocked' } });

  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    clauses.push({ $or: [{ name: pattern }, { email: pattern }] });
  }

  const filter = clauses.length > 0 ? { $and: clauses } : {};

  const [users, total] = await Promise.all([
    User.find(filter)
      .select(PUBLIC_FIELDS)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<UserRecord[]>(),
    User.countDocuments(filter),
  ]);

  return {
    users: users.map(serializeUser),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getUser(userId: string) {
  const user = await User.findById(toObjectId(userId))
    .select(PUBLIC_FIELDS)
    .lean<UserRecord | null>();

  if (!user) throw new AppError(404, 'User not found');
  return serializeUser(user);
}

export async function changeUserRole(userId: string, role: UserRole) {
  return withAdminGuard(async (session) => {
    const user = await User.findById(toObjectId(userId)).session(session);
    if (!user) throw new AppError(404, 'User not found');

    if ((user.role ?? 'buyer') === role) return serializeUser(user);

    if (isActiveAdmin(user) && role !== 'admin') {
      await assertAnotherActiveAdmin(user._id, session);
    }

    user.role = role;
    await user.save({ session });
    return serializeUser(user);
  });
}

export async function blockUser(userId: string) {
  return withAdminGuard(async (session) => {
    const user = await User.findById(toObjectId(userId)).session(session);
    if (!user) throw new AppError(404, 'User not found');
    if (user.status === 'blocked') return serializeUser(user);

    if (isActiveAdmin(user)) {
      await assertAnotherActiveAdmin(user._id, session);
    }

    user.status = 'blocked';
    await user.save({ session });

    // Revoke every existing session so the block applies immediately to all
    // authenticated endpoints (including Better Auth's own /api/auth routes),
    // not just the ones that re-check the account status. Unblocking lets the
    // user sign in again - their account is intact.
    await mongoose.connection.collection('session').deleteMany(
      {
        // userId may be stored as an ObjectId or a string depending on adapter.
        $or: [{ userId: user._id }, { userId: user._id.toString() }],
      },
      { session }
    );

    return serializeUser(user);
  });
}

export async function unblockUser(userId: string) {
  const user = await User.findByIdAndUpdate(
    toObjectId(userId),
    { $set: { status: 'active' } },
    { returnDocument: 'after', runValidators: true }
  );

  if (!user) throw new AppError(404, 'User not found');
  return serializeUser(user);
}
