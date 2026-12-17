import { z } from 'zod';

import { USER_ROLES, USER_STATUSES } from './user.interface.js';

export const listUsersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  role: z.enum(USER_ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export const changeRoleSchema = z.object({
  role: z.enum(USER_ROLES, { error: 'Role must be admin, seller or buyer' }),
});
