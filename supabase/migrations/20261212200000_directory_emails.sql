/*
  Professional directory emails (PR 3). A trigger on professional_resources
  queues them through the existing email_outbox and send-alerts function:

  - directory_admin_notice, to every active admin, when a listing enters
    pending_review (a new application, a resubmission after changes were
    requested, or an edit to a vetted fact of a live listing).
  - directory_decision, to the listing owner, when an admin approves (or
    reinstates), asks for changes, rejects or suspends it.

  Owner withdrawals, cosmetic edits and reconfirmations send nothing.

  Deploy send-alerts with directory-email.ts BEFORE running this, or emails
  queued in between fail as bad_payload.

  Reversal: DROP TRIGGER professional_resources_emails ON
  public.professional_resources; DROP FUNCTION
  public.professional_resources_queue_emails(); DELETE FROM email_outbox WHERE
  kind LIKE 'directory_%'; restore the kind check from 20261211120000.
*/

ALTER TABLE public.email_outbox DROP CONSTRAINT IF EXISTS email_outbox_kind_check;
ALTER TABLE public.email_outbox ADD CONSTRAINT email_outbox_kind_check CHECK (kind IN (
  'scan_alert', 'program_verify', 'program_decision', 'program_renewal', 'program_admin_notice',
  'account_deleted', 'directory_decision', 'directory_admin_notice'
));

CREATE OR REPLACE FUNCTION public.professional_resources_queue_emails()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin record;
  v_owner_email text;
BEGIN
  IF NEW.status = 'pending_review' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'pending_review') THEN
    FOR v_admin IN
      SELECT profiles.id, users.email
      FROM public.user_profiles AS profiles
      JOIN auth.users AS users ON users.id = profiles.id
      WHERE profiles.is_admin AND profiles.status = 'active' AND users.email IS NOT NULL
    LOOP
      PERFORM public.queue_program_email(v_admin.id, 'directory_admin_notice', v_admin.email, jsonb_build_object(
        'name', NEW.name,
        'category', NEW.category,
        'resubmission', TG_OP = 'UPDATE'
      ));
    END LOOP;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
    AND NEW.status IN ('approved', 'changes_requested', 'rejected', 'suspended')
    AND OLD.status IS DISTINCT FROM NEW.status
  THEN
    SELECT email INTO v_owner_email FROM auth.users WHERE id = NEW.owner_user_id;
    PERFORM public.queue_program_email(NEW.owner_user_id, 'directory_decision', v_owner_email, jsonb_build_object(
      'decision', NEW.status,
      'name', NEW.name,
      'note', NEW.review_note,
      'reconfirm_by', NEW.reconfirm_by
    ));
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.professional_resources_queue_emails() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS professional_resources_emails ON public.professional_resources;
CREATE TRIGGER professional_resources_emails
  AFTER INSERT OR UPDATE OF status ON public.professional_resources
  FOR EACH ROW EXECUTE FUNCTION public.professional_resources_queue_emails();
