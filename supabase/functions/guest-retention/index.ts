import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createRequestId } from '../_shared/http.ts';
import { getSupabaseKey } from '../_shared/supabase-keys.ts';
import { withErrorReporting } from '../_shared/error-reporting.ts';
import { isAuthorizedWorkerCall } from '../scan-worker/worker-auth.ts';
import { type ExpiredLetter, type RetentionDb, runGuestRetention } from './retention.ts';

// Deletes guest data past the 30-day retention rule (#95, decided in #72).
// Called hourly by pg_cron (public.run_guest_retention) only while expired
// guest letters or idle empty guests are waiting. Uses the scan worker's
// shared secret. Expired guest audits are purged in SQL by the same cron run.

const LETTER_BUCKET = 'demand-letters';
const BATCH = 50;
/** Stop starting new batches after this, well inside the 120 s pg_net timeout. */
const TIME_BUDGET_MS = 40_000;

function json(body: Record<string, unknown>, status: number, requestId: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Request-ID': requestId },
  });
}

Deno.serve(withErrorReporting('guest-retention', async (req: Request) => {
  const requestId = createRequestId();
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, requestId);

  if (!isAuthorizedWorkerCall(Deno.env.get('SCAN_WORKER_SECRET'), req.headers.get('x-scan-worker-secret'))) {
    console.warn({ event: 'guest_retention_rejected', requestId, reason: 'bad_secret' });
    return json({ error: 'Unauthorized' }, 401, requestId);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = getSupabaseKey('SUPABASE_SECRET_KEYS');
  if (!supabaseUrl || !serviceKey) {
    console.error({ event: 'guest_retention_configuration_error', requestId });
    return json({ error: 'Unavailable' }, 503, requestId);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });

  const db: RetentionDb = {
    listExpiredLetters: async (limit) => {
      const { data, error } = await admin.rpc('list_expired_guest_letters', { p_limit: limit });
      return { data: (data ?? null) as ExpiredLetter[] | null, error };
    },
    deleteLetters: async (ids) => {
      const { data, error } = await admin.rpc('delete_expired_guest_letters', { p_letter_ids: ids });
      return { data: typeof data === 'number' ? data : null, error };
    },
    listIdleGuests: async (limit) => {
      const { data, error } = await admin.rpc('list_idle_empty_guests', { p_limit: limit });
      return { data: (data ?? null) as Array<{ user_id: string }> | null, error };
    },
    deleteGuests: async (ids) => {
      const { data, error } = await admin.rpc('delete_idle_empty_guests', { p_user_ids: ids });
      return { data: typeof data === 'number' ? data : null, error };
    },
  };

  const startedAt = Date.now();
  const result = await runGuestRetention(db, admin.storage.from(LETTER_BUCKET), {
    batch: BATCH,
    outOfTime: () => Date.now() - startedAt > TIME_BUDGET_MS,
  });

  // Counts only: no ids, paths or emails in the log.
  const log = { event: 'guest_retention_run', requestId, ...result, ms: Date.now() - startedAt };
  if (result.error) {
    console.error(log);
    return json({ error: result.error, ...result }, 500, requestId);
  }
  console.info(log);
  return json({ ok: true, ...result }, 200, requestId);
}));
