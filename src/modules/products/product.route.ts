import { Router } from 'express';
import multer from 'multer';

import { requireSeller } from '../../middleware/verify-seller.js';
import { verifyToken } from '../../middleware/verify-token.js';
import { AppError } from '../../utils/app-error.js';
import {
  attachProductFile,
  createProduct,
  deleteProduct,
  getProduct,
  listProducts,
  updateProduct,
} from './product.controller.js';
import { MAX_PRODUCT_FILE_BYTES } from './product.interface.js';

const router = Router();

// Every product route requires a verified token and the seller role.
router.use(verifyToken, requireSeller);

// Memory storage: the file goes straight to private R2, never to disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PRODUCT_FILE_BYTES, files: 1 },
});

router.post('/', createProduct);
router.get('/', listProducts);
router.get('/:id', getProduct);
router.patch('/:id', updateProduct);

router.post(
  '/:id/file',
  (req, res, next) => {
    upload.single('file')(req, res, (error) => {
      if (error instanceof multer.MulterError) {
        next(
          new AppError(
            400,
            error.code === 'LIMIT_FILE_SIZE'
              ? 'File is too large (max 50 MB)'
              : error.message
          )
        );
        return;
      }
      next(error);
    });
  },
  attachProductFile
);

router.delete('/:id', deleteProduct);

export default router;
