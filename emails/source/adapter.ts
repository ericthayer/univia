/**
 * Template-variable adapter. Layout and copy only ever ask for a semantic slot; the adapter turns it into the
 * provider's tag syntax. Supabase Auth uses Go templates.
 */
export type Slot = 'actionUrl' | 'email' | 'newEmail' | 'code';

export interface ProviderAdapter {
  id: string;
  /** Where the HTML gets pasted, for the README and preview steps. */
  pasteLocation: string;
  tag(slot: Slot): string;
  /** Renders `whenSet` if the slot has a value, otherwise `whenEmpty`. */
  ifSet(slot: Slot, whenSet: string, whenEmpty: string): string;
  /** Every tag the provider accepts, for the test that rejects typos. */
  allowedTags: readonly string[];
  /** Pattern that finds tags in output, capturing the inner name. */
  tagPattern: RegExp;
  /** Sample values for previews and screenshots. */
  samples: Record<Slot, string>;
}

const SAMPLES: Record<Slot, string> = {
  actionUrl: 'https://auth.univia.help/auth/v1/verify?token=pkce_8f3a2c&type=signup&redirect_to=https://univia.help',
  email: 'jordan@example.com',
  newEmail: 'jordan.new@example.com',
  code: '482913',
};

const TAGS: Record<Slot, string> = {
  actionUrl: '.ConfirmationURL',
  email: '.Email',
  newEmail: '.NewEmail',
  code: '.Token',
};

export const supabase: ProviderAdapter = {
  id: 'supabase',
  pasteLocation: 'Supabase Dashboard > Authentication > Emails > Templates',
  tag: (slot) => `{{ ${TAGS[slot]} }}`,
  ifSet: (slot, whenSet, whenEmpty) => `{{ if ${TAGS[slot]} }}${whenSet}{{ else }}${whenEmpty}{{ end }}`,
  allowedTags: [
    '.ConfirmationURL', '.Email', '.NewEmail', '.Token', '.TokenHash', '.SiteURL', '.RedirectTo', '.Data',
    'if .Email', 'else', 'end',
  ],
  tagPattern: /\{\{\s*([^}]+?)\s*\}\}/g,
  samples: SAMPLES,
};

export const ADAPTER: ProviderAdapter = supabase;
