import { Router } from 'express';

import { requireBuyer } from '../../middleware/verify-buyer.js';
import { verifyToken } from '../../middleware/verify-token.js';
import { getOverview } from './dashboard.controller.js';

const router = Router();

router.use(verifyToken, requireBuyer);

router.get('/overview', getOverview);

export default router;
