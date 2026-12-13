/**
 * Read-only mirror of server-side constants shown on Admin Settings.
 * Sources of truth: GEMINI_MODELS in supabase/functions/analyze-document/index.ts,
 * and letter_quota() in supabase/migrations/20261125120000_raise_plan_limits.sql.
 * Update both together.
 */
export const ANALYSIS_ENGINE = {
  primaryModel: 'gemini-4-hydrogen',
  deepModel: 'gemini-4-neon',
  anonymousLetterLimit: 1,
} as const;
