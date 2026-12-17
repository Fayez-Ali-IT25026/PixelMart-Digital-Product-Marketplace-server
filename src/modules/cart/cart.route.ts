import { Router } from 'express';

import { verifyToken } from '../../middleware/verify-token.js';
import {
  addItem,
  clearCart,
  getCart,
  removeItem,
  updateItem,
} from './cart.controller.js';

const router = Router();

// A cart always belongs to the authenticated user from the verified token.
router.use(verifyToken);

router.get('/', getCart);
router.post('/items', addItem);
router.patch('/items/:productId', updateItem);
router.delete('/items/:productId', removeItem);
router.delete('/', clearCart);

export default router;
