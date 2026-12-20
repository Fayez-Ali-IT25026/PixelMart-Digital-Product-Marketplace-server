import { z } from 'zod';

import { PRODUCT_FILE_TYPES, PRODUCT_STATUSES } from './product.interface.js';

// Status is deliberately absent: a seller can never set it. The service
// decides it (pending on create/resubmit, approved/rejected/archived by admins).
const productFields = {
  name: z.string().trim().min(3, 'Name must be at least 3 characters').max(120),
  // Optional for backward compatibility with products created before it existed.
  shortDescription: z
    .string()
    .trim()
    .min(10, 'Short description must be at least 10 characters')
    .max(300, 'Short description must be 300 characters or less')
    .optional(),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(5000),
  category: z.string().trim().min(1, 'Category is required').max(60),
  price: z.number().positive('Price must be greater than 0'),
  discountPrice: z.number().positive('Discount price must be greater than 0').optional(),
  stock: z.number().int('Stock must be a whole number').min(0),
  images: z.array(z.url('Each image must be a valid URL')).min(1, 'Add at least one image').max(6),
  brand: z.string().trim().max(60).optional(),
  sku: z.string().trim().max(60).optional(),
  fileType: z.enum(PRODUCT_FILE_TYPES).optional(),
  fileSizeBytes: z.number().int().min(0).optional(),
  fileUrl: z
    .url('File URL must be a valid URL')
    .max(500)
    .refine(
      (value) => /^https?:\/\//i.test(value),
      'File URL must start with http:// or https://'
    )
    .optional(),
  tags: z.array(z.string().trim().min(1).max(24)).max(8).optional(),
};

export const createProductSchema = z
  .object(productFields)
  .refine(
    (data) => data.discountPrice === undefined || data.discountPrice < data.price,
    { message: 'Discount price must be lower than the price', path: ['discountPrice'] }
  );

export const updateProductSchema = z.object(productFields).partial();

export const listQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  status: z.enum(PRODUCT_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(8),
});

export const publicListQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    category: z.string().trim().max(60).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    rating: z.coerce.number().min(0).max(5).optional(),
    fileType: z.enum(PRODUCT_FILE_TYPES).optional(),
    sellerId: z
      .string()
      .trim()
      .regex(/^[a-f\d]{24}$/i, 'Invalid seller id')
      .optional(),
    sort: z
      .enum(['newest', 'price-asc', 'price-desc', 'popular'])
      .default('newest'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
  })
  .refine(
    (data) =>
      data.minPrice === undefined ||
      data.maxPrice === undefined ||
      data.minPrice <= data.maxPrice,
    { message: 'Maximum price must be greater than the minimum price', path: ['maxPrice'] }
  );

export const rejectProductSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'Rejection reason is required')
    .max(500, 'Rejection reason is too long'),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ListQueryInput = z.infer<typeof listQuerySchema>;
export type PublicListQueryInput = z.infer<typeof publicListQuerySchema>;
