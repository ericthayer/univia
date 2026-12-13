import { describe, expect, it, vi } from 'vitest';
import type { BucketApi } from '../delete-account/cleanup';
import { type ExpiredLetter, ownedFilePath, type RetentionDb, runGuestRetention } from './retention';

const G1 = '11111111-1111-1111-1111-111111111111';
const G2 = '22222222-2222-2222-2222-222222222222';
const L1 = 'aaaaaaaa-0000-0000-0000-000000000001';
const L2 = 'aaaaaaaa-0000-0000-0000-000000000002';

/** A tiny in-memory stand-in for the four SQL functions and the bucket. */
function world(opts: {
  letters?: ExpiredLetter[];
  guests?: string[];
  files?: Record<string, string[]>;
  removeFails?: boolean;
  refuseGuest?: string;
} = {}) {
  let letters = [...(opts.letters ?? [])];
  let guests = [...(opts.guests ?? [])];
  const files = new Set(Object.entries(opts.files ?? {}).flatMap(([, list]) => list));
  const removed: string[] = [];

  const db: RetentionDb = {
    listExpiredLetters: vi.fn(async (limit: number) => ({ data: letters.slice(0, limit), error: null })),
    deleteLetters: vi.fn(async (ids: string[]) => {
      const before = letters.length;
      letters = letters.filter((l) => !ids.includes(l.letter_id));
      return { data: before - letters.length, error: null };
    }),
    // A guest with an expired letter is not empty yet.
    listIdleGuests: vi.fn(async (limit: number) => ({
      data: guests.filter((g) => !letters.some((l) => l.user_id === g)).slice(0, limit).map((user_id) => ({ user_id })),
      error: null,
    })),
    deleteGuests: vi.fn(async (ids: string[]) => {
      const doomed = ids.filter((id) => id !== opts.refuseGuest);
      guests = guests.filter((g) => !doomed.includes(g));
      return { data: doomed.length, error: null };
    }),
  };

  const bucket: BucketApi = {
    list: vi.fn(async (prefix: string) => {
      const names = new Map<string, string | null>();
      for (const path of files) {
        if (!path.startsWith(`${prefix}/`)) continue;
        const rest = path.slice(prefix.length + 1).split('/');
        names.set(rest[0], rest.length === 1 ? 'file' : null);
      }
      return { data: [...names].map(([name, id]) => ({ name, id })), error: null };
    }),
    remove: vi.fn(async (paths: string[]) => {
      if (opts.removeFails) return { error: { message: 'storage down' } };
      for (const p of paths) {
        files.delete(p);
        removed.push(p);
      }
      return { error: null };
    }),
  };

  return { db, bucket, removed, files, state: () => ({ letters, guests }) };
}

const run = (w: ReturnType<typeof world>, outOfTime = () => false) => runGuestRetention(w.db, w.bucket, { batch: 2, outOfTime });

describe('ownedFilePath', () => {
  it('keeps a path inside the owner folder', () => {
    expect(ownedFilePath({ letter_id: L1, user_id: G1, file_storage_path: `${G1}/${L1}/a.pdf` })).toBe(`${G1}/${L1}/a.pdf`);
  });

  it.each([
    ['another user folder', `${G2}/${L1}/a.pdf`],
    ['a legacy path', 'documents/a.pdf'],
    ['a traversal', `${G1}/../${G2}/a.pdf`],
    ['an empty segment', `${G1}//a.pdf`],
    ['nothing', null],
  ])('ignores %s', (_label, path) => {
    expect(ownedFilePath({ letter_id: L1, user_id: G1, file_storage_path: path })).toBeNull();
  });
});

describe('runGuestRetention', () => {
  it('removes each letter file before its row, then empties and deletes idle guests', async () => {
    const w = world({
      letters: [
        { letter_id: L1, user_id: G1, file_storage_path: `${G1}/${L1}/a.pdf` },
        { letter_id: L2, user_id: G1, file_storage_path: null },
      ],
      guests: [G1, G2],
      files: { [G1]: [`${G1}/${L1}/a.pdf`, `${G1}/stray/b.pdf`] },
    });

    const result = await run(w);

    expect(result).toEqual({ lettersDeleted: 2, filesRemoved: 2, guestsDeleted: 2, guestsSkipped: 0, error: null });
    expect(w.removed).toEqual([`${G1}/${L1}/a.pdf`, `${G1}/stray/b.pdf`]);
    expect(w.files.size).toBe(0);
    expect(w.state()).toEqual({ letters: [], guests: [] });
    const removeOrder = vi.mocked(w.bucket.remove).mock.invocationCallOrder[0];
    const deleteOrder = vi.mocked(w.db.deleteLetters).mock.invocationCallOrder[0];
    expect(removeOrder).toBeLessThan(deleteOrder);
  });

  it('keeps the rows when Storage fails, so the next run retries', async () => {
    const w = world({
      letters: [{ letter_id: L1, user_id: G1, file_storage_path: `${G1}/${L1}/a.pdf` }],
      guests: [G1],
      files: { [G1]: [`${G1}/${L1}/a.pdf`] },
      removeFails: true,
    });

    const result = await run(w);

    expect(result.error).toBe('remove_files_failed');
    expect(w.db.deleteLetters).not.toHaveBeenCalled();
    expect(w.db.deleteGuests).not.toHaveBeenCalled();
    expect(w.state().letters).toHaveLength(1);
  });

  it('never removes a file outside the owner folder, but still deletes the row', async () => {
    const w = world({
      letters: [{ letter_id: L1, user_id: G1, file_storage_path: `${G2}/x/a.pdf` }],
      files: { [G2]: [`${G2}/x/a.pdf`] },
    });

    const result = await run(w);

    expect(result.lettersDeleted).toBe(1);
    expect(w.removed).toEqual([]);
    expect(w.files.has(`${G2}/x/a.pdf`)).toBe(true);
  });

  it('skips a guest the SQL re-check refuses without looping on it', async () => {
    const w = world({ guests: [G1, G2], refuseGuest: G1 });

    const result = await run(w);

    expect(result).toMatchObject({ guestsDeleted: 1, guestsSkipped: 1, error: null });
    expect(w.state().guests).toEqual([G1]);
    expect(vi.mocked(w.db.listIdleGuests).mock.calls.length).toBeLessThan(5);
  });

  it('stops starting batches when out of time', async () => {
    const w = world({ letters: [{ letter_id: L1, user_id: G1, file_storage_path: null }], guests: [G2] });

    const result = await run(w, () => true);

    expect(result).toEqual({ lettersDeleted: 0, filesRemoved: 0, guestsDeleted: 0, guestsSkipped: 0, error: null });
    expect(w.db.listExpiredLetters).not.toHaveBeenCalled();
  });

  it('reports a failed list and touches nothing', async () => {
    const w = world({ guests: [G1] });
    vi.mocked(w.db.listExpiredLetters).mockResolvedValueOnce({ data: null, error: { message: 'down' } });

    const result = await run(w);

    expect(result.error).toBe('list_letters_failed');
    expect(w.db.deleteGuests).not.toHaveBeenCalled();
  });
});
