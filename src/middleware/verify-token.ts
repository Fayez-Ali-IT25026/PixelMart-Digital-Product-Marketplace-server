import type { RequestHandler } from 'express';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { Types } from 'mongoose';

import env from '../config/env.js';
import { User } from '../modules/users/user.model.js';

// Better Auth publishes its public signing keys at /api/auth/jwks.
const jwks = createRemoteJWKSet(new URL(`${env.AUTH_URL}/api/auth/jwks`));

export type AuthUser = {
  userId: string;
  role: 'buyer' | 'seller' | 'admin';
};

/**
 * Verifies the Bearer JWT issued by Better Auth (web) using its JWKS,
 * then loads the account from MongoDB. The database is the source of truth:
 * a blocked account or a changed role takes effect immediately, even when an
 * old JWT or an existing session is reused.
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

  let payload: JWTPayload;
  try {
    payload = (await jwtVerify(token, jwks)).payload;
  } catch {
    res.status(401).json({ success: false, message: 'Invalid or expired token' });
    return;
  }

  if (!payload.sub || !Types.ObjectId.isValid(payload.sub)) {
    res.status(401).json({ success: false, message: 'Invalid token payload' });
    return;
  }

  try {
    const user = await User.findById(payload.sub).select('role status').lean();

    if (!user) {
      res.status(401).json({ success: false, message: 'Account not found' });
      return;
    }

    if (user.status === 'blocked') {
      res.status(403).json({
        success: false,
        message: 'Your account has been blocked. Please contact support.',
      });
      return;
    }

    req.auth = {
      userId: payload.sub,
      // The role comes from the database, never from client input.
      role:
        user.role === 'seller' || user.role === 'admin' ? user.role : 'buyer',
    };
    next();
  } catch (error) {
    next(error);
  }
};
