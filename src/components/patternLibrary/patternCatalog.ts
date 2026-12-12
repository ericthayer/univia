/**
 * Single source for the Pattern Library index. Every entry id is rendered as
 * an anchor target by exactly one `PatternEntry`; the test enforces it.
 */
export interface PatternEntryMeta {
  id: string;
  title: string;
  summary: string;
  /** Extra search terms: component names, synonyms. */
  keywords?: readonly string[];
}

export interface PatternGroup {
  id: string;
  title: string;
  description: string;
  entries: readonly PatternEntryMeta[];
}

export const PATTERN_GROUPS: readonly PatternGroup[] = [
  {
    id: 'foundations',
    title: 'Foundations',
    description: 'Tokens every component draws from. Change these in src/theme, never per instance.',
    entries: [
      { id: 'color-palette', title: 'Color', summary: 'Monochrome brand with semantic status hues.', keywords: ['palette', 'tokens'] },
      { id: 'typography-scale', title: 'Typography', summary: 'DM Sans scale plus the eyebrow and metric variants.', keywords: ['type', 'font', 'eyebrow', 'metric'] },
      { id: 'spacing-scale', title: 'Spacing', summary: '8px base unit.', keywords: ['gap', 'padding'] },
      { id: 'shape-tokens', title: 'Radius and sizing', summary: 'Card, control and pill radii; phone control height.', keywords: ['radius', 'controlRadius', 'height', '48px', 'corner'] },
      { id: 'icons', title: 'Icons', summary: 'Inline SVG Material paths via Icon.', keywords: ['svg', 'glyph'] },
    ],
  },
  {
    id: 'surfaces',
    title: 'Surfaces',
    description: 'One card surface: fill plus hairline border, no inner tray, no outer shadow, no colored edge.',
    entries: [
      { id: 'bezel-card', title: 'Card', summary: 'BezelCard: the only primary container.', keywords: ['BezelCard', 'container', 'panel'] },
      { id: 'card-grid', title: 'Card grid', summary: 'CardGrid: container-query columns, no lone last card.', keywords: ['CardGrid', 'grid', 'layout', 'container', 'columns', 'responsive'] },
      { id: 'metric-tile', title: 'Metric tile', summary: 'KPI with a tabular numeral and tinted icon.', keywords: ['MetricTile', 'kpi', 'stat'] },
      { id: 'section-header', title: 'Section header', summary: 'Title row with count and trailing action.', keywords: ['SectionHeader', 'heading'] },
      { id: 'empty-state', title: 'Empty state', summary: 'Teaches the next step.', keywords: ['EmptyState', 'blank', 'zero'] },
    ],
  },
  {
    id: 'actions',
    title: 'Actions',
    description: 'Buttons use the 16px control radius and collapse to one 48px height on phones.',
    entries: [
      { id: 'buttons', title: 'Buttons', summary: 'Contained, outlined and text; sizes and states.', keywords: ['Button', 'cta'] },
      { id: 'destructive-buttons', title: 'Destructive actions', summary: 'Solid red, always behind a confirm step.', keywords: ['delete', 'remove', 'danger', 'error'] },
      { id: 'arrow-button', title: 'Arrow button', summary: 'Primary call to action.', keywords: ['ArrowButton', 'cta'] },
      { id: 'icon-buttons', title: 'Icon buttons', summary: 'Icon-only controls with an accessible name.', keywords: ['IconButton', 'tooltip'] },
    ],
  },
  {
    id: 'forms',
    title: 'Forms',
    description: 'Every control has a visible label; errors sit next to the field.',
    entries: [
      { id: 'text-fields', title: 'Text fields', summary: 'Outlined inputs with helper and error text.', keywords: ['TextField', 'input'] },
      { id: 'selection-controls', title: 'Selection controls', summary: 'Select, checkbox, radio and switch.', keywords: ['Select', 'Checkbox', 'Radio', 'Switch', 'toggle'] },
      { id: 'segmented-toggle', title: 'Segmented toggle', summary: 'Switch a view or dataset in place.', keywords: ['SegmentedToggleGroup', 'tabs'] },
    ],
  },
  {
    id: 'status',
    title: 'Status and feedback',
    description: 'State is a tinted label or icon. Color always comes with text.',
    entries: [
      { id: 'tone-pill', title: 'Status pill', summary: 'TonePill: tinted, outline and solid.', keywords: ['TonePill', 'badge', 'tag', 'label'] },
      { id: 'chips', title: 'Chips', summary: 'Filters and removable tokens; always pill-shaped.', keywords: ['Chip', 'filter'] },
      { id: 'alerts', title: 'Alerts', summary: 'Inline messages for results and errors.', keywords: ['Alert', 'banner', 'message', 'error'] },
      { id: 'progress', title: 'Progress', summary: 'Determinate and indeterminate bars.', keywords: ['LinearProgress', 'loading'] },
    ],
  },
  {
    id: 'data',
    title: 'Data display',
    description: 'Scores are colored by value (90+ success, 70+ warning, else error), never by category.',
    entries: [
      { id: 'score-bar', title: 'Score bar and strip', summary: 'Lighthouse category scores.', keywords: ['ScoreBar', 'ScoreStrip', 'lighthouse'] },
      { id: 'compliance-gauge', title: 'Compliance gauge', summary: 'Radial accessibility score.', keywords: ['ComplianceGauge', 'score', 'chart'] },
      { id: 'audit-summary-card', title: 'Audit summary card', summary: 'One audit at a glance.', keywords: ['AuditSummaryCard'] },
    ],
  },
  {
    id: 'monitor',
    title: 'Monitor',
    description: 'Shipped Monitor rows rendered with sample data. Actions here do nothing.',
    entries: [
      { id: 'run-history', title: 'Scan history table', summary: 'Every run with trigger, status and counts.', keywords: ['RunHistoryTable', 'scan', 'runs'] },
      { id: 'pages-table', title: 'Monitored pages', summary: 'Page rows with two-step remove.', keywords: ['PageRow', 'SitePagesCard', 'pages'] },
      { id: 'issue-row', title: 'Issue tracker row', summary: 'Issue state, history and mark fixed.', keywords: ['IssueRow', 'IssueTracker', 'fix'] },
    ],
  },
  {
    id: 'usage',
    title: 'Usage',
    description: 'How to use and extend this library.',
    entries: [{ id: 'guidelines', title: 'Guidelines', summary: 'Testing hooks and where specs live.', keywords: ['testid', 'spec', 'regression'] }],
  },
];

