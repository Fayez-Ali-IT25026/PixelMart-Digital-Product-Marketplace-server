import type { QueryFilter } from 'mongoose';

import { listPublicCategories } from '../categories/category.service.js';
import { Order } from '../orders/order.model.js';
import { statusClause, type ProductLike } from '../products/product.interface.js';
import { Product } from '../products/product.model.js';
import { toPublicProduct } from '../products/product.serializer.js';
import type { IReview } from '../reviews/review.interface.js';
import { Review } from '../reviews/review.model.js';
import { User } from '../users/user.model.js';
import type {
  HomeCreatorDto,
  HomeDataDto,
  HomeReviewDto,
} from './home.interface.js';

const VISIBLE_REVIEW: QueryFilter<IReview> = { status: { $ne: 'removed' } };

/**
 * Everything the public home page shows, from real records only.
 * Approved products and visible reviews only - no private fields.
 */
export async function getHomeData(): Promise<HomeDataDto> {
  const approved = statusClause('approved');

  const [
    categories,
    featuredDocs,
    trendingRows,
    creatorRows,
    reviewDocs,
    reviewStats,
    productCount,
    sellerCount,
  ] = await Promise.all([
    listPublicCategories(),

    // Latest approved products.
    Product.find(approved)
      .sort({ createdAt: -1 })
      .limit(6)
      .lean<ProductLike[]>(),

    // Real popularity: units sold in paid orders.
    Order.aggregate<{ _id: import('mongoose').Types.ObjectId; sold: number }>([
      { $match: { status: 'paid' } },
      { $unwind: '$items' },
      { $group: { _id: '$items.productId', sold: { $sum: '$items.quantity' } } },
      { $sort: { sold: -1 } },
      { $limit: 12 },
    ]),

    // Sellers ranked by their approved product count.
    Product.aggregate<{ _id: import('mongoose').Types.ObjectId; products: number }>([
      { $match: approved },
      { $group: { _id: '$sellerId', products: { $sum: 1 } } },
      { $sort: { products: -1 } },
      { $limit: 6 },
    ]),

    Review.find(VISIBLE_REVIEW)
      .sort({ createdAt: -1 })
      .limit(6)
      .lean<
        Array<{
          _id: import('mongoose').Types.ObjectId;
          userId: import('mongoose').Types.ObjectId;
          productId: import('mongoose').Types.ObjectId;
          rating: number;
          text: string;
          createdAt?: Date;
        }>
      >(),

    Review.aggregate<{ _id: null; average: number; count: number }>([
      { $match: VISIBLE_REVIEW },
      { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]),

    Product.countDocuments(approved),
    User.countDocuments({ role: 'seller', status: { $ne: 'blocked' } }),
  ]);

  // Trending keeps only products that are still approved, in sales order.
  const trendingIds = trendingRows.map((row) => row._id);
  const trendingDocs = await Product.find({
    _id: { $in: trendingIds },
    ...approved,
  }).lean<ProductLike[]>();
  const trendingMap = new Map(
    trendingDocs.map((product) => [product._id.toString(), product])
  );
  const trending = trendingIds
    .flatMap((id) => {
      const product = trendingMap.get(id.toString());
      return product ? [product] : [];
    })
    .slice(0, 6);

  // Seller names for the product cards.
  const sellers = await User.find({
    _id: { $in: [...featuredDocs, ...trending].map((product) => product.sellerId) },
  })
    .select('name')
    .lean<Array<{ _id: import('mongoose').Types.ObjectId; name: string }>>();
  const sellerMap = new Map(
    sellers.map((seller) => [seller._id.toString(), seller.name])
  );

  const toDto = (product: ProductLike) =>
    toPublicProduct(product, sellerMap.get(product.sellerId.toString()));

  // Creators must still be real, active sellers.
  const creatorUsers = await User.find({
    _id: { $in: creatorRows.map((row) => row._id) },
    role: 'seller',
    status: { $ne: 'blocked' },
  })
    .select('name image')
    .lean<
      Array<{
        _id: import('mongoose').Types.ObjectId;
        name: string;
        image?: string | null;
      }>
    >();
  const creatorMap = new Map(
    creatorUsers.map((user) => [user._id.toString(), user])
  );

  const featuredCreators: HomeCreatorDto[] = creatorRows.flatMap((row) => {
    const user = creatorMap.get(row._id.toString());
    if (!user) return [];
    return [
      {
        id: row._id.toString(),
        name: user.name,
        image: user.image ?? null,
        productCount: row.products,
      },
    ];
  });

  // Reviewer and product names for the review cards.
  const [reviewers, reviewedProducts] = await Promise.all([
    User.find({ _id: { $in: reviewDocs.map((review) => review.userId) } })
      .select('name')
      .lean<Array<{ _id: import('mongoose').Types.ObjectId; name: string }>>(),
    Product.find({ _id: { $in: reviewDocs.map((review) => review.productId) } })
      .select('name')
      .lean<Array<{ _id: import('mongoose').Types.ObjectId; name: string }>>(),
  ]);
  const reviewerMap = new Map(reviewers.map((user) => [user._id.toString(), user.name]));
  const reviewedProductMap = new Map(
    reviewedProducts.map((product) => [product._id.toString(), product.name])
  );

  const recentReviews: HomeReviewDto[] = reviewDocs.map((review) => ({
    id: review._id.toString(),
    reviewerName: reviewerMap.get(review.userId.toString()) ?? 'PIXELMART customer',
    rating: review.rating,
    comment: review.text,
    createdAt: review.createdAt ? review.createdAt.toISOString() : null,
    product: reviewedProductMap.has(review.productId.toString())
      ? {
          id: review.productId.toString(),
          name: reviewedProductMap.get(review.productId.toString()) as string,
        }
      : null,
  }));

  const stats = reviewStats[0];

  return {
    statistics: {
      products: productCount,
      sellers: sellerCount,
      categories: categories.length,
      reviews: stats?.count ?? 0,
      averageRating: stats ? Math.round(stats.average * 10) / 10 : 0,
    },
    categories,
    featuredProducts: featuredDocs.map(toDto),
    trendingProducts: trending.map(toDto),
    featuredCreators,
    recentReviews,
  };
}
