import type { Request, RequestHandler } from 'express';
import { Types } from 'mongoose';
import type Stripe from 'stripe';

import env from '../../config/env.js';
import stripe from '../../config/stripe.js';
import { AppError } from '../../utils/app-error.js';
import { validationErrors } from '../../utils/validation.js';
import * as orderService from './order.service.js';
import {
  checkoutSessionSchema,
  checkoutStatusQuerySchema,
} from './order.validation.js';

/** The buyer always comes from the verified token, never from the body. */
function buyerIdOf(req: Request): Types.ObjectId {
  const userId = req.auth?.userId;
  if (!userId || !Types.ObjectId.isValid(userId)) {
    throw new AppError(401, 'Invalid token subject');
  }
  return new Types.ObjectId(userId);
}

/** POST /api/v1/orders/checkout */
export const createCheckoutSession: RequestHandler = async (req, res) => {
  const parsed = checkoutSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid checkout request', validationErrors(parsed.error));
  }

  const result = await orderService.createCheckoutSession(
    buyerIdOf(req),
    parsed.data
  );

  res.status(201).json({
    success: true,
    message: 'Checkout session created',
    data: result,
  });
};

/**
 * GET /api/v1/orders/checkout-status?session_id=
 * Returns the buyer's own order status - never marks it paid.
 */
export const getCheckoutStatus: RequestHandler = async (req, res) => {
  const parsed = checkoutStatusQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid checkout status request', validationErrors(parsed.error));
  }

  const result = await orderService.getCheckoutStatus(
    buyerIdOf(req),
    parsed.data.session_id
  );

  res.status(200).json({ success: true, data: result });
};

/**
 * POST /api/v1/orders/webhook
 * Stripe authenticates this endpoint with its signature - no JWT or buyer
 * middleware is used. The raw body is required for verification.
 */
export const handleStripeWebhook: RequestHandler = async (req, res) => {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw new AppError(503, 'Stripe webhook is not configured');
  }

  const signature = req.headers['stripe-signature'];
  if (!signature || Array.isArray(signature)) {
    throw new AppError(400, 'Missing Stripe signature');
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body as Buffer,
      signature,
      env.STRIPE_WEBHOOK_SECRET
    );
  } catch {
    throw new AppError(400, 'Invalid Stripe signature');
  }

  if (event.type === 'checkout.session.completed') {
    await orderService.handleCheckoutSessionCompleted(
      event.data.object as Stripe.Checkout.Session
    );
  }

  res.status(200).json({ received: true });
};
