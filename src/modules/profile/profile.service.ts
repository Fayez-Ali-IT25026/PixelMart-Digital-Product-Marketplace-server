import { AppError } from '../../utils/app-error.js';
import type { UserRole } from '../users/user.interface.js';
import { User } from '../users/user.model.js';
import type { UpdateProfileInput } from './profile.validation.js';

export type ProfileDto = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  phone: string | null;
  bio: string | null;
  contactInfo: string | null;
  location: string | null;
  gender: string | null;
  /** Date-only string (YYYY-MM-DD) for <input type="date">. */
  dateOfBirth: string | null;
  role: UserRole;
  status: 'active' | 'blocked';
  createdAt: string | null;
};

type ProfileRecord = {
  _id: unknown;
  name: string;
  email: string;
  image?: string | null;
  phone?: string;
  bio?: string;
  contactInfo?: string;
  location?: string;
  gender?: string;
  dateOfBirth?: Date;
  role?: UserRole;
  status?: string;
  createdAt?: Date;
};

function serialize(user: ProfileRecord): ProfileDto {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    image: user.image ?? null,
    phone: user.phone ?? null,
    bio: user.bio ?? null,
    contactInfo: user.contactInfo ?? null,
    location: user.location ?? null,
    gender: user.gender ?? null,
    dateOfBirth: user.dateOfBirth
      ? user.dateOfBirth.toISOString().slice(0, 10)
      : null,
    role: user.role ?? 'buyer',
    // Read-only account information.
    status: user.status === 'blocked' ? 'blocked' : 'active',
    createdAt: user.createdAt ? user.createdAt.toISOString() : null,
  };
}

/** The signed-in user's own profile - never another user's. */
export async function getProfile(userId: string) {
  const user = await User.findById(userId)
    .select('name email image phone bio contactInfo location gender dateOfBirth role status createdAt')
    .lean<ProfileRecord | null>();

  if (!user) throw new AppError(404, 'Account not found');
  return serialize(user);
}

export async function updateProfile(userId: string, input: UpdateProfileInput) {
  const user = await User.findById(userId);
  if (!user) throw new AppError(404, 'Account not found');

  // Allowlisted fields only; the strict schema rejected everything else.
  if (input.name !== undefined) user.name = input.name;
  if (input.image !== undefined) user.image = input.image || null;
  if (input.phone !== undefined) user.phone = input.phone || undefined;
  if (input.bio !== undefined) user.bio = input.bio || undefined;
  if (input.contactInfo !== undefined) user.contactInfo = input.contactInfo || undefined;
  if (input.location !== undefined) user.location = input.location || undefined;
  if (input.gender !== undefined) user.gender = input.gender || undefined;
  if (input.dateOfBirth !== undefined) {
    user.dateOfBirth = input.dateOfBirth instanceof Date ? input.dateOfBirth : undefined;
  }

  await user.save();
  return serialize(user);
}
