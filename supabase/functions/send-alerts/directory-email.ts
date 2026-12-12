// Builds the professional directory emails: the decision sent to a listing's
// owner and the notice sent to admins when a listing needs review. Queued by
// the professional_resources trigger (20261212200000_directory_emails). Pure,
// so it is tested without a network.

import { type ProgramEmail, renderSimpleEmail } from './program-email.ts';

export type DirectoryEmailType = 'directory_decision' | 'directory_admin_notice';
export type DirectoryDecision = 'approved' | 'changes_requested' | 'rejected' | 'suspended';

export interface DirectoryPayload {
  type: DirectoryEmailType;
  name: string;
  decision: DirectoryDecision | null;
  note: string | null;
  reconfirm_by: string | null;
  category: string | null;
  resubmission: boolean;
}

const TYPES: readonly DirectoryEmailType[] = ['directory_decision', 'directory_admin_notice'];
const DECISIONS: readonly DirectoryDecision[] = ['approved', 'changes_requested', 'rejected', 'suspended'];

const CATEGORY_LABELS: Record<string, string> = {
  ada_attorney: 'ADA defense attorney',
  accessibility_auditor: 'accessibility auditor',
  remediation_developer: 'remediation developer',
  accessibility_consultant: 'accessibility consultant',
};

function formatDate(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/** True when the outbox payload belongs to a directory email. */
export function isDirectoryPayload(value: unknown): boolean {
  return Boolean(value && typeof value === 'object' && TYPES.includes((value as { type?: DirectoryEmailType }).type as DirectoryEmailType));
}

/** Narrows the trigger's payload; returns null if it is not shaped as expected. */
export function parseDirectoryPayload(value: unknown): DirectoryPayload | null {
  if (!isDirectoryPayload(value)) return null;
  const raw = value as Record<string, unknown>;
  const type = raw.type as DirectoryEmailType;
  const decision = DECISIONS.includes(raw.decision as DirectoryDecision) ? (raw.decision as DirectoryDecision) : null;
  if (type === 'directory_decision' && !decision) return null;
  return {
    type,
    name: typeof raw.name === 'string' ? raw.name.slice(0, 120) : '',
    decision,
    note: typeof raw.note === 'string' && raw.note.trim() ? raw.note.slice(0, 500) : null,
    reconfirm_by: typeof raw.reconfirm_by === 'string' ? raw.reconfirm_by : null,
    category: typeof raw.category === 'string' ? raw.category : null,
    resubmission: raw.resubmission === true,
  };
}

export function buildDirectoryEmail(payload: DirectoryPayload, appUrl: string): ProgramEmail {
  const listing = payload.name ? `the listing for ${payload.name}` : 'your listing';
  const manageUrl = `${appUrl}/resources/apply`;
  const note = payload.note ? [`Reviewer's note: ${payload.note}`] : [];

  if (payload.type === 'directory_admin_notice') {
    const kind = payload.category ? CATEGORY_LABELS[payload.category] ?? 'professional' : 'professional';
    return renderSimpleEmail({
      subject: `${payload.resubmission ? 'Directory listing to re-check' : 'New directory application'}${payload.name ? `: ${payload.name}` : ''}`,
      paragraphs: [
        payload.resubmission
          ? `${payload.name || 'A listing'} (${kind}) changed and is waiting for review again.`
          : `${payload.name || 'A professional'} applied to the directory as an ${kind}. It is waiting for review.`,
      ],
      action: { label: 'Review listings', url: `${appUrl}/admin/directory` },
      footer: 'You get this email because you are a Univia admin.',
    });
  }

  switch (payload.decision) {
    case 'approved': {
      const until = formatDate(payload.reconfirm_by);
      return renderSimpleEmail({
        subject: 'Your Univia directory listing is live',
        paragraphs: [
          `We checked your credentials, and ${listing} is now in the Univia professional directory.`,
          `Listings are reconfirmed once a year${until ? `. Reconfirm by ${until} to stay listed` : ''}. We will remind you on the listing page.`,
          ...note,
        ],
        action: { label: 'Manage your listing', url: manageUrl },
        footer: 'Listings are free and are not an endorsement. Questions? Reply to this email.',
      });
    }
    case 'changes_requested':
      return renderSimpleEmail({
        subject: 'Your Univia directory listing needs a change',
        paragraphs: [
          `We reviewed ${listing} and need a change before we can list it.`,
          ...note,
          'Update the form and submit it again. It goes back to the review queue.',
        ],
        action: { label: 'Update your listing', url: manageUrl },
        footer: 'Questions? Reply to this email.',
      });
    case 'suspended':
      return renderSimpleEmail({
        subject: 'Your Univia directory listing is paused',
        paragraphs: [`We have hidden ${listing} from the directory for now.`, ...note, 'Reply to this email to sort it out.'],
        action: null,
        footer: 'Listings are free and are not an endorsement.',
      });
    case 'rejected':
    default:
      return renderSimpleEmail({
        subject: 'Your Univia directory application',
        paragraphs: [`We could not approve ${listing}.`, ...note, 'You can apply again with more details.'],
        action: { label: 'See your application', url: manageUrl },
        footer: 'Questions? Reply to this email.',
      });
  }
}
