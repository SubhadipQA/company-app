import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodError, ZodType } from 'zod';

export interface ValidatedValues {
  params?: unknown;
  query?: unknown;
  body?: unknown;
}

export interface ValidationSchemas {
  params?: ZodType;
  query?: ZodType;
  body?: ZodType;
}

const validatedByRequest = new WeakMap<Request, ValidatedValues>();

export function getValidated(req: Request): ValidatedValues {
  return validatedByRequest.get(req) ?? {};
}

export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      const validated: ValidatedValues = {};

      if (schemas.params) {
        validated.params = schemas.params.parse(req.params);
      }
      if (schemas.query) {
        validated.query = schemas.query.parse(req.query);
      }
      if (schemas.body) {
        const parsedBody = schemas.body.parse(req.body);
        validated.body = parsedBody;
        req.body = parsedBody;
      }

      validatedByRequest.set(req, validated);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function zodIssuesToDetails(error: ZodError): {
  fields: Record<string, string[]>;
} {
  const fields: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
    const existing = fields[key] ?? [];
    existing.push(issue.message);
    fields[key] = existing;
  }
  return { fields };
}
