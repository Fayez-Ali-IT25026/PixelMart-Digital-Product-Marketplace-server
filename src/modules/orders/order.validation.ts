import { z } from 'zod';

/**
 * Only product ids and quantities come from the client. Prices, totals,
 * currency, seller ids and the buyer id are always resolved on the server.
 */
export const checkoutSessionSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z
          .string()
          .trim()
          .regex(/^[a-f\d]{24}$/i, 'Invalid product id'),
        quantity: z.number().int().min(1).max(99),
      })
    )
    .min(1, 'Add at least one product')
    .max(50, 'Too many products in one order'),
});

export type CheckoutSessionInput = z.infer<typeof checkoutSessionSchema>;

export const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

/** Only the Stripe session id comes from the query string. */
export const checkoutStatusQuerySchema = z.object({
  session_id: z
    .string()
    .trim()
    .min(1, 'session_id is required')
    .max(255)
    .regex(/^cs_[A-Za-z0-9_]+$/, 'Invalid session id'),
});
