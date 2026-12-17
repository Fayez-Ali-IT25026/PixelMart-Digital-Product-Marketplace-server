import type { Request, RequestHandler } from 'express';

import { AppError } from '../../utils/app-error.js';
import * as publicProductService from './public-product.service.js';
import { publicListQuerySchema } from './product.validation.js';

function productIdOf(req: Request) {
  const raw = req.params.productId;
  const id = Array.isArray(raw) ? raw[0] : raw;
  if (!id) throw new AppError(400, 'Invalid product id');
  return id;
}

/** GET /api/v1/public/products */
export const listProducts: RequestHandler = async (req, res) => {
  const parsed = publicListQuerySchema.safeParse(req.query);
  if (!parsed.success) throw new AppError(400, 'Invalid query parameters');

  const { products, meta } = await publicProductService.listPublicProducts(parsed.data);
  res.status(200).json({ success: true, data: products, meta });
};

/** GET /api/v1/public/products/:productId */
export const getProduct: RequestHandler = async (req, res) => {
  const product = await publicProductService.getPublicProduct(productIdOf(req));
  res.status(200).json({ success: true, data: product });
};
