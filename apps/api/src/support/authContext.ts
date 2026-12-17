import type { Request } from 'express';

import type { UserRole } from '@company/shared';

import { UnauthenticatedError } from './errors.js';

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
}

const usersByRequest = new WeakMap<Request, CurrentUser>();

export function setCurrentUser(req: Request, user: CurrentUser): void {
  usersByRequest.set(req, user);
}

export function getCurrentUser(req: Request): CurrentUser {
  const user = usersByRequest.get(req);
  if (!user) throw new UnauthenticatedError();
  return user;
}
