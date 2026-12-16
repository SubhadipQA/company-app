import { describe, expect, it } from 'vitest';

import { parseEnv } from '../src/env.js';

describe('env validation', () => {
  it('refuses to start when required variables are missing', () => {
    expect(() => parseEnv({})).toThrow(/Invalid environment configuration/);
  });
});
