/** Writes every template next to this file. Run after editing source/: `node emails/build.ts`. */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TEMPLATES, render } from './source/templates.ts';

for (const t of TEMPLATES) {
  writeFileSync(fileURLToPath(new URL(t.file, import.meta.url)), render(t));
  console.log(`${t.file}  (${t.slot}: "${t.subject}")`);
}
