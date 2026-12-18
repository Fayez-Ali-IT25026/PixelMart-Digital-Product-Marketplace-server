import { Router } from 'express';

import { requireSeller } from '../../middleware/verify-seller.js';
import { verifyToken } from '../../middleware/verify-token.js';
import { getSellerDashboard } from './dashboard.controller.js';

const router = Router();

router.use(verifyToken, requireSeller);

router.get('/overview', getSellerDashboard);

export default router;
