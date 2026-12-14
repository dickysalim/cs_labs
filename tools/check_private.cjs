// Stops a commit that would put private data in this public repository.
//   node tools/check_private.cjs          what is staged
//   node tools/check_private.cjs --all    every tracked file
// Your own words (products, clients, repositories) go one per line in ~/.cs-labs/private_words.txt, which stays
// on your computer: the list is private itself.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const git = (...args) => execFileSync('git', args, { maxBuffer: 50e6 });
const listed = process.argv.includes('--all') ? git('ls-files', '-z') : git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z');
let words = [];
try { words = fs.readFileSync(path.join(os.homedir(), '.cs-labs', 'private_words.txt'), 'utf8').split('\n').map((w) => w.trim()).filter((w) => w && !w.startsWith('#')); } catch { console.log('note: no ~/.cs-labs/private_words.txt, so only general checks run'); }

const PATTERNS = [
  ['an email address', /[\w.+-]+@(?!example\.com|users\.noreply\.github\.com|anthropic\.com)[\w-]+\.[a-z]{2,}\b/i],
  ['a home folder path', /\/(Users|home)\/(?!you\b|name\b)[\w.-]+/],
  ['something shaped like a key', /\b(sk-[\w-]{20,}|gh[pousr]_\w{30,}|AKIA[0-9A-Z]{16})\b|-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];
const escape = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
for (const w of words) PATTERNS.push([`your word "${w}"`, new RegExp(`(?<![a-z])${escape(w)}(?![a-z])`, 'i')]);

const found = [];
for (const file of listed.toString().split('\0').filter(Boolean)) {
  if (/(^|\/)(\.env(\..+)?|\.cs-labs|thumbs|cache|reference|generated_assets)(\/|$)|(^|\/)project\.json$/.test(file)) found.push(`${file}: does not belong in this repository`);
  const body = git('show', `:${file}`);
  if (body.includes(0)) continue;
  body.toString().split('\n').forEach((line, i) => {
    for (const [what, pattern] of PATTERNS) if (pattern.test(line)) found.push(`${file}:${i + 1}: ${what}`);
  });
}
if (found.length) {
  console.error(`Not committed. Private data:\n${[...new Set(found)].slice(0, 40).join('\n')}`);
  process.exit(1);
}
console.log('private data check: clean');
