const TOKEN = /^[0-9a-f]{64}$/;

/** The confirmation token from a JSON body, if it is 64 lower-case hex characters. */
export async function readProgramToken(req: Request): Promise<string | null> {
  if (!(req.headers.get('Content-Type') ?? '').includes('application/json')) return null;
  const body = await req.json().catch(() => null) as { token?: unknown } | null;
  return typeof body?.token === 'string' && TOKEN.test(body.token) ? body.token : null;
}

export type ConfirmResult = 'approved' | 'pending_review' | 'expired' | 'email_in_use' | 'invalid';

export function parseConfirmResult(value: unknown): ConfirmResult {
  return value === 'approved' || value === 'pending_review' || value === 'expired' || value === 'email_in_use'
    ? value
    : 'invalid';
}
