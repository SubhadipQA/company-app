import type { RequestHandler } from 'express';

import { can, type Action } from '@company/shared';

import { getCurrentUser } from '../support/authContext.js';
import { ForbiddenError } from '../support/errors.js';

export function authorize(action: Action): RequestHandler {
  return (req, _res, next) => {
    if (!can(getCurrentUser(req).role, action)) {
      next(new ForbiddenError());
      return;
    }
    next();
  };
}
