import { describe, expect, it } from 'vitest';
import { buildAccountDeletedEmail, isAccountPayload, parseAccountPayload } from './account-email';
import { isProgramPayload } from './program-email';

const APP = 'https://univia.help';

describe('parseAccountPayload', () => {
  it('recognises deletion payloads and leaves other kinds alone', () => {
    expect(isAccountPayload({ type: 'account_deleted', plan_cancelled: false })).toBe(true);
    expect(isAccountPayload({ type: 'program_verify' })).toBe(false);
    expect(isAccountPayload({ site_id: 's1', events: [] })).toBe(false);
    expect(isProgramPayload({ type: 'account_deleted', plan_cancelled: false })).toBe(false);
  });

  it('rejects a payload without the plan flag', () => {
    expect(parseAccountPayload({ type: 'account_deleted' })).toBeNull();
    expect(parseAccountPayload({ type: 'account_deleted', plan_cancelled: 'yes' })).toBeNull();
  });

  it('keeps only the known fields', () => {
    expect(parseAccountPayload({ type: 'account_deleted', plan_cancelled: true, deleted_at: '2026-12-11T10:00:00Z', name: 'x' }))
      .toEqual({ type: 'account_deleted', plan_cancelled: true, deleted_at: '2026-12-11T10:00:00Z' });
  });
});

describe('buildAccountDeletedEmail', () => {
  it('states the account and its letters and files were deleted, with the date', () => {
    const email = buildAccountDeletedEmail(parseAccountPayload({ type: 'account_deleted', plan_cancelled: false, deleted_at: '2026-12-11T10:00:00Z' })!, APP);
    expect(email.subject).toBe('Your Univia account was deleted');
    expect(email.text).toContain('permanently deleted on December 11, 2026');
    expect(email.text).toContain('letters and files');
    expect(email.text).not.toMatch(/plan was cancelled/);
    expect(email.text).not.toMatch(/complian(t|ce)|legal/i);
    expect(email.headers).toEqual({});
  });

  it('says a paid plan was cancelled when there was one', () => {
    const email = buildAccountDeletedEmail(parseAccountPayload({ type: 'account_deleted', plan_cancelled: true, deleted_at: null })!, APP);
    expect(email.text).toContain('Your paid plan was cancelled and will not renew.');
    expect(email.text).toContain('permanently deleted, as you asked');
  });

  it('uses the shared card layout with no button', () => {
    const email = buildAccountDeletedEmail({ type: 'account_deleted', plan_cancelled: false, deleted_at: null }, APP);
    expect(email.html).toContain('<h1 style="font-size:20px;line-height:1.3;margin:0 0 12px">Your Univia account was deleted</h1>');
    expect(email.html).toContain('max-width:560px');
    expect(email.html).not.toContain('<a href');
  });
});
