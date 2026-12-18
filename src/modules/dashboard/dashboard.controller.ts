import type { Request, RequestHandler } from 'express';
import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { getBuyerOverview, getSellerOverview } from './dashboard.service.js';

function buyerIdOf(req: Request): Types.ObjectId {
  const userId = req.auth?.userId;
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
  const userId = req.auth?.userId;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    throw new AppError(401, 'Invalid token subject');
  }
  return new Types.ObjectId(userId);
}

/** GET /api/v1/seller/dashboard/overview */
export const getSellerDashboard: RequestHandler = async (req, res) => {
  const overview = await getSellerOverview(sellerIdOf(req));
  res.status(200).json({ success: true, data: overview });
};
