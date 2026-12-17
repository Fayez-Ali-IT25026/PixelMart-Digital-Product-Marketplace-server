import type { Types } from 'mongoose';

export interface IWishlist {
  buyerId: Types.ObjectId;
  /** Unique product references - $addToSet prevents duplicates. */
  productIds: Types.ObjectId[];
  createdAt?: Date;
  updatedAt?: Date;
}

export type WishlistItemDto = {
  productId: string;
  name: string;
  category: string;
  image: string | null;
  sellerId: string;
  sellerName: string;
  price: number;
  discountPrice: number | null;
  ratingAverage: number;
  ratingCount: number;
  available: boolean;
  reason: string | null;
};

export type WishlistDto = {
  items: WishlistItemDto[];
  total: number;
};
