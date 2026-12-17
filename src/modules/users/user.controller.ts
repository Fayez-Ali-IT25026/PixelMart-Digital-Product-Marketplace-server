import type { Request, RequestHandler } from 'express';

import { AppError } from '../../utils/app-error.js';
import { validationErrors } from '../../utils/validation.js';
import * as userService from './user.service.js';
import { changeRoleSchema, listUsersQuerySchema } from './user.validation.js';

function userIdOf(req: Request) {
  const raw = req.params.userId;
  const id = Array.isArray(raw) ? raw[0] : raw;
  if (!id) throw new AppError(400, 'Invalid user id');
  return id;
}

/** GET /api/v1/admin/users - paginated, searchable, filterable user list. */
export const listUsers: RequestHandler = async (req, res) => {
  const parsed = listUsersQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid query parameters');
  }

  const { users, meta } = await userService.listUsers(parsed.data);
  res.status(200).json({ success: true, data: users, meta });
};

/** GET /api/v1/admin/users/:userId - safe profile details. */
export const getUser: RequestHandler = async (req, res) => {
  const user = await userService.getUser(userIdOf(req));
  res.status(200).json({ success: true, data: user });
};

/** PATCH /api/v1/admin/users/:userId/role - change a user's role. */
export const changeRole: RequestHandler = async (req, res) => {
  const parsed = changeRoleSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, 'Invalid role', validationErrors(parsed.error));
  }

  const user = await userService.changeUserRole(userIdOf(req), parsed.data.role);
  res.status(200).json({
    success: true,
    message: 'User role updated',
    data: user,
  });
};

/** PATCH /api/v1/admin/users/:userId/block - block an account. */
export const blockUser: RequestHandler = async (req, res) => {
  const user = await userService.blockUser(userIdOf(req));
  res.status(200).json({
    success: true,
    message: 'User blocked',
    data: user,
  });
};

/** PATCH /api/v1/admin/users/:userId/unblock - restore an account. */
export const unblockUser: RequestHandler = async (req, res) => {
  const user = await userService.unblockUser(userIdOf(req));
  res.status(200).json({
    success: true,
    message: 'User unblocked',
    data: user,
  });
};
