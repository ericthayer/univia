import { describe, expect, it } from 'vitest';
import { parseConfirmResult, readProgramToken } from './token';

const post = (body: unknown, type = 'application/json') =>
  new Request('https://x.test/program-verify', { method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(body) });

describe('readProgramToken', () => {
  it('accepts a 64-character hex token from JSON', async () => {
    expect(await readProgramToken(post({ token: 'f'.repeat(64) }))).toBe('f'.repeat(64));
  });

  it('rejects anything else', async () => {
    expect(await readProgramToken(post({ token: 'F'.repeat(64) }))).toBeNull();
    expect(await readProgramToken(post({ token: 'f'.repeat(63) }))).toBeNull();
    expect(await readProgramToken(post({ token: 'f'.repeat(64) }, 'text/plain'))).toBeNull();
  });
});

describe('parseConfirmResult', () => {
  it('maps unknown results to invalid', () => {
    expect(parseConfirmResult('approved')).toBe('approved');
    expect(parseConfirmResult('something')).toBe('invalid');
    expect(parseConfirmResult(null)).toBe('invalid');
  });
});
