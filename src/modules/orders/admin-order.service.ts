import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { escapeRegex } from '../../utils/query.js';
import { Product } from '../products/product.model.js';
import { User } from '../users/user.model.js';
import type { AdminOrderDto } from './order.interface.js';
import { Order } from './order.model.js';

type BuyerInfo = { name: string; email: string } | null | undefined;

type OrderRecord = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  items: Array<{
    productId: Types.ObjectId;
    name: string;
    price: number;
    quantity: number;
  }>;
  subtotal: number;
  discount: number;
  total: number;
  currency?: string;
  status: string;
  stripeCheckoutSessionId?: string;
  stripePaymentIntentId?: string;
  paidAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
};

const ORDER_FIELDS =
  'userId items subtotal discount total currency status stripeCheckoutSessionId stripePaymentIntentId paidAt createdAt updatedAt';

async function buyerMap(userIds: Types.ObjectId[]) {
  const unique = [...new Set(userIds.map((id) => id.toString()))].map(
    (id) => new Types.ObjectId(id)
  );
  if (unique.length === 0) return new Map<string, BuyerInfo>();

  const buyers = await User.find({ _id: { $in: unique } })
    .select('name email')
    .lean<Array<{ _id: Types.ObjectId; name: string; email: string }>>();

  return new Map(buyers.map((buyer) => [buyer._id.toString(), buyer]));
}

/** Current product thumbnails; deleted products simply have no image. */
async function productImageMap(productIds: Types.ObjectId[]) {
  const unique = [...new Set(productIds.map((id) => id.toString()))].map(
    (id) => new Types.ObjectId(id)
  );
  if (unique.length === 0) return new Map<string, string | null>();

  const products = await Product.find({ _id: { $in: unique } })
    .select('images')
    .lean<Array<{ _id: Types.ObjectId; images?: string[] }>>();

  return new Map(
    products.map((product) => [product._id.toString(), product.images?.[0] ?? null])
  );
}

function serializeOrder(
  order: OrderRecord,
  buyer?: BuyerInfo,
  images: Map<string, string | null> = new Map()
): AdminOrderDto {
  const items = order.items.map((item) => ({
    productId: item.productId.toString(),
    // The snapshot name survives product edits and deletion.
    name: item.name,
    image: images.get(item.productId.toString()) ?? null,
    price: item.price,
    quantity: item.quantity,
    lineTotal: item.price * item.quantity,
  }));

  return {
    id: order._id.toString(),
    userId: order.userId.toString(),
    buyerName: buyer?.name ?? 'Unknown buyer',
    buyerEmail: buyer?.email ?? '',
    items,
    itemCount: items.reduce((sum, entry) => sum + entry.quantity, 0),
    subtotal: order.subtotal,
    discount: order.discount,
    total: order.total,
    currency: order.currency ?? 'BDT',
    status: order.status as AdminOrderDto['status'],
    stripeCheckoutSessionId: order.stripeCheckoutSessionId ?? null,
    stripePaymentIntentId: order.stripePaymentIntentId ?? null,
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
    createdAt: order.createdAt ? order.createdAt.toISOString() : null,
    updatedAt: order.updatedAt ? order.updatedAt.toISOString() : null,
  };
}

/** GET /admin/orders - read-only list of every platform order. */
export async function listOrders(query: {
  search?: string;
  status?: AdminOrderDto['status'];
  page: number;
  limit: number;
}) {
  const { search, status, page, limit } = query;

  const clauses: Record<string, unknown>[] = [];
  if (status) clauses.push({ status });

  if (search) {
    const pattern = escapeRegex(search);
    const buyers = await User.find({
      email: { $regex: pattern, $options: 'i' },
    })
      .select('_id')
      .lean<Array<{ _id: Types.ObjectId }>>();

    clauses.push({
      $or: [
        { userId: { $in: buyers.map((buyer) => buyer._id) } },
        // Partial ObjectId search.
        {
          $expr: {
            $regexMatch: {
              input: { $toString: '$_id' },
              regex: pattern,
              options: 'i',
            },
          },
        },
      ],
    });
  }

  const filter = clauses.length > 0 ? { $and: clauses } : {};

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .select(ORDER_FIELDS)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<OrderRecord[]>(),
    Order.countDocuments(filter),
  ]);

  const buyers = await buyerMap(orders.map((order) => order.userId));
  const images = await productImageMap(
    orders.flatMap((order) => order.items.map((item) => item.productId))
  );

  return {
    orders: orders.map((order) =>
      serializeOrder(order, buyers.get(order.userId.toString()), images)
    ),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/** GET /admin/orders/:orderId */
export async function getOrder(orderId: string) {
  if (!Types.ObjectId.isValid(orderId)) {
    throw new AppError(400, 'Invalid order id');
  }

  const order = await Order.findById(orderId)
    .select(ORDER_FIELDS)
    .lean<OrderRecord | null>();

  if (!order) throw new AppError(404, 'Order not found');

  const buyer = await User.findById(order.userId)
    .select('name email')
    .lean<{ name: string; email: string } | null>();
  const images = await productImageMap(
    order.items.map((item) => item.productId)
  );

  return serializeOrder(order, buyer, images);
}
