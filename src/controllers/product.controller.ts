import type { RequestHandler } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';

import { Product } from '../models/product.model.js';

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

const createProductSchema = z
  .object({ ...productFields, status: productFields.status.default('draft') })
  .refine(
    (data) => data.discountPrice === undefined || data.discountPrice < data.price,
    { message: 'Discount price must be lower than the price', path: ['discountPrice'] }
  );

const updateProductSchema = z.object(productFields).partial();

const listQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  status: z.enum(['draft', 'published']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(8),
});

function validationError(res: Parameters<RequestHandler>[1], error: z.ZodError) {
  res.status(400).json({
    success: false,
    message: 'Invalid product data',
    errors: error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    })),
  });
}

/** Reads the seller id placed on the request by verifyToken. */
function sellerIdOf(req: Parameters<RequestHandler>[0]) {
  const userId = req.auth?.userId;
  return userId && Types.ObjectId.isValid(userId) ? new Types.ObjectId(userId) : null;
}

/** Validates the :id param, responding with 400 when it is not an ObjectId. */
function productIdOf(req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1]) {
  const raw = req.params.id;
  const id = Array.isArray(raw) ? raw[0] : raw;
  if (!id || !Types.ObjectId.isValid(id)) {
    res.status(400).json({ success: false, message: 'Invalid product id' });
    return null;
  }
  return new Types.ObjectId(id);
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** POST /api/v1/products - creates a product for the authenticated seller. */
export const createProduct: RequestHandler = async (req, res) => {
  const parsed = createProductSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, parsed.error);
    return;
  }

  const sellerId = sellerIdOf(req);
  if (!sellerId) {
    res.status(401).json({ success: false, message: 'Invalid token subject' });
    return;
  }

  try {
    const product = await Product.create({
      ...parsed.data,
      // The seller identity comes from the verified JWT only.
      sellerId,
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

/** GET /api/v1/products - lists the authenticated seller's products. */
export const listProducts: RequestHandler = async (req, res) => {
  const sellerId = sellerIdOf(req);
  if (!sellerId) {
    res.status(401).json({ success: false, message: 'Invalid token subject' });
    return;
  }

  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid query parameters' });
    return;
  }
  const { search, category, status, page, limit } = parsed.data;

  const filter: Record<string, unknown> = { sellerId };
  if (category) filter.category = category;
  if (status) filter.status = status;
  if (search) {
    const pattern = { $regex: escapeRegex(search), $options: 'i' };
    filter.$or = [{ name: pattern }, { description: pattern }];
  }

  try {
    const [products, total] = await Promise.all([
      Product.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Product.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: products,
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error('Failed to list products:', error);
    res.status(500).json({ success: false, message: 'Failed to load products' });
  }
};

/** GET /api/v1/products/:id - one product, only if the seller owns it. */
export const getProduct: RequestHandler = async (req, res) => {
  const sellerId = sellerIdOf(req);
  if (!sellerId) {
    res.status(401).json({ success: false, message: 'Invalid token subject' });
    return;
  }
  const productId = productIdOf(req, res);
  if (!productId) return;

  try {
    const product = await Product.findOne({ _id: productId, sellerId });
    if (!product) {
      res.status(404).json({ success: false, message: 'Product not found' });
      return;
    }

    res.status(200).json({ success: true, data: product });
  } catch (error) {
    console.error('Failed to load product:', error);
    res.status(500).json({ success: false, message: 'Failed to load product' });
  }
};

/** PATCH /api/v1/products/:id - updates a product owned by the seller. */
export const updateProduct: RequestHandler = async (req, res) => {
  const sellerId = sellerIdOf(req);
  if (!sellerId) {
    res.status(401).json({ success: false, message: 'Invalid token subject' });
    return;
  }
  const productId = productIdOf(req, res);
  if (!productId) return;

  const parsed = updateProductSchema.safeParse(req.body);
  if (!parsed.success) {
    validationError(res, parsed.error);
    return;
  }
  if (Object.keys(parsed.data).length === 0) {
    res.status(400).json({ success: false, message: 'No fields to update' });
    return;
  }

  // Ownership is part of the query - another seller's product is invisible.
  const product = await Product.findOne({ _id: productId, sellerId });
  if (!product) {
    res.status(404).json({ success: false, message: 'Product not found' });
    return;
  }

  const nextPrice = parsed.data.price ?? product.price;
  if (parsed.data.discountPrice !== undefined && parsed.data.discountPrice >= nextPrice) {
    res.status(400).json({
      success: false,
      message: 'Invalid product data',
      errors: [
        { field: 'discountPrice', message: 'Discount price must be lower than the price' },
      ],
    });
    return;
  }

  try {
    product.set(parsed.data);
    await product.save();

    res.status(200).json({
      success: true,
      message: 'Product updated successfully',
      data: product,
    });
  } catch (error) {
    console.error('Failed to update product:', error);
    res.status(500).json({ success: false, message: 'Failed to update product' });
  }
};

/** DELETE /api/v1/products/:id - deletes a product owned by the seller. */
export const deleteProduct: RequestHandler = async (req, res) => {
  const sellerId = sellerIdOf(req);
  if (!sellerId) {
    res.status(401).json({ success: false, message: 'Invalid token subject' });
    return;
  }
  const productId = productIdOf(req, res);
  if (!productId) return;

  const product = await Product.findOneAndDelete({ _id: productId, sellerId });
  if (!product) {
    res.status(404).json({ success: false, message: 'Product not found' });
    return;
  }

  res.status(200).json({
    success: true,
    message: 'Product deleted successfully',
    data: { id: product._id },
  });
};
