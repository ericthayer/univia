import { describe, expect, it } from 'vitest';
import { buildDirectoryEmail, isDirectoryPayload, parseDirectoryPayload } from './directory-email';
import { isProgramPayload } from './program-email';

const APP = 'https://univia.help';

describe('parseDirectoryPayload', () => {
  it('recognises directory payloads only', () => {
    expect(isDirectoryPayload({ type: 'directory_decision', decision: 'approved' })).toBe(true);
    expect(isProgramPayload({ type: 'directory_decision', decision: 'approved' })).toBe(false);
    expect(isDirectoryPayload({ type: 'program_decision' })).toBe(false);
  });

  it('rejects a decision email without a known decision', () => {
    expect(parseDirectoryPayload({ type: 'directory_decision', decision: 'maybe' })).toBeNull();
  });
});

describe('buildDirectoryEmail', () => {
  it('tells an approved professional when to reconfirm and links to their listing', () => {
    const email = buildDirectoryEmail(
      parseDirectoryPayload({ type: 'directory_decision', decision: 'approved', name: 'Example Counsel', reconfirm_by: '2027-12-12T00:00:00Z' })!,
      APP,
    );
    expect(email.subject).toBe('Your Univia directory listing is live');
    expect(email.text).toContain('Reconfirm by December 12, 2027');
    expect(email.text).toContain(`${APP}/resources/apply`);
  });

  it('carries the reviewer note, escaped in HTML', () => {
    const email = buildDirectoryEmail(
      parseDirectoryPayload({ type: 'directory_decision', decision: 'changes_requested', name: 'X', note: '<b>Add your bar link</b>' })!,
      APP,
    );
    expect(email.text).toContain("Reviewer's note: <b>Add your bar link</b>");
    expect(email.html).toContain('&lt;b&gt;Add your bar link&lt;/b&gt;');
  });

  it('points admins to the review queue and says when it is a re-check', () => {
    const fresh = buildDirectoryEmail(parseDirectoryPayload({ type: 'directory_admin_notice', name: 'Example Audits', category: 'accessibility_auditor' })!, APP);
    expect(fresh.subject).toBe('New directory application: Example Audits');
    expect(fresh.text).toContain('as an accessibility auditor');
    expect(fresh.text).toContain(`${APP}/admin/directory`);
    const again = buildDirectoryEmail(parseDirectoryPayload({ type: 'directory_admin_notice', name: 'Example Audits', resubmission: true })!, APP);
    expect(again.subject).toBe('Directory listing to re-check: Example Audits');
  });
});
