import { describe, expect, it } from 'vitest';

import { cn } from './utils';

describe('cn', () => {
  it('joins truthy class names and drops falsy ones', () => {
    const hidden = '';
    expect(cn('a', hidden, undefined, null, 'c')).toBe('a c');
  });

  it('lets later Tailwind classes win over conflicting earlier ones', () => {
    expect(cn('px-2 text-sm', 'px-4')).toBe('text-sm px-4');
  });
});
