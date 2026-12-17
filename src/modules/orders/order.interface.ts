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
