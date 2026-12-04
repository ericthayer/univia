import { useWebMCP } from 'use-webmcp-tool';
import { REFERENCE_GROUPS, SITUATION_PATHS, type ReferenceLink } from '../../../config/resourceLinks';
import type { ProfessionalResource } from '../../../types';
import { defineTool } from '../../lib/budgets';
import { toolError } from '../../lib/errors';
import { capOutput } from '../../lib/toolOutput';

export const SITUATION_IDS = SITUATION_PATHS.map((path) => path.id);

export const GUIDANCE_DISCLAIMER = 'General information, not legal advice.';

interface SituationExtras {
  professionalType: ProfessionalResource['type'];
  steps: readonly string[];
  referenceIds: readonly string[];
}

/** Agent-facing detail for each path in SITUATION_PATHS (src/config/resourceLinks.ts). */
const EXTRAS: Readonly<Record<string, SituationExtras>> = {
  'demand-letter': {
    professionalType: 'lawyer',
    steps: [
      'Note the response deadline and do not ignore the letter.',
      'Analyze the letter in Univia to summarize the claims and cited barriers.',
      'Share the analysis with an ADA defense attorney before replying.',
    ],
    referenceIds: ['doj-web-guidance', 'ada-national-network', 'lsc-legal-help'],
  },
  'fix-issues': {
    professionalType: 'developer',
    steps: [
      'Run a site audit to find violations.',
      'Prioritize critical issues on key pages and flows.',
      'Scope remediation with an accessibility developer, then re-audit.',
    ],
    referenceIds: ['wcag-quickref', 'wai-evaluate', 'iaap-certification'],
  },
  'prove-conformance': {
    professionalType: 'auditor',
    steps: [
      'Track each WCAG criterion in the checklist.',
      'Fix and document any gaps you find.',
      'Have an independent auditor confirm conformance.',
    ],
    referenceIds: ['wcag-22', 'wai-evaluate', 'section-508'],
  },
};

const REFERENCES = new Map<string, ReferenceLink>(REFERENCE_GROUPS.flatMap((group) => group.links.map((link) => [link.id, link] as const)));

const INPUT_SCHEMA = {
  type: 'object',
  properties: {
    situation: {
      type: 'string',
      enum: SITUATION_IDS,
      description: 'demand-letter: received an ADA letter; fix-issues: need to fix a site; prove-conformance: need proof of WCAG conformance',
    },
  },
  required: ['situation'],
  additionalProperties: false,
} as const;

export const getSituationGuidanceTool = defineTool({
  name: 'get_situation_guidance',
  description:
    "Gives next steps for a common accessibility situation: which Univia page to start on, which kind of professional to bring in, and trusted public references. Use when the user has received a demand letter, needs to fix their site, or must prove WCAG conformance. Pass professional_type to find_professionals to list matching help. General information, not legal advice.",
  inputSchema: INPUT_SCHEMA,
  annotations: { readOnlyHint: true },
});

export interface GetSituationGuidanceArgs {
  situation: string;
}

export interface SituationGuidance {
  situation: string;
  title: string;
  summary: string;
  steps: string[];
  start_page: { label: string; path: string };
  professional: string;
  professional_type: ProfessionalResource['type'];
  references: { title: string; publisher: string; url: string }[];
  disclaimer: string;
}

/** Builds guidance for one situation from the curated config. */
export function getSituationGuidance({ situation }: GetSituationGuidanceArgs): SituationGuidance {
  const path = SITUATION_PATHS.find((item) => item.id === situation);
  const extras = path ? EXTRAS[path.id] : undefined;
  if (!path || !extras) {
    throw toolError(`Unknown situation "${String(situation)}". Use one of: ${SITUATION_IDS.join(', ')}.`);
  }

  const references = extras.referenceIds
    .map((id) => REFERENCES.get(id))
    .filter((link): link is ReferenceLink => Boolean(link))
    .map((link) => ({ title: link.title, publisher: link.publisher, url: link.href }));

  return capOutput({
    situation: path.id,
    title: path.title,
    summary: path.description,
    steps: [...extras.steps],
    start_page: { label: path.action.label, path: path.action.to },
    professional: path.professional,
    professional_type: extras.professionalType,
    references,
    disclaimer: GUIDANCE_DISCLAIMER,
  }) as SituationGuidance;
}

/** Registers `get_situation_guidance` on every route; the guidance is public. */
export function useGetSituationGuidanceTool(): void {
  useWebMCP<GetSituationGuidanceArgs>({
    ...getSituationGuidanceTool,
    execute: async (args) => getSituationGuidance(args ?? { situation: '' }),
  });
}
