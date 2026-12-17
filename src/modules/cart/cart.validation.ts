import { z } from 'zod';

const productId = z
  .string()
  .trim()
  .regex(/^[a-f\d]{24}$/i, 'Invalid product id');

export const addCartItemSchema = z.object({
  productId,
  quantity: z.number().int().min(1).max(99).default(1),
});

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(1).max(99),
});

export const buyNowSchema = z.object({
  productId,
  quantity: z.number().int().min(1).max(99).default(1),
});

export type AddCartItemInput = z.infer<typeof addCartItemSchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;
export type BuyNowInput = z.infer<typeof buyNowSchema>;
