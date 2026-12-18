import { Types } from 'mongoose';
import type Stripe from 'stripe';

import env from '../../config/env.js';
import stripe from '../../config/stripe.js';
import { AppError } from '../../utils/app-error.js';
import { normalizeProductStatus } from '../products/product.interface.js';
import { Product } from '../products/product.model.js';
import type { BuyerOrderDto } from './order.interface.js';
import { Order } from './order.model.js';

export type PrepareOrderItemInput = {
  productId: string;
  quantity: number;
};

export type PrepareOrderInput = {
  items: PrepareOrderItemInput[];
};

/** Only the fields needed to price an order are ever read from the product. */
type OrderableProduct = {
  _id: Types.ObjectId;
  name: string;
  price: number;
  discountPrice?: number;
  stock: number;
  sellerId: Types.ObjectId;
  status?: string;
};

const MAX_ITEMS = 50;
const MAX_QUANTITY = 99;

/**
 * Validates the requested products and saves a pending order.
 * `buyerId` must come from the verified token (req.auth.userId) - never from
 * the request body. Product ids and quantities are the only client input, and
 * every price, seller and name is re-read from MongoDB.
 */
export async function prepareOrder(buyerId: Types.ObjectId, input: PrepareOrderInput) {
  if (!buyerId || !Types.ObjectId.isValid(buyerId)) {
    throw new AppError(401, 'Invalid token subject');
  }

  const items = input?.items;
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError(400, 'Add at least one product to the order');
  }
  if (items.length > MAX_ITEMS) {
    throw new AppError(400, `An order can contain at most ${MAX_ITEMS} products`);
  }

  const seen = new Set<string>();
  for (const item of items) {
    if (
      !item ||
      typeof item.productId !== 'string' ||
      !Types.ObjectId.isValid(item.productId)
    ) {
      throw new AppError(400, 'Invalid product id');
    }
    if (
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > MAX_QUANTITY
    ) {
      throw new AppError(400, 'Quantity must be a whole number between 1 and 99');
    }

    const key = item.productId.toLowerCase();
    if (seen.has(key)) {
      throw new AppError(400, 'Each product can appear only once');
    }
    seen.add(key);
  }

  const products = await Product.find({
    _id: { $in: items.map((item) => new Types.ObjectId(item.productId)) },
  })
    .select('name price discountPrice stock sellerId status')
    .lean<OrderableProduct[]>();

  const productMap = new Map(
    products.map((product) => [product._id.toString(), product])
  );

  let subtotal = 0;
  let discount = 0;
  let total = 0;

  const orderItems = items.map((item) => {
    const product = productMap.get(item.productId.toLowerCase());
    if (!product) throw new AppError(404, 'Product not found');

    if (normalizeProductStatus(product.status) !== 'approved') {
      throw new AppError(409, `"${product.name}" is not available for purchase`);
    }
    if (product.sellerId.equals(buyerId)) {
      throw new AppError(403, 'You cannot purchase your own product');
    }
    if (product.stock < item.quantity) {
      throw new AppError(409, `Only ${product.stock} of "${product.name}" available`);
    }

    // The price actually charged for one unit.
    const chargedPrice = product.discountPrice ?? product.price;

    subtotal += product.price * item.quantity;
    discount += (product.price - chargedPrice) * item.quantity;
    total += chargedPrice * item.quantity;

    return {
      productId: product._id,
      // Snapshot the seller/name too, so order history survives later edits.
      sellerId: product.sellerId,
      name: product.name,
      price: chargedPrice,
      quantity: item.quantity,
    };
  });

  return Order.create({
    userId: buyerId,
    items: orderItems,
    subtotal,
    discount,
    total,
    // PIXELMART prices are in Bangladeshi Taka.
    currency: 'BDT',
    // Payment is confirmed later - never mark an order paid here.
    status: 'pending',
  });
}

export type CheckoutSessionResult = {
  orderId: string;
  checkoutUrl: string;
};

/**
 * Prepares the order, then creates a Stripe Checkout Session from the saved
 * order (never from client prices). The session id is stored on the order so
 * the future webhook can find it. The order stays `pending` - payment is only
 * confirmed by Stripe, never here.
 */
export async function createCheckoutSession(
  buyerId: Types.ObjectId,
  input: PrepareOrderInput
): Promise<CheckoutSessionResult> {
  const order = await prepareOrder(buyerId, input);

  try {
    const currency = order.currency.toLowerCase();

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      currency,
      line_items: order.items.map((item) => ({
        quantity: item.quantity,
        price_data: {
          currency,
          // Stripe amounts are in the smallest currency unit (paisa/cents).
          unit_amount: Math.round(item.price * 100),
          product_data: { name: item.name },
        },
      })),
      metadata: {
        orderId: order._id.toString(),
        userId: buyerId.toString(),
      },
      success_url: `${env.AUTH_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${env.AUTH_URL}/payment/cancelled`,
    });

    if (!session.url) {
      throw new AppError(502, 'Stripe did not return a checkout URL');
    }

    order.stripeCheckoutSessionId = session.id;
    await order.save();

    return { orderId: order._id.toString(), checkoutUrl: session.url };
  } catch (error) {
    if (error instanceof AppError) throw error;

    // Stripe cannot charge amounts below ~50 US cents (after conversion).
    if ((error as { code?: string }).code === 'amount_too_small') {
      throw new AppError(
        400,
        'This order total is too small to pay with Stripe. Add more items to your order.'
      );
    }

    console.error('Failed to create Stripe Checkout Session:', error);
    throw new AppError(502, 'Could not start checkout. Please try again.');
  }
}

