import { Router } from 'express';

import { verifyToken } from '../../middleware/verify-token.js';
import {
  createReview,
  deleteReview,
  getEligibility,
  getMyReviews,
  getReviewableProducts,
  updateReview,
} from './review.controller.js';

const router = Router();

// Reviews always belong to the authenticated user from the verified token.
router.use(verifyToken);

router.get('/mine', getMyReviews);
router.get('/eligible-products', getReviewableProducts);
router.get('/eligibility/:productId', getEligibility);
router.post('/', createReview);
router.patch('/:reviewId', updateReview);
router.delete('/:reviewId', deleteReview);

export default router;
