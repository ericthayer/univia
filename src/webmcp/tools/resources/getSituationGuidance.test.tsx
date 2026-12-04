import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { REFERENCE_GROUPS, SITUATION_PATHS } from '../../../config/resourceLinks';
import { callTool, callToolJson, getTool, installModelContext, parseToolText, uninstallModelContext } from '../../../test/webmcp';
import { MAX_OUTPUT_CHARS } from '../../lib/toolOutput';
import { GUIDANCE_DISCLAIMER, useGetSituationGuidanceTool, type SituationGuidance } from './getSituationGuidance';

function Host() {
  useGetSituationGuidanceTool();
  return null;
}

async function setup() {
  render(<Host />);
  await waitFor(() => expect(getTool('get_situation_guidance')).toBeDefined());
}

const CURATED_URLS = new Set(REFERENCE_GROUPS.flatMap((group) => group.links.map((link) => link.href)));
const EXPECTED_TYPE: Record<string, string> = {
  'demand-letter': 'lawyer',
  'fix-issues': 'developer',
  'prove-conformance': 'auditor',
};

beforeEach(() => installModelContext());
afterEach(() => uninstallModelContext());

describe('get_situation_guidance', () => {
  it('is read-only and offers every situation path', async () => {
    await setup();
    const tool = getTool('get_situation_guidance');
    expect(tool?.annotations).toMatchObject({ readOnlyHint: true });
    expect(tool?.annotations).not.toHaveProperty('untrustedContentHint');
    const schema = tool?.inputSchema as { properties: { situation: { enum: string[] } }; required: string[] };
    expect(schema.properties.situation.enum).toEqual(SITUATION_PATHS.map((p) => p.id));
    expect(schema.required).toEqual(['situation']);
  });

  it.each(SITUATION_PATHS.map((p) => [p.id, p] as const))('gives complete guidance for %s within budget', async (id, path) => {
    await setup();
    const response = await callTool('get_situation_guidance', { situation: id });
    const text = parseToolText(response);
    expect(response.isError).toBeFalsy();
    expect(text.length).toBeLessThanOrEqual(MAX_OUTPUT_CHARS);

    const guidance = JSON.parse(text) as SituationGuidance;
    expect(guidance).not.toHaveProperty('truncated');
    expect(guidance).toMatchObject({
      situation: id,
      title: path.title,
      summary: path.description,
      start_page: { label: path.action.label, path: path.action.to },
      professional: path.professional,
      professional_type: EXPECTED_TYPE[id],
      disclaimer: GUIDANCE_DISCLAIMER,
    });
    expect(guidance.steps.length).toBeGreaterThanOrEqual(2);
    expect(guidance.references.length).toBeGreaterThanOrEqual(2);
    for (const ref of guidance.references) {
      expect(CURATED_URLS.has(ref.url)).toBe(true);
      expect(ref.url.startsWith('https://')).toBe(true);
    }
  });

  it('points a demand letter at legal and free-help references', async () => {
    await setup();
    const guidance = await callToolJson<SituationGuidance>('get_situation_guidance', { situation: 'demand-letter' });
    const urls = guidance.references.map((r) => r.url);
    expect(urls).toContain('https://www.ada.gov/resources/web-guidance/');
    expect(urls).toContain('https://adata.org/');
  });

  it('names the valid situations when given an unknown one', async () => {
    await setup();
    const response = await callTool('get_situation_guidance', { situation: 'sued' });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toContain('demand-letter, fix-issues, prove-conformance');
  });
});
