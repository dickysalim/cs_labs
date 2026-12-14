// Lists lab pages with their metadata (see guide/pages.md). Usage: node lab_meta.cjs [word ...]
const { projects, pages } = require('./server.cjs');

const REQUIRED = ['concern', 'status', 'created', 'target', 'ask', 'summary'];
const words = process.argv.slice(2).map((w) => w.toLowerCase());
let untagged = 0;
for (const project of projects()) {
  for (const page of pages(project).sort((a, b) => a.file.localeCompare(b.file, 'en', { numeric: true }))) {
    if ((project.private || []).includes(page.file)) continue;
    const text = `${project.name} ${page.path} ${page.title} ${Object.values(page.meta).join(' ')}`.toLowerCase();
    if (!words.every((w) => text.includes(w))) continue;
    if (!page.meta.status) { untagged++; if (words.length) console.log(`${project.id}/${page.path}\n  number: ${page.number}\n  (no metadata: status unknown)`); continue; }
    console.log(`${project.id}/${page.path}`);
    console.log(`  number: ${page.number}`);
    console.log(`  title: ${page.title}`);
    for (const [key, value] of Object.entries(page.meta)) console.log(`  ${key}: ${value}`);
    const missing = REQUIRED.filter((key) => !page.meta[key]);
    if (['picked', 'final', 'dropped', 'superseded'].includes(page.meta.status) && !page.meta.decision) missing.push('decision');
    if (missing.length) console.log(`  MISSING: ${missing.join(', ')}`);
  }
}
if (untagged && !words.length) console.log(`\n${untagged} older pages have no metadata.`);
