import type { Request, RequestHandler } from 'express';

import { AppError } from '../../utils/app-error.js';
import * as reviewService from './review.service.js';
import { listReviewsQuerySchema } from './review.validation.js';

/** GET /api/v1/public/products/:productId/reviews */
export const listReviews: RequestHandler = async (req: Request, res) => {
  const raw = req.params.productId;
  const productId = Array.isArray(raw) ? raw[0] : raw;
  if (!productId) throw new AppError(400, 'Invalid product id');

  const parsed = listReviewsQuerySchema.safeParse(req.query);
  if (!parsed.success) throw new AppError(400, 'Invalid query parameters');

  const result = await reviewService.listReviews(
    productId,
    parsed.data.page,
    parsed.data.limit
  );

  res.status(200).json({
    success: true,
    data: result.reviews,
    summary: result.summary,
    meta: result.meta,
  });
};
