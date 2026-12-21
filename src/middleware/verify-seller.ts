import type { RequestHandler } from 'express';
import { Types } from 'mongoose';

import { SellerApplication } from '../modules/seller-applications/seller-application.model.js';
import { optionalAuth } from '../types/auth-request.js';

/**
 * Allows only authenticated sellers with an approved seller application
 * (run after verifyToken, which already rejected blocked accounts).
 */
export const requireSeller: RequestHandler = async (req, res, next) => {
  const auth = optionalAuth(req);

  if (auth?.role !== 'seller') {
    res.status(403).json({ success: false, message: 'Seller access required' });
    return;
  }

  try {
    const applications = await SellerApplication.find({
      userId: new Types.ObjectId(auth.userId),
    })
      .select('status')
      .lean<Array<{ status: string }>>();

    // Seller accounts granted before the application flow existed have no
    // records and keep their access. Once an application exists, only an
    // approved one authorizes seller APIs.
    const hasApproved = applications.some(
      (application) => application.status === 'approved'
    );

    if (applications.length > 0 && !hasApproved) {
      res.status(403).json({
        success: false,
        message: 'An approved seller application is required',
      });
      return;
    }

    next();
  } catch (error) {
    next(error);
  }
};
