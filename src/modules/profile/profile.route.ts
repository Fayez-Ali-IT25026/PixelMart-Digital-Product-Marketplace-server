import { Router } from 'express';

import { verifyToken } from '../../middleware/verify-token.js';
import { getProfile, updateProfile } from './profile.controller.js';

const router = Router();

// Self-only: the user is always taken from the verified token.
router.use(verifyToken);

router.get('/', getProfile);
router.patch('/', updateProfile);

export default router;
