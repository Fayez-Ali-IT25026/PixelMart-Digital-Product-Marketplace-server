import type { ErrorRequestHandler, RequestHandler } from 'express';

import env from '../config/env.js';
import { AppError } from '../utils/app-error.js';

/** 404 for unknown routes. */
export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
};

/** Central error handler - every thrown error ends up here. */
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
      ...(error.errors ? { errors: error.errors } : {}),
    });
    return;
  }

  // Malformed JSON from express.json() is a client error, not a server one.
  if (
    error instanceof SyntaxError &&
    (error as { status?: number }).status === 400
  ) {
    res.status(400).json({ success: false, message: 'Invalid JSON body' });
    return;
  }

  console.error('Unhandled error:', error);
  res.status(500).json({
    success: false,
    message: 'Internal server error',
    ...(env.NODE_ENV === 'development' && error instanceof Error
      ? { detail: error.message }
      : {}),
  });
};
