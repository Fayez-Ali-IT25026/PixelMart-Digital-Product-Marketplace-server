import type { Types } from 'mongoose';

export const ORDER_STATUSES = ['pending', 'paid', 'cancelled', 'refunded'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface IOrderItem {
  productId: Types.ObjectId;
  sellerId: Types.ObjectId;
  name: string;
  price: number;
  quantity: number;
}

/**
 * Purchase record. Orders are created by checkout/payment integration - a
 * review only qualifies when the order is `paid`, never while pending.
 */
/** Item shape returned to buyers (order snapshot + current product image). */
export type BuyerOrderItemDto = {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  lineTotal: number;
  image: string | null;
};

/** A buyer's own order - no other user's data is ever included. */
export type BuyerOrderDto = {
  id: string;
  status: OrderStatus;
  currency: string;
  subtotal: number;
  discount: number;
  total: number;
  items: BuyerOrderItemDto[];
  itemCount: number;
  stripePaymentIntentId: string | null;
  stripeCheckoutSessionId: string | null;
  paidAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

/** Order row/details returned by the admin API. */
export type AdminOrderItemDto = {
  productId: string;
  name: string;
  image: string | null;
  price: number;
  quantity: number;
  lineTotal: number;
};

export type AdminOrderDto = {
  id: string;
  userId: string;
  buyerName: string;
  buyerEmail: string;
  items: AdminOrderItemDto[];
  itemCount: number;
  subtotal: number;
  discount: number;
  total: number;
  currency: string;
  /** Stored order status - the payment state is derived from paidAt/status. */
  status: OrderStatus;
  stripeCheckoutSessionId: string | null;
  stripePaymentIntentId: string | null;
  paidAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export interface IOrder {
  userId: Types.ObjectId;
  items: IOrderItem[];
  subtotal: number;
  discount: number;
  total: number;
  status: OrderStatus;
  /** ISO 4217 code. PIXELMART displays prices in Bangladeshi Taka (Tk). */
  currency: string;
  /** Stripe Checkout session that produced this order (unique when set). */
  stripeCheckoutSessionId?: string;
  stripePaymentIntentId?: string;
  paidAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
