import { Router } from 'express';

import { recommend } from './chat.controller.js';

export const chatRoute = Router();

// AI product discovery grounded in the approved MongoDB catalogue.
chatRoute.post('/recommend', recommend);
