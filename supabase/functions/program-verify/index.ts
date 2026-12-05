import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createRequestId, getAllowedOrigins, getCorsHeaders, jsonResponse } from '../_shared/http.ts';
import { getSupabaseKey } from '../_shared/supabase-keys.ts';
import { parseConfirmResult, readProgramToken } from './token.ts';
import { withErrorReporting } from '../_shared/error-reporting.ts';

// Confirms a school email for the free Education plan. The app's
// /programs/verify page posts the token from the email after the person
// presses Confirm, so link scanners in mail clients cannot use it. No sign-in:
// the token proves control of the address and names the application.

Deno.serve(withErrorReporting('program-verify', async (req: Request) => {
  const requestId = createRequestId();
  const allowedOrigins = getAllowedOrigins(Deno.env.get('ALLOWED_ORIGINS'));

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: getCorsHeaders(req, allowedOrigins, requestId) });
  if (req.method !== 'POST') return jsonResponse(req, { error: 'Method not allowed' }, 405, allowedOrigins, requestId);

  const token = await readProgramToken(req);
  if (!token) return jsonResponse(req, { result: 'invalid' }, 400, allowedOrigins, requestId);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = getSupabaseKey('SUPABASE_SECRET_KEYS');
  if (!supabaseUrl || !serviceKey) {
    console.error({ event: 'program_verify_configuration_error', requestId });
    return jsonResponse(req, { error: 'Unavailable' }, 503, allowedOrigins, requestId);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase.rpc('confirm_program_email', { p_token: token });
  if (error) {
    console.error({ event: 'program_verify_failed', requestId });
    return jsonResponse(req, { error: 'Unavailable' }, 503, allowedOrigins, requestId);
  }

  const result = parseConfirmResult(data);
  console.info({ event: 'program_verify', requestId, result });
  return jsonResponse(req, { result }, 200, allowedOrigins, requestId);
}));
