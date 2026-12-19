import type { RequestHandler } from 'express';

import { AppError } from '../../utils/app-error.js';
import { validationErrors } from '../../utils/validation.js';
import { getRecommendations } from './chat.service.js';
import { recommendSchema } from './chat.validation.js';

/** POST /api/v1/chat/recommend */
export const recommend: RequestHandler = async (req, res) => {
  const parsed = recommendSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid recommendation request', validationErrors(parsed.error));
  }

  const result = await getRecommendations(parsed.data.query);
  res.status(200).json({ success: true, data: result });
};
