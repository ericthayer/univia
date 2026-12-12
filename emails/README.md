# Auth emails

Branded Supabase Auth templates. Edit `source/`, never the generated `.html`.

| Supabase slot | Subject | File |
| --- | --- | --- |
| Confirm signup | Confirm your email for Univia | `confirmation.html` |
| Change Email Address | Confirm your email for Univia | `email_change.html` |
| Reset Password | Reset your Univia password | `reset_password.html` |
| Magic Link | Your Univia sign-in link | `magic_link.html` |
| Invite user | You're invited to Univia | `invite.html` |
| Reauthentication | Your Univia verification code | `reauthentication.html` |

**Guest sign-up uses Change Email Address.** Guests (anonymous users) sign up through
`updateUser({ email, password })`, so Supabase sends them this slot with an empty `{{ .Email }}`.
The template branches on `{{ if .Email }}`: member change copy when set, sign-up copy when empty.

## Commands

```sh
node emails/build.ts                       # regenerate the .html files
npx vitest run emails                      # drift, tags, branches, no HTML comments, dark layers
node emails/preview.ts                     # write preview.html
node emails/screenshots.mjs /tmp/shots     # light-1280, dark-1280, light-390 per template
```

## Paste steps

1. Merge and deploy so `https://univia.help/email/mark.png` and `mark-dark.png` resolve.
2. Supabase Dashboard > Authentication > Emails > Templates.
3. For each row: set the subject, replace the whole body with the file, save.
4. Test a guest sign-up, a fresh sign-up and Forgot password in Gmail and Apple Mail, light and dark.

`EXPIRY` in `source/templates.ts` must match Authentication > Providers > Email > Email OTP Expiration (3600s).
No code fallback is shown in sign-in emails because the app has no code entry step yet.
