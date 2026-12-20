import { randomUUID } from 'node:crypto';

import type { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { escapeRegex } from '../../utils/query.js';
import { Order } from '../orders/order.model.js';
import { deleteFile, uploadFile } from '../storage/r2.service.js';
import {
  MAX_PRODUCT_FILE_BYTES,
  PRODUCT_FILE_EXTENSIONS,
  normalizeProductStatus,
  statusClause,
} from './product.interface.js';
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

/** Units sold per product, counted only from paid orders. */
async function salesByProduct(productIds: Types.ObjectId[]) {
  if (productIds.length === 0) return new Map<string, number>();

  const rows = await Order.aggregate<{ _id: Types.ObjectId; sold: number }>([
    { $match: { status: 'paid', 'items.productId': { $in: productIds } } },
    { $unwind: '$items' },
    { $match: { 'items.productId': { $in: productIds } } },
    { $group: { _id: '$items.productId', sold: { $sum: '$items.quantity' } } },
  ]);

  return new Map(rows.map((row) => [row._id.toString(), row.sold]));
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

  const sales = await salesByProduct(products.map((product) => product._id));

  return {
    products: products.map((product) => ({
      ...toSellerProduct(product),
      sales: sales.get(product._id.toString()) ?? 0,
    })),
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

/**
 * Stores a seller's digital file privately and records only its R2 key and
 * metadata. The old object is removed only after the new one is referenced.
 */
export async function attachProductFile(
  sellerId: Types.ObjectId,
  productId: Types.ObjectId,
  file: Express.Multer.File
) {
  const product = await Product.findOne({ _id: productId, sellerId });
  if (!product) throw new AppError(404, 'Product not found');

  if (!file?.buffer?.length) throw new AppError(400, 'No file provided');
  if (file.size > MAX_PRODUCT_FILE_BYTES) {
    throw new AppError(400, 'File is too large (max 50 MB)');
  }

  const extension = (file.originalname.split('.').pop() ?? '').toLowerCase();
  const fileType = PRODUCT_FILE_EXTENSIONS[extension];
  if (!fileType) {
    throw new AppError(400, 'Unsupported file type');
  }

  if (!matchesDeclaredType(extension, file.buffer)) {
    throw new AppError(400, 'File content does not match its type');
  }

  const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
  const key = `products/${product._id.toString()}/${randomUUID()}-${safeName}`;

  await uploadFile(key, file.buffer, file.mimetype || 'application/octet-stream');

  const previousKey = product.fileKey;
  try {
    product.fileKey = key;
    product.fileName = file.originalname.slice(0, 200);
    product.fileMimeType = file.mimetype;
    product.fileSizeBytes = file.size;
    product.fileType = fileType;

    // A new file is new content: an approved/rejected listing must be
    // reviewed again instead of keeping its old approval.
    if (['approved', 'rejected'].includes(normalizeProductStatus(product.status))) {
      product.status = 'pending';
      product.reviewedAt = undefined;
      product.reviewedBy = undefined;
    }

    await product.save();
  } catch (error) {
    // The DB write failed, so nothing references the new object - remove it.
    await deleteFile(key);
    throw error;
  }

  // The new file is safely stored and referenced - now drop the old one.
  if (previousKey && previousKey !== key) {
    await deleteFile(previousKey);
  }

  return toSellerProduct(product);
}

/** Cheap magic-byte check so a renamed executable can't pass as a PDF. */
function matchesDeclaredType(extension: string, buffer: Buffer) {
  const startsWith = (bytes: number[]) =>
    bytes.every((byte, index) => buffer[index] === byte);

  switch (extension) {
    case 'pdf':
      return buffer.subarray(0, 4).toString('latin1') === '%PDF';
    case 'zip':
      return startsWith([0x50, 0x4b]);
    case 'png':
      return startsWith([0x89, 0x50, 0x4e, 0x47]);
    case 'jpg':
    case 'jpeg':
      return startsWith([0xff, 0xd8, 0xff]);
    case 'gif':
      return buffer.subarray(0, 4).toString('latin1') === 'GIF8';
    case 'webp':
      return (
        buffer.subarray(0, 4).toString('latin1') === 'RIFF' &&
        buffer.subarray(8, 12).toString('latin1') === 'WEBP'
      );
    case 'mp3':
      return (
        buffer.subarray(0, 3).toString('latin1') === 'ID3' ||
        (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
      );
    case 'mp4':
      return buffer.subarray(4, 8).toString('latin1') === 'ftyp';
    default:
      // Text-like formats have no reliable signature.
      return true;
  }
}

/** Removes a private file only when no paid order still references it. */
export async function cleanupProductFile(
  productId: Types.ObjectId,
  fileKey?: string
) {
  if (!fileKey) return;

  const hasPaidOrders = Boolean(
    await Order.exists({ status: 'paid', 'items.productId': productId })
  );
  if (hasPaidOrders) {
    // Paid content is kept rather than silently removed from purchase history.
    console.warn('Keeping product file referenced by paid orders:', fileKey);
    return;
  }

  await deleteFile(fileKey);
}

export async function deleteProduct(sellerId: Types.ObjectId, productId: Types.ObjectId) {
  const product = await Product.findOne({ _id: productId, sellerId });
  if (!product) throw new AppError(404, 'Product not found');

  if (normalizeProductStatus(product.status) === 'archived') {
    throw new AppError(409, 'Archived products can only be deleted by an admin');
  }

  const id = product._id.toString();
  const fileKey = product.fileKey;
  await product.deleteOne();
  // The product is already gone - cleanup must not turn this into a failure.
  await cleanupProductFile(product._id, fileKey).catch((error) => {
    console.error('Failed to clean up product file:', error);
  });

  return { id };
}
