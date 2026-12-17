import type { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { escapeRegex } from '../../utils/query.js';
import { normalizeProductStatus, statusClause } from './product.interface.js';
import { Product } from './product.model.js';
import { toSellerProduct } from './product.serializer.js';
import type {
  CreateProductInput,
  ListQueryInput,
  UpdateProductInput,
} from './product.validation.js';

export async function createProduct(sellerId: Types.ObjectId, input: CreateProductInput) {
  const product = await Product.create({
    ...input,
    // The seller identity comes from the verified JWT only.
    sellerId,
    // New listings always wait for admin review.
    status: 'pending',
  });

  return toSellerProduct(product);
}

export async function listProducts(sellerId: Types.ObjectId, query: ListQueryInput) {
  const { search, category, status, page, limit } = query;

  const clauses: Record<string, unknown>[] = [{ sellerId }];
  if (category) clauses.push({ category });
  if (status) clauses.push(statusClause(status));
  if (search) {
    const pattern = { $regex: escapeRegex(search), $options: 'i' };
    clauses.push({ $or: [{ name: pattern }, { description: pattern }] });
  }

  const filter = clauses.length === 1 ? clauses[0] : { $and: clauses };

  const [products, total] = await Promise.all([
    Product.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Product.countDocuments(filter),
  ]);

  return {
    products: products.map(toSellerProduct),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

export async function getProduct(sellerId: Types.ObjectId, productId: Types.ObjectId) {
  const product = await Product.findOne({ _id: productId, sellerId });
  if (!product) throw new AppError(404, 'Product not found');
  return toSellerProduct(product);
}

export async function updateProduct(
  sellerId: Types.ObjectId,
  productId: Types.ObjectId,
  input: UpdateProductInput
) {
  // Ownership is part of the query - another seller's product is invisible.
  const product = await Product.findOne({ _id: productId, sellerId });
  if (!product) throw new AppError(404, 'Product not found');

  if (normalizeProductStatus(product.status) === 'archived') {
    throw new AppError(409, 'Archived products cannot be edited');
  }

  const nextPrice = input.price ?? product.price;
  if (input.discountPrice !== undefined && input.discountPrice >= nextPrice) {
    throw new AppError(400, 'Invalid product data', [
      { field: 'discountPrice', message: 'Discount price must be lower than the price' },
    ]);
  }

  product.set(input);
  // Any edit sends the listing back to review - a seller can never keep or
  // set an approved status themselves.
  product.status = 'pending';
  product.reviewedAt = undefined;
  product.reviewedBy = undefined;
  await product.save();

  return toSellerProduct(product);
}

export async function deleteProduct(sellerId: Types.ObjectId, productId: Types.ObjectId) {
  const product = await Product.findOne({ _id: productId, sellerId });
  if (!product) throw new AppError(404, 'Product not found');

  if (normalizeProductStatus(product.status) === 'archived') {
    throw new AppError(409, 'Archived products can only be deleted by an admin');
  }

  await product.deleteOne();
  return { id: product._id.toString() };
}
