import { type BucketApi, removeUserFiles } from '../delete-account/cleanup.ts';

// Guest data retention (#95). Expired guest letters lose their stored file
// first, then their row; idle empty guests lose their whole Storage folder
// first, then their auth user. A failed file removal keeps the rows, so the
// next hourly run retries and no file is left without its letter.
// Every delete is re-checked in SQL (20261212220000_guest_data_retention.sql).

export interface ExpiredLetter {
  letter_id: string;
  user_id: string;
  file_storage_path: string | null;
}

type RpcResult<T> = Promise<{ data: T | null; error: { message: string } | null }>;

/** The four service-role calls this job makes. */
export interface RetentionDb {
  listExpiredLetters(limit: number): RpcResult<ExpiredLetter[]>;
  deleteLetters(ids: string[]): RpcResult<number>;
  listIdleGuests(limit: number): RpcResult<Array<{ user_id: string }>>;
  deleteGuests(ids: string[]): RpcResult<number>;
}

export interface RetentionOptions {
  /** Rows per batch. */
  batch: number;
  /** True once the run should stop starting new batches. */
  outOfTime: () => boolean;
}

export interface RetentionResult {
  lettersDeleted: number;
  filesRemoved: number;
  guestsDeleted: number;
  guestsSkipped: number;
  /** Set when a step failed; the run stopped there and the next run retries. */
  error: string | null;
}

const REMOVE_BATCH = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Only a path inside the owner's own folder is removed. Anything else (a
 * legacy or malformed path) is left for a person to look at; the row still goes.
 */
export function ownedFilePath(letter: ExpiredLetter): string | null {
  const path = letter.file_storage_path?.trim();
  if (!path || !UUID.test(letter.user_id)) return null;
  if (!path.startsWith(`${letter.user_id}/`) || path.split('/').some((part) => part === '..' || part === '')) return null;
  return path;
}

async function purgeLetterBatch(db: RetentionDb, bucket: BucketApi, batch: number, result: RetentionResult): Promise<'more' | 'done' | 'failed'> {
  const listed = await db.listExpiredLetters(batch);
  if (listed.error) {
    result.error = 'list_letters_failed';
    return 'failed';
  }
  const letters = listed.data ?? [];
  if (letters.length === 0) return 'done';

  const paths = letters.map(ownedFilePath).filter((path): path is string => path !== null);
  for (let i = 0; i < paths.length; i += REMOVE_BATCH) {
    // Removing a path that is already gone is not an error, so a retry is safe.
    const { error } = await bucket.remove(paths.slice(i, i + REMOVE_BATCH));
    if (error) {
      result.error = 'remove_files_failed';
      return 'failed';
    }
  }
  result.filesRemoved += paths.length;

  const deleted = await db.deleteLetters(letters.map((letter) => letter.letter_id));
  if (deleted.error) {
    result.error = 'delete_letters_failed';
    return 'failed';
  }
  result.lettersDeleted += deleted.data ?? 0;
  return letters.length < batch ? 'done' : 'more';
}

async function purgeGuestBatch(db: RetentionDb, bucket: BucketApi, batch: number, result: RetentionResult, seen: Set<string>): Promise<'more' | 'done' | 'failed'> {
  const listed = await db.listIdleGuests(batch);
  if (listed.error) {
    result.error = 'list_guests_failed';
    return 'failed';
  }
  // A guest skipped earlier in this run is listed again; do not loop on it.
  const guests = (listed.data ?? []).map((row) => row.user_id).filter((id) => !seen.has(id));
  if (guests.length === 0) return 'done';

  const cleared: string[] = [];
  for (const userId of guests) {
    seen.add(userId);
    const files = await removeUserFiles(bucket, userId);
    if (files.ok) {
      cleared.push(userId);
      result.filesRemoved += files.count;
    } else {
      result.guestsSkipped += 1;
    }
  }
  if (cleared.length === 0) return 'more';

  const deleted = await db.deleteGuests(cleared);
  if (deleted.error) {
    result.error = 'delete_guests_failed';
    return 'failed';
  }
  const count = deleted.data ?? 0;
  result.guestsDeleted += count;
  // Refused by the SQL re-check (for example a leftover table still points at
  // the guest): counted so the log shows it.
  result.guestsSkipped += cleared.length - count;
  return 'more';
}

/** Letters first: a guest with an expired letter is not empty until it is gone. */
export async function runGuestRetention(db: RetentionDb, bucket: BucketApi, options: RetentionOptions): Promise<RetentionResult> {
  const result: RetentionResult = { lettersDeleted: 0, filesRemoved: 0, guestsDeleted: 0, guestsSkipped: 0, error: null };
  const batch = Math.max(1, Math.floor(options.batch));

  for (;;) {
    if (options.outOfTime()) return result;
    const step = await purgeLetterBatch(db, bucket, batch, result);
    if (step === 'failed') return result;
    if (step === 'done') break;
  }

  const seen = new Set<string>();
  for (;;) {
    if (options.outOfTime()) return result;
    const step = await purgeGuestBatch(db, bucket, batch, result, seen);
    if (step !== 'more') return result;
  }
}
