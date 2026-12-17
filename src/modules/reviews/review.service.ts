import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { Order } from '../orders/order.model.js';
import { normalizeProductStatus } from '../products/product.interface.js';
import { Product } from '../products/product.model.js';
import { User } from '../users/user.model.js';
import type { IReview, ReviewDto, ReviewEligibilityDto } from './review.interface.js';
import { Review } from './review.model.js';
import type { CreateReviewInput, UpdateReviewInput } from './review.validation.js';

type ReviewRecord = Pick<
  IReview,
  'productId' | 'userId' | 'rating' | 'text' | 'createdAt' | 'updatedAt'
> & { _id: Types.ObjectId };

function toObjectId(id: string, label = 'review') {
  if (!Types.ObjectId.isValid(id)) throw new AppError(400, `Invalid ${label} id`);
  return new Types.ObjectId(id);
}

function serializeReview(review: ReviewRecord, reviewerName?: string): ReviewDto {
  return {
    id: review._id.toString(),
    productId: review.productId.toString(),
    userId: review.userId.toString(),
    reviewerName: reviewerName ?? 'PIXELMART buyer',
    rating: review.rating,
    text: review.text,
    verifiedPurchase: true,
    createdAt: review.createdAt ? review.createdAt.toISOString() : null,
    updatedAt: review.updatedAt ? review.updatedAt.toISOString() : null,
  };
}

async function reviewerNames(userIds: Types.ObjectId[]) {
  const unique = [...new Set(userIds.map((id) => id.toString()))].map(
    (id) => new Types.ObjectId(id)
  );
  if (unique.length === 0) return new Map<string, string>();

  const users = await User.find({ _id: { $in: unique } })
    .select('name')
    .lean<Array<{ _id: Types.ObjectId; name: string }>>();

  return new Map(users.map((user) => [user._id.toString(), user.name]));
}

async function approvedProduct(productId: string) {
  const id = toObjectId(productId, 'product');
  const product = await Product.findById(id)
    .select('name sellerId status ratingAverage ratingCount')
    .lean<{
      _id: Types.ObjectId;
      name: string;
      sellerId: Types.ObjectId;
      status?: string;
      ratingAverage?: number;
      ratingCount?: number;
    } | null>();

  if (!product || normalizeProductStatus(product.status) !== 'approved') {
    throw new AppError(404, 'Product not found');
  }
  return product;
}

/** Aggregates only real reviews - the same rule that gates submission. */
export async function recalculateProductRating(productId: Types.ObjectId) {
  const [stats] = await Review.aggregate<{
    _id: null;
    average: number;
    count: number;
  }>([
    { $match: { productId } },
    { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);

  await Product.updateOne(
    { _id: productId },
    {
      $set: {
        ratingAverage: Math.round((stats?.average ?? 0) * 10) / 10,
        ratingCount: stats?.count ?? 0,
      },
    }
  );
}

async function hasPaidPurchase(userId: Types.ObjectId, productId: Types.ObjectId) {
  const purchase = await Order.exists({
    userId,
    status: 'paid',
    'items.productId': productId,
  });
  return Boolean(purchase);
}

/** Public review list with the product's aggregate rating. */
export async function listReviews(productId: string, page: number, limit: number) {
  const product = await approvedProduct(productId);

  const [reviews, total] = await Promise.all([
    Review.find({ productId: product._id })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<ReviewRecord[]>(),
    Review.countDocuments({ productId: product._id }),
  ]);

  const names = await reviewerNames(reviews.map((review) => review.userId));

  return {
    reviews: reviews.map((review) =>
      serializeReview(review, names.get(review.userId.toString()))
    ),
    summary: {
      average: product.ratingAverage ?? 0,
      count: product.ratingCount ?? 0,
    },
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/** Signed-in user's review state for one product. */
export async function getEligibility(
  userId: string,
  productId: string
): Promise<ReviewEligibilityDto> {
  const product = await approvedProduct(productId);
  const userObjectId = new Types.ObjectId(userId);

  const [myReviewDoc, purchased, reviewer] = await Promise.all([
    Review.findOne({ productId: product._id, userId: userObjectId }).lean<ReviewRecord | null>(),
    hasPaidPurchase(userObjectId, product._id),
    User.findById(userObjectId).select('name').lean<{ name: string } | null>(),
  ]);

  const myReview = myReviewDoc
    ? serializeReview(myReviewDoc, reviewer?.name)
    : null;
  const isSeller = product.sellerId.equals(userObjectId);

  let reason: string | null = null;
  if (isSeller) reason = 'You cannot review your own product.';
  else if (!purchased) reason = 'Only verified purchasers can review this product.';
  else if (myReview) reason = 'You already reviewed this product.';

  return {
    canReview: purchased && !isSeller && !myReview,
    hasPurchased: purchased,
    isSeller,
    reason,
    myReview,
  };
}

export async function createReview(userId: string, input: CreateReviewInput) {
  const product = await approvedProduct(input.productId);
  const userObjectId = new Types.ObjectId(userId);

  if (product.sellerId.equals(userObjectId)) {
    throw new AppError(403, 'You cannot review your own product');
  }
  if (!(await hasPaidPurchase(userObjectId, product._id))) {
    throw new AppError(403, 'Only verified purchasers can review this product');
  }

  try {
    const review = await Review.create({
      productId: product._id,
      userId: userObjectId,
      rating: input.rating,
      text: input.text,
    });
    await recalculateProductRating(product._id);

    const reviewer = await User.findById(userObjectId)
      .select('name')
      .lean<{ name: string } | null>();
    return serializeReview(review, reviewer?.name);
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      throw new AppError(409, 'You already reviewed this product');
    }
    throw error;
  }
}

export async function updateReview(
  userId: string,
  reviewId: string,
  input: UpdateReviewInput
) {
  const review = await Review.findOne({
    _id: toObjectId(reviewId),
    userId: new Types.ObjectId(userId),
  });
  if (!review) throw new AppError(404, 'Review not found');

  if (input.rating !== undefined) review.rating = input.rating;
  if (input.text !== undefined) review.text = input.text;
  await review.save();

  await recalculateProductRating(review.productId);

  const reviewer = await User.findById(review.userId)
    .select('name')
    .lean<{ name: string } | null>();
  return serializeReview(review, reviewer?.name);
}

export async function deleteReview(userId: string, reviewId: string) {
  const review = await Review.findOneAndDelete({
    _id: toObjectId(reviewId),
    userId: new Types.ObjectId(userId),
  });
  if (!review) throw new AppError(404, 'Review not found');

  await recalculateProductRating(review.productId);
  return { id: review._id.toString() };
}
