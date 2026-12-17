import type { RequestHandler } from 'express';

/** Allows only authenticated users with the seller role (run after verifyToken). */
export const requireSeller: RequestHandler = (req, res, next) => {
  if (req.auth?.role !== 'seller') {
    res.status(403).json({ success: false, message: 'Seller access required' });
    return;
  }
  next();
};
