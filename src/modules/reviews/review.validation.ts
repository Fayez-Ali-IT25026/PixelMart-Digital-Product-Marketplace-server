import { z } from 'zod';

const rating = z
  .number()
  .int('Rating must be a whole number')
  .min(1, 'Rating must be 1-5')
  .max(5, 'Rating must be 1-5');

const text = z
  .string()
  .trim()
  .min(3, 'Review text is too short')
  .max(1000, 'Review text is too long');

export const createReviewSchema = z.object({
  productId: z
    .string()
    .trim()
    .regex(/^[a-f\d]{24}$/i, 'Invalid product id'),
  rating,
  text,
});

export const updateReviewSchema = z
  .object({ rating: rating.optional(), text: text.optional() })
  .refine((data) => data.rating !== undefined || data.text !== undefined, {
    message: 'Nothing to update',
  });

export const listReviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type UpdateReviewInput = z.infer<typeof updateReviewSchema>;
