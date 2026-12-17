import { Router } from 'express';

import { verifyToken } from '../../middleware/verify-token.js';
import { buyNow, getQuote } from './checkout.controller.js';

const router = Router();

router.use(verifyToken);

router.get('/quote', getQuote);
router.post('/buy-now', buyNow);

export default router;
