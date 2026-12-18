import type { Types } from 'mongoose';

import { recentDownloads } from '../downloads/download.service.js';
import { Order } from '../orders/order.model.js';
import { listMyOrders } from '../orders/order.service.js';
import { normalizeProductStatus, statusClause } from '../products/product.interface.js';
import { Product } from '../products/product.model.js';
import { Review } from '../reviews/review.model.js';

/**
 * Everything in the buyer overview for one authenticated buyer.
 * Only `paid` orders count as purchases; `pending`, `cancelled` and
 * `refunded` orders are excluded from purchases and amount spent.
 */
export async function getBuyerOverview(buyerId: Types.ObjectId) {
  const [
    totalPurchases,
    spent,
    purchasedProductIds,
    totalReviews,
    recentPurchases,
    downloads,
  ] = await Promise.all([
    Order.countDocuments({ userId: buyerId, status: 'paid' }),
    Order.aggregate<{ _id: null; total: number }>([
      { $match: { userId: buyerId, status: 'paid' } },
      { $group: { _id: null, total: { $sum: '$total' } } },
    ]),
    Order.distinct('items.productId', { userId: buyerId, status: 'paid' }),
    Review.countDocuments({ userId: buyerId }),
    listMyOrders(buyerId, 1, 5),
    recentDownloads(buyerId, 5),
  ]);

  // Unique purchased products that are still available to download.
  const downloadableProducts = await Product.countDocuments({
    _id: { $in: purchasedProductIds },
    ...statusClause('approved'),
  });

  return {
    statistics: {
      totalPurchases,
      totalAmountSpent: spent[0]?.total ?? 0,
      downloadableProducts,
      totalReviews,
    },
    recentPurchases: recentPurchases.orders,
    recentDownloads: downloads,
  };
}

/** Marketplace commission used for the earnings estimate (10%). */
const COMMISSION_RATE = 0.1;

type SellerProductRecord = {
  _id: Types.ObjectId;
  name: string;
  images?: string[];
  status?: string;
  ratingAverage?: number;
  ratingCount?: number;
};

type SellerSalesFacet = {
  totals: Array<{ _id: null; sales: number }>;
  monthly: Array<{ _id: string; sales: number }>;
  bestSellers: Array<{
    _id: Types.ObjectId;
    name: string;
    sold: number;
    revenue: number;
  }>;
};

/** The last `count` months as stable "YYYY-MM" keys with short labels. */
function lastMonths(count: number) {
  const now = new Date();
  const months: Array<{ key: string; label: string }> = [];

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    months.push({
      key: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`,
      label: date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }),
    });
  }

  return months;
}

/**
 * Everything in the seller overview for one authenticated seller.
 * Only `paid` orders count as sales; all values come from MongoDB.
 */
export async function getSellerOverview(sellerId: Types.ObjectId) {
  const products = await Product.find({ sellerId })
    .select('name images status ratingAverage ratingCount')
    .lean<SellerProductRecord[]>();

  const counts = { approved: 0, pending: 0, rejected: 0, archived: 0 };
  let ratingSum = 0;
  let ratingCount = 0;

  for (const product of products) {
    counts[normalizeProductStatus(product.status)] += 1;

    const productRatingCount = product.ratingCount ?? 0;
    if (productRatingCount > 0) {
      ratingSum += (product.ratingAverage ?? 0) * productRatingCount;
      ratingCount += productRatingCount;
    }
  }

  const [sales] = await Order.aggregate<SellerSalesFacet>([
    { $match: { status: 'paid', 'items.sellerId': sellerId } },
    { $unwind: '$items' },
    { $match: { 'items.sellerId': sellerId } },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              sales: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
            },
          },
        ],
        monthly: [
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m',
                  date: { $ifNull: ['$paidAt', '$createdAt'] },
                },
              },
              sales: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
            },
          },
          { $sort: { _id: 1 } },
        ],
        bestSellers: [
          {
            $group: {
              _id: '$items.productId',
              name: { $last: '$items.name' },
              sold: { $sum: '$items.quantity' },
              revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
            },
          },
          { $sort: { sold: -1, revenue: -1 } },
          { $limit: 5 },
        ],
      },
    },
  ]);

  const totalSales = sales?.totals[0]?.sales ?? 0;
  const monthlyMap = new Map(
    (sales?.monthly ?? []).map((entry) => [entry._id, entry.sales])
  );
  const productMap = new Map(
    products.map((product) => [product._id.toString(), product])
  );

  return {
    statistics: {
      totalProducts: products.length,
      approvedProducts: counts.approved,
      pendingProducts: counts.pending,
      rejectedProducts: counts.rejected,
      totalSales,
      estimatedEarnings: Math.round(totalSales * (1 - COMMISSION_RATE)),
      averageProductRating:
        ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 10) / 10 : 0,
      commissionRate: COMMISSION_RATE * 100,
    },
    // Real months only - months without sales are genuine zeros.
    monthlyPerformance: lastMonths(6).map((month) => {
      const salesAmount = monthlyMap.get(month.key) ?? 0;
      return {
        month: month.key,
        label: month.label,
        sales: salesAmount,
        earnings: Math.round(salesAmount * (1 - COMMISSION_RATE)),
      };
    }),
    bestSellers: (sales?.bestSellers ?? []).map((entry) => ({
      productId: entry._id.toString(),
      name: productMap.get(entry._id.toString())?.name ?? entry.name,
      image: productMap.get(entry._id.toString())?.images?.[0] ?? null,
      sold: entry.sold,
      revenue: entry.revenue,
    })),
  };
}
