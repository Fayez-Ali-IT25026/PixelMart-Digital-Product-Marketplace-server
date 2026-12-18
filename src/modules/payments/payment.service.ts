import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { escapeRegex } from '../../utils/query.js';
import type { OrderStatus } from '../orders/order.interface.js';
import { Order } from '../orders/order.model.js';
import { User } from '../users/user.model.js';
import type { AdminPaymentDetailsDto, AdminPaymentDto } from './payment.interface.js';

type BuyerInfo = { name: string; email: string } | null | undefined;

type PaymentOrderRecord = {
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
};

/** Never select buyer credentials - only the fields shown in the UI. */
const PAYMENT_FIELDS =
  'userId items subtotal discount total currency status stripeCheckoutSessionId stripePaymentIntentId paidAt createdAt';

function hasTransaction(order: PaymentOrderRecord) {
  return Boolean(order.stripePaymentIntentId || order.stripeCheckoutSessionId);
}

function serializePayment(order: PaymentOrderRecord, buyer?: BuyerInfo): AdminPaymentDto {
  return {
    transactionId: order.stripePaymentIntentId ?? order.stripeCheckoutSessionId ?? '',
    paymentIntentId: order.stripePaymentIntentId ?? null,
    checkoutSessionId: order.stripeCheckoutSessionId ?? null,
    orderId: order._id.toString(),
    buyerName: buyer?.name ?? 'Unknown buyer',
    buyerEmail: buyer?.email ?? '',
    // Every payment in this project goes through the Stripe integration.
    gateway: 'Stripe',
    amount: order.total,
    currency: order.currency ?? 'BDT',
    status: order.status as OrderStatus,
    // paidAt is only written by the signature-verified Stripe webhook.
    validatedAt: order.paidAt ? order.paidAt.toISOString() : null,
    createdAt: order.createdAt ? order.createdAt.toISOString() : null,
  };
}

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

/** GET /admin/payments - read-only transaction list. */
export async function listPayments(query: {
  search?: string;
  status?: OrderStatus;
  page: number;
  limit: number;
}) {
  const { search, status, page, limit } = query;

  // Only orders with an actual Stripe transaction are payments.
  const clauses: Record<string, unknown>[] = [
    {
      $or: [
        { stripeCheckoutSessionId: { $ne: null } },
        { stripePaymentIntentId: { $ne: null } },
      ],
    },
  ];
  if (status) clauses.push({ status });
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    clauses.push({
      $or: [
        { stripeCheckoutSessionId: pattern },
        { stripePaymentIntentId: pattern },
      ],
    });
  }

  const filter = { $and: clauses };

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .select(PAYMENT_FIELDS)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<PaymentOrderRecord[]>(),
    Order.countDocuments(filter),
  ]);

  const buyers = await buyerMap(orders.map((order) => order.userId));

  return {
    payments: orders.map((order) =>
      serializePayment(order, buyers.get(order.userId.toString()))
    ),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/** GET /admin/payments/:orderId - full transaction and order details. */
export async function getPayment(orderId: string): Promise<AdminPaymentDetailsDto> {
  if (!Types.ObjectId.isValid(orderId)) {
    throw new AppError(400, 'Invalid order id');
  }

  const order = await Order.findById(orderId)
    .select(PAYMENT_FIELDS)
    .lean<PaymentOrderRecord | null>();

  if (!order || !hasTransaction(order)) {
    throw new AppError(404, 'Payment not found');
  }

  const buyer = await User.findById(order.userId)
    .select('name email')
    .lean<{ name: string; email: string } | null>();

  return {
    ...serializePayment(order, buyer),
    items: order.items.map((item) => ({
      productId: item.productId.toString(),
      name: item.name,
      price: item.price,
      quantity: item.quantity,
      lineTotal: item.price * item.quantity,
    })),
    subtotal: order.subtotal,
    discount: order.discount,
    total: order.total,
  };
}
