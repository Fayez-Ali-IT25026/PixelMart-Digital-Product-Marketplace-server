import type { Request, RequestHandler } from 'express';

import { AppError } from '../../utils/app-error.js';
import { validationErrors } from '../../utils/validation.js';
import * as adminReviewService from './admin-review.service.js';
import {
  adminReviewsQuerySchema,
  removeReviewSchema,
} from './admin-review.validation.js';

function adminIdOf(req: Request) {
  if (!req.auth) throw new AppError(401, 'Authentication required');
  return req.auth.userId;
}

function reviewIdOf(req: Request) {
  const raw = req.params.reviewId;
  const id = Array.isArray(raw) ? raw[0] : raw;
  if (!id) throw new AppError(400, 'Invalid review id');
  return id;
}

/** GET /api/v1/admin/reviews */
export const listReviews: RequestHandler = async (req, res) => {
  const parsed = adminReviewsQuerySchema.safeParse(req.query);
  if (!parsed.success) throw new AppError(400, 'Invalid query parameters');

  const { reviews, meta } = await adminReviewService.listReviews(parsed.data);
  res.status(200).json({ success: true, data: reviews, meta });
};

/** GET /api/v1/admin/reviews/:reviewId */
export const getReview: RequestHandler = async (req, res) => {
  const review = await adminReviewService.getReview(reviewIdOf(req));
  res.status(200).json({ success: true, data: review });
};

/** PATCH /api/v1/admin/reviews/:reviewId/remove */
export const removeReview: RequestHandler = async (req, res) => {
  const parsed = removeReviewSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'A moderation reason is required', validationErrors(parsed.error));
  }

  const review = await adminReviewService.removeReview(
    reviewIdOf(req),
    adminIdOf(req),
    parsed.data.reason
  );

  res.status(200).json({
    success: true,
    message: 'Review removed',
    data: review,
  });
};
