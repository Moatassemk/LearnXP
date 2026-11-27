// A small error type so routes can throw and get a consistent JSON body:
// { error: { code, message, fields? } }
export class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export const badRequest = (message, fields) => new HttpError(400, 'BAD_REQUEST', message, fields ? { fields } : {});
export const unauthorized = (message = 'Please sign in again.') => new HttpError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'You do not have access to that.') => new HttpError(403, 'FORBIDDEN', message);
export const notFound = (message = 'Not found.') => new HttpError(404, 'NOT_FOUND', message);
export const conflict = (message, extra) => new HttpError(409, 'CONFLICT', message, extra);

// Mongoose errors we can turn into friendly messages instead of 500s.
export function normalizeError(error) {
  if (error instanceof HttpError) return error;
  if (error?.code === 11000) {
    const field = Object.keys(error.keyPattern || {})[0];
    return new HttpError(409, 'DUPLICATE', field === 'email' ? 'An account with this email already exists.' : 'That value is already taken.', { field });
  }
  if (error?.name === 'ValidationError') {
    return new HttpError(400, 'VALIDATION', 'Some fields need attention.', {
      fields: Object.values(error.errors).map(item => ({ path: item.path, message: item.message })),
    });
  }
  if (error?.name === 'CastError') return new HttpError(400, 'BAD_ID', 'That identifier is not valid.');
  return error;
}

export function errorHandler(error, _req, res, _next) {
  const normalized = normalizeError(error);
  const status = normalized.status || 500;
  if (status >= 500) console.error('[learnxp] Unhandled error:', error);
  res.status(status).json({
    error: {
      code: normalized.code || 'INTERNAL',
      message: status >= 500 ? 'Something went wrong on our side. Please try again.' : normalized.message,
      ...(normalized.extra || {}),
    },
  });
}

export const notFoundHandler = (_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'That endpoint does not exist.' } });