const ENTRY_INDEX = new Map(PATTERN_GROUPS.flatMap((group) => group.entries.map((entry) => [entry.id, entry] as const)));

/** Look up an entry by id. Throws on a typo so a missing anchor fails loudly in dev and tests. */
export function patternEntry(id: string): PatternEntryMeta {
  const entry = ENTRY_INDEX.get(id);
  if (!entry) throw new Error(`Unknown pattern entry: ${id}`);
  return entry;
}

export const PATTERN_ENTRY_COUNT = ENTRY_INDEX.size;

/**
 * Groups whose entries match every word of the query (title, group, keywords).
 * A group title match keeps the whole group. Empty query returns everything.
 */
export function filterCatalog(query: string, groups: readonly PatternGroup[] = PATTERN_GROUPS): PatternGroup[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...groups];

  const matches = (haystack: string): boolean => words.every((word) => haystack.includes(word));

  return groups.flatMap((group) => {
    if (matches(group.title.toLowerCase())) return [group];
    const entries = group.entries.filter((entry) =>
      matches([entry.title, entry.summary, group.title, ...(entry.keywords ?? [])].join(' ').toLowerCase()),
    );
    return entries.length > 0 ? [{ ...group, entries }] : [];
  });
}

/** Fixed header height plus breathing room (same offset as other sticky asides). */
export const ANCHOR_OFFSET = 88;
