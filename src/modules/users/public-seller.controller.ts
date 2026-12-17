import type { RequestHandler } from 'express';

import { AppError } from '../../utils/app-error.js';
import { getPublicSeller } from './public-seller.service.js';

/** GET /api/v1/public/sellers/:sellerId */
export const getSeller: RequestHandler = async (req, res) => {
  const raw = req.params.sellerId;
  const sellerId = Array.isArray(raw) ? raw[0] : raw;
  if (!sellerId) throw new AppError(400, 'Invalid seller id');

  const seller = await getPublicSeller(sellerId);
  res.status(200).json({ success: true, data: seller });
};
