import type { RequestHandler } from 'express';

export function originCheck(allowedOrigin: string): RequestHandler {
  return (req, res, next) => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }

    const origin = req.headers.origin;
    if (origin !== allowedOrigin) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Request origin is not allowed',
          details: {},
        },
      });
      return;
    }

    next();
  };
}
