import { Router } from 'express';

import { createProduct } from '../controllers/product.controller.js';
import { requireSeller, verifyToken } from '../middleware/verify-token.js';

const router = Router();

router.post('/', verifyToken, requireSeller, createProduct);

export default router;
