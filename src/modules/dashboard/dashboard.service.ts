import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { recentDownloads } from '../downloads/download.service.js';
import { Order } from '../orders/order.model.js';
import { listMyOrders } from '../orders/order.service.js';
import { normalizeProductStatus, statusClause } from '../products/product.interface.js';
import { Product } from '../products/product.model.js';
import { Review } from '../reviews/review.model.js';
import { User } from '../users/user.model.js';
import { escapeRegex } from '../../utils/query.js';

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

type AdminMonthlySales = { _id: string; sales: number; revenue: number };
type AdminRegistration = { _id: string; users: number };
type AdminCategoryCount = { _id: string | null; products: number };

/**
 * Platform-wide overview for the admin dashboard.
 * Revenue counts only `paid` orders - i.e. payments confirmed by the
 * signature-verified Stripe webhook - never pending or refunded ones.
 */
export async function getAdminOverview() {
  const months = lastMonths(6);
  const now = new Date();
  const since = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months.length - 1), 1)
  );

  const [
    totalUsers,
    totalSellers,
    totalBuyers,
    totalProducts,
    pendingApprovals,
    totalOrders,
    revenue,
    monthly,
    registrations,
    categories,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: 'seller' }),
    User.countDocuments({ role: 'buyer' }),
    Product.countDocuments(),
    // Legacy draft records count as pending too.
    Product.countDocuments(statusClause('pending')),
    Order.countDocuments(),
    Order.aggregate<{ _id: null; total: number }>([
      { $match: { status: 'paid' } },
      { $group: { _id: null, total: { $sum: '$total' } } },
    ]),
    Order.aggregate<AdminMonthlySales>([
      { $match: { status: 'paid' } },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m',
              date: { $ifNull: ['$paidAt', '$createdAt'] },
            },
          },
          sales: { $sum: '$subtotal' },
          revenue: { $sum: '$total' },
        },
      },
    ]),
    User.aggregate<AdminRegistration>([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          users: { $sum: 1 },
        },
      },
    ]),
    Product.aggregate<AdminCategoryCount>([
      { $group: { _id: '$category', products: { $sum: 1 } } },
      { $sort: { products: -1, _id: 1 } },
    ]),
  ]);

  const monthlyMap = new Map(monthly.map((entry) => [entry._id, entry]));
  const registrationMap = new Map(
    registrations.map((entry) => [entry._id, entry.users])
  );

  return {
    statistics: {
      totalUsers,
      totalSellers,
      totalBuyers,
      totalProducts,
      pendingApprovals,
      totalOrders,
      verifiedRevenue: revenue[0]?.total ?? 0,
    },
    // Real months; months without transactions are genuine zeros.
    monthlySalesRevenue: months.map((month) => ({
      month: month.key,
      label: month.label,
      sales: monthlyMap.get(month.key)?.sales ?? 0,
      revenue: monthlyMap.get(month.key)?.revenue ?? 0,
    })),
    userRegistrations: months.map((month) => ({
      month: month.key,
      label: month.label,
      users: registrationMap.get(month.key) ?? 0,
    })),
    categoryDistribution: categories.map((entry) => ({
      category: entry._id || 'Uncategorized',
      products: entry.products,
    })),
  };
}

export type SellerReviewItemDto = {
  id: string;
  customerName: string;
  customerImage: string | null;
  productId: string;
  productName: string;
  productImage: string | null;
  rating: number;
  comment: string;
  createdAt: string | null;
};

type ReviewRecord = {
  _id: Types.ObjectId;
  productId: Types.ObjectId;
  userId: Types.ObjectId;
  rating: number;
  text: string;
  createdAt?: Date;
};

/**
 * Reviews for the authenticated seller's products only.
 * Read-only - sellers can never edit or delete a customer review here.
 */
