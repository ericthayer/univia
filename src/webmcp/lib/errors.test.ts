import { describe, expect, it } from 'vitest';
import { fromMonitorResult, ToolError, toolError, toolErrorMessage } from './errors';

describe('errors', () => {
  it('unwraps a successful Monitor result', () => {
    expect(fromMonitorResult({ ok: true, value: 3 })).toBe(3);
  });

  it('throws the service message unchanged on failure', () => {
    const message = 'You can ask for one extra scan a day. Weekly scans still run on schedule.';
    expect(() => fromMonitorResult({ ok: false, message })).toThrow(new ToolError(message));
  });

  it('passes tool error messages through and hides others', () => {
    expect(toolErrorMessage(toolError('Sign in first.'))).toBe('Sign in first.');
    expect(toolErrorMessage(new Error('relation "x" does not exist'))).toBe('Something went wrong. Please try again.');
  });
});
