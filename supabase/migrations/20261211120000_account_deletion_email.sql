/*
  Account deletion confirmation email (docs/specs/account-deletion/SPEC.md,
  issue #99).

  The delete-account Edge Function queues one 'account_deleted' email in
  public.email_outbox just before it deletes the auth user. email_outbox.user_id
  cascades from auth.users, so a row tied to the account would be deleted with
  it. This kind therefore carries no user id at all: only the recipient address
  (captured before the delete) and a payload with no other personal data.

  - user_id becomes nullable; email_outbox_user_shape requires it to be NULL
    for 'account_deleted' and NOT NULL for every other kind, so existing kinds
    are unchanged and a deletion email can never cascade away.
  - The kind check gains 'account_deleted'. email_outbox_program_shape already
    requires to_email and payload.type for every non scan_alert kind.
  - claim_email_outbox needs no change: non scan_alert rows are sent with the
    recipient and payload frozen at queue time.

  Deploy send-alerts (which knows the new kind) before delete-account: the old
  send-alerts fails unknown payloads as bad_payload.

  Reversal: DELETE FROM public.email_outbox WHERE kind = 'account_deleted';
  DROP CONSTRAINT email_outbox_user_shape; restore the kind check from
  20261129200000_free_programs; ALTER COLUMN user_id SET NOT NULL.
*/

ALTER TABLE public.email_outbox ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.email_outbox DROP CONSTRAINT IF EXISTS email_outbox_kind_check;
ALTER TABLE public.email_outbox ADD CONSTRAINT email_outbox_kind_check CHECK (kind IN (
  'scan_alert', 'program_verify', 'program_decision', 'program_renewal', 'program_admin_notice',
  'account_deleted'
));

ALTER TABLE public.email_outbox DROP CONSTRAINT IF EXISTS email_outbox_user_shape;
ALTER TABLE public.email_outbox ADD CONSTRAINT email_outbox_user_shape CHECK (
  (kind = 'account_deleted') = (user_id IS NULL)
);

COMMENT ON COLUMN public.email_outbox.user_id IS
  'Recipient account. NULL only for account_deleted emails, which must outlive the deleted auth user.';
