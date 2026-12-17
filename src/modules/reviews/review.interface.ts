import type { HydratedDocument, Types } from 'mongoose';

export interface IReview {
  _id: Types.ObjectId;
  productId: Types.ObjectId;
  userId: Types.ObjectId;
  rating: number;
  text: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export type ReviewDocument = HydratedDocument<IReview>;

export type ReviewDto = {
  id: string;
  productId: string;
  userId: string;
  reviewerName: string;
  rating: number;
  text: string;
  verifiedPurchase: true;
  createdAt: string | null;
  updatedAt: string | null;
};

export type ReviewEligibilityDto = {
  canReview: boolean;
  hasPurchased: boolean;
  isSeller: boolean;
  reason: string | null;
  myReview: ReviewDto | null;
};

/** A review in the buyer's "My Reviews" list, with its product summary. */
export type MyReviewDto = ReviewDto & {
  product: {
    id: string;
    name: string;
    category: string;
    image: string | null;
  } | null;
};

/** A purchased product the buyer hasn't reviewed yet. */
export type ReviewableProductDto = {
  id: string;
  name: string;
  category: string;
  image: string | null;
  price: number;
  purchasedAt: string | null;
};
