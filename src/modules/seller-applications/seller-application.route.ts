import { Router } from 'express';

import { verifyToken } from '../../middleware/verify-token.js';
import {
  getMyApplication,
  submitApplication,
} from './seller-application.controller.js';

const router = Router();

router.use(verifyToken);

router.get('/me', getMyApplication);
router.post('/', submitApplication);

export default router;
