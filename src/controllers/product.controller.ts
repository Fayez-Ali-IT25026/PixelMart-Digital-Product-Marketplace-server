import type { RequestHandler } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';

import { Product } from '../models/product.model.js';

const createProductSchema = z
  .object({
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
    status: z.enum(['draft', 'published']).default('draft'),
  })
  .refine(
    (data) => data.discountPrice === undefined || data.discountPrice < data.price,
    { message: 'Discount price must be lower than the price', path: ['discountPrice'] }
  );

/** POST /api/v1/products - creates a product for the authenticated seller. */
export const createProduct: RequestHandler = async (req, res) => {
  const parsed = createProductSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: 'Invalid product data',
      errors: parsed.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  const userId = req.auth?.userId;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    res.status(401).json({ success: false, message: 'Invalid token subject' });
    return;
  }

  try {
    const product = await Product.create({
      ...parsed.data,
      // The seller identity comes from the verified JWT only.
      sellerId: new Types.ObjectId(userId),
    });

    res.status(201).json({
      success: true,
      message: 'Product created successfully',
      data: product,
    });
  } catch (error) {
    console.error('Failed to create product:', error);
    res.status(500).json({ success: false, message: 'Failed to create product' });
  }
};
