import type { Request, RequestHandler } from 'express';
import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { optionalAuth } from '../../types/auth-request.js';
import * as downloadService from './download.service.js';

function buyerIdOf(req: Request): Types.ObjectId {
  const userId = optionalAuth(req)?.userId;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    throw new AppError(401, 'Invalid token subject');
  }
  return new Types.ObjectId(userId);
}

/** GET /api/v1/downloads/:productId - access-checked delivery link. */
export const requestDownload: RequestHandler = async (req, res) => {
  const raw = req.params.productId;
  const productId = Array.isArray(raw) ? raw[0] : raw;
  if (!productId) throw new AppError(400, 'Invalid product id');

  const result = await downloadService.requestDownload(
    buyerIdOf(req),
    productId
  );

  res.status(200).json({ success: true, data: result });
};
