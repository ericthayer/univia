import { ROUTE_PATHS } from '../../config/navigation';

export type LegalDocument = 'Terms' | 'Privacy';

/** A footer entry either routes inside the app or opens a legal dialog. */
export type FooterLink =
  | { kind: 'route'; label: string; to: string }
  | { kind: 'legal'; label: string; document: LegalDocument };

export interface FooterLinkGroup {
  id: string;
  title: string;
  links: FooterLink[];
}

/** Pricing lives here, not in the main nav. Monitor stays out: its nav link is access-gated. */
export const FOOTER_LINK_GROUPS: readonly FooterLinkGroup[] = [
  {
    id: 'product',
    title: 'Product',
    links: [
      { kind: 'route', label: 'Site Audit', to: ROUTE_PATHS.AUDIT },
      { kind: 'route', label: 'Analyze Letter', to: ROUTE_PATHS.LETTERS },
      { kind: 'route', label: 'Pricing', to: ROUTE_PATHS.PRICING },
    ],
  },
  {
    id: 'support',
    title: 'Support',
    links: [
      { kind: 'route', label: 'Help Center', to: ROUTE_PATHS.HELP },
      { kind: 'route', label: 'Resources', to: ROUTE_PATHS.RESOURCES },
      { kind: 'route', label: 'Free programs', to: ROUTE_PATHS.PROGRAMS },
    ],
  },
  {
    id: 'legal',
    title: 'Legal',
    links: [
      { kind: 'legal', label: 'Terms', document: 'Terms' },
      { kind: 'legal', label: 'Privacy', document: 'Privacy' },
    ],
  },
];

export const FOOTER_TAGLINE =
  'Accessibility audits, weekly monitoring, and plain-language help with demand letters.';
