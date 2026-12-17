import { z } from 'zod';

export const checkoutQuoteQuerySchema = z.object({
  productId: z
    .string()
    .trim()
    .regex(/^[a-f\d]{24}$/i, 'Invalid product id')
    .optional(),
  quantity: z.coerce.number().int().min(1).max(99).default(1),
});

export type CheckoutQuoteQuery = z.infer<typeof checkoutQuoteQuerySchema>;
