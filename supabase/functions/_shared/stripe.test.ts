import { describe, expect, it } from 'vitest';
import { formEncode, isLiveKey } from './stripe';

describe('formEncode', () => {
  it('encodes bracketed keys and skips undefined values', () => {
    expect(formEncode({ 'metadata[user_id]': 'u 1', quantity: 1, active: true, email: undefined }))
      .toBe('metadata%5Buser_id%5D=u+1&quantity=1&active=true');
  });
});

describe('isLiveKey', () => {
  it('recognises live secret and restricted keys only', () => {
    expect(isLiveKey('sk_live_abc')).toBe(true);
    expect(isLiveKey('rk_live_abc')).toBe(true);
    expect(isLiveKey('sk_test_abc')).toBe(false);
    expect(isLiveKey('rk_test_abc')).toBe(false);
  });
});
