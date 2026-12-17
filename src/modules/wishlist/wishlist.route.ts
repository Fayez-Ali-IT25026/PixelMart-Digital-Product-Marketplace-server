import { Router } from 'express';

import { requireBuyer } from '../../middleware/verify-buyer.js';
import { verifyToken } from '../../middleware/verify-token.js';
import {
  addToWishlist,
  checkWishlist,
  getWishlist,
  removeFromWishlist,
} from './wishlist.controller.js';

const router = Router();

// Wishlists belong to buyers only, identified by the verified token.
router.use(verifyToken, requireBuyer);

router.get('/', getWishlist);
router.get('/check/:productId', checkWishlist);
router.post('/:productId', addToWishlist);
router.delete('/:productId', removeFromWishlist);

export default router;
