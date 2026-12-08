// scripts/check-inline-es5.ts
// Proves that the scripts written inside a built page (the gate in index.html) are plain ES5, so that they run in the
// very browsers they are there for. Usage: node scripts/check-inline-es5.ts <html file>
import { readFileSync } from 'node:fs';
import { parse } from 'acorn';

const file = process.argv[2];
if (file === undefined) {
  console.error('Usage: node scripts/check-inline-es5.ts <html file>');
  process.exit(2);
}

const html = readFileSync(file, 'utf8');
let found = 0;
let failed = 0;
for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
  const attributes = (match[1] ?? '').trim();
  // Module scripts and scripts with a src are other files' business: the build checks those.
  if (/(?:^|\s)type\s*=\s*["']?module\b/i.test(attributes) || /(?:^|\s)src\s*=/i.test(attributes)) continue;
  found += 1;
  const name = `inline script ${found}${attributes === '' ? '' : ` (${attributes})`}`;
  try {
    parse(match[2] ?? '', { ecmaVersion: 5, sourceType: 'script' });
    console.log(`ok    ${name}: ES5`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${name}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
if (found === 0) {
  console.log(`FAIL  ${file}: no script written inside the page was found`);
  failed += 1;
}
process.exit(failed === 0 ? 0 : 1);
