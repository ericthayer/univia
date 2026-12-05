import { describe, expect, it } from 'vitest';
import { routeName } from './routeName';

describe('routeName', () => {
  it('maps paths to route patterns', () => {
    expect(routeName('/')).toBe('/');
    expect(routeName('/audit')).toBe('/audit');
    expect(routeName('/audit/3f1c2b7e-1d2a-4c3b-9e8f-0123456789ab')).toBe('/audit/:id');
    expect(routeName('/verify/record/abc')).toBe('/verify/record/:id');
    expect(routeName('/admin/billing')).toBe('/admin/billing');
  });

  it('scrubs unknown paths', () => {
    expect(routeName('/nope/3f1c2b7e-1d2a-4c3b-9e8f-0123456789ab')).toBe('/nope/:id');
  });
});