export async function getSellerReviews(
  sellerId: Types.ObjectId,
  query: {
    product?: string;
    rating?: number;
    search?: string;
    page: number;
    limit: number;
  }
) {
  const { product, rating, search, page, limit } = query;

  const products = await Product.find({ sellerId })
    .select('name images')
    .lean<Array<{ _id: Types.ObjectId; name: string; images?: string[] }>>();

  const productMap = new Map(
    products.map((entry) => [entry._id.toString(), entry])
  );

  // A product filter must be one of this seller's own products.
  if (product && !productMap.has(product)) {
    throw new AppError(404, 'Product not found');
  }

  const clauses: Record<string, unknown>[] = [
    { productId: { $in: products.map((entry) => entry._id) } },
  ];
  if (product) clauses.push({ productId: new Types.ObjectId(product) });
  if (rating) clauses.push({ rating });
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    const matchingProductIds = products
      .filter((entry) => pattern.test(entry.name))
      .map((entry) => entry._id);
    const matchingUsers = await User.find({ name: pattern })
      .select('_id')
      .lean<Array<{ _id: Types.ObjectId }>>();

    clauses.push({
      $or: [
        { productId: { $in: matchingProductIds } },
        { userId: { $in: matchingUsers.map((entry) => entry._id) } },
      ],
    });
  }

  const filter = { $and: clauses };

  const [reviews, total, summary] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<ReviewRecord[]>(),
    Review.countDocuments(filter),
    Review.aggregate<{ _id: null; average: number }>([
      { $match: filter },
      { $group: { _id: null, average: { $avg: '$rating' } } },
    ]),
  ]);

  const customers = await User.find({
    _id: { $in: reviews.map((review) => review.userId) },
  })
    .select('name image')
    .lean<Array<{ _id: Types.ObjectId; name: string; image?: string | null }>>();

  const customerMap = new Map(
    customers.map((customer) => [customer._id.toString(), customer])
  );

  const items: SellerReviewItemDto[] = reviews.map((review) => {
    const customer = customerMap.get(review.userId.toString());
    const reviewedProduct = productMap.get(review.productId.toString());

    return {
      id: review._id.toString(),
      customerName: customer?.name ?? 'PIXELMART customer',
      customerImage: customer?.image ?? null,
      productId: review.productId.toString(),
      productName: reviewedProduct?.name ?? 'Unavailable product',
      productImage: reviewedProduct?.images?.[0] ?? null,
      rating: review.rating,
      comment: review.text,
      createdAt: review.createdAt ? review.createdAt.toISOString() : null,
    };
  });

  return {
    items,
    // Filter options for the UI - never another seller's products.
    products: products.map((entry) => ({
      id: entry._id.toString(),
      name: entry.name,
    })),
    summary: {
      averageRating: Math.round((summary[0]?.average ?? 0) * 10) / 10,
      totalReviews: total,
    },
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export type SellerSaleItemDto = {
  orderId: string;
  productId: string;
  productName: string;
  image: string | null;
  purchasedAt: string;
  quantity: number;
  unitPrice: number;
  grossSale: number;
  commission: number;
  netEarnings: number;
};

type SellerSalesListFacet = {
  items: Array<{
    orderId: string;
    productId: string;
    productName: string;
    purchasedAt: Date;
    quantity: number;
    unitPrice: number;
    grossSale: number;
    commission: number;
  }>;
  summary: Array<{
    _id: null;
    grossSales: number;
    commission: number;
    totalQuantity: number;
  }>;
  total: Array<{ count: number }>;
};

/**
 * One row per paid order item belonging to this seller.
 * Gross = item price × quantity; commission and net are rounded per row so
 * the table and the totals always agree.
 */
export async function getSellerSales(
  sellerId: Types.ObjectId,
  query: { search?: string; from?: Date; to?: Date; page: number; limit: number }
) {
  const { search, from, to, page, limit } = query;

  type AggregatePipeline = Parameters<typeof Order.aggregate>[0];

  const pipeline: AggregatePipeline = [
    { $match: { status: 'paid', 'items.sellerId': sellerId } },
    { $unwind: '$items' },
    { $match: { 'items.sellerId': sellerId } },
  ];

  if (search) {
    const escaped = escapeRegex(search);
    pipeline.push({
      $match: {
        $or: [
          { 'items.name': { $regex: escaped, $options: 'i' } },
          // Partial order-id search (the id is an ObjectId).
          {
            $expr: {
              $regexMatch: {
                input: { $toString: '$_id' },
                regex: escaped,
                options: 'i',
              },
            },
          },
        ],
      },
    });
  }

  pipeline.push({
    $addFields: {
      itemGross: { $multiply: ['$items.price', '$items.quantity'] },
      purchasedAt: { $ifNull: ['$paidAt', '$createdAt'] },
    },
  });

  if (from || to) {
    pipeline.push({
      $match: {
        purchasedAt: {
          ...(from ? { $gte: from } : {}),
          ...(to ? { $lte: to } : {}),
        },
      },
    });
  }

  pipeline.push(
    { $sort: { purchasedAt: -1 } },
    {
      $facet: {
        items: [
          { $skip: (page - 1) * limit },
          { $limit: limit },
          {
            $project: {
              _id: 0,
              orderId: { $toString: '$_id' },
              productId: { $toString: '$items.productId' },
              productName: '$items.name',
              purchasedAt: 1,
              quantity: '$items.quantity',
              unitPrice: '$items.price',
              grossSale: '$itemGross',
              commission: {
                $round: [{ $multiply: ['$itemGross', COMMISSION_RATE] }, 0],
              },
            },
          },
        ],
        summary: [
          {
            $group: {
              _id: null,
              grossSales: { $sum: '$itemGross' },
              commission: {
                $sum: {
                  $round: [{ $multiply: ['$itemGross', COMMISSION_RATE] }, 0],
                },
              },
              totalQuantity: { $sum: '$items.quantity' },
            },
          },
        ],
        total: [{ $count: 'count' }],
      },
    }
  );

  const [result] = await Order.aggregate<SellerSalesListFacet>(pipeline);

  const items = result?.items ?? [];
  const summary = result?.summary[0] ?? {
    grossSales: 0,
    commission: 0,
    totalQuantity: 0,
  };
  const total = result?.total[0]?.count ?? 0;

  // Thumbnails come from the current product (the order keeps a name snapshot).
  const products = await Product.find({
    _id: { $in: items.map((item) => new Types.ObjectId(item.productId)) },
  })
    .select('images')
    .lean<Array<{ _id: Types.ObjectId; images?: string[] }>>();

  const imageMap = new Map(
    products.map((product) => [product._id.toString(), product.images?.[0] ?? null])
  );

  return {
    items: items.map((item) => ({
      orderId: item.orderId,
      productId: item.productId,
      productName: item.productName,
      image: imageMap.get(item.productId) ?? null,
      purchasedAt: item.purchasedAt.toISOString(),
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      grossSale: item.grossSale,
      commission: item.commission,
      netEarnings: item.grossSale - item.commission,
    })),
    summary: {
      grossSales: summary.grossSales,
      commission: summary.commission,
      netEarnings: summary.grossSales - summary.commission,
      totalQuantity: summary.totalQuantity,
    },
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
