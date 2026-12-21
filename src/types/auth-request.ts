import type { Request } from 'express';

import { AppError } from '../utils/app-error.js';

export type AuthUser = {
  userId: string;
  role: 'buyer' | 'seller' | 'admin';
};

/** Express request carrying the user set by the verifyToken middleware. */
export type AuthRequest = Request & { auth?: AuthUser };

/** The authenticated user, or a 401 error. */
export function authOf(req: Request): AuthUser {
  const auth = (req as AuthRequest).auth;
  if (!auth) throw new AppError(401, 'Authentication required');
  return auth;
}

/** The authenticated user when present (middleware decides how to reject). */
export function optionalAuth(req: Request): AuthUser | undefined {
  return (req as AuthRequest).auth;
}
