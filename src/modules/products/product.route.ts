import { Router } from 'express';

import { requireSeller } from '../../middleware/verify-seller.js';
import { verifyToken } from '../../middleware/verify-token.js';
import {
  createProduct,
  deleteProduct,
  getProduct,
  listProducts,
  updateProduct,
} from './product.controller.js';

const router = Router();

// Every product route requires a verified token and the seller role.
router.use(verifyToken, requireSeller);

router.post('/', createProduct);
router.get('/', listProducts);
router.get('/:id', getProduct);
router.patch('/:id', updateProduct);
router.delete('/:id', deleteProduct);

export default router;
