// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ADAPTER as A } from './adapter.ts';
import { TEMPLATES, render } from './templates.ts';

const committed = (file: string): string => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const count = (h: string, s: string): number => h.split(s).length - 1;

describe('email templates', () => {
  it.each(TEMPLATES)('$file matches its source (run node emails/build.ts if this fails)', (t) => {
    expect(committed(t.file)).toBe(render(t));
  });

  it.each(TEMPLATES)('$file points the button and fallback link at the action URL', (t) => {
    expect(count(render(t), A.tag('actionUrl'))).toBe(t.content.codeOnly ? 0 : 3);
  });

  it.each(TEMPLATES)('$file has no HTML comments, which Supabase strips', (t) => {
    expect(render(t)).not.toContain('<!--');
  });

  it('only uses tags the provider accepts', () => {
    for (const t of TEMPLATES) {
      for (const [, tag] of render(t).matchAll(A.tagPattern)) expect(A.allowedTags).toContain(tag);
    }
  });

  it.each(TEMPLATES)('$file balances every if with an end', (t) => {
    const html = render(t);
    expect(count(html, '{{ if ')).toBe(count(html, '{{ end }}'));
  });

  it.each(TEMPLATES)('$file shows the code only when the email asks for one', (t) => {
    expect(render(t).includes(A.tag('code'))).toBe(Boolean(t.content.showCode || t.content.codeOnly));
  });

  it.each(TEMPLATES)('$file has a preheader, a dark layer, and an Outlook dark layer', (t) => {
    const html = render(t);
    expect(html).toContain('em-page');
    expect(html).toContain('@media (prefers-color-scheme: dark)');
    expect(html).toContain('[data-ogsc]');
  });

  it('gives guests finishing sign-up their own copy in Change Email Address', () => {
    const html = render(TEMPLATES.find((t) => t.slot === 'Change Email Address')!);
    expect(html).toContain('{{ if .Email }}Confirm your email change{{ else }}Finish signing up for Univia{{ end }}');
    expect(html).toContain('{{ .NewEmail }}');
  });
});
