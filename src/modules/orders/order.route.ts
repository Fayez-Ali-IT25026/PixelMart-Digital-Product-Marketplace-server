import { Router } from 'express';

import { requireBuyer } from '../../middleware/verify-buyer.js';
import { verifyToken } from '../../middleware/verify-token.js';
import {
  createCheckoutSession,
  getCheckoutStatus,
  getMyOrder,
  listMyOrders,
} from './order.controller.js';

const router = Router();

// Only authenticated, active buyers can start a checkout.
router.use(verifyToken, requireBuyer);

// /checkout-status must be declared before /:orderId.
router.get('/', listMyOrders);
router.get('/checkout-status', getCheckoutStatus);
router.get('/:orderId', getMyOrder);
router.post('/checkout', createCheckoutSession);

export default router;
