import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WCAG_CHECKLIST } from '../../../config/wcagChecklist';
import { useAuth } from '../../../contexts/AuthContext';
import { callTool, callToolJson, getTool, installModelContext, parseToolText, uninstallModelContext } from '../../../test/webmcp';
import { checkToolBudget } from '../../lib/budgets';
import { MAX_OUTPUT_CHARS } from '../../lib/toolOutput';
import { CHECKLIST_PROGRESS_KEY, getChecklistProgressTool, useGetChecklistProgressTool } from './getChecklistProgress';

const supabaseMocks = vi.hoisted(() => {
  const abortSignal = vi.fn();
  const eq = vi.fn(() => ({ abortSignal }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  return { from, select, eq, abortSignal };
});

vi.mock('../../../services/supabaseClient', () => ({ supabase: { from: supabaseMocks.from } }));
vi.mock('../../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));

const mockedUseAuth = vi.mocked(useAuth);

function setAuth(state: 'guest' | 'anonymous' | 'registered') {
  const user = state === 'guest' ? null : { id: 'user-1', is_anonymous: state === 'anonymous' };
  mockedUseAuth.mockReturnValue({
    user,
    loading: false,
    isAnonymous: state === 'anonymous',
    isRegistered: state === 'registered',
  } as unknown as ReturnType<typeof useAuth>);
}

function Harness() {
  useGetChecklistProgressTool();
  return null;
}

async function renderTool() {
  render(<Harness />);
  await waitFor(() => expect(getTool('get_checklist_progress')).toBeDefined());
}

const keyboard = WCAG_CHECKLIST.find((c) => c.id === 'keyboard')!;
const allItems = WCAG_CHECKLIST.flatMap((c) => c.items);

function seed(ids: string[], extra: Record<string, unknown> = {}) {
  const progress = Object.fromEntries(ids.map((id) => [id, { completed: true, notes: 'private note', completedAt: '2024-01-01' }]));
  localStorage.setItem(CHECKLIST_PROGRESS_KEY, JSON.stringify({ ...progress, ...extra }));
}

interface Summary {
  completed: number;
  total: number;
  percent: number;
  by_level: Record<string, { completed: number; total: number }>;
  categories: { category: string; completed: number; total: number }[];
  action_plan: Record<string, number> | null;
  action_plan_note?: string;
}

interface CategoryResult {
  category: string;
  completed: number;
  total: number;
  items: { title: string; level: string; wcag: string }[];
  remaining_count: number;
  page: number;
  next_page: number | null;
}

beforeEach(() => {
  installModelContext();
  localStorage.clear();
  setAuth('guest');
  supabaseMocks.from.mockClear();
  supabaseMocks.abortSignal.mockReset();
});

afterEach(() => {
  uninstallModelContext();
  localStorage.clear();
});

describe('get_checklist_progress', () => {
  it('fits the description and parameter budgets and is read-only', () => {
    expect(checkToolBudget(getChecklistProgressTool)).toEqual([]);
    expect(getChecklistProgressTool.annotations).toEqual({ readOnlyHint: true });
  });

  it('registers for signed-out visitors and summarizes seeded progress', async () => {
    seed([keyboard.items[0].id, keyboard.items[1].id, allItems[0].id], { 'unknown-id': { completed: true } });
    await renderTool();

    const result = await callToolJson<Summary>('get_checklist_progress');
    const expected = new Set([keyboard.items[0].id, keyboard.items[1].id, allItems[0].id]).size;
    expect(result.completed).toBe(expected);
    expect(result.total).toBe(allItems.length);
    expect(result.percent).toBe(Math.round((expected / allItems.length) * 100));
    expect(result.categories).toHaveLength(WCAG_CHECKLIST.length);
    expect(result.categories.find((c) => c.category === keyboard.name)).toMatchObject({ completed: 2, total: keyboard.items.length });
    const levelTotal = Object.values(result.by_level).reduce((sum, level) => sum + level.total, 0);
    expect(levelTotal).toBe(allItems.length);
    expect(result.action_plan).toBeNull();
    expect(result.action_plan_note).toMatch(/registered account/);
    expect(supabaseMocks.from).not.toHaveBeenCalled();
  });

  it('keeps the output within budget and leaves out user notes', async () => {
    seed(allItems.map((item) => item.id));
    await renderTool();
    const response = await callTool('get_checklist_progress');
    const text = parseToolText(response);
    expect(text.length).toBeLessThanOrEqual(MAX_OUTPUT_CHARS);
    expect(text).not.toContain('private note');
    expect(JSON.parse(text)).toMatchObject({ percent: 100 });
  });

  it('treats corrupt stored progress as no progress', async () => {
    localStorage.setItem(CHECKLIST_PROGRESS_KEY, '{not json');
    await renderTool();
    const result = await callToolJson<Summary>('get_checklist_progress');
    expect(result.completed).toBe(0);
  });

  it('lists remaining items for a category matched by name or id', async () => {
    seed([keyboard.items[0].id]);
    await renderTool();

    const byName = await callToolJson<CategoryResult>('get_checklist_progress', { category: '  KEYBOARD ' });
    const byId = await callToolJson<CategoryResult>('get_checklist_progress', { category: 'keyboard' });
    expect(byName).toEqual(byId);
    expect(byName.category).toBe(keyboard.name);
    expect(byName.completed).toBe(1);
    expect(byName.remaining_count).toBe(keyboard.items.length - 1);
    expect(byName.items.map((i) => i.title)).not.toContain(keyboard.items[0].title);
    expect(byName.items[0]).toEqual({ title: keyboard.items[1].title, level: keyboard.items[1].level, wcag: keyboard.items[1].wcagCriteria });
  });

  it('pages through remaining items and rejects a page past the end', async () => {
    const big = [...WCAG_CHECKLIST].sort((a, b) => b.items.length - a.items.length)[0];
    await renderTool();

    const first = await callToolJson<CategoryResult>('get_checklist_progress', { category: big.id });
    expect(first.page).toBe(1);
    const lastPage = Math.max(1, Math.ceil(big.items.length / 10));
    if (lastPage > 1) {
      expect(first.next_page).toBe(2);
      const second = await callToolJson<CategoryResult>('get_checklist_progress', { category: big.id, page: 2 });
      expect(second.items[0].title).toBe(big.items[10].title);
    }

    const response = await callTool('get_checklist_progress', { category: big.id, page: lastPage + 1 });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toContain(`last page is ${lastPage}`);
  });

  it('names the categories when none matches', async () => {
    await renderTool();
    const response = await callTool('get_checklist_progress', { category: 'bakery' });
    expect(response.isError).toBe(true);
    const text = parseToolText(response);
    expect(text).toContain('No checklist category matches "bakery"');
    expect(text).toContain(keyboard.name);
  });

  it('adds action plan counts for registered users', async () => {
    setAuth('registered');
    supabaseMocks.abortSignal.mockResolvedValue({
      data: [{ status: 'completed' }, { status: 'in_progress' }, { status: 'completed' }, { status: 'not_started' }],
      error: null,
    });
    await renderTool();

    const result = await callToolJson<Summary>('get_checklist_progress');
    expect(supabaseMocks.from).toHaveBeenCalledWith('action_plans');
    expect(supabaseMocks.eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(supabaseMocks.select).toHaveBeenCalledWith('status');
    expect(supabaseMocks.abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(result.action_plan).toEqual({ total: 4, not_started: 1, in_progress: 1, completed: 2, blocked: 0 });
    expect(result.action_plan_note).toBeUndefined();
    expect(JSON.stringify(result)).not.toContain('user-1');
  });

  it('still answers when action plan counts fail to load', async () => {
    setAuth('registered');
    supabaseMocks.abortSignal.mockResolvedValue({ data: null, error: { message: 'relation does not exist', code: '42P01' } });
    await renderTool();

    const response = await callTool('get_checklist_progress');
    expect(response.isError).toBeFalsy();
    const text = parseToolText(response);
    expect(text).not.toContain('42P01');
    expect(JSON.parse(text)).toMatchObject({ action_plan: null, action_plan_note: expect.stringMatching(/could not be loaded/) });
  });

  it('does not query action plans for anonymous sessions', async () => {
    setAuth('anonymous');
    await renderTool();
    const result = await callToolJson<Summary>('get_checklist_progress');
    expect(result.action_plan).toBeNull();
    expect(supabaseMocks.from).not.toHaveBeenCalled();
  });
});
