import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

import { BusinessRuleError } from '@company/shared';

import {
  ForbiddenError,
  NotFoundError,
  PasswordChangeRequiredError,
  RateLimitedError,
  UnauthenticatedError,
} from '../support/errors.js';
import { zodIssuesToDetails } from './validate.js';

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION',
        message: 'Request validation failed',
        details: zodIssuesToDetails(err),
      },
    });
    return;
  }

  if (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as { status?: number }).status === 400
  ) {
    res.status(400).json({
      error: {
        code: 'VALIDATION',
        message: 'Invalid JSON body',
        details: {},
      },
    });
    return;
  }

  if (err instanceof BusinessRuleError) {
    res.status(422).json({
      error: {
        code: 'BUSINESS_RULE',
        message: err.message,
        details: err.details,
      },
    });
    return;
  }

  if (err instanceof UnauthenticatedError) {
    res.status(401).json({
      error: { code: 'UNAUTHENTICATED', message: err.message, details: {} },
    });
    return;
  }

  if (err instanceof ForbiddenError) {
    res.status(403).json({
      error: { code: 'FORBIDDEN', message: err.message, details: err.details },
    });
    return;
  }

  if (err instanceof NotFoundError) {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: err.message, details: {} },
    });
    return;
  }

  if (err instanceof PasswordChangeRequiredError) {
    res.status(403).json({
      error: { code: 'PASSWORD_CHANGE_REQUIRED', message: err.message, details: {} },
    });
    return;
  }

  if (err instanceof RateLimitedError) {
    res.status(429).json({
      error: { code: 'RATE_LIMITED', message: err.message, details: {} },
    });
    return;
  }

  if (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: string }).name === 'MulterError'
  ) {
    res.status(422).json({
      error: {
        code: 'BUSINESS_RULE',
        message: 'Logo upload failed',
        details: { reason: (err as { code?: string }).code ?? 'UPLOAD_ERROR' },
      },
    });
    return;
  }

  const logger = req.log;
  if (logger && typeof logger.error === 'function') {
    logger.error({ err }, 'Unhandled request error');
  }

  res.status(500).json({
    error: {
      code: 'INTERNAL',
      message: 'An unexpected error occurred',
      details: {},
    },
  });
};
