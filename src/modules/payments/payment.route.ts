import { Router } from 'express';

import { requireAdmin } from '../../middleware/verify-admin.js';
import { verifyToken } from '../../middleware/verify-token.js';
import { getPayment, listPayments } from './payment.controller.js';

const router = Router();

// Admin-only and read-only: there is deliberately no route that can change a
// payment status. Only the verified Stripe webhook may mark an order paid.
router.use(verifyToken, requireAdmin);

router.get('/', listPayments);
router.get('/:orderId', getPayment);

export default router;
