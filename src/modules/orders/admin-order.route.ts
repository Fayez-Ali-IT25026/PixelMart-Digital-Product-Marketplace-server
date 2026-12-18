import { Router } from 'express';

import { requireAdmin } from '../../middleware/verify-admin.js';
import { verifyToken } from '../../middleware/verify-token.js';
import { getOrder, listOrders } from './admin-order.controller.js';

const router = Router();

// Admin-only and read-only: there is no route to mark an order paid.
// Only the signature-verified Stripe webhook can do that.
router.use(verifyToken, requireAdmin);

router.get('/', listOrders);
router.get('/:orderId', getOrder);

export default router;
