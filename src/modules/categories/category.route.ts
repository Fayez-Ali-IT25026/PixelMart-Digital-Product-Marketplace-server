import { Router } from 'express';

import { listCategories } from './category.controller.js';

const router = Router();

// Public - active categories with approved product counts.
router.get('/', listCategories);

export default router;
