// Writes the desktop app's page: the static build with its script and style inside it.
import { readFileSync, writeFileSync, rmSync } from 'node:fs';

const from = new URL('.single/', import.meta.url);
const read = (rel) => readFileSync(new URL(rel.replace(/^\.\//, ''), from), 'utf8');
const html = read('index.html')
  .replace(/<script type="module"[^>]*\ssrc="([^"]+)"><\/script>/g, (m, src) => `<script type="module">${read(src).replace(/<\/script/gi, '<\\/script')}</script>`)
  .replace(/<link rel="stylesheet"[^>]*\shref="([^"]+)">/g, (m, href) => `<style>${read(href)}</style>`);
writeFileSync(new URL('../skills/cs-labs/app/desktop.html', import.meta.url), html);
rmSync(from, { recursive: true, force: true });
