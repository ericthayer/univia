import { describe, expect, it } from 'vitest';
import { deletionRefusal, isConfirmedRequest } from './decision';

describe('isConfirmedRequest', () => {
  it('accepts only the exact confirmation word', () => {
    expect(isConfirmedRequest({ confirm: 'DELETE' })).toBe(true);
    expect(isConfirmedRequest({ confirm: 'delete' })).toBe(false);
    expect(isConfirmedRequest({ confirm: true })).toBe(false);
    expect(isConfirmedRequest({})).toBe(false);
    expect(isConfirmedRequest(null)).toBe(false);
    expect(isConfirmedRequest(['DELETE'])).toBe(false);
  });
});

describe('deletionRefusal', () => {
  it('lets a regular account delete itself', () => {
    expect(deletionRefusal({ isAnonymous: false, isAdmin: false })).toBeNull();
  });

  it('refuses guest sessions', () => {
    expect(deletionRefusal({ isAnonymous: true, isAdmin: false })).toBe('sign_in_required');
  });

  it('refuses admins so the app keeps an administrator', () => {
    expect(deletionRefusal({ isAnonymous: false, isAdmin: true })).toBe('admin_account');
  });
});
