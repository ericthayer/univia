// Builds the free-plan emails (Education, Nonprofit & School): the school email
// confirmation link, the decision, the renewal reminder and the notice to
// admins. Pure, so it is tested without a network. Everything from the
// database is escaped before it goes into HTML.

export type ProgramEmailType = 'program_verify' | 'program_decision' | 'program_renewal' | 'program_admin_notice';
export type ProgramTrack = 'educator' | 'organization';

export interface ProgramPayload {
  type: ProgramEmailType;
  track: ProgramTrack | null;
  org_name: string;
  token: string | null;
  approved: boolean;
  note: string | null;
  expires_at: string | null;
  site_limit: number | null;
}

export interface ProgramEmail {
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
}

const TYPES: readonly ProgramEmailType[] = ['program_verify', 'program_decision', 'program_renewal', 'program_admin_notice'];

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (char) => ESCAPES[char]);

export const PROGRAM_NAME: Record<ProgramTrack, string> = {
  educator: 'Education plan',
  organization: 'Nonprofit & School plan',
};

const planName = (track: ProgramTrack | null): string => (track ? PROGRAM_NAME[track] : 'free plan');

function formatDate(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/** True when the outbox payload belongs to a program email. */
export function isProgramPayload(value: unknown): boolean {
  return Boolean(value && typeof value === 'object' && TYPES.includes((value as { type?: ProgramEmailType }).type as ProgramEmailType));
}

/** Narrows the RPC's payload; returns null if it is not shaped as expected. */
export function parseProgramPayload(value: unknown): ProgramPayload | null {
  if (!isProgramPayload(value)) return null;
  const raw = value as Record<string, unknown>;
  const type = raw.type as ProgramEmailType;
  const token = typeof raw.token === 'string' && /^[0-9a-f]{64}$/.test(raw.token) ? raw.token : null;
  if (type === 'program_verify' && !token) return null;
  const track = raw.track === 'educator' || raw.track === 'organization' ? raw.track : null;
  return {
    type,
    track: type === 'program_verify' ? 'educator' : track,
    org_name: typeof raw.org_name === 'string' ? raw.org_name.slice(0, 160) : '',
    token,
    approved: raw.approved === true,
    note: typeof raw.note === 'string' && raw.note.trim() ? raw.note.slice(0, 500) : null,
    expires_at: typeof raw.expires_at === 'string' ? raw.expires_at : null,
    site_limit: typeof raw.site_limit === 'number' ? raw.site_limit : null,
  };
}

export interface Content {
  subject: string;
  paragraphs: string[];
  action: { label: string; url: string } | null;
  footer: string;
}

function content(payload: ProgramPayload, appUrl: string): Content {
  const plan = planName(payload.track);
  const org = payload.org_name;
  const programsUrl = `${appUrl}/programs`;

  switch (payload.type) {
    case 'program_verify':
      return {
        subject: 'Confirm your school email for Univia',
        paragraphs: [
          `Someone asked to use this address to join Univia's free ${plan}${org ? ` for ${org}` : ''}.`,
          'Confirm it with the button below. The link works once and expires in 48 hours.',
        ],
        action: { label: 'Confirm school email', url: `${appUrl}/programs/verify?token=${payload.token}` },
        footer: 'If you did not ask for this, ignore this email. Nothing changes until the link is used.',
      };
    case 'program_decision': {
      if (payload.approved) {
        const sites = payload.site_limit === 1 ? '1 site' : `${payload.site_limit ?? 1} sites`;
        const until = formatDate(payload.expires_at);
        return {
          subject: `Your Univia ${plan} is active`,
          paragraphs: [
            `Your free ${plan}${org ? ` for ${org}` : ''} is active${until ? ` until ${until}` : ''}.`,
            `It includes Monitor for ${sites}: weekly scans, alerts, the fix tracker, the Accessibility Remediation Record and the statement generator.`,
            'We will remind you 30 days before it ends so you can renew.',
          ],
          action: { label: 'Open Monitor', url: `${appUrl}/monitor` },
          footer: 'Automated checks find some accessibility issues, not all of them. Univia does not provide legal advice.',
        };
      }
      return {
        subject: `Your Univia ${plan} application`,
        paragraphs: [
          `We could not approve the ${plan} application${org ? ` for ${org}` : ''}.`,
          ...(payload.note ? [`Reviewer's note: ${payload.note}`] : []),
          'You can apply again with more details, and your free account keeps working as before.',
        ],
        action: { label: 'See your application', url: programsUrl },
        footer: 'Questions? Reply to this email.',
      };
    }
    case 'program_renewal': {
      const until = formatDate(payload.expires_at);
      return {
        subject: `Your Univia ${plan} ends ${until || 'soon'}`,
        paragraphs: [
          `Your free ${plan}${org ? ` for ${org}` : ''} ends ${until ? `on ${until}` : 'soon'}.`,
          'Renew in a minute to keep Monitor running. If it ends, your account goes back to Free and keeps its sites and history.',
        ],
        action: { label: 'Renew now', url: programsUrl },
        footer: 'Free plans are renewed every 12 months.',
      };
    }
    case 'program_admin_notice':
      return {
        subject: `New ${plan} application${org ? `: ${org}` : ''}`,
        paragraphs: [`${org || 'An applicant'} applied for the ${plan}. It is waiting for review.`],
        action: { label: 'Review applications', url: `${appUrl}/admin/programs` },
        footer: 'You get this email because you are a Univia admin.',
      };
  }
}

export function buildProgramEmail(payload: ProgramPayload, appUrl: string): ProgramEmail {
  return renderSimpleEmail(content(payload, appUrl));
}

/** A one-card email: heading, paragraphs, optional button, small footer. Shared with account-email.ts. */
export function renderSimpleEmail({ subject, paragraphs, action, footer }: Content): ProgramEmail {
  const text = [
    ...paragraphs.flatMap((paragraph) => [paragraph, '']),
    ...(action ? [`${action.label}: ${action.url}`, ''] : []),
    footer,
  ].join('\n') + '\n';

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px;background:#f6f6f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#111">
  <main style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e2e2;border-radius:12px;padding:24px">
    <h1 style="font-size:20px;line-height:1.3;margin:0 0 12px">${escapeHtml(subject)}</h1>
    ${paragraphs.map((paragraph) => `<p style="font-size:15px;line-height:1.5;margin:0 0 16px">${escapeHtml(paragraph)}</p>`).join('\n    ')}
    ${action ? `<p style="margin:0 0 24px"><a href="${escapeHtml(action.url)}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:12px 20px;border-radius:16px;font-size:15px">${escapeHtml(action.label)}</a></p>` : ''}
    <p style="font-size:13px;line-height:1.5;color:#555;margin:0">${escapeHtml(footer)}</p>
  </main>
</body>
</html>
`;

  return { subject, html, text, headers: {} };
}
