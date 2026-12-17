import type { Request, RequestHandler } from 'express';

import { AppError } from '../../utils/app-error.js';
import { validationErrors } from '../../utils/validation.js';
import * as adminProductService from './admin-product.service.js';
import { listQuerySchema, rejectProductSchema } from './product.validation.js';

function productIdOf(req: Request) {
  const raw = req.params.productId;
  const id = Array.isArray(raw) ? raw[0] : raw;
  if (!id) throw new AppError(400, 'Invalid product id');
  return id;
}

function adminIdOf(req: Request) {
  if (!req.auth) throw new AppError(401, 'Authentication required');
  return req.auth.userId;
}

/** GET /api/v1/admin/products */
export const listProducts: RequestHandler = async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) throw new AppError(400, 'Invalid query parameters');

  const { products, meta } = await adminProductService.listProducts(parsed.data);
  res.status(200).json({ success: true, data: products, meta });
};

/** GET /api/v1/admin/products/:productId */
export const getProduct: RequestHandler = async (req, res) => {
  const product = await adminProductService.getProduct(productIdOf(req));
  res.status(200).json({ success: true, data: product });
};

/** PATCH /api/v1/admin/products/:productId/approve */
export const approveProduct: RequestHandler = async (req, res) => {
  const product = await adminProductService.approveProduct(
    productIdOf(req),
    adminIdOf(req)
  );
  res.status(200).json({
    success: true,
    message: 'Product approved',
    data: product,
  });
};

/** PATCH /api/v1/admin/products/:productId/reject */
export const rejectProduct: RequestHandler = async (req, res) => {
  const parsed = rejectProductSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'A rejection reason is required', validationErrors(parsed.error));
  }

  const product = await adminProductService.rejectProduct(
    productIdOf(req),
    adminIdOf(req),
    parsed.data.reason
  );
  res.status(200).json({
    success: true,
    message: 'Product rejected',
    data: product,
  });
};

/** PATCH /api/v1/admin/products/:productId/archive */
export const archiveProduct: RequestHandler = async (req, res) => {
  const product = await adminProductService.archiveProduct(
    productIdOf(req),
    adminIdOf(req)
  );
  res.status(200).json({
    success: true,
    message: 'Product archived',
    data: product,
  });
};

/** DELETE /api/v1/admin/products/:productId */
export const deleteProduct: RequestHandler = async (req, res) => {
  const result = await adminProductService.deleteProduct(productIdOf(req));
  res.status(200).json({
    success: true,
    message: 'Product deleted permanently',
    data: result,
  });
};
