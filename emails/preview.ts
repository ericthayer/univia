/**
 * Writes preview.html: one self-contained page with template / scheme / width toggles, Copy HTML, Copy subject,
 * and paste steps. Previews substitute sample values and resolve {{ if }} branches; copied HTML keeps the tags.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BRAND } from './source/config.ts';
import { ADAPTER as A, type Slot } from './source/adapter.ts';
import { TEMPLATES, render } from './source/templates.ts';

type Samples = Record<Slot, string>;
const IF_EMAIL = /\{\{ if \.Email \}\}([\s\S]*?)\{\{ else \}\}([\s\S]*?)\{\{ end \}\}/g;
const fill = (html: string, s: Samples): string =>
  (Object.keys(s) as Slot[]).reduce(
    (h, slot) => h.replaceAll(A.tag(slot), s[slot]),
    html.replace(IF_EMAIL, (_m, set: string, empty: string) => (s.email ? set : empty)),
  );
// Inline the logos so the preview shows them before deploy (and inside sandboxed viewers).
const dataUri = (f: string): string =>
  `data:image/png;base64,${readFileSync(new URL(`../public/email/${f}`, import.meta.url)).toString('base64')}`;
const inlineLogos = (h: string): string =>
  h.replaceAll(BRAND.logoUrl, dataUri('mark.png')).replaceAll(BRAND.logoDarkUrl, dataUri('mark-dark.png'));
const GUEST: Samples = { ...A.samples, email: '' };

const items = TEMPLATES.flatMap((t) => {
  const raw = render(t);
  const base = { slot: t.slot, subject: t.subject, note: t.note, raw };
  if (!raw.includes('{{ if .Email }}')) return [{ ...base, label: t.slot, sample: inlineLogos(fill(raw, A.samples)) }];
  return [
    { ...base, label: `${t.slot}: guest sign-up`, note: 'Guest finishing sign-up. Supabase sends this slot with no current email.', sample: inlineLogos(fill(raw, GUEST)) },
    { ...base, label: `${t.slot}: member`, note: 'Signed-in member changing their sign-in email.', sample: inlineLogos(fill(raw, A.samples)) },
  ];
});
const esc = (s: string): string => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
// JSON inside <script>: escape "<" so "</script>" in an email can't close the tag.
const data = JSON.stringify(items).replaceAll('<', '\\u003c');
const L = BRAND.light, D = BRAND.dark;
const tokens = (p: typeof L): string =>
  `--bg:${p.page};--surface:${p.card};--raised:${p.page};--line:${p.line};--ink:${p.ink};--muted:${p.muted};--faint:${p.faint};--brand:${p.brand};--on-brand:${p.onBrand}`;
const rows = TEMPLATES.map((t) => `<tr><td>${esc(t.slot)}</td><td>${esc(t.subject)}</td><td><code>emails/${esc(t.file)}</code></td></tr>`).join('');

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(BRAND.productName)} Auth Emails</title>
<meta name="claude:search" content="Preview of branded Supabase Auth email templates with template, light/dark and desktop/phone toggles. Copy each template's HTML and subject to paste into the Supabase dashboard. Transactional email template gallery.">
<style>
:root{${tokens(L)};--sans:${BRAND.font};--mono:${BRAND.monoFont};color-scheme:light}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${tokens(D)};color-scheme:dark}}
:root[data-theme="dark"]{${tokens(D)};color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--sans);font-size:14px;line-height:1.5}
.wrap{max-width:980px;margin:0 auto;padding:32px max(16px,env(safe-area-inset-right)) 64px max(16px,env(safe-area-inset-left));display:grid;gap:28px}
h1{font-size:24px;line-height:1.25;margin:0;text-wrap:balance}h2{font-size:16px;margin:0}
.lede{color:var(--muted);margin:6px 0 0;max-width:64ch}
.bar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between}
.seg{display:inline-flex;flex-wrap:wrap;gap:2px;padding:3px;border:1px solid var(--line);border-radius:16px;background:var(--raised)}
.seg button{font:inherit;font-size:13px;border:0;background:transparent;color:var(--muted);padding:6px 12px;border-radius:13px;cursor:pointer;min-height:32px}
.seg button[aria-pressed="true"]{background:var(--surface);color:var(--ink);box-shadow:0 0 0 1px var(--line)}
button:focus-visible{outline:2px solid var(--brand);outline-offset:2px}
.meta{background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:14px 16px}
.meta dl{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:0}
.meta dt{color:var(--faint);font-size:12px;text-transform:uppercase;letter-spacing:.05em;padding-top:2px}.meta dd{margin:0;min-width:0}
.frame{border:1px solid var(--line);border-radius:20px;overflow:hidden;background:var(--raised)}
.frame iframe{display:block;width:100%;height:760px;border:0;margin:0 auto;transition:width .2s}
.frame.phone iframe{width:390px;max-width:100%}
.actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.btn{font:inherit;font-size:13px;font-weight:600;border-radius:16px;padding:10px 16px;cursor:pointer;border:1px solid var(--line);background:var(--surface);color:var(--ink)}
.btn.primary{background:var(--brand);color:var(--on-brand);border-color:var(--brand)}
.status{font-size:12px;color:var(--muted);min-height:18px}
ol{margin:0;padding-left:20px;display:grid;gap:8px;max-width:70ch}
table.slots{border-collapse:collapse;width:100%;font-size:13px}table.slots th,table.slots td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line)}table.slots th{color:var(--faint);font-weight:600}
code{font-family:var(--mono);font-size:12.5px;background:var(--raised);padding:1px 5px;border-radius:4px}
section{display:grid;gap:12px}
@media (prefers-reduced-motion:reduce){.frame iframe{transition:none}}
</style></head><body>
<main class="wrap">
<header><h1>${esc(BRAND.productName)} auth emails</h1><p class="lede">Previews use sample values. Copied HTML keeps the Supabase tags, ready to paste. Change Email Address has two previews because guests finishing sign-up get it too.</p></header>
<div class="bar">
<div class="seg" role="group" aria-label="Template" id="tpl"></div>
<div class="bar" style="gap:8px">
<div class="seg" role="group" aria-label="Color scheme" id="scheme"><button aria-pressed="true" data-v="light">Light</button><button aria-pressed="false" data-v="dark">Dark</button></div>
<div class="seg" role="group" aria-label="Width" id="width"><button aria-pressed="true" data-v="desktop">Desktop</button><button aria-pressed="false" data-v="phone">Phone</button></div>
</div></div>
<div class="meta"><dl><dt>Template</dt><dd id="m-slot"></dd><dt>Subject</dt><dd id="m-subject" style="font-weight:600"></dd><dt>When</dt><dd id="m-note" style="color:var(--muted)"></dd></dl></div>
<div class="frame" id="frame"><iframe id="view" title="Email preview" sandbox=""></iframe></div>
<div class="actions"><button class="btn primary" id="copy-html">Copy HTML</button><button class="btn" id="copy-subject">Copy subject</button><span class="status" role="status" aria-live="polite" id="status"></span></div>
<section><h2>Paste the templates</h2><ol>
<li>Wait until the logo is live at <code>${esc(BRAND.logoUrl)}</code> (it ships with the PR).</li>
<li>Open <strong>${esc(A.pasteLocation)}</strong>.</li>
<li>For each row below: open the slot, paste the subject, switch the body to Source, replace all of it with the copied HTML, and save.</li>
<li>Test: sign up as a guest, sign up fresh, and use Forgot password. Check Gmail web and phone, and Apple Mail light and dark.</li>
</ol>
<table class="slots"><thead><tr><th scope="col">Supabase slot</th><th scope="col">Subject</th><th scope="col">File</th></tr></thead><tbody>${rows}</tbody></table>
</section>
<section><h2>How it holds up across clients</h2><ol>
<li>Gmail shows the light version because it drops dark-mode styles. Apple Mail and Outlook for Mac follow the reader's theme; Outlook.com uses the <code>[data-ogsc]</code> rules.</li>
<li>Outlook for Windows shows the button with square corners. There is no VML button because Supabase strips HTML comments.</li>
<li>DM Sans shows where the reader has it; other clients fall back to the system sans.</li>
<li>With images blocked, the UNIVIA wordmark still reads as text and only the logo tile is lost.</li>
</ol></section>
</main>
<script>
const ITEMS=${data};
let cur=0,scheme='light',width='desktop';
const $=(id)=>document.getElementById(id);
ITEMS.forEach((it,i)=>{const b=document.createElement('button');b.textContent=it.label;b.dataset.i=String(i);b.setAttribute('aria-pressed',String(i===0));$('tpl').appendChild(b);});
function render(){const it=ITEMS[cur];
  $('m-slot').textContent=it.slot;$('m-subject').textContent=it.subject;$('m-note').textContent=it.note;
  $('view').srcdoc=it.sample.replace('@media (prefers-color-scheme: dark)',scheme==='dark'?'@media all':'@media not all');
  $('frame').classList.toggle('phone',width==='phone');$('status').textContent='';}
function seg(el,fn){el.addEventListener('click',(e)=>{const b=e.target.closest('button');if(!b)return;el.querySelectorAll('button').forEach((x)=>x.setAttribute('aria-pressed',String(x===b)));fn(b);render();});}
seg($('tpl'),(b)=>{cur=+b.dataset.i;});seg($('scheme'),(b)=>{scheme=b.dataset.v;});seg($('width'),(b)=>{width=b.dataset.v;});
async function copy(text,label){let ok=false;
  try{await navigator.clipboard.writeText(text);ok=true;}catch{const t=document.createElement('textarea');t.value=text;t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();try{ok=document.execCommand('copy');}catch{}t.remove();}
  $('status').textContent=ok?label+' copied.':'Copy failed. Select the text manually.';}
$('copy-html').addEventListener('click',()=>copy(ITEMS[cur].raw,ITEMS[cur].slot+' HTML'));
$('copy-subject').addEventListener('click',()=>copy(ITEMS[cur].subject,'Subject'));
render();
</script></body></html>
`;
writeFileSync(fileURLToPath(new URL('preview.html', import.meta.url)), html);
console.log('preview.html');
