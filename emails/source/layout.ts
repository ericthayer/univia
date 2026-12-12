import { BRAND as B } from './config.ts';
import { ADAPTER as A } from './adapter.ts';

/**
 * Email-safe shell: table layout, inline styles, light by default. The <style> block is a progressive layer
 * (dark mode, phone padding) that clients without <style> support skip. Light is the default because Gmail strips
 * media queries and would otherwise show a dark design to light-mode readers.
 */
export interface EmailContent {
  preheader: string;
  heading: string;
  /** Paragraph HTML above the button; already escaped, may include tags via strong(A.tag(...)). */
  intro: string[];
  /** Button label. Ignored when codeOnly is set. */
  buttonLabel: string;
  /** Show the one-time code under the button, for when a link scanner used the link first. */
  showCode?: boolean;
  /** Code-only email (Reauthentication): no button and no fallback link, just the code. */
  codeOnly?: boolean;
  safety: string;
}

const L = B.light;
const D = B.dark;
const F = B.font;
const R = B.controlRadius;

export function esc(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

export function strong(html: string): string {
  return `<strong class="em-ink" style="color:${L.ink};">${html}</strong>`;
}

function paragraph(html: string, tone: 'muted' | 'faint', extra = ''): string {
  const color = tone === 'muted' ? L.muted : L.faint;
  return `<p class="em-${tone}" style="margin:0 0 16px;font-family:${F};font-size:15px;line-height:24px;color:${color};${extra}">${html}</p>`;
}

/** Bulletproof button: padded link for everyone, VML roundrect for Outlook on Windows. */
function button(label: string): string {
  const url = A.tag('actionUrl');
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;">
  <tr>
    <td>
      <!--[if mso]>
      <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${url}" style="height:48px;v-text-anchor:middle;width:260px;" arcsize="33%" stroke="f" fillcolor="${L.brand}">
        <w:anchorlock/>
        <center style="color:${L.onBrand};font-family:Arial,sans-serif;font-size:15px;font-weight:bold;">${esc(label)}</center>
      </v:roundrect>
      <![endif]-->
      <!--[if !mso]><!-->
      <a class="em-button" href="${url}" target="_blank" style="display:inline-block;background-color:${L.brand};color:${L.onBrand};font-family:${F};font-size:15px;font-weight:600;line-height:24px;text-decoration:none;padding:12px 28px;border-radius:${R}px;mso-hide:all;">${esc(label)}</a>
      <!--<![endif]-->
    </td>
  </tr>
</table>`;
}

const cardTop = (p: { line: string }): string => (B.accent ? `3px solid ${B.accent}` : `1px solid ${p.line}`);

const darkRules = (p: string): string => `
    ${p}.em-page { background-color: ${D.page} !important; }
    ${p}.em-card { background-color: ${D.card} !important; border-color: ${D.line} !important; border-top-color: ${B.accent ?? D.line} !important; }
    ${p}.em-heading, ${p}.em-ink { color: ${D.ink} !important; }
    ${p}.em-muted { color: ${D.muted} !important; }
    ${p}.em-faint { color: ${D.faint} !important; }
    ${p}.em-rule { border-color: ${D.line} !important; }
    ${p}.em-code { background-color: ${D.page} !important; border-color: ${D.line} !important; color: ${D.ink} !important; }
    ${p}.em-button { background-color: ${D.brand} !important; color: ${D.onBrand} !important; }
    ${p}.em-link { color: ${D.link} !important; }
    ${p}.em-logo-light { display: none !important; }
    ${p}.em-logo-dark { display: block !important; max-height: none !important; }`;

const styles = `
  :root { color-scheme: light dark; supported-color-schemes: light dark; }
  a { color: ${L.link}; }
  @media (max-width: 600px) {
    .em-card { padding: 28px 22px !important; }
    .em-heading { font-size: 22px !important; line-height: 30px !important; }
  }
  @media (prefers-color-scheme: dark) {${darkRules('')}
  }
  /* Outlook.com / Outlook apps dark mode */${darkRules('[data-ogsc] ')}
`;

function codeBlock(label: string): string {
  return `<p class="em-faint" style="margin:0 0 8px;font-family:${F};font-size:13px;line-height:20px;color:${L.faint};">${label}</p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;">
                <tr>
                  <td class="em-code" style="background-color:${L.page};border:1px solid ${L.line};border-radius:${R}px;padding:12px 20px;font-family:${B.monoFont};font-size:26px;line-height:32px;font-weight:700;letter-spacing:6px;color:${L.ink};">${A.tag('code')}</td>
                </tr>
              </table>`;
}

function fallbackLink(): string {
  const url = A.tag('actionUrl');
  return `${paragraph('Button not working? Paste this link into your browser:', 'faint', 'font-size:13px;line-height:20px;margin-bottom:6px;')}
              <p style="margin:0 0 20px;font-family:${F};font-size:13px;line-height:20px;word-break:break-all;"><a class="em-link" href="${url}" target="_blank" style="color:${L.link};text-decoration:underline;">${url}</a></p>`;
}

function action(c: EmailContent): string {
  if (c.codeOnly) return codeBlock('Your code:');
  const code = c.showCode ? codeBlock(`Link already used or expired? Enter this code in ${esc(B.productName)} instead:`) : '';
  return `${button(c.buttonLabel)}
              ${code}`;
}

export function renderEmail(subject: string, c: EmailContent): string {
  const host = new URL(B.siteOrigin).host;
  const suffix = B.wordmarkSuffix
    ? `<span class="em-faint" style="font-weight:400;color:${L.faint};">&nbsp;&middot;&nbsp;${esc(B.wordmarkSuffix).replaceAll(' ', '&nbsp;')}</span>`
    : '';
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${esc(subject)}</title>
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
  <style>${styles}</style>
</head>
<body class="em-page" style="margin:0;padding:0;background-color:${L.page};-webkit-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(c.preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
  <table role="presentation" class="em-page" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${L.page};">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
          <tr>
            <td style="padding:0 4px 20px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:12px;">
                    <img class="em-logo-light" src="${B.logoUrl}" width="36" height="36" alt="" style="display:block;border:0;">
                    <!--[if !mso]><!--><img class="em-logo-dark" src="${B.logoDarkUrl}" width="36" height="36" alt="" style="display:none;max-height:0;border:0;"><!--<![endif]-->
                  </td>
                  <td class="em-ink" style="vertical-align:middle;font-family:${F};font-size:17px;line-height:22px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${L.ink};">${esc(B.productName)}${suffix}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="em-card" style="background-color:${L.card};border:1px solid ${L.line};border-top:${cardTop(L)};border-radius:${B.cardRadius}px;padding:40px;">
              <h1 class="em-heading" style="margin:0 0 16px;font-family:${F};font-size:24px;line-height:32px;font-weight:700;color:${L.ink};">${esc(c.heading)}</h1>
              ${c.intro.map((p) => paragraph(p, 'muted')).join('\n              ')}
              ${action(c)}
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="em-rule" style="border-top:1px solid ${L.line};padding-top:20px;"></td></tr></table>
              ${c.codeOnly ? '' : fallbackLink()}
              ${paragraph(c.safety, 'faint', 'font-size:13px;line-height:20px;margin:0;')}
            </td>
          </tr>
          <tr>
            <td class="em-faint" style="padding:20px 4px 0;font-family:${F};font-size:12px;line-height:18px;color:${L.faint};">
              Sent by ${esc(B.productName)} &middot; <a class="em-faint" href="${B.siteOrigin}" target="_blank" style="color:${L.faint};text-decoration:underline;">${esc(host)}</a><br>
              Questions? <a class="em-faint" href="mailto:${B.supportEmail}" style="color:${L.faint};text-decoration:underline;">${esc(B.supportEmail)}</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;
}
