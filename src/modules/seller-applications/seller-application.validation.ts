import { z } from 'zod';

import { APPLICATION_STATUSES } from './seller-application.interface.js';

export const submitApplicationSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, 'Business name must be at least 2 characters')
    .max(100),
  businessDescription: z
    .string()
    .trim()
    .min(20, 'Tell us a bit more (at least 20 characters)')
    .max(2000),
  phone: z.string().trim().min(6, 'Enter a valid phone number').max(20),
  address: z.string().trim().min(5, 'Enter your business address').max(300),
  website: z
    .union([z.url('Website must be a valid URL'), z.literal('')])
    .optional(),
});

export type SubmitApplicationInput = z.infer<typeof submitApplicationSchema>;

export const listApplicationsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(APPLICATION_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export type ListApplicationsQuery = z.infer<typeof listApplicationsQuerySchema>;

export const rejectApplicationSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'Rejection reason is required')
    .max(500, 'Rejection reason is too long'),
});
