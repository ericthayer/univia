/** Everything product-specific lives here. Values map to src/theme/tokens.ts so the emails match the app. */
export interface Palette {
  page: string; card: string; line: string; ink: string; muted: string; faint: string;
  brand: string; onBrand: string; link: string;
}

export interface BrandConfig {
  productName: string;
  /** Optional muted suffix after the wordmark. */
  wordmarkSuffix?: string;
  /** Public origin; the footer links here and the logo is served from it. */
  siteOrigin: string;
  /** Absolute https URL to a PNG (not SVG). Served from public/email/mark.png. */
  logoUrl: string;
  /** Light tile for dark mode. Clients that drop <style> (Gmail) only ever show logoUrl. */
  logoDarkUrl: string;
  supportEmail: string;
  /** Optional top stripe on the card. Univia cards carry no colored top accent, so it is unset. */
  accent?: string;
  /** Card and button corner radii, from surfaceTokens (shellRadius, controlRadius). */
  cardRadius: number;
  controlRadius: number;
  light: Palette;
  dark: Palette;
  font: string;
  monoFont: string;
}

export const BRAND: BrandConfig = {
  productName: 'Univia',
  siteOrigin: 'https://univia.help',
  logoUrl: 'https://univia.help/email/mark.png',
  logoDarkUrl: 'https://univia.help/email/mark-dark.png',
  supportEmail: 'hello@univia.help',
  cardRadius: 20,
  controlRadius: 16,
  // primitiveTokens.light + cardTokens.light. Secondary text #666 on white is 5.7:1.
  light: { page: '#F5F5F5', card: '#FFFFFF', line: '#D4D4D4', ink: '#252525', muted: '#666666', faint: '#666666', brand: '#252525', onBrand: '#FCFCFC', link: '#252525' },
  // primitiveTokens.dark. Button is the inverted primary: #252525 on #FCFCFC.
  dark: { page: '#0A0A0A', card: '#171717', line: '#333333', ink: '#FAFAFA', muted: '#A3A3A3', faint: '#A3A3A3', brand: '#FCFCFC', onBrand: '#252525', link: '#FAFAFA' },
  font: "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  monoFont: "'SFMono-Regular', Menlo, Consolas, 'Liberation Mono', monospace",
};
