import type { HydratedDocument, Types } from 'mongoose';

export const REVIEW_STATUSES = ['visible', 'removed'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export interface IReview {
  _id: Types.ObjectId;
  productId: Types.ObjectId;
  userId: Types.ObjectId;
  rating: number;
  text: string;
  /** Missing on old records - treated as visible. */
  status?: ReviewStatus;
  /** Moderation audit trail - never deleted with the review. */
  removalReason?: string;
  removedAt?: Date;
  removedBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

/** A review as returned by the admin moderation API. */
export type AdminReviewItemDto = {
  id: string;
  reviewerId: string;
  reviewerName: string;
  productId: string;
  productName: string;
  rating: number;
  comment: string;
  createdAt: string | null;
  updatedAt: string | null;
  removed: boolean;
  removalReason: string | null;
  removedAt: string | null;
};

export type AdminReviewDetailsDto = AdminReviewItemDto & {
  productCategory: string | null;
  productImage: string | null;
  productAvailable: boolean;
  removedByName: string | null;
};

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
