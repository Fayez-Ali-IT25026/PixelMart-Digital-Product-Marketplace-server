import { z } from 'zod';

const productFields = {
  name: z.string().trim().min(3, 'Name must be at least 3 characters').max(120),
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
  status: z.enum(['draft', 'published']),
};

export const createProductSchema = z
  .object({ ...productFields, status: productFields.status.default('draft') })
  .refine(
    (data) => data.discountPrice === undefined || data.discountPrice < data.price,
    { message: 'Discount price must be lower than the price', path: ['discountPrice'] }
  );

export const updateProductSchema = z.object(productFields).partial();

export const listQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  status: z.enum(['draft', 'published']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(8),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ListQueryInput = z.infer<typeof listQuerySchema>;

/** Flattens a Zod error into the `{ field, message }` shape the API returns. */
export function validationErrors(error: z.ZodError) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  }));
}
