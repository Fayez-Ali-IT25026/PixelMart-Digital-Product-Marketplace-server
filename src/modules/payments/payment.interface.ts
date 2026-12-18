import type { OrderStatus } from '../orders/order.interface.js';

/** One Stripe transaction, derived from its order record. */
export type AdminPaymentDto = {
  /** Payment intent id when available, otherwise the checkout session id. */
  transactionId: string;
  paymentIntentId: string | null;
  checkoutSessionId: string | null;
  orderId: string;
  buyerName: string;
  buyerEmail: string;
  gateway: string;
  amount: number;
  currency: string;
  status: OrderStatus;
  /** Gateway validation time (set by the verified webhook). */
  validatedAt: string | null;
  createdAt: string | null;
};

export type AdminPaymentDetailsDto = AdminPaymentDto & {
  items: Array<{
    productId: string;
    name: string;
    price: number;
    quantity: number;
    lineTotal: number;
  }>;
  subtotal: number;
  discount: number;
  total: number;
};
