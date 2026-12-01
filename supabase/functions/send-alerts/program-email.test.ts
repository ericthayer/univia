import { describe, expect, it } from 'vitest';
import { buildProgramEmail, isProgramPayload, parseProgramPayload } from './program-email';

const TOKEN = 'a'.repeat(64);
const APP = 'https://univia.help';

describe('parseProgramPayload', () => {
  it('recognises program payloads and leaves scan alerts alone', () => {
    expect(isProgramPayload({ type: 'program_verify', token: TOKEN })).toBe(true);
    expect(isProgramPayload({ site_id: 's1', events: [] })).toBe(false);
  });

  it('rejects a confirmation email without a well-formed token', () => {
    expect(parseProgramPayload({ type: 'program_verify', token: 'abc' })).toBeNull();
    expect(parseProgramPayload({ type: 'program_verify', token: TOKEN })?.track).toBe('educator');
  });
});

describe('buildProgramEmail', () => {
  it('links the confirmation to the app page, not the function', () => {
    const payload = parseProgramPayload({ type: 'program_verify', token: TOKEN, org_name: 'State University' });
    const email = buildProgramEmail(payload!, APP);
    expect(email.subject).toBe('Confirm your school email for Univia');
    expect(email.text).toContain(`${APP}/programs/verify?token=${TOKEN}`);
    expect(email.text).toContain('expires in 48 hours');
  });

  it('states the end date and site count on approval', () => {
    const payload = parseProgramPayload({
      type: 'program_decision', approved: true, track: 'organization', org_name: 'Helping Hands',
      expires_at: '2027-11-29T12:00:00Z', site_limit: 3,
    });
    const email = buildProgramEmail(payload!, APP);
    expect(email.subject).toBe('Your Univia Nonprofit & School plan is active');
    expect(email.text).toContain('until November 29, 2027');
    expect(email.text).toContain('Monitor for 3 sites');
    expect(email.text).not.toMatch(/complian(t|ce)/i);
  });

  it('includes the reviewer note on a decline and escapes it in HTML', () => {
    const payload = parseProgramPayload({
      type: 'program_decision', approved: false, track: 'educator', org_name: 'X', note: '<b>EIN not found</b>',
    });
    const email = buildProgramEmail(payload!, APP);
    expect(email.text).toContain("Reviewer's note: <b>EIN not found</b>");
    expect(email.html).toContain('&lt;b&gt;EIN not found&lt;/b&gt;');
    expect(email.html).not.toContain('<b>EIN');
  });

  it('points renewal reminders and admin notices at the right pages', () => {
    const renewal = buildProgramEmail(parseProgramPayload({ type: 'program_renewal', track: 'educator', expires_at: '2027-01-05T00:00:00Z' })!, APP);
    expect(renewal.subject).toBe('Your Univia Education plan ends January 5, 2027');
    expect(renewal.text).toContain(`${APP}/programs`);
    const notice = buildProgramEmail(parseProgramPayload({ type: 'program_admin_notice', track: 'organization', org_name: 'Helping Hands' })!, APP);
    expect(notice.subject).toBe('New Nonprofit & School plan application: Helping Hands');
    expect(notice.text).toContain(`${APP}/admin/programs`);
  });
});