type OrderRecord = {
  _id: Types.ObjectId;
  status: string;
  currency: string;
  subtotal: number;
  discount: number;
  total: number;
  items: Array<{
    productId: Types.ObjectId;
    name: string;
    price: number;
    quantity: number;
  }>;
  stripePaymentIntentId?: string;
  stripeCheckoutSessionId?: string;
  paidAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
};

/** First image of each purchased product, when it still exists. */
async function productImageMap(productIds: Types.ObjectId[]) {
  const unique = [...new Set(productIds.map((id) => id.toString()))].map(
    (id) => new Types.ObjectId(id)
  );
  if (unique.length === 0) return new Map<string, string | null>();

  const products = await Product.find({ _id: { $in: unique } })
    .select('images')
    .lean<Array<{ _id: Types.ObjectId; images?: string[] }>>();

  return new Map(products.map((product) => [product._id.toString(), product.images?.[0] ?? null]));
}

function toBuyerOrder(
  order: OrderRecord,
  images: Map<string, string | null>
): BuyerOrderDto {
  const items = order.items.map((item) => ({
    productId: item.productId.toString(),
    // Snapshot name/price: they survive product edits and deletion.
    name: item.name,
    price: item.price,
    quantity: item.quantity,
    lineTotal: item.price * item.quantity,
    image: images.get(item.productId.toString()) ?? null,
  }));

  return {
    id: order._id.toString(),
    status: order.status as BuyerOrderDto['status'],
    currency: order.currency ?? 'BDT',
    subtotal: order.subtotal,
    discount: order.discount,
    total: order.total,
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    stripePaymentIntentId: order.stripePaymentIntentId ?? null,
    stripeCheckoutSessionId: order.stripeCheckoutSessionId ?? null,
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
    createdAt: order.createdAt ? order.createdAt.toISOString() : null,
    updatedAt: order.updatedAt ? order.updatedAt.toISOString() : null,
  };
}

/** GET /orders - the authenticated buyer's own orders, newest first. */
export async function listMyOrders(buyerId: Types.ObjectId, page: number, limit: number) {
  const filter = { userId: buyerId };

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<OrderRecord[]>(),
    Order.countDocuments(filter),
  ]);

  const images = await productImageMap(
    orders.flatMap((order) => order.items.map((item) => item.productId))
  );

  return {
    orders: orders.map((order) => toBuyerOrder(order, images)),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/** GET /orders/:orderId - 404 unless the order belongs to this buyer. */
export async function getMyOrder(buyerId: Types.ObjectId, orderId: string) {
  if (!Types.ObjectId.isValid(orderId)) {
    throw new AppError(400, 'Invalid order id');
  }

  const order = await Order.findOne({
    _id: new Types.ObjectId(orderId),
    // Ownership is part of the query - another buyer's order is invisible.
    userId: buyerId,
  }).lean<OrderRecord | null>();

  if (!order) throw new AppError(404, 'Order not found');

  const images = await productImageMap(
    order.items.map((item) => item.productId)
  );
  return toBuyerOrder(order, images);
}

/**
 * Payment status for one of the buyer's own orders.
 * Read-only: only the verified Stripe webhook can mark an order paid.
 */
export async function getCheckoutStatus(buyerId: Types.ObjectId, sessionId: string) {
  const order = await Order.findOne({
    stripeCheckoutSessionId: sessionId,
    // Ownership is part of the query - another buyer's order is invisible.
    userId: buyerId,
  })
    .select('status paidAt')
    .lean<{ _id: Types.ObjectId; status: string; paidAt?: Date } | null>();

  if (!order) throw new AppError(404, 'Order not found');

  return {
    orderId: order._id.toString(),
    status: order.status,
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
  };
}

export type WebhookResult = 'paid' | 'already-processed' | 'ignored';

/**
 * Handles a completed Checkout Session after its signature was verified.
 * The order is only marked paid when the session id, payment status,
 * currency and paid amount all match what was stored on the order.
 */
export async function handleCheckoutSessionCompleted(
  session: Stripe.Checkout.Session
): Promise<WebhookResult> {
  const orderId = session.metadata?.orderId;

  if (!orderId || !Types.ObjectId.isValid(orderId)) {
    console.warn('Stripe webhook: missing or invalid orderId metadata', session.id);
    return 'ignored';
  }

  const order = await Order.findById(orderId);
  if (!order) {
    console.warn('Stripe webhook: order not found', orderId);
    return 'ignored';
  }

  if (!order.stripeCheckoutSessionId || order.stripeCheckoutSessionId !== session.id) {
    console.warn('Stripe webhook: session does not match the order', orderId, session.id);
    return 'ignored';
  }

  if (session.payment_status !== 'paid') {
    console.warn('Stripe webhook: payment is not paid', orderId, session.payment_status);
    return 'ignored';
  }

  if ((session.currency ?? '').toUpperCase() !== order.currency.toUpperCase()) {
    console.warn('Stripe webhook: currency mismatch', orderId, session.currency, order.currency);
    return 'ignored';
  }

  if (session.amount_total !== Math.round(order.total * 100)) {
    console.warn('Stripe webhook: amount mismatch', orderId, session.amount_total, order.total);
    return 'ignored';
  }

  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : (session.payment_intent?.id ?? undefined);

  // Conditional update: a duplicate webhook (or an order already paid,
  // refunded or cancelled) can never be paid twice.
  const result = await Order.updateOne(
    { _id: order._id, status: 'pending' },
    {
      $set: {
        status: 'paid',
        paidAt: new Date(),
        ...(paymentIntentId ? { stripePaymentIntentId: paymentIntentId } : {}),
      },
    }
  );

  return result.modifiedCount > 0 ? 'paid' : 'already-processed';
}
