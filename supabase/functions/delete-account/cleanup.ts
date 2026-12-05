import { type FetchImpl, stripeRequest } from '../_shared/stripe.ts';

// The two clean-up steps that must finish before the auth user is deleted.
// Each returns ok or an error code for the log, never throws.

export type StepResult = { ok: true; count: number } | { ok: false; code: string };

/**
 * Deletes the Stripe customer. Stripe then cancels every subscription at once
 * (no proration) and drops saved payment methods; invoices stay for the books.
 * A customer that is already gone (a retry, or a sandbox id under a live key)
 * counts as done.
 */
export async function deleteStripeCustomer(customerId: string, key: string, fetchImpl?: FetchImpl): Promise<StepResult> {
  if (!/^cus_[A-Za-z0-9]+$/.test(customerId)) return { ok: false, code: 'bad_customer_id' };
  const result = await stripeRequest('DELETE', `customers/${customerId}`, key, { fetchImpl });
  if (result.ok) return { ok: true, count: 1 };
  if (result.status === 404 || result.code === 'resource_missing') return { ok: true, count: 0 };
  return { ok: false, code: result.code };
}

interface StorageEntry {
  name: string;
  /** Null for a folder. */
  id: string | null;
}

/** The slice of the Supabase Storage bucket client these steps use. */
export interface BucketApi {
  list(
    path: string,
    options: { limit: number; offset: number },
  ): Promise<{ data: StorageEntry[] | null; error: { message: string } | null }>;
  remove(paths: string[]): Promise<{ error: { message: string } | null }>;
}

const PAGE = 1000;
const REMOVE_BATCH = 100;
/** A runaway guard, far above any real account: letters are `<uid>/<letterId>/<file>`. */
const MAX_FOLDERS = 5000;

/**
 * Every file path under the prefix, at any depth. Iterative, so a deep or odd
 * layout is walked completely instead of being silently skipped.
 */
async function listFiles(bucket: BucketApi, root: string): Promise<{ paths: string[] } | { code: string }> {
  const paths: string[] = [];
  const folders = [root];
  for (let visited = 0; folders.length > 0; visited += 1) {
    if (visited >= MAX_FOLDERS) return { code: 'too_many_folders' };
    const prefix = folders.shift() as string;
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await bucket.list(prefix, { limit: PAGE, offset });
      if (error) return { code: 'list_failed' };
      const entries = data ?? [];
      for (const entry of entries) {
        if (!entry.name) continue;
        const path = `${prefix}/${entry.name}`;
        if (entry.id !== null) paths.push(path);
        else folders.push(path);
      }
      if (entries.length < PAGE) break;
    }
  }
  return { paths };
}

/**
 * Removes every file under `<userId>/`. Supabase refuses to delete an auth user
 * who still owns Storage objects, and SQL cannot delete them.
 */
export async function removeUserFiles(bucket: BucketApi, userId: string): Promise<StepResult> {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return { ok: false, code: 'bad_user_id' };
  const listed = await listFiles(bucket, userId);
  if ('code' in listed) return { ok: false, code: listed.code };
  const { paths } = listed;
  for (let i = 0; i < paths.length; i += REMOVE_BATCH) {
    const { error } = await bucket.remove(paths.slice(i, i + REMOVE_BATCH));
    if (error) return { ok: false, code: 'remove_failed' };
  }
  return { ok: true, count: paths.length };
}
