import type { AuthUser } from '../middleware/verify-token.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by the verifyToken middleware after the JWT is verified. */
      auth?: AuthUser;
    }
  }
}

export {};
