import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { escapeRegex } from '../../utils/query.js';
import { normalizeProductStatus } from '../products/product.interface.js';
import { Product } from '../products/product.model.js';
import { User } from '../users/user.model.js';
import type { AdminReviewDetailsDto, AdminReviewItemDto } from './review.interface.js';
import { Review } from './review.model.js';
import { recalculateProductRating } from './review.service.js';

type AdminReviewRecord = {
  _id: Types.ObjectId;
  productId: Types.ObjectId;
  userId: Types.ObjectId;
  rating: number;
  text: string;
  status?: string;
  removalReason?: string;
  removedAt?: Date;
  removedBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
};

type ProductInfo = {
  _id: Types.ObjectId;
  name: string;
  category: string;
  images?: string[];
  status?: string;
};

function toReviewId(id: string) {
  if (!Types.ObjectId.isValid(id)) throw new AppError(400, 'Invalid review id');
  return new Types.ObjectId(id);
}

function serializeReview(
  review: AdminReviewRecord,
  product?: ProductInfo | null,
  reviewerName?: string,
  removedByName?: string | null
): AdminReviewItemDto {
  return {
    id: review._id.toString(),
    reviewerId: review.userId.toString(),
    reviewerName: reviewerName ?? 'Deleted user',
    productId: review.productId.toString(),
    productName: product?.name ?? 'Unavailable product',
    rating: review.rating,
    comment: review.text,
    createdAt: review.createdAt ? review.createdAt.toISOString() : null,
    updatedAt: review.updatedAt ? review.updatedAt.toISOString() : null,
    removed: review.status === 'removed',
    removalReason: review.removalReason ?? null,
    removedAt: review.removedAt ? review.removedAt.toISOString() : null,
  };
}

async function relatedData(reviews: AdminReviewRecord[]) {
  const [products, users] = await Promise.all([
    Product.find({ _id: { $in: reviews.map((review) => review.productId) } })
      .select('name category images status')
      .lean<ProductInfo[]>(),
    User.find({ _id: { $in: reviews.map((review) => review.userId) } })
      .select('name')
      .lean<Array<{ _id: Types.ObjectId; name: string }>>(),
  ]);

  return {
    productMap: new Map(products.map((product) => [product._id.toString(), product])),
    userMap: new Map(users.map((user) => [user._id.toString(), user.name])),
  };
}

/** GET /admin/reviews - every review, including moderation records. */
export async function listReviews(query: {
  search?: string;
  status?: 'visible' | 'removed';
  page: number;
  limit: number;
}) {
  const { search, status, page, limit } = query;

  const clauses: Record<string, unknown>[] = [];
  if (status === 'removed') clauses.push({ status: 'removed' });
  else if (status === 'visible') clauses.push({ status: { $ne: 'removed' } });

  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    const [products, users] = await Promise.all([
      Product.find({ name: pattern }).select('_id').lean<Array<{ _id: Types.ObjectId }>>(),
      User.find({ name: pattern }).select('_id').lean<Array<{ _id: Types.ObjectId }>>(),
    ]);

    clauses.push({
      $or: [
        { productId: { $in: products.map((product) => product._id) } },
        { userId: { $in: users.map((user) => user._id) } },
      ],
    });
  }

  const filter = clauses.length > 0 ? { $and: clauses } : {};

  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<AdminReviewRecord[]>(),
    Review.countDocuments(filter),
  ]);

  const { productMap, userMap } = await relatedData(reviews);

  return {
    reviews: reviews.map((review) =>
      serializeReview(
        review,
        productMap.get(review.productId.toString()),
        userMap.get(review.userId.toString())
      )
    ),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/** GET /admin/reviews/:reviewId */
export async function getReview(reviewId: string): Promise<AdminReviewDetailsDto> {
  const review = await Review.findById(toReviewId(reviewId)).lean<AdminReviewRecord | null>();
  if (!review) throw new AppError(404, 'Review not found');

  const [{ productMap, userMap }, removedBy] = await Promise.all([
    relatedData([review]),
    review.removedBy
      ? User.findById(review.removedBy).select('name').lean<{ name: string } | null>()
      : Promise.resolve(null),
  ]);

  const product = productMap.get(review.productId.toString()) ?? null;

  return {
    ...serializeReview(review, product, userMap.get(review.userId.toString())),
    productCategory: product?.category ?? null,
    productImage: product?.images?.[0] ?? null,
    productAvailable: product
      ? normalizeProductStatus(product.status) === 'approved'
      : false,
    removedByName: removedBy?.name ?? null,
  };
}

/**
 * PATCH /admin/reviews/:reviewId/remove
 * Soft-removes the review (the record and reason stay in MongoDB for audits),
 * recalculates the product rating and touches nothing else.
 */
export async function removeReview(
  reviewId: string,
  adminId: string,
  reason: string
) {
  const id = toReviewId(reviewId);

  const review = await Review.findOneAndUpdate(
    { _id: id, status: { $ne: 'removed' } },
    {
      $set: {
        status: 'removed',
        removalReason: reason,
        removedAt: new Date(),
        removedBy: new Types.ObjectId(adminId),
      },
    },
    { returnDocument: 'after' }
  );

  if (!review) {
    const exists = await Review.exists({ _id: id });
    throw exists
      ? new AppError(409, 'This review was already removed')
      : new AppError(404, 'Review not found');
  }

  // Excludes the removed review from the public average/count.
  await recalculateProductRating(review.productId);

  return getReview(reviewId);
}
