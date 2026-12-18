import { z } from 'zod';

import { ORDER_STATUSES } from '../orders/order.interface.js';

export const adminPaymentsQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(ORDER_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export type AdminPaymentsQuery = z.infer<typeof adminPaymentsQuerySchema>;
