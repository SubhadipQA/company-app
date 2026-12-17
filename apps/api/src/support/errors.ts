export class UnauthenticatedError extends Error {
  constructor(message = 'Authentication required') {
    super(message);
    this.name = 'UnauthenticatedError';
  }
}

export class ForbiddenError extends Error {
  readonly details: Record<string, unknown>;

  constructor(message = 'You are not allowed to perform this action', details = {}) {
    super(message);
    this.name = 'ForbiddenError';
    this.details = details;
  }
}

export class NotFoundError extends Error {
  constructor(message = 'Resource not found') {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class RateLimitedError extends Error {
  constructor(message = 'Too many requests') {
    super(message);
    this.name = 'RateLimitedError';
  }
}

export class PasswordChangeRequiredError extends Error {
  constructor(message = 'You must change your password before continuing') {
    super(message);
    this.name = 'PasswordChangeRequiredError';
  }
}
