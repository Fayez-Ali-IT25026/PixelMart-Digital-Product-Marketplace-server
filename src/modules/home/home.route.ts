import { Router } from 'express';

import { getHome } from './home.controller.js';

const router = Router();

// Public aggregate for the storefront home page.
router.get('/', getHome);

export default router;
