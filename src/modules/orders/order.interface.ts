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
  paidAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
