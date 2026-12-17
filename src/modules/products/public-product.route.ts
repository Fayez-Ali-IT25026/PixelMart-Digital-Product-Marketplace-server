import { Router } from 'express';

import { getProduct, listProducts } from './public-product.controller.js';

const router = Router();

// Public marketplace - no authentication, approved products only.
router.get('/', listProducts);
router.get('/:productId', getProduct);

export default router;
