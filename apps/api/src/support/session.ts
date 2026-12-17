import type { Request } from 'express';
import type { Session } from 'express-session';

export const SESSION_COOKIE_NAME = 'company.sid';
export const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;

interface AppSessionData {
  userId?: number;
}

export function getSessionUserId(req: Request): number | undefined {
  return (req.session as (Session & AppSessionData) | undefined)?.userId;
}

export function setSessionUserId(req: Request, userId: number): void {
  (req.session as Session & AppSessionData).userId = userId;
}

export function clearSessionUserId(req: Request): void {
  const session = req.session as (Session & AppSessionData) | undefined;
  if (session) delete session.userId;
}
