/**
 * Help Center articles. Plain data: the Help Center page searches and lists
 * them, and /help/:articleId renders one. Copy rules: plain language, no
 * compliance, immunity or legal-advice claims.
 */

export type HelpCategoryId =
  | 'getting-started'
  | 'running-audits'
  | 'compliance'
  | 'demand-letters'
  | 'remediation'
  | 'resources';

export interface HelpArticleSection {
  heading?: string;
  paragraphs?: string[];
  /** Ordered steps, rendered as a numbered list. */
  steps?: string[];
  /** Unordered points. */
  bullets?: string[];
}

export interface HelpArticleLink {
  label: string;
  /** An in-app path, or an https URL for an outside reference. */
  to: string;
}

export interface HelpArticle {
  id: string;
  title: string;
  categoryId: HelpCategoryId;
  summary: string;
  /** Extra search terms that don't appear in the text. */
  keywords: string[];
  sections: HelpArticleSection[];
  related?: HelpArticleLink[];
}

const NOT_LEGAL_ADVICE =
  'Univia is not a law firm and this article is not legal advice. For decisions about a claim, talk to a licensed attorney.';

export const HELP_ARTICLES: HelpArticle[] = [
  {
    id: 'first-audit',
    title: 'Run your first audit',
    categoryId: 'getting-started',
    summary: 'Enter a web address, get accessibility scores for mobile and desktop, and see the issues to fix first.',
    keywords: ['start', 'begin', 'scan', 'url', 'website'],
    sections: [
      {
        steps: [
          'Open Site Audit and enter the address of a public page, such as yoursite.com.',
          'Start the audit. Univia loads the page on a simulated phone and a desktop browser.',
          'Read the Accessibility score for each device, then the list of failed checks ordered by severity.',
          'Open a failed check to see which elements failed and how to fix them.',
        ],
      },
      {
        heading: 'Good to know',
        bullets: [
          'Guests can run one audit a week. A free account runs unlimited audits and keeps your history.',
          'An audit checks one page at a time. Audit your home page, a key product or service page, and any form people must complete.',
        ],
      },
    ],
    related: [
      { label: 'Start an audit', to: '/audit' },
      { label: 'Read your audit results', to: '/help/read-audit-results' },
    ],
  },
  {
    id: 'account-and-plans',
    title: 'Accounts, plans and limits',
    categoryId: 'getting-started',
    summary: 'What guests, free accounts and Monitor subscribers can do, and where to manage your plan.',
    keywords: ['pricing', 'billing', 'subscription', 'monitor', 'free', 'upgrade', 'cancel', 'delete account'],
    sections: [
      {
        bullets: [
          'Guests: one audit and one demand letter analysis a week.',
          'Free account: unlimited audits and five demand letter analyses a month.',
          'Monitor: scheduled scans of your sites, alerts, a fix tracker and unlimited letter analyses.',
        ],
      },
      {
        paragraphs: [
          'Manage your plan, password and alerts from Account Settings. You can delete your account there too; deleting it removes your audits, letters and sites.',
        ],
      },
    ],
    related: [
      { label: 'See pricing', to: '/pricing' },
      { label: 'Free plans for schools and nonprofits', to: '/programs' },
    ],
  },
  {
    id: 'read-audit-results',
    title: 'Read your audit results',
    categoryId: 'running-audits',
    summary: 'What the scores mean, how severity is ranked, and why a perfect score is not the finish line.',
    keywords: ['score', 'lighthouse', 'severity', 'critical', 'serious', 'results', 'report'],
    sections: [
      {
        paragraphs: [
          'Each audit scores Accessibility, Performance, Best Practices and SEO from 0 to 100 for mobile and desktop. The Accessibility score is a weighted share of the automated checks the page passed.',
        ],
      },
      {
        heading: 'Severity',
        bullets: [
          'Critical and serious issues block people from using the page. Fix these first.',
          'Moderate and minor issues make the page harder to use.',
        ],
      },
      {
        heading: 'What a score cannot tell you',
        paragraphs: [
          'Automated checks find only part of the barriers on a page. A score of 100 means every automated check passed, not that the page is accessible. Pair audits with keyboard and screen reader testing.',
        ],
      },
    ],
    related: [
      {
        label: 'How to test keyboard navigation',
        to: '/help/keyboard-navigation',
      },
      { label: 'Testing with screen readers', to: '/help/screen-readers' },
    ],
  },
  {
    id: 'export-share-audits',
    title: 'Export, share and track audits',
    categoryId: 'running-audits',
    summary: 'Save a report as PDF, share results with your team, and follow scores over time.',
    keywords: ['pdf', 'print', 'download', 'share', 'history', 'metrics', 'progress'],
    sections: [
      {
        bullets: [
          'Export: use the PDF option on the results page; it opens your browser’s print dialog, where you can save as PDF.',
          'History: signed-in audits are saved. Audit History on the Site Audit page lists every run, so you can compare the same site over time.',
          'Ongoing checks: Monitor rescans your sites on a schedule and emails you when new issues appear.',
        ],
      },
    ],
    related: [{ label: 'Learn about Monitor', to: '/monitor' }],
  },
  {
    id: 'wcag-guidelines',
    title: 'Understanding the WCAG guidelines',
    categoryId: 'compliance',
    summary: 'How WCAG is organised, what levels A and AA mean, and what changed in version 2.2.',
    keywords: ['wcag 2.1', 'wcag 2.2', 'aa', 'standard', 'w3c', 'pour', 'guidelines', 'compliance'],
    sections: [
      {
        paragraphs: [
          'The Web Content Accessibility Guidelines (WCAG) are published by the W3C. They are grouped under four principles: content must be perceivable, operable, understandable and robust.',
          'Each guideline has testable success criteria at three levels. Level A is the minimum, AA adds the criteria most policies point to, and AAA is the strictest.',
        ],
      },
      {
        heading: 'Versions',
        paragraphs: [
          'WCAG 2.1 added criteria for mobile and low vision. WCAG 2.2 added more, including visible focus that is not hidden, minimum target sizes and alternatives to dragging. Meeting 2.2 also meets 2.1.',
        ],
      },
      { paragraphs: [NOT_LEGAL_ADVICE] },
    ],
    related: [
      { label: 'WCAG 2.2 at W3C', to: 'https://www.w3.org/TR/WCAG22/' },
      { label: 'Use the WCAG checklist', to: '/checklist' },
    ],
  },
  {
    id: 'ada-and-websites',
    title: 'The ADA and websites',
    categoryId: 'compliance',
    summary: 'Why businesses receive accessibility claims about their websites, and what a remediation record is for.',
    keywords: ['ada', 'title iii', 'law', 'lawsuit', 'legal', 'risk', 'record'],
    sections: [
      {
        paragraphs: [
          'Title III of the Americans with Disabilities Act covers businesses open to the public. Courts and the Department of Justice have treated many business websites as covered, and claims usually cite WCAG as the measure.',
          'No tool or score makes a site immune to a claim. What helps is fixing barriers people report, testing regularly and keeping a record of the work.',
        ],
      },
      { paragraphs: [NOT_LEGAL_ADVICE] },
    ],
    related: [
      {
        label: 'Understanding the WCAG guidelines',
        to: '/help/wcag-guidelines',
      },
    ],
  },
  {
    id: 'analyze-demand-letter',
    title: 'Analyze a demand letter',
    categoryId: 'demand-letters',
    summary: 'Upload a letter to pull out the parties, deadline and claims, and get questions to ask an attorney.',
    keywords: ['upload', 'lawsuit', 'claim', 'attorney', 'deadline', 'settlement', 'pdf'],
    sections: [
      {
        steps: [
          'Open Analyze Letter and upload the letter as a PDF or a photo (PNG, JPG or WebP).',
          'Review the summary, the extracted details (plaintiff, attorney, deadline, amount) and the issues the letter cites.',
          'Use the questions for your attorney to prepare for that conversation.',
          'Track the letter’s status from Your Demand Letters, and share it with your attorney through a private link.',
        ],
      },
      {
        heading: 'Keep in mind',
        bullets: [
          'Note the response deadline right away. Missing it can limit your options.',
          'The analysis is automated and can be wrong. Check every detail against the letter itself.',
          NOT_LEGAL_ADVICE,
        ],
      },
    ],
    related: [
      { label: 'Analyze a letter', to: '/letters' },
      { label: 'After you receive a letter', to: '/help/after-a-letter' },
    ],
  },
  {
    id: 'after-a-letter',
    title: 'After you receive a letter',
    categoryId: 'demand-letters',
    summary: 'Practical first steps: keep the letter, audit the pages it names, start fixing, and get advice.',
    keywords: ['respond', 'response', 'what to do', 'next steps', 'lawyer'],
    sections: [
      {
        steps: [
          'Keep the letter and any envelope or email it came with.',
          'Audit the pages the letter names, and save the results as a dated record.',
          'Start fixing the barriers you can confirm, beginning with critical and serious issues.',
          'Talk to a licensed attorney before you reply or agree to anything.',
        ],
      },
      { paragraphs: [NOT_LEGAL_ADVICE] },
    ],
    related: [{ label: 'Find professional help', to: '/resources' }],
  },
  {
    id: 'common-violations',
    title: 'Most common accessibility violations',
    categoryId: 'remediation',
    summary: 'The handful of problems that show up on most sites, and where to start fixing them.',
    keywords: ['errors', 'issues', 'failures', 'top', 'labels', 'links', 'buttons', 'headings'],
    sections: [
      {
        bullets: [
          'Low contrast text that is hard to read.',
          'Images without alternative text.',
          'Form fields without labels.',
          'Links and buttons with no readable name, such as an icon alone.',
          'Pages without a language set, and headings out of order.',
        ],
      },
      {
        paragraphs: [
          'Most of these are quick fixes in templates or shared components, so one change can fix many pages.',
        ],
      },
    ],
    related: [
      {
        label: 'Meeting color contrast requirements',
        to: '/help/color-contrast',
      },
      { label: 'Writing effective alt text', to: '/help/alt-text' },
    ],
  },
  {
    id: 'color-contrast',
    title: 'Meeting color contrast requirements',
    categoryId: 'remediation',
    summary: 'The contrast ratios WCAG AA asks for and how to check your colors.',
    keywords: ['contrast ratio', '4.5:1', '3:1', 'colour', 'color', 'text', 'low vision'],
    sections: [
      {
        bullets: [
          'Body text needs a contrast ratio of at least 4.5:1 against its background.',
          'Large text (24px, or 19px bold) and the parts of controls and charts people need to see need at least 3:1.',
          'Color alone must not carry meaning. Pair it with text, an icon or a pattern.',
        ],
      },
      {
        paragraphs: [
          'Check pairs with a contrast checker or your browser’s developer tools, and fix them in your design tokens so every page picks up the change.',
        ],
      },
    ],
  },
  {
    id: 'alt-text',
    title: 'Writing effective alt text',
    categoryId: 'remediation',
    summary: 'Describe what an image is for, not every detail in it, and leave decorative images empty.',
    keywords: ['alt', 'alternative text', 'images', 'img', 'screen reader', 'decorative'],
    sections: [
      {
        bullets: [
          'Say what the image communicates in context, in a short sentence.',
          'For a linked image or icon button, describe the destination or action.',
          'Give decorative images an empty alt (alt="") so screen readers skip them.',
          'Don’t start with “image of”; screen readers already announce it.',
        ],
      },
    ],
  },
  {
    id: 'keyboard-navigation',
    title: 'How to test keyboard navigation',
    categoryId: 'resources',
    summary: 'A five-minute test you can run with only the Tab, Enter, Space and arrow keys.',
    keywords: ['keyboard', 'tab', 'focus', 'focus order', 'skip link', 'manual testing'],
    sections: [
      {
        steps: [
          'Put your mouse away and press Tab from the top of the page.',
          'Check that every link, button and field gets a visible focus indicator.',
          'Check that focus moves in a sensible order and never gets stuck.',
          'Activate controls with Enter or Space, and close menus and dialogs with Escape.',
          'Check that a “Skip to main content” link appears first.',
        ],
      },
    ],
  },
  {
    id: 'screen-readers',
    title: 'Testing with screen readers',
    categoryId: 'resources',
    summary: 'Which free screen readers to use and what to listen for.',
    keywords: ['voiceover', 'nvda', 'jaws', 'talkback', 'assistive technology', 'manual testing'],
    sections: [
      {
        bullets: [
          'Mac and iPhone: VoiceOver is built in.',
          'Windows: NVDA is free; JAWS is widely used.',
          'Android: TalkBack is built in.',
        ],
      },
      {
        heading: 'What to listen for',
        bullets: [
          'Every image, button and field announces a clear name.',
          'Headings outline the page when you jump between them.',
          'Errors and status messages are announced when they appear.',
        ],
      },
    ],
  },
];

export function getHelpArticle(id: string | undefined): HelpArticle | undefined {
  return HELP_ARTICLES.find((article) => article.id === id);
}

export function getCategoryArticles(categoryId: string): HelpArticle[] {
  return HELP_ARTICLES.filter((article) => article.categoryId === categoryId);
}
