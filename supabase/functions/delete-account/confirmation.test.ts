import { describe, expect, it, vi } from 'vitest';
import {
  type AccountDeletedPayload,
  type HeldEmailRow,
  holdConfirmationEmail,
  type OutboxApi,
  recipientAddress,
  releaseConfirmationEmail,
  settleFailedAttempt,
} from './confirmation';

const NOW = new Date('2026-12-11T10:00:00Z');

function fakeOutbox(overrides: Partial<OutboxApi> = {}) {
  const outbox = {
    findHeld: vi.fn<OutboxApi['findHeld']>(async () => ({ rows: [], error: null })),
    setPayload: vi.fn<OutboxApi['setPayload']>(async () => ({ error: null })),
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
    expect(await holdConfirmationEmail(outbox, 'person@example.com', true, NOW))
      .toEqual({ ok: true, id: 'row-1', planCancelled: true });
    expect(outbox.findHeld).toHaveBeenCalledWith('person@example.com');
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

  it('reuses a held row from a failed attempt and keeps its plan_cancelled', async () => {
    const outbox = fakeOutbox({
      findHeld: vi.fn(async () => ({
        rows: [{ id: 'old', payload: { type: 'account_deleted', plan_cancelled: true, deleted_at: 'x' } }],
        error: null,
      })),
    });
    expect(await holdConfirmationEmail(outbox, 'person@example.com', false, NOW))
      .toEqual({ ok: true, id: 'old', planCancelled: true });
    expect(outbox.insert).not.toHaveBeenCalled();
    expect(outbox.setPayload).toHaveBeenCalledWith('old', {
      type: 'account_deleted', plan_cancelled: true, deleted_at: '2026-12-11T10:00:00.000Z',
    });
  });

  it('fails when the held-row lookup or update fails', async () => {
    const lookup = fakeOutbox({ findHeld: vi.fn(async () => ({ rows: [], error: { code: 'XX000' } })) });
    expect(await holdConfirmationEmail(lookup, 'person@example.com', false, NOW)).toEqual({ ok: false, code: 'XX000' });
    expect(lookup.insert).not.toHaveBeenCalled();

    const update = fakeOutbox({
      findHeld: vi.fn(async () => ({ rows: [{ id: 'old', payload: {} }], error: null })),
      setPayload: vi.fn(async () => ({ error: { code: '40001' } })),
    });
    expect(await holdConfirmationEmail(update, 'person@example.com', true, NOW)).toEqual({ ok: false, code: '40001' });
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

describe('settleFailedAttempt', () => {
  it('drops a held row that has nothing to remember', async () => {
    const outbox = fakeOutbox();
    expect(await settleFailedAttempt(outbox, { id: 'row-1', planCancelled: false })).toBe(true);
    expect(outbox.remove).toHaveBeenCalledWith('row-1');
  });

  it('keeps (still held, never sent) a row that says the plan was cancelled', async () => {
    const outbox = fakeOutbox();
    expect(await settleFailedAttempt(outbox, { id: 'row-1', planCancelled: true })).toBe(true);
    expect(outbox.remove).not.toHaveBeenCalled();
    expect(outbox.release).not.toHaveBeenCalled();
  });

  it('reports a failed removal', async () => {
    const outbox = fakeOutbox({ remove: vi.fn(async () => ({ error: { code: 'x' } })) });
    expect(await settleFailedAttempt(outbox, { id: 'row-1', planCancelled: false })).toBe(false);
  });
});

// In-memory email_outbox, to replay the delete-account steps across attempts.
function memoryOutbox() {
  const rows = new Map<string, { to: string; payload: AccountDeletedPayload; notBefore: string }>();
  let next = 0;
  const api: OutboxApi = {
    findHeld: async (to) => ({
      rows: [...rows].filter(([, r]) => r.to === to && r.notBefore === 'infinity').map(([id, r]) => ({ id, payload: r.payload })),
      error: null,
    }),
    setPayload: async (id, payload) => {
      rows.get(id)!.payload = payload;
      return { error: null };
    },
    insert: async (row) => {
      next += 1;
      rows.set(`row-${next}`, { to: row.to_email, payload: row.payload, notBefore: row.not_before });
      return { id: `row-${next}`, error: null };
    },
    release: async (id, notBefore) => {
      rows.get(id)!.notBefore = notBefore;
      return { error: null };
    },
    remove: async (id) => {
      rows.delete(id);
      return { error: null };
    },
  };
  return { api, rows };
}

describe('retry after a partial deletion (review: plan_cancelled lost on retry)', () => {
  it('Stripe delete succeeds, storage fails, webhook marks the plan canceled, retry: email still says plan cancelled', async () => {
    const { api, rows } = memoryOutbox();

    // Attempt 1: open plan. Row held before Stripe; Stripe customer deleted; storage cleanup fails.
    const first = await holdConfirmationEmail(api, 'person@example.com', true, NOW);
    if (!first.ok || first.id === null) throw new Error('expected a held row');
    expect(await settleFailedAttempt(api, first)).toBe(true);

    // Meanwhile customer.subscription.deleted marks the plan canceled, so the
    // retry's open-subscription read is empty.
    const hadOpenSubscriptionOnRetry = false;

    // Attempt 2 succeeds: reuses the held row, auth user deleted, row released.
    const retry = await holdConfirmationEmail(api, 'person@example.com', hadOpenSubscriptionOnRetry, NOW);
    if (!retry.ok || retry.id === null) throw new Error('expected a held row');
    expect(retry.id).toBe(first.id);
    expect(await releaseConfirmationEmail(api, retry.id, NOW)).toBe(true);

    expect(rows.size).toBe(1);
    expect(rows.get(retry.id)).toEqual({
      to: 'person@example.com',
      payload: { type: 'account_deleted', plan_cancelled: true, deleted_at: '2026-12-11T10:00:00.000Z' },
      notBefore: '2026-12-11T10:00:00.000Z',
    });
  });

  it('a failed attempt with no plan leaves no held row behind', async () => {
    const { api, rows } = memoryOutbox();
    const first = await holdConfirmationEmail(api, 'person@example.com', false, NOW);
    if (!first.ok || first.id === null) throw new Error('expected a held row');
    await settleFailedAttempt(api, first);
    expect(rows.size).toBe(0);
  });
});
