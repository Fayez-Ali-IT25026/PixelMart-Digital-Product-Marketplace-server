import type { Request, RequestHandler } from 'express';

import { AppError } from '../../utils/app-error.js';
import { optionalAuth } from '../../types/auth-request.js';
import { validationErrors } from '../../utils/validation.js';
import * as profileService from './profile.service.js';
import { updateProfileSchema } from './profile.validation.js';

/** The id always comes from the verified token, never from the request. */
function userIdOf(req: Request) {
  const userId = optionalAuth(req)?.userId;
  if (!userId) throw new AppError(401, 'Authentication required');
  return userId;
}

/** GET /api/v1/profile */
export const getProfile: RequestHandler = async (req, res) => {
  const profile = await profileService.getProfile(userIdOf(req));
  res.status(200).json({ success: true, data: profile });
};

/** PATCH /api/v1/profile */
export const updateProfile: RequestHandler = async (req, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid profile data', validationErrors(parsed.error));
  }

  const profile = await profileService.updateProfile(userIdOf(req), parsed.data);
  res.status(200).json({
    success: true,
    message: 'Profile updated',
    data: profile,
  });
};
