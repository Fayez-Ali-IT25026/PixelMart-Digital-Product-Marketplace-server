import type { HydratedDocument, Types } from 'mongoose';

export const APPLICATION_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export interface ISellerApplication {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  status: ApplicationStatus;
  businessName: string;
  businessDescription: string;
  phone: string;
  address: string;
  website?: string;
  submittedAt: Date;
  reviewedAt?: Date;
  reviewedBy?: Types.ObjectId;
  rejectionReason?: string;
}

export type SellerApplicationDocument = HydratedDocument<ISellerApplication>;

/** Safe application shape returned by the API (applicant info joined in). */
export type PublicSellerApplication = {
  id: string;
  userId: string;
  applicantName: string;
  applicantEmail: string;
  status: ApplicationStatus;
  businessName: string;
  businessDescription: string;
  phone: string;
  address: string;
  website: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewedByName?: string | null;
  rejectionReason: string | null;
};
