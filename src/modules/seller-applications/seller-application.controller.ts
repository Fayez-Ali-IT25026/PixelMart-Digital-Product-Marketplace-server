import type { Request, RequestHandler } from 'express';

import { AppError } from '../../utils/app-error.js';
import { validationErrors } from '../../utils/validation.js';
import * as applicationService from './seller-application.service.js';
import { submitApplicationSchema } from './seller-application.validation.js';

/** req.auth is set by verifyToken on every route that uses this controller. */
function authOf(req: Request) {
  if (!req.auth) throw new AppError(401, 'Authentication required');
  return req.auth;
}

/** POST /api/v1/seller-applications - submit an application. */
export const submitApplication: RequestHandler = async (req, res) => {
  const parsed = submitApplicationSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid application data', validationErrors(parsed.error));
  }

  const auth = authOf(req);
  const application = await applicationService.submitApplication(
    auth.userId,
    auth.role,
    parsed.data
  );

  res.status(201).json({
    success: true,
    message: 'Seller application submitted',
    data: application,
  });
};

/** GET /api/v1/seller-applications/me - the signed-in user's latest status. */
export const getMyApplication: RequestHandler = async (req, res) => {
  const application = await applicationService.getMyApplication(authOf(req).userId);
  res.status(200).json({ success: true, data: application });
};
