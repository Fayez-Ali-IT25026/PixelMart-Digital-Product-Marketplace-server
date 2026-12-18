import type { RequestHandler } from 'express';

import { listPublicCategories } from './category.service.js';

/** GET /api/v1/public/categories */
export const listCategories: RequestHandler = async (_req, res) => {
  const categories = await listPublicCategories();
  res.status(200).json({ success: true, data: categories });
};
