import { Router } from 'express';

import { requireAdmin } from '../../middleware/verify-admin.js';
import { verifyToken } from '../../middleware/verify-token.js';
import { getAdminDashboard } from './dashboard.controller.js';

const router = Router();

router.use(verifyToken, requireAdmin);

router.get('/overview', getAdminDashboard);

export default router;
