import { Router } from 'express';

import { listReviews } from './public-review.controller.js';

const router = Router();

// Mounted at /api/v1/public.
router.get('/products/:productId/reviews', listReviews);

export default router;
