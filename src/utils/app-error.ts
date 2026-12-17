/**
 * An error with an HTTP status that the error handler can send as-is.
 * Any other thrown error becomes a generic 500 response.
 */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly errors?: Array<{ field: string; message: string }>
  ) {
    super(message);
    this.name = 'AppError';
  }
}
