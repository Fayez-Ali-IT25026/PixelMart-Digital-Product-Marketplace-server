import type { RequestHandler } from 'express';

import { optionalAuth } from '../types/auth-request.js';

/** Allows only authenticated buyers (run after verifyToken). */
export const requireBuyer: RequestHandler = (req, res, next) => {
  if (optionalAuth(req)?.role !== 'buyer') {
    res.status(403).json({ success: false, message: 'Buyer access required' });
    return;
  }
  next();
};
