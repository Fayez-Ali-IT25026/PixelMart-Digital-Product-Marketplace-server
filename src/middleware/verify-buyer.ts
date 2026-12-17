import type { RequestHandler } from 'express';

/** Allows only authenticated buyers (run after verifyToken). */
export const requireBuyer: RequestHandler = (req, res, next) => {
  if (req.auth?.role !== 'buyer') {
    res.status(403).json({ success: false, message: 'Buyer access required' });
    return;
  }
  next();
};
