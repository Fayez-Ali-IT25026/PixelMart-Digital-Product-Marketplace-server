import { z } from 'zod';

export const adminReviewsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(['visible', 'removed']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const removeReviewSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'A moderation reason is required')
    .max(500, 'Moderation reason is too long'),
});
