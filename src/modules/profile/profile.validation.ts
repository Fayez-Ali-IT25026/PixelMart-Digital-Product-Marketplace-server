import { z } from 'zod';

/**
 * Only these fields can ever be updated. `.strict()` rejects role, status,
 * email, id or any other field instead of silently ignoring it.
 */
export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(80, 'Name is too long')
      .optional(),
    image: z
      .union([z.url('Image must be a valid URL'), z.literal('')])
      .optional(),
    phone: z.string().trim().max(20, 'Phone is too long').optional(),
    bio: z.string().trim().max(500, 'Bio must be 500 characters or less').optional(),
    contactInfo: z
      .string()
      .trim()
      .max(200, 'Contact information is too long')
      .optional(),
    location: z.string().trim().max(100, 'Location is too long').optional(),
    gender: z.string().trim().max(30, 'Gender is too long').optional(),
    dateOfBirth: z
      .union([z.coerce.date(), z.literal('')])
      .optional()
      .refine((value) => !(value instanceof Date) || value <= new Date(), {
        message: 'Date of birth must be in the past',
      }),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Nothing to update',
  });

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
