import { Router } from 'express';

import { requireBuyer } from '../../middleware/verify-buyer.js';
import { verifyToken } from '../../middleware/verify-token.js';
import {
  createCheckoutSession,
  getCheckoutStatus,
} from './order.controller.js';

const router = Router();

// Only authenticated, active buyers can start a checkout.
router.use(verifyToken, requireBuyer);

router.post('/checkout', createCheckoutSession);
router.get('/checkout-status', getCheckoutStatus);

export default router;
