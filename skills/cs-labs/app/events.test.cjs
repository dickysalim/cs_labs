// node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const events = require('./events.cjs');

const git = (root, ...args) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t', ...args]);

test('a commit is told with the files it changed; a save is not', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-labs-events-'));
  git(root, 'init', '-q');
  fs.writeFileSync(path.join(root, 'a.html'), '1');
  git(root, 'add', '-A');
  git(root, 'commit', '-qm', 'first');
  const sent = [];
  let close;
  events.stream({ on: (_, f) => { close = f; } }, { writeHead() {}, write: (s) => sent.push(s) }, [root], git);
  fs.writeFileSync(path.join(root, 'a.html'), '2');
  await new Promise((done) => setTimeout(done, 1500));
  assert.strictEqual(sent.length, 1);
  git(root, 'commit', '-qam', 'second');
  await new Promise((done) => setTimeout(done, 1800));
  close();
  assert.strictEqual(sent.length, 2);
  assert.deepStrictEqual(JSON.parse(sent[1].slice(6)).paths, [path.join(root, '.git', 'logs', 'HEAD'), path.join(root, 'a.html')]);
});
