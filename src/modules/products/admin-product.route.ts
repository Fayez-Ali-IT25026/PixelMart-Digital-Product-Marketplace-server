import { Router } from 'express';

import { requireAdmin } from '../../middleware/verify-admin.js';
import { verifyToken } from '../../middleware/verify-token.js';
import {
  approveProduct,
  archiveProduct,
  deleteProduct,
  getProduct,
  listProducts,
  rejectProduct,
} from './admin-product.controller.js';

const router = Router();

// Moderation requires an active admin account.
router.use(verifyToken, requireAdmin);

router.get('/', listProducts);
router.get('/:productId', getProduct);
router.patch('/:productId/approve', approveProduct);
router.patch('/:productId/reject', rejectProduct);
router.patch('/:productId/archive', archiveProduct);
router.delete('/:productId', deleteProduct);

export default router;
