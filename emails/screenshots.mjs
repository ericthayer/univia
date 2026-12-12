// Renders each template with sample values in light, dark, and at 390px. Usage: node emails/screenshots.mjs [outDir]
// Reads preview.html, so run preview.ts first. The logo loads from the live site, so it shows only once deployed.
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../package.json', import.meta.url))('playwright');
import { mkdirSync, readFileSync } from 'node:fs';

const out = process.argv[2] ?? 'screenshots';
mkdirSync(out, { recursive: true });
const html = readFileSync(new URL('preview.html', import.meta.url), 'utf8');
const items = JSON.parse(html.match(/const ITEMS=(.*);\n/)[1]);
const logo = (f) => readFileSync(new URL(`../public/email/${f}`, import.meta.url));
const browser = await chromium.launch();
for (const it of items) {
  const name = it.label.toLowerCase().replaceAll(':', '').replaceAll(' ', '_');
  for (const [label, width, scheme] of [['light-1280', 1280, 'light'], ['dark-1280', 1280, 'dark'], ['light-390', 390, 'light']]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2, colorScheme: scheme });
    // Serve the committed logo so screenshots show it before deploy.
    await page.route('**/email/*.png', (r) => r.fulfill({ body: logo(r.request().url().split('/').pop()), contentType: 'image/png' }));
    await page.setContent(it.sample, { waitUntil: 'load' });
    await page.screenshot({ path: `${out}/${name}-${label}.png`, fullPage: true });
    await page.close();
  }
}
await browser.close();
console.log(`wrote ${items.length * 3} screenshots to ${out}/`);
