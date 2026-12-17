import type { RequestHandler } from 'express';

/** Allows only authenticated users with the admin role (run after verifyToken). */
export const requireAdmin: RequestHandler = (req, res, next) => {
  if (req.auth?.role !== 'admin') {
    res.status(403).json({ success: false, message: 'Admin access required' });
    return;
  }
  next();
};
