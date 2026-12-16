import type { RequestHandler } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';

import env from '../config/env.js';

// Better Auth publishes its public signing keys at /api/auth/jwks.
const jwks = createRemoteJWKSet(new URL(`${env.AUTH_URL}/api/auth/jwks`));

export type AuthUser = {
  userId: string;
  role: 'buyer' | 'seller' | 'admin';
};

declare global {
  namespace Express {
    interface Request {
      auth?: AuthUser;
    }
  }
}

/**
 * Verifies the Bearer JWT issued by Better Auth (web) using its JWKS.
 * The seller identity always comes from this verified token,
 * never from the request body.
 */
export const verifyToken: RequestHandler = async (req, res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ')
    ? header.slice('Bearer '.length)
    : null;

  if (!token) {
    res.status(401).json({ success: false, message: 'Authentication required' });
    return;
  }

  try {
    const { payload } = await jwtVerify(token, jwks);

    if (!payload.sub) {
      res.status(401).json({ success: false, message: 'Invalid token payload' });
      return;
    }

    req.auth = {
      userId: payload.sub,
      role:
        payload.role === 'seller' || payload.role === 'admin'
          ? payload.role
          : 'buyer',
    };
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
};

/** Allows only authenticated users with the seller role. */
export const requireSeller: RequestHandler = (req, res, next) => {
  if (req.auth?.role !== 'seller') {
    res.status(403).json({ success: false, message: 'Seller access required' });
    return;
  }
  next();
};
