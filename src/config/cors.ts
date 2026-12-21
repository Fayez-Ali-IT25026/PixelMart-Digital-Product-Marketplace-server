import cors, { type CorsOptions } from 'cors';
import type { RequestHandler } from 'express';

import env from './env.js';

/** Local Next.js dev origins used when CLIENT_ORIGINS is not configured. */
const DEV_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000'];

/**
 * The single source of truth for browser origins allowed to call the API.
 * Production/preview origins come from CLIENT_ORIGINS (comma separated);
 * local development origins stay available outside production.
 */
export const allowedOrigins = [
  ...new Set([
    ...env.CLIENT_ORIGINS,
    ...(env.NODE_ENV === 'production' ? [] : DEV_ORIGINS),
  ]),
];

if (env.NODE_ENV === 'production' && env.CLIENT_ORIGINS.length === 0) {
  console.warn(
    'CLIENT_ORIGINS is not set - browser requests to this API will be blocked by CORS.'
  );
}

function normalizeOrigin(origin: string) {
  return origin.trim().replace(/\/+$/, '');
}

const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // Requests without an Origin header (curl, server-to-server) are not
    // browser CORS requests, so no CORS header is needed.
    if (!origin) {
      callback(null, false);
      return;
    }

    // Reflect the request origin only when it is allowlisted. Never '*',
    // because credentialed requests are enabled.
    callback(null, allowedOrigins.includes(normalizeOrigin(origin)));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type'],
  optionsSuccessStatus: 204,
};

const corsHandler = cors(corsOptions);

/**
 * Rejects unknown browser origins before any route (including auth) runs,
 * then lets the cors package answer preflight requests for allowed origins.
 */
export const corsMiddleware: RequestHandler = (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.includes(normalizeOrigin(origin))) {
    res.status(403).json({ success: false, message: 'Origin not allowed' });
    return;
  }
  corsHandler(req, res, next);
};
