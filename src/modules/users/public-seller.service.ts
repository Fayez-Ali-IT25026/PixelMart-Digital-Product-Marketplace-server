import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { User } from './user.model.js';

export type PublicSeller = {
  id: string;
  name: string;
  image: string | null;
  bio: string | null;
  contactInfo: string | null;
  memberSince: string | null;
};

/** Public seller profile - never includes email or other private fields. */
export async function getPublicSeller(sellerId: string): Promise<PublicSeller> {
  if (!Types.ObjectId.isValid(sellerId)) {
    throw new AppError(400, 'Invalid seller id');
  }

  const seller = await User.findById(sellerId)
    .select('name image bio contactInfo role status createdAt')
    .lean<{
      _id: Types.ObjectId;
      name: string;
      image?: string | null;
      bio?: string;
      contactInfo?: string;
      role?: string;
      status?: string;
      createdAt?: Date;
    } | null>();

  // Hidden unless the account exists and is an active seller.
  if (!seller || seller.role !== 'seller' || seller.status === 'blocked') {
    throw new AppError(404, 'Seller not found');
  }

  return {
    id: seller._id.toString(),
    name: seller.name,
    image: seller.image ?? null,
    // Only seller-authored public fields - never email or phone.
    bio: seller.bio ?? null,
    contactInfo: seller.contactInfo ?? null,
    memberSince: seller.createdAt ? seller.createdAt.toISOString() : null,
  };
}
