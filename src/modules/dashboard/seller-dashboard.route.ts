import { Router } from 'express';

import { requireSeller } from '../../middleware/verify-seller.js';
import { verifyToken } from '../../middleware/verify-token.js';
import {
  getSellerDashboard,
  getSellerSalesList,
} from './dashboard.controller.js';

const router = Router();

router.use(verifyToken, requireSeller);

router.get('/overview', getSellerDashboard);
router.get('/sales', getSellerSalesList);

export default router;
