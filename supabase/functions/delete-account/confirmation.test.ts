import { describe, expect, it, vi } from 'vitest';
import {
  dropConfirmationEmail,
  type HeldEmailRow,
  holdConfirmationEmail,
  type OutboxApi,
  recipientAddress,
  releaseConfirmationEmail,
} from './confirmation';

const NOW = new Date('2026-12-11T10:00:00Z');

function fakeOutbox(overrides: Partial<OutboxApi> = {}) {
  const outbox = {
    insert: vi.fn<OutboxApi['insert']>(async () => ({ id: 'row-1', error: null })),
    release: vi.fn<OutboxApi['release']>(async () => ({ error: null })),
    remove: vi.fn<OutboxApi['remove']>(async () => ({ error: null })),
    ...overrides,
  };
  return outbox;
}

describe('recipientAddress', () => {
  it('accepts a plain address and trims it', () => {
    expect(recipientAddress('  person@example.com ')).toBe('person@example.com');
  });

  it('rejects missing or malformed addresses', () => {
    expect(recipientAddress(undefined)).toBeNull();
    expect(recipientAddress(null)).toBeNull();
    expect(recipientAddress('')).toBeNull();
    expect(recipientAddress('not an email')).toBeNull();
    expect(recipientAddress(`${'a'.repeat(320)}@example.com`)).toBeNull();
  });
});

describe('holdConfirmationEmail', () => {
  it('queues a held row with no user id and no personal data beyond the address', async () => {
    const outbox = fakeOutbox();
    expect(await holdConfirmationEmail(outbox, 'person@example.com', true, NOW)).toEqual({ ok: true, id: 'row-1' });
    const row = outbox.insert.mock.calls[0][0] as HeldEmailRow;
    expect(row).toEqual({
      user_id: null,
      kind: 'account_deleted',
      to_email: 'person@example.com',
      payload: { type: 'account_deleted', plan_cancelled: true, deleted_at: '2026-12-11T10:00:00.000Z' },
      not_before: 'infinity',
    });
  });

  it('records that there was no paid plan', async () => {
    const outbox = fakeOutbox();
    await holdConfirmationEmail(outbox, 'person@example.com', false, NOW);
    expect(outbox.insert.mock.calls[0][0].payload.plan_cancelled).toBe(false);
  });

  it('skips the email for an account without an address', async () => {
    const outbox = fakeOutbox();
    expect(await holdConfirmationEmail(outbox, undefined, false, NOW)).toEqual({ ok: true, id: null, reason: 'no_email' });
    expect(outbox.insert).not.toHaveBeenCalled();
  });

  it('fails on a database error so the deletion stops and can be retried', async () => {
    const outbox = fakeOutbox({ insert: vi.fn(async () => ({ id: null, error: { code: '23514' } })) });
    expect(await holdConfirmationEmail(outbox, 'person@example.com', false, NOW)).toEqual({ ok: false, code: '23514' });
  });

  it('fails when no row comes back', async () => {
    const outbox = fakeOutbox({ insert: vi.fn(async () => ({ id: null, error: null })) });
    expect(await holdConfirmationEmail(outbox, 'person@example.com', false, NOW)).toEqual({ ok: false, code: 'no_row' });
  });
});

describe('releaseConfirmationEmail', () => {
  it('makes the held row sendable now', async () => {
    const outbox = fakeOutbox();
    expect(await releaseConfirmationEmail(outbox, 'row-1', NOW)).toBe(true);
    expect(outbox.release).toHaveBeenCalledWith('row-1', '2026-12-11T10:00:00.000Z');
  });

  it('retries once, then reports failure', async () => {
    const flaky = fakeOutbox({
      release: vi.fn<OutboxApi['release']>()
        .mockResolvedValueOnce({ error: { code: 'x' } })
        .mockResolvedValueOnce({ error: null }),
    });
    expect(await releaseConfirmationEmail(flaky, 'row-1', NOW)).toBe(true);

    const broken = fakeOutbox({ release: vi.fn(async () => ({ error: { code: 'x' } })) });
    expect(await releaseConfirmationEmail(broken, 'row-1', NOW)).toBe(false);
    expect(broken.release).toHaveBeenCalledTimes(2);
  });
});

describe('dropConfirmationEmail', () => {
  it('removes the held row when the deletion failed', async () => {
    const outbox = fakeOutbox();
    expect(await dropConfirmationEmail(outbox, 'row-1')).toBe(true);
    expect(outbox.remove).toHaveBeenCalledWith('row-1');
  });

  it('reports a failed removal', async () => {
    const outbox = fakeOutbox({ remove: vi.fn(async () => ({ error: { code: 'x' } })) });
    expect(await dropConfirmationEmail(outbox, 'row-1')).toBe(false);
  });
});
