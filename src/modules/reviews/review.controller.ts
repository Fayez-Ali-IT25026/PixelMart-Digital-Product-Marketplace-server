import type { Request, RequestHandler } from 'express';
import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { optionalAuth } from '../../types/auth-request.js';
import { validationErrors } from '../../utils/validation.js';
import * as reviewService from './review.service.js';
import {
  createReviewSchema,
  listReviewsQuerySchema,
  updateReviewSchema,
} from './review.validation.js';

function userIdOf(req: Request): string {
  const userId = optionalAuth(req)?.userId;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    throw new AppError(401, 'Invalid token subject');
  }
  return userId;
}

function paramOf(req: Request, name: string) {
  const raw = req.params[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) throw new AppError(400, `Invalid ${name}`);
  return value;
}

/** GET /api/v1/reviews/mine */
export const getMyReviews: RequestHandler = async (req, res) => {
  const parsed = listReviewsQuerySchema.safeParse(req.query);
  if (!parsed.success) throw new AppError(400, 'Invalid query parameters');

  const { reviews, summary, meta } = await reviewService.listMyReviews(
    userIdOf(req),
    parsed.data.page,
    parsed.data.limit
  );

  res.status(200).json({ success: true, data: reviews, summary, meta });
};

/** GET /api/v1/reviews/eligible-products */
export const getReviewableProducts: RequestHandler = async (req, res) => {
  const products = await reviewService.listReviewableProducts(userIdOf(req));
  res.status(200).json({ success: true, data: products });
};

/** GET /api/v1/reviews/eligibility/:productId */
export const getEligibility: RequestHandler = async (req, res) => {
  const data = await reviewService.getEligibility(
    userIdOf(req),
    paramOf(req, 'productId')
  );
  res.status(200).json({ success: true, data });
};

/** POST /api/v1/reviews */
export const createReview: RequestHandler = async (req, res) => {
  const parsed = createReviewSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid review', validationErrors(parsed.error));
  }

  const review = await reviewService.createReview(userIdOf(req), parsed.data);
  res.status(201).json({ success: true, message: 'Review published', data: review });
};

/** PATCH /api/v1/reviews/:reviewId */
export const updateReview: RequestHandler = async (req, res) => {
  const parsed = updateReviewSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid review', validationErrors(parsed.error));
  }

  const review = await reviewService.updateReview(
    userIdOf(req),
    paramOf(req, 'reviewId'),
    parsed.data
  );
  res.status(200).json({ success: true, message: 'Review updated', data: review });
};

/** DELETE /api/v1/reviews/:reviewId */
export const deleteReview: RequestHandler = async (req, res) => {
  const result = await reviewService.deleteReview(
    userIdOf(req),
    paramOf(req, 'reviewId')
  );
  res.status(200).json({ success: true, message: 'Review deleted', data: result });
};
