import type { Request, RequestHandler } from 'express';
import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { optionalAuth } from '../../types/auth-request.js';
import {
  getAdminOverview,
  getBuyerOverview,
  getSellerOverview,
  getSellerReviews,
  getSellerSales,
} from './dashboard.service.js';
import {
  sellerReviewsQuerySchema,
  sellerSalesQuerySchema,
} from './dashboard.validation.js';

function buyerIdOf(req: Request): Types.ObjectId {
  const userId = optionalAuth(req)?.userId;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    throw new AppError(401, 'Invalid token subject');
  }
  return new Types.ObjectId(userId);
}

/** GET /api/v1/buyer/dashboard/overview */
export const getOverview: RequestHandler = async (req, res) => {
  const overview = await getBuyerOverview(buyerIdOf(req));
  res.status(200).json({ success: true, data: overview });
};

function sellerIdOf(req: Request): Types.ObjectId {
  const userId = optionalAuth(req)?.userId;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    throw new AppError(401, 'Invalid token subject');
  }
  return new Types.ObjectId(userId);
}

/** GET /api/v1/admin/dashboard/overview */
export const getAdminDashboard: RequestHandler = async (_req, res) => {
  const overview = await getAdminOverview();
  res.status(200).json({ success: true, data: overview });
};

/** GET /api/v1/seller/dashboard/overview */
export const getSellerDashboard: RequestHandler = async (req, res) => {
  const overview = await getSellerOverview(sellerIdOf(req));
  res.status(200).json({ success: true, data: overview });
};

/** GET /api/v1/seller/dashboard/reviews */
export const getSellerReviewsList: RequestHandler = async (req, res) => {
  const parsed = sellerReviewsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw new AppError(400, parsed.error.issues[0]?.message ?? 'Invalid query parameters');
  }

  const reviews = await getSellerReviews(sellerIdOf(req), parsed.data);
  res.status(200).json({ success: true, data: reviews });
};

/** GET /api/v1/seller/dashboard/sales */
export const getSellerSalesList: RequestHandler = async (req, res) => {
  const parsed = sellerSalesQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw new AppError(
      400,
      parsed.error.issues[0]?.message ?? 'Invalid query parameters'
    );
  }

  const sales = await getSellerSales(sellerIdOf(req), parsed.data);
  res.status(200).json({ success: true, data: sales });
};
