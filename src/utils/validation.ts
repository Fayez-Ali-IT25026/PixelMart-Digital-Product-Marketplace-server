import type { ZodError } from 'zod';

/** Flattens a Zod error into the `{ field, message }` shape the API returns. */
export function validationErrors(error: ZodError) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  }));
}
