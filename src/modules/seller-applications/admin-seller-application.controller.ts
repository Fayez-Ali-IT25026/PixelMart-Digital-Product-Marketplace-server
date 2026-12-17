import type { Request, RequestHandler } from 'express';

import { AppError } from '../../utils/app-error.js';
import { validationErrors } from '../../utils/validation.js';
import * as applicationService from './seller-application.service.js';
import {
  listApplicationsQuerySchema,
  rejectApplicationSchema,
} from './seller-application.validation.js';

function authOf(req: Request) {
  if (!req.auth) throw new AppError(401, 'Authentication required');
  return req.auth;
}

function applicationIdOf(req: Request) {
  const raw = req.params.applicationId;
  const id = Array.isArray(raw) ? raw[0] : raw;
  if (!id) throw new AppError(400, 'Invalid application id');
  return id;
}

/** GET /api/v1/admin/sellers */
export const listApplications: RequestHandler = async (req, res) => {
  const parsed = listApplicationsQuerySchema.safeParse(req.query);
  if (!parsed.success) throw new AppError(400, 'Invalid query parameters');

  const { applications, meta } = await applicationService.listApplications(parsed.data);
  res.status(200).json({ success: true, data: applications, meta });
};

/** GET /api/v1/admin/sellers/:applicationId */
export const getApplication: RequestHandler = async (req, res) => {
  const application = await applicationService.getApplication(applicationIdOf(req));
  res.status(200).json({ success: true, data: application });
};

/** PATCH /api/v1/admin/sellers/:applicationId/approve */
export const approveApplication: RequestHandler = async (req, res) => {
  const application = await applicationService.approveApplication(
    applicationIdOf(req),
    authOf(req).userId
  );

  res.status(200).json({
    success: true,
    message: 'Seller application approved',
    data: application,
  });
};

/** PATCH /api/v1/admin/sellers/:applicationId/reject */
export const rejectApplication: RequestHandler = async (req, res) => {
  const parsed = rejectApplicationSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'A rejection reason is required', validationErrors(parsed.error));
  }

  const application = await applicationService.rejectApplication(
    applicationIdOf(req),
    authOf(req).userId,
    parsed.data.reason
  );

  res.status(200).json({
    success: true,
    message: 'Seller application rejected',
    data: application,
  });
};
