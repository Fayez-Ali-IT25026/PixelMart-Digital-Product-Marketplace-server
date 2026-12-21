import type { Request, RequestHandler } from 'express';
import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { optionalAuth } from '../../types/auth-request.js';
import { validationErrors } from '../../utils/validation.js';
import { buyNowSchema } from '../cart/cart.validation.js';
import * as checkoutService from './checkout.service.js';
import { checkoutQuoteQuerySchema } from './checkout.validation.js';

function userIdOf(req: Request): Types.ObjectId {
  const userId = optionalAuth(req)?.userId;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    throw new AppError(401, 'Invalid token subject');
  }
  return new Types.ObjectId(userId);
}

/** GET /api/v1/checkout/quote?productId=&quantity= */
export const getQuote: RequestHandler = async (req, res) => {
  const parsed = checkoutQuoteQuerySchema.safeParse(req.query);
  if (!parsed.success) throw new AppError(400, 'Invalid query parameters');

  const quote = await checkoutService.getCheckoutQuote(
    userIdOf(req),
    parsed.data.productId,
    parsed.data.quantity
  );

  res.status(200).json({ success: true, data: quote });
};

/** POST /api/v1/checkout/buy-now */
export const buyNow: RequestHandler = async (req, res) => {
  const parsed = buyNowSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid buy now request', validationErrors(parsed.error));
  }

  const result = await checkoutService.buyNow(userIdOf(req), parsed.data);
  res.status(200).json({ success: true, data: result });
};
