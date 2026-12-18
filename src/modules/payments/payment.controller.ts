import type { Request, RequestHandler } from 'express';

import { AppError } from '../../utils/app-error.js';
import * as paymentService from './payment.service.js';
import { adminPaymentsQuerySchema } from './payment.validation.js';

/** GET /api/v1/admin/payments */
export const listPayments: RequestHandler = async (req, res) => {
  const parsed = adminPaymentsQuerySchema.safeParse(req.query);
  if (!parsed.success) throw new AppError(400, 'Invalid query parameters');

  const { payments, meta } = await paymentService.listPayments(parsed.data);
  res.status(200).json({ success: true, data: payments, meta });
};

/** GET /api/v1/admin/payments/:orderId */
export const getPayment: RequestHandler = async (req: Request, res) => {
  const raw = req.params.orderId;
  const orderId = Array.isArray(raw) ? raw[0] : raw;
  if (!orderId) throw new AppError(400, 'Invalid order id');

  const payment = await paymentService.getPayment(orderId);
  res.status(200).json({ success: true, data: payment });
};
