import { Router } from 'express';

import { getSeller } from './public-seller.controller.js';

const router = Router();

// Public seller profiles - no authentication, no private fields.
router.get('/:sellerId', getSeller);

export default router;
