import { BRAND } from './config.ts';
import { ADAPTER as A } from './adapter.ts';
import { esc, renderEmail, strong, type EmailContent } from './layout.ts';

export interface EmailTemplate {
  /** Output file name. */
  file: string;
  /** The provider's name for the slot it gets pasted into. */
  slot: string;
  subject: string;
  /** One line for the preview page: when this email is sent. */
  note: string;
  content: EmailContent;
}

const n = esc(BRAND.productName);
const N = BRAND.productName;
/** Must match Supabase Auth > Providers > Email > "Email OTP Expiration" (default 3600s). Change both together. */
const EXPIRY = '1 hour';
const email = strong(A.tag('email'));
const newEmail = strong(A.tag('newEmail'));
/**
 * Guests (anonymous users) sign up through updateUser({ email, password }), so Supabase sends them the
 * Change Email Address template with an empty {{ .Email }}. Branch on it: real change copy when an old address
 * exists, sign-up copy when it doesn't.
 */
const changeOrSignup = (change: string, signup: string): string => A.ifSet('email', change, signup);

export const TEMPLATES: readonly EmailTemplate[] = [
  {
    file: 'confirmation.html',
    slot: 'Confirm signup',
    subject: `Confirm your email for ${N}`,
    note: 'Sent after a new email sign-up (not a guest upgrade, which uses Change Email Address).',
    content: {
      preheader: `One step left: confirm your email to finish creating your ${N} account.`,
      heading: `Welcome to ${N}`,
      intro: [
        `Thanks for signing up. Confirm ${email} to finish creating your account.`,
        `The link works once and expires in ${EXPIRY}.`,
      ],
      buttonLabel: 'Confirm email',
      safety: `Didn&rsquo;t sign up for ${n}? You can ignore this email and no account will be created.`,
    },
  },
  {
    file: 'email_change.html',
    slot: 'Change Email Address',
    subject: `Confirm your email for ${N}`,
    note: 'Two jobs: a guest finishing sign-up (no current email, shows sign-up copy), or a member changing their email.',
    content: {
      preheader: changeOrSignup(
        `Confirm the change to your ${N} sign-in email.`,
        `One step left: confirm your email to finish creating your ${N} account.`,
      ),
      heading: changeOrSignup('Confirm your email change', `Finish signing up for ${N}`),
      intro: [
        changeOrSignup(
          `A request was made to change your ${n} sign-in email from ${email} to ${newEmail}.`,
          `Thanks for signing up. Confirm ${newEmail} to finish creating your account.`,
        ),
        changeOrSignup(
          `Confirm to finish the change. Until then, you keep signing in with your current email. The link expires in ${EXPIRY}.`,
          `Audits and letters you started as a guest stay with your account. After you confirm, sign in with this email and the password you chose. The link expires in ${EXPIRY}.`,
        ),
      ],
      buttonLabel: changeOrSignup('Confirm change', 'Confirm email'),
      safety: changeOrSignup(
        'Didn&rsquo;t ask for this? Ignore this email and your sign-in email stays the same.',
        `Didn&rsquo;t sign up for ${n}? You can ignore this email and no account will be created.`,
      ),
    },
  },
  {
    file: 'reset_password.html',
    slot: 'Reset Password',
    subject: `Reset your ${N} password`,
    note: 'Sent from Forgot password on the sign-in page.',
    content: {
      preheader: `Choose a new ${N} password. The link expires in ${EXPIRY}.`,
      heading: 'Reset your password',
      intro: [
        `We got a request to reset the password for ${email}. Use the button below to choose a new one.`,
        `The link works once and expires in ${EXPIRY}.`,
      ],
      buttonLabel: 'Choose a new password',
      safety: 'Didn&rsquo;t ask for a reset? Ignore this email and your password stays the same.',
    },
  },
  {
    file: 'magic_link.html',
    slot: 'Magic Link',
    subject: `Your ${N} sign-in link`,
    note: 'Sent when someone signs in with an emailed link instead of a password.',
    content: {
      preheader: `Sign in to ${N}. The link works once and expires in ${EXPIRY}.`,
      heading: `Sign in to ${N}`,
      intro: [`Use the button below to sign in as ${email}. The link works once and expires in ${EXPIRY}.`],
      buttonLabel: `Sign in to ${N}`,
      safety: 'Didn&rsquo;t ask to sign in? You can ignore this email. Nobody can get into your account without this link.',
    },
  },
  {
    file: 'invite.html',
    slot: 'Invite user',
    subject: `You're invited to ${N}`,
    note: 'Sent when an administrator invites someone from the Supabase dashboard.',
    content: {
      preheader: `Accept your invite to set up your ${N} account.`,
      heading: `You're invited to ${N}`,
      intro: [
        `You&rsquo;ve been invited to create a ${n} account with ${email}. Accept the invite to set your password and get started.`,
        `The link works once and expires in ${EXPIRY}.`,
      ],
      buttonLabel: 'Accept invite',
      safety: 'Not expecting this? You can ignore this email and no account will be created.',
    },
  },
  {
    file: 'reauthentication.html',
    slot: 'Reauthentication',
    subject: `Your ${N} verification code`,
    note: 'Code-only. Sent before a sensitive change, such as a new password, when secure password change is on.',
    content: {
      preheader: `Your ${N} verification code. It expires in ${EXPIRY}.`,
      heading: "Confirm it's you",
      intro: [`Enter this code in ${n} to confirm a change to your account. It expires in ${EXPIRY}.`],
      buttonLabel: '',
      codeOnly: true,
      safety: 'Didn&rsquo;t ask for this code? Don&rsquo;t share it with anyone, and change your password from the sign-in page.',
    },
  },
];

export const render = (t: EmailTemplate): string => renderEmail(t.subject, t.content);
