import type { RequestHandler } from 'express';

import { getHomeData } from './home.service.js';

/** GET /api/v1/public/home */
export const getHome: RequestHandler = async (_req, res) => {
  const data = await getHomeData();
  res.status(200).json({ success: true, data });
};
