import { Router } from 'express';

import { requireBuyer } from '../../middleware/verify-buyer.js';
import { verifyToken } from '../../middleware/verify-token.js';
import { requestDownload } from './download.controller.js';

const router = Router();

// Downloads are for authenticated buyers with a paid purchase.
router.use(verifyToken, requireBuyer);

router.get('/:productId', requestDownload);

export default router;
