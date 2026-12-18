import { Router } from 'express';

import { requireAdmin } from '../../middleware/verify-admin.js';
import { verifyToken } from '../../middleware/verify-token.js';
import {
  getReview,
  listReviews,
  removeReview,
} from './admin-review.controller.js';

const router = Router();

// Admin-only. Removal is a soft delete with an audit trail.
router.use(verifyToken, requireAdmin);

router.get('/', listReviews);
router.get('/:reviewId', getReview);
router.patch('/:reviewId/remove', removeReview);

export default router;
