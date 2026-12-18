import type { Types } from 'mongoose';

import { recentDownloads } from '../downloads/download.service.js';
import { Order } from '../orders/order.model.js';
import { listMyOrders } from '../orders/order.service.js';
import { statusClause } from '../products/product.interface.js';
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
