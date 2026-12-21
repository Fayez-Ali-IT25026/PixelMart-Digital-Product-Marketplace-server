import type { RequestHandler } from 'express';

import { optionalAuth } from '../types/auth-request.js';

/** Allows only authenticated users with the admin role (run after verifyToken). */
export const requireAdmin: RequestHandler = (req, res, next) => {
  if (optionalAuth(req)?.role !== 'admin') {
    res.status(403).json({ success: false, message: 'Admin access required' });
    return;
  }
  next();
};
