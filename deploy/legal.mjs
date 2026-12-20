// Builds the imprint and the privacy declaration from the texts in legal/.
// Usage: node deploy/legal.mjs <folder>. Every {{LEGAL_…}} in the texts is replaced by the
// environment variable of that name; nothing is written if one is missing.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PAGES = ['imprint.html', 'privacy.html'];
const read = (name) => readFileSync(new URL(`../legal/${name}`, import.meta.url), 'utf8');
const escape = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const folder = process.argv[2];
if (!folder) throw new Error('Usage: node deploy/legal.mjs <folder>');

const missing = new Set();
const template = read('template.html');
const built = PAGES.map((name) => {
  const text = read(name).trim();
  const title = /<h1[^>]*>([^<]+)<\/h1>/.exec(text)?.[1];
  if (!title) throw new Error(`legal/${name} has no <h1> heading`);
  const values = { PAGE_TITLE: title, PAGE_CONTENT: text };
  const page = template
    .replace(/\{\{(PAGE_\w+)\}\}/g, (_, key) => values[key])
    .replace(/\{\{(.*?)\}\}/g, (placeholder, key) => {
      const value = /^LEGAL_\w+$/.test(key) ? process.env[key]?.trim() : undefined;
      if (!value) missing.add(placeholder);
      return escape(value ?? '');
    });
  return [name, page];
});

if (missing.size > 0) {
  console.error(`No value for ${[...missing].join(', ')} in the legal pages`);
  process.exit(1);
}
for (const [name, page] of built) writeFileSync(join(folder, name), page);
