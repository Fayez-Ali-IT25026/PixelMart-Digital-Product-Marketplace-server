import { Router } from 'express';

import { submitMessage } from './contact.controller.js';

const router = Router();

// Public contact form - no account required.
router.post('/', submitMessage);

export default router;
