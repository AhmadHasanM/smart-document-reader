import type { ErrorHandler } from 'hono';
import { error as errorResponse } from '../utils/response';

export const errorHandler: ErrorHandler = (err, c) => {
  console.error(`[Error] ${err.message}`, err.stack);

  if (err instanceof SyntaxError) {
    return errorResponse('VALIDATION_ERROR', 'Invalid JSON payload', 400);
  }

  return errorResponse(
    'INTERNAL_ERROR',
    'An internal error occurred',
    500,
  );
};
