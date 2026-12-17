import { Router } from 'express';

import {
  createProduct,
  deleteProduct,
  getProduct,
  listProducts,
  updateProduct,
} from '../controllers/product.controller.js';
import { requireSeller, verifyToken } from '../middleware/verify-token.js';

const router = Router();

// Every product route requires a verified token and the seller role.
router.use(verifyToken, requireSeller);

router.post('/', createProduct);
router.get('/', listProducts);
router.get('/:id', getProduct);
router.patch('/:id', updateProduct);
router.delete('/:id', deleteProduct);

export default router;
