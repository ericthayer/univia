/*
  Self-serve account deletion log (docs/specs/account-deletion/SPEC.md).

  The delete-account Edge Function writes one row after it deletes an auth
  user, as proof the deletion ran and to reconcile Stripe. It keeps the old
  account id only: no email, name or other personal data, and no foreign key,
  since the user row is already gone.

  Service role only: RLS on, no policies, no grants to anon or authenticated.

  Reversal: DROP TABLE public.account_deletions;
*/

CREATE TABLE IF NOT EXISTS public.account_deletions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  deleted_at timestamptz NOT NULL DEFAULT now(),
  had_open_subscription boolean NOT NULL DEFAULT false,
  stripe_customer_deleted boolean NOT NULL DEFAULT false,
  files_removed integer NOT NULL DEFAULT 0 CHECK (files_removed >= 0)
);

COMMENT ON TABLE public.account_deletions IS
  'One row per self-serve account deletion. Account id only, no personal data. Written by the delete-account Edge Function.';

ALTER TABLE public.account_deletions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_deletions FROM anon, authenticated;
GRANT SELECT, INSERT ON public.account_deletions TO service_role;
