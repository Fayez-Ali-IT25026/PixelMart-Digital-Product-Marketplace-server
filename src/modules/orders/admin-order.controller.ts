import type { Request, RequestHandler } from 'express';

import { AppError } from '../../utils/app-error.js';
import * as adminOrderService from './admin-order.service.js';
import { adminOrdersQuerySchema } from './admin-order.validation.js';

/** GET /api/v1/admin/orders */
export const listOrders: RequestHandler = async (req, res) => {
  const parsed = adminOrdersQuerySchema.safeParse(req.query);
  if (!parsed.success) throw new AppError(400, 'Invalid query parameters');

  const { orders, meta } = await adminOrderService.listOrders(parsed.data);
  res.status(200).json({ success: true, data: orders, meta });
};

/** GET /api/v1/admin/orders/:orderId */
export const getOrder: RequestHandler = async (req: Request, res) => {
  const raw = req.params.orderId;
  const orderId = Array.isArray(raw) ? raw[0] : raw;
  if (!orderId) throw new AppError(400, 'Invalid order id');

  const order = await adminOrderService.getOrder(orderId);
  res.status(200).json({ success: true, data: order });
};
