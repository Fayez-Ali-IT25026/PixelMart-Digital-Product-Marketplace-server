import { Router } from 'express';

import { requireAdmin } from '../../middleware/verify-admin.js';
import { verifyToken } from '../../middleware/verify-token.js';
import {
  blockUser,
  changeRole,
  getUser,
  listUsers,
  unblockUser,
} from './user.controller.js';

const router = Router();

// Every admin user route requires a verified token and the admin role.
router.use(verifyToken, requireAdmin);

router.get('/', listUsers);
router.get('/:userId', getUser);
router.patch('/:userId/role', changeRole);
router.patch('/:userId/block', blockUser);
router.patch('/:userId/unblock', unblockUser);

export default router;
