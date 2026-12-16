import { describe, expect, it } from 'vitest';

import { cn } from '../src/lib/utils';

describe('cn', () => {
  it('merges conditional classes and resolves Tailwind conflicts', () => {
    expect(cn('p-2', undefined, 'p-4')).toBe('p-4');
    expect(cn('text-sm', 'font-semibold')).toBe('text-sm font-semibold');
  });
});
