import { Types, type QueryFilter } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { Order } from '../orders/order.model.js';
import { normalizeProductStatus, statusClause } from '../products/product.interface.js';
import { Product } from '../products/product.model.js';
import { User } from '../users/user.model.js';
import type {
  IReview,
  MyReviewDto,
  ReviewDto,
  ReviewEligibilityDto,
  ReviewableProductDto,
} from './review.interface.js';
import { Review } from './review.model.js';
import type { CreateReviewInput, UpdateReviewInput } from './review.validation.js';

type ReviewRecord = Pick<
  IReview,
  'productId' | 'userId' | 'rating' | 'text' | 'status' | 'createdAt' | 'updatedAt'
> & { _id: Types.ObjectId };

/** Removed reviews are excluded from public lists and rating aggregates. */
const VISIBLE_REVIEW: QueryFilter<IReview> = { status: { $ne: 'removed' } };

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
    { $match: { productId, ...VISIBLE_REVIEW } },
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
    Review.find({ productId: product._id, ...VISIBLE_REVIEW })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<ReviewRecord[]>(),
    Review.countDocuments({ productId: product._id, ...VISIBLE_REVIEW }),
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

  const removed = myReviewDoc?.status === 'removed';
  const myReview =
    myReviewDoc && !removed ? serializeReview(myReviewDoc, reviewer?.name) : null;
  const isSeller = product.sellerId.equals(userObjectId);

  let reason: string | null = null;
  if (isSeller) reason = 'You cannot review your own product.';
  else if (!purchased) reason = 'Only verified purchasers can review this product.';
  else if (removed) reason = 'Your review was removed by a moderator.';
  else if (myReview) reason = 'You already reviewed this product.';

  return {
    // A removed review still occupies the one-review slot.
    canReview: purchased && !isSeller && !myReviewDoc,
    hasPurchased: purchased,
    isSeller,
    reason,
    myReview,
  };
}

/** GET /reviews/mine - the signed-in buyer's own reviews only. */
export async function listMyReviews(userId: string, page: number, limit: number) {
  const userObjectId = new Types.ObjectId(userId);

  const [reviews, total, reviewer, stats] = await Promise.all([
    Review.find({ userId: userObjectId, ...VISIBLE_REVIEW })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<ReviewRecord[]>(),
    Review.countDocuments({ userId: userObjectId, ...VISIBLE_REVIEW }),
    User.findById(userObjectId).select('name').lean<{ name: string } | null>(),
    Review.aggregate<{ _id: null; average: number }>([
      { $match: { userId: userObjectId, ...VISIBLE_REVIEW } },
      { $group: { _id: null, average: { $avg: '$rating' } } },
    ]),
  ]);

  const products = await Product.find({
    _id: { $in: reviews.map((review) => review.productId) },
  })
    .select('name category images')
    .lean<
      Array<{
        _id: Types.ObjectId;
        name: string;
        category: string;
        images?: string[];
      }>
    >();

  const productMap = new Map(
    products.map((product) => [product._id.toString(), product])
  );

  const data: MyReviewDto[] = reviews.map((review) => {
    const product = productMap.get(review.productId.toString());
    return {
      ...serializeReview(review, reviewer?.name),
      product: product
        ? {
            id: product._id.toString(),
            name: product.name,
            category: product.category,
            image: product.images?.[0] ?? null,
          }
        : null,
    };
  });

  return {
    reviews: data,
    summary: {
      total,
      averageRating: Math.round((stats[0]?.average ?? 0) * 10) / 10,
    },
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/** GET /reviews/eligible-products - paid purchases without a review yet. */
export async function listReviewableProducts(userId: string) {
  const userObjectId = new Types.ObjectId(userId);

  const orders = await Order.find({ userId: userObjectId, status: 'paid' })
    .select('items paidAt createdAt')
    .lean<
      Array<{
        items: Array<{ productId: Types.ObjectId }>;
        paidAt?: Date;
        createdAt?: Date;
      }>
    >();

  // Latest purchase date per product.
  const purchased = new Map<string, Date | undefined>();
  for (const order of orders) {
    for (const item of order.items) {
      const key = item.productId.toString();
      const when = order.paidAt ?? order.createdAt;
      const existing = purchased.get(key);
      if (!purchased.has(key) || (when && existing && when > existing)) {
        purchased.set(key, when);
      }
    }
  }
  if (purchased.size === 0) return [];

  const ids = [...purchased.keys()].map((id) => new Types.ObjectId(id));
  const reviewed = await Review.find({
    userId: userObjectId,
    productId: { $in: ids },
  })
    .select('productId')
    .lean<Array<{ productId: Types.ObjectId }>>();
  const reviewedIds = new Set(reviewed.map((review) => review.productId.toString()));

  const remaining = ids.filter((id) => !reviewedIds.has(id.toString()));
  if (remaining.length === 0) return [];

  const products = await Product.find({
    _id: { $in: remaining },
    ...statusClause('approved'),
  })
    .select('name category images price')
    .sort({ name: 1 })
    .lean<
      Array<{
        _id: Types.ObjectId;
        name: string;
        category: string;
        images?: string[];
        price: number;
      }>
    >();

  const data: ReviewableProductDto[] = products.map((product) => ({
    id: product._id.toString(),
    name: product.name,
    category: product.category,
    image: product.images?.[0] ?? null,
    price: product.price,
    purchasedAt: purchased.get(product._id.toString())?.toISOString() ?? null,
  }));

  return data;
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
    // A moderated review can't be edited back into view.
    ...VISIBLE_REVIEW,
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
    ...VISIBLE_REVIEW,
  });
  if (!review) throw new AppError(404, 'Review not found');

  await recalculateProductRating(review.productId);
  return { id: review._id.toString() };
}
