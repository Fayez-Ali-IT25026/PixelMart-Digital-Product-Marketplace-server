import { Router } from 'express';

import { requireAdmin } from '../../middleware/verify-admin.js';
import { verifyToken } from '../../middleware/verify-token.js';
import {
  approveApplication,
  getApplication,
  listApplications,
  rejectApplication,
} from './admin-seller-application.controller.js';

const router = Router();

router.use(verifyToken, requireAdmin);

router.get('/', listApplications);
router.get('/:applicationId', getApplication);
router.patch('/:applicationId/approve', approveApplication);
router.patch('/:applicationId/reject', rejectApplication);

export default router;
