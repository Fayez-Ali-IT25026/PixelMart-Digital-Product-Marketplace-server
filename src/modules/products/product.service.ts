import type { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { Product } from './product.model.js';
import type {
  CreateProductInput,
  ListQueryInput,
  UpdateProductInput,
} from './product.validation.js';

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function createProduct(sellerId: Types.ObjectId, input: CreateProductInput) {
  return Product.create({
    ...input,
    // The seller identity comes from the verified JWT only.
    sellerId,
  });
}

export async function listProducts(sellerId: Types.ObjectId, query: ListQueryInput) {
  const { search, category, status, page, limit } = query;

  const filter: Record<string, unknown> = { sellerId };
  if (category) filter.category = category;
  if (status) filter.status = status;
  if (search) {
    const pattern = { $regex: escapeRegex(search), $options: 'i' };
    filter.$or = [{ name: pattern }, { description: pattern }];
  }

  const [products, total] = await Promise.all([
    Product.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Product.countDocuments(filter),
  ]);

  return {
    products,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

export async function getProduct(sellerId: Types.ObjectId, productId: Types.ObjectId) {
  const product = await Product.findOne({ _id: productId, sellerId });
  if (!product) throw new AppError(404, 'Product not found');
  return product;
}

export async function updateProduct(
  sellerId: Types.ObjectId,
  productId: Types.ObjectId,
  input: UpdateProductInput
) {
  // Ownership is part of the query - another seller's product is invisible.
  const product = await Product.findOne({ _id: productId, sellerId });
  if (!product) throw new AppError(404, 'Product not found');

  const nextPrice = input.price ?? product.price;
  if (input.discountPrice !== undefined && input.discountPrice >= nextPrice) {
    throw new AppError(400, 'Invalid product data', [
      { field: 'discountPrice', message: 'Discount price must be lower than the price' },
    ]);
  }

  product.set(input);
  await product.save();
  return product;
}

export async function deleteProduct(sellerId: Types.ObjectId, productId: Types.ObjectId) {
  const product = await Product.findOneAndDelete({ _id: productId, sellerId });
  if (!product) throw new AppError(404, 'Product not found');
  return product;
}
