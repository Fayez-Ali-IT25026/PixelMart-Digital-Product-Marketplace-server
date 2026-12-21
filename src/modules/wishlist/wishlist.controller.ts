import type { Request, RequestHandler } from 'express';
import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { optionalAuth } from '../../types/auth-request.js';
import * as wishlistService from './wishlist.service.js';

/** The buyer is always the authenticated user - never a client-supplied id. */
function buyerIdOf(req: Request): Types.ObjectId {
  const userId = optionalAuth(req)?.userId;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    throw new AppError(401, 'Invalid token subject');
  }
  return new Types.ObjectId(userId);
}

function productIdOf(req: Request) {
  const raw = req.params.productId;
  const id = Array.isArray(raw) ? raw[0] : raw;
  if (!id) throw new AppError(400, 'Invalid product id');
  return id;
}

/** GET /api/v1/wishlist */
export const getWishlist: RequestHandler = async (req, res) => {
  const wishlist = await wishlistService.getWishlist(buyerIdOf(req));
  res.status(200).json({ success: true, data: wishlist });
};

/** POST /api/v1/wishlist/:productId */
export const addToWishlist: RequestHandler = async (req, res) => {
  const result = await wishlistService.addToWishlist(buyerIdOf(req), productIdOf(req));
  res.status(200).json({ success: true, message: 'Added to wishlist', data: result });
};

/** DELETE /api/v1/wishlist/:productId */
export const removeFromWishlist: RequestHandler = async (req, res) => {
  const result = await wishlistService.removeFromWishlist(
    buyerIdOf(req),
    productIdOf(req)
  );
  res.status(200).json({ success: true, message: 'Removed from wishlist', data: result });
};

/** GET /api/v1/wishlist/check/:productId */
export const checkWishlist: RequestHandler = async (req, res) => {
  const result = await wishlistService.checkWishlist(buyerIdOf(req), productIdOf(req));
  res.status(200).json({ success: true, data: result });
};
