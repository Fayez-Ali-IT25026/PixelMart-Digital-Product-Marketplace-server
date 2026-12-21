import type { Request, RequestHandler } from 'express';
import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { optionalAuth } from '../../types/auth-request.js';
import { validationErrors } from '../../utils/validation.js';
import * as productService from './product.service.js';
import {
  createProductSchema,
  listQuerySchema,
  updateProductSchema,
} from './product.validation.js';

/** Reads the seller id placed on the request by verifyToken. */
function sellerIdOf(req: Request): Types.ObjectId {
  const userId = optionalAuth(req)?.userId;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    throw new AppError(401, 'Invalid token subject');
  }
  return new Types.ObjectId(userId);
}

/** Validates the :id param. */
export function productIdOf(req: Request): Types.ObjectId {
  const raw = req.params.id ?? req.params.productId;
  const id = Array.isArray(raw) ? raw[0] : raw;
  if (!id || !Types.ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid product id');
  }
  return new Types.ObjectId(id);
}

/** POST /api/v1/products - creates a product for the authenticated seller. */
export const createProduct: RequestHandler = async (req, res) => {
  const parsed = createProductSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid product data', validationErrors(parsed.error));
  }

  const product = await productService.createProduct(sellerIdOf(req), parsed.data);

  res.status(201).json({
    success: true,
    message: 'Product submitted for review',
    data: product,
  });
};

/** GET /api/v1/products - lists the authenticated seller's products. */
export const listProducts: RequestHandler = async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid query parameters');
  }

  const { products, meta } = await productService.listProducts(
    sellerIdOf(req),
    parsed.data
  );

  res.status(200).json({ success: true, data: products, meta });
};

/** GET /api/v1/products/:id - one product, only if the seller owns it. */
export const getProduct: RequestHandler = async (req, res) => {
  const product = await productService.getProduct(sellerIdOf(req), productIdOf(req));
  res.status(200).json({ success: true, data: product });
};

/** PATCH /api/v1/products/:id - updates a product owned by the seller. */
export const updateProduct: RequestHandler = async (req, res) => {
  const parsed = updateProductSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid product data', validationErrors(parsed.error));
  }
  if (Object.keys(parsed.data).length === 0) {
    throw new AppError(400, 'No fields to update');
  }

  const product = await productService.updateProduct(
    sellerIdOf(req),
    productIdOf(req),
    parsed.data
  );

  res.status(200).json({
    success: true,
    message: 'Product updated and sent for review',
    data: product,
  });
};

/** POST /api/v1/products/:id/file - private digital file for an owned product. */
export const attachProductFile: RequestHandler = async (req, res) => {
  const file = req.file;
  if (!file) throw new AppError(400, 'No file provided');

  const product = await productService.attachProductFile(
    sellerIdOf(req),
    productIdOf(req),
    file
  );

  res.status(200).json({
    success: true,
    message: 'Product file uploaded',
    data: product,
  });
};

/** DELETE /api/v1/products/:id - deletes a product owned by the seller. */
export const deleteProduct: RequestHandler = async (req, res) => {
  const result = await productService.deleteProduct(sellerIdOf(req), productIdOf(req));

  res.status(200).json({
    success: true,
    message: 'Product deleted successfully',
    data: result,
  });
};
