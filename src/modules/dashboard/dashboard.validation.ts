import { z } from 'zod';

export const sellerSalesQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  })
  .refine((data) => !data.from || !data.to || data.from <= data.to, {
    message: 'End date must be after the start date',
    path: ['to'],
  });
