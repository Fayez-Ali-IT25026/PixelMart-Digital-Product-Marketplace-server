import type { Request, RequestHandler } from 'express';
import { Types } from 'mongoose';

import { AppError } from '../../utils/app-error.js';
import { optionalAuth } from '../../types/auth-request.js';
import { validationErrors } from '../../utils/validation.js';
import * as cartService from './cart.service.js';
import { addCartItemSchema, updateCartItemSchema } from './cart.validation.js';

function userIdOf(req: Request): Types.ObjectId {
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

/** GET /api/v1/cart */
export const getCart: RequestHandler = async (req, res) => {
  const cart = await cartService.getCart(userIdOf(req));
  res.status(200).json({ success: true, data: cart });
};

/** POST /api/v1/cart/items */
export const addItem: RequestHandler = async (req, res) => {
  const parsed = addCartItemSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid cart item', validationErrors(parsed.error));
  }

  const cart = await cartService.addItem(userIdOf(req), parsed.data);
  res.status(200).json({ success: true, message: 'Added to cart', data: cart });
};

/** PATCH /api/v1/cart/items/:productId */
export const updateItem: RequestHandler = async (req, res) => {
  const parsed = updateCartItemSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid quantity', validationErrors(parsed.error));
  }

  const cart = await cartService.updateItemQuantity(
    userIdOf(req),
    productIdOf(req),
    parsed.data.quantity
  );
  res.status(200).json({ success: true, message: 'Cart updated', data: cart });
};

/** DELETE /api/v1/cart/items/:productId */
export const removeItem: RequestHandler = async (req, res) => {
  const cart = await cartService.removeItem(userIdOf(req), productIdOf(req));
  res.status(200).json({ success: true, message: 'Item removed', data: cart });
};

/** DELETE /api/v1/cart */
export const clearCart: RequestHandler = async (req, res) => {
  const cart = await cartService.clearCart(userIdOf(req));
  res.status(200).json({ success: true, message: 'Cart cleared', data: cart });
};
