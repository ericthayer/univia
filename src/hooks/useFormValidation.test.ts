import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFormValidation } from './useFormValidation';

describe('useFormValidation', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('clears pending debounce timers on unmount', () => {
    vi.useFakeTimers();
    const { result, unmount } = renderHook(() => useFormValidation({ debounceMs: 300 }));

    act(() => {
      result.current.validateFieldDebounced('url', 'example.com', 'url');
    });
    expect(vi.getTimerCount()).toBe(1);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps one pending timer per field when re-debounced', () => {
    vi.useFakeTimers();
    const { result, unmount } = renderHook(() => useFormValidation({ debounceMs: 300 }));

    act(() => {
      result.current.validateFieldDebounced('url', 'a', 'url');
    });
    act(() => {
      result.current.validateFieldDebounced('url', 'ab', 'url');
    });
    expect(vi.getTimerCount()).toBe(1);

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
