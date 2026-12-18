import type { HydratedDocument, Types } from 'mongoose';

export const USER_ROLES = ['buyer', 'seller', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ['active', 'blocked'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

/**
 * Shape of the documents in the existing Better Auth `user` collection.
 * This is a model over that collection - not a second user store.
 */
export interface IUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  emailVerified?: boolean;
  image?: string | null;
  /** Private contact number - never exposed publicly. */
  phone?: string;
  bio?: string;
  /** Public contact text (support email, website…) chosen by the seller. */
  contactInfo?: string;
  location?: string;
  gender?: string;
  dateOfBirth?: Date;
  role?: UserRole;
  /** "blocked" loses access; a missing value is treated as active. */
  status?: UserStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

export type UserDocument = HydratedDocument<IUser>;

/** Fields exposed by the admin API - never credentials or tokens. */
export type PublicUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  image: string | null;
  emailVerified: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};
