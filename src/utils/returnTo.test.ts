import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearReturnTo, consumeReturnTo, isSafeReturnPath, peekReturnTo, setReturnTo } from './returnTo';

describe('returnTo', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  it('accepts app paths only', () => {
    expect(isSafeReturnPath('/advent?code=ABC')).toBe(true);
    expect(isSafeReturnPath('//evil.example')).toBe(false);
    expect(isSafeReturnPath('/\\evil.example')).toBe(false);
    expect(isSafeReturnPath('https://evil.example')).toBe(false);
    expect(isSafeReturnPath(42)).toBe(false);
  });

  it('returns the stored path once', () => {
    setReturnTo('/advent?code=ABC');
    expect(consumeReturnTo()).toBe('/advent?code=ABC');
    expect(consumeReturnTo()).toBe('/');
  });

  it('ignores unsafe and stale values', () => {
    setReturnTo('//evil.example');
    expect(consumeReturnTo('/home')).toBe('/home');
    localStorage.setItem('univia.returnTo', JSON.stringify({ path: '/advent', at: Date.now() - 2 * 60 * 60 * 1000 }));
    expect(consumeReturnTo()).toBe('/');
    localStorage.setItem('univia.returnTo', 'not json');
    expect(consumeReturnTo()).toBe('/');
  });
});

describe('peekReturnTo and clearReturnTo', () => {
  it('peek leaves the path for the confirmation sign-in, clear removes it', () => {
    setReturnTo('/advent?code=ABC');
    expect(peekReturnTo()).toBe('/advent?code=ABC');
    expect(peekReturnTo()).toBe('/advent?code=ABC');
    clearReturnTo();
    expect(peekReturnTo()).toBe('/');
  });
});
