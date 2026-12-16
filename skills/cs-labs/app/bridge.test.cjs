// a web picture is written into the page; a stand-in curl answers, so nothing is fetched
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

test('a page carries the web pictures it shows', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-bridge-'));
  const lab = path.join(home, 'lab'), bin = path.join(home, 'bin');
  fs.mkdirSync(path.join(lab, 'pages', '01_a'), { recursive: true });
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'curl'), '#!/bin/sh\nwhile [ "$1" != "-o" ]; do shift; done\nprintf pic > "$2"\nprintf image/jpeg\n', { mode: 0o755 });
  fs.writeFileSync(path.join(lab, 'pages/01_a/01-1.html'), '<img alt="" src="https://example.test/a.jpg?w=1&amp;h=2"><a href="https://example.test/b">b</a>');
  execFileSync(process.execPath, ['-e', `
    const { bundle } = require(${JSON.stringify(path.join(__dirname, 'bridge.cjs'))});
    require('fs').writeFileSync(${JSON.stringify(path.join(home, 'out.html'))}, bundle({ root: ${JSON.stringify(lab)}, folders: [] }, 'pages/01_a/01-1.html'));
  `], { env: { ...process.env, HOME: home, PATH: `${bin}:${process.env.PATH}` } });
  const html = fs.readFileSync(path.join(home, 'out.html'), 'utf8');
  assert.ok(html.includes('src="data:image/jpeg;base64,cGlj"'));
  assert.ok(html.includes('href="https://example.test/b"'));
  fs.rmSync(home, { recursive: true, force: true });
});
