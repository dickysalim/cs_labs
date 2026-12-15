// node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const notes = require('./notes.cjs');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-labs-notes-'));
const file = (name) => path.join(dir, name);

test('reads a date-only note, a note with who added it, and a finished task', () => {
  const list = notes.list('# Parked\n\n## A\n2026-12-15\nText one.\n\n## B\n2026-12-16 · you · done\n\n## C\n2026-12-17 · Claude Code\nline one\nline two\n', 'parked.md');
  assert.deepStrictEqual(list.map((n) => [n.title, n.date, n.by, n.done]), [['A', '2026-12-15', '', false], ['B', '2026-12-16', 'you', true], ['C', '2026-12-17', 'Claude Code', false]]);
  assert.strictEqual(list[2].note, 'line one line two');
});

test('add makes the file when it is missing, with the heading', () => {
  const f = file('parked.md');
  assert.deepStrictEqual(notes.edit(f, { op: 'add', title: 'Light mode', text: 'later' }, '2026-12-15'), { ok: true });
  assert.strictEqual(fs.readFileSync(f, 'utf8'), '# Parked\n\n## Light mode\n2026-12-15 · you\nlater\n');
});

test('a note an agent added in between is kept', () => {
  const f = file('principles.md');
  notes.edit(f, { op: 'add', title: 'First' }, '2026-12-15');
  fs.appendFileSync(f, '\n## By the agent\n2026-12-16 · Claude Code\nWritten while the app was open.\n');
  notes.edit(f, { op: 'add', title: 'Second' }, '2026-12-17');
  const list = notes.list(fs.readFileSync(f, 'utf8'), 'principles.md');
  assert.deepStrictEqual(list.map((n) => n.title), ['First', 'By the agent', 'Second']);
});

test('done, undone and delete change one note only', () => {
  const f = file('parked.md');
  notes.edit(f, { op: 'add', title: 'Two' }, '2026-12-18');
  notes.edit(f, { op: 'done', title: 'Two' });
  let list = notes.list(fs.readFileSync(f, 'utf8'), 'parked.md');
  assert.strictEqual(list.find((n) => n.title === 'Two').done, true);
  assert.strictEqual(list.find((n) => n.title === 'Light mode').done, false);
  notes.edit(f, { op: 'undone', title: 'Two' });
  notes.edit(f, { op: 'delete', title: 'Two' });
  list = notes.list(fs.readFileSync(f, 'utf8'), 'parked.md');
  assert.deepStrictEqual(list.map((n) => n.title), ['Light mode']);
});

test('a note that is gone says so and writes nothing', () => {
  const f = file('parked.md');
  const before = fs.readFileSync(f, 'utf8');
  assert.deepStrictEqual(notes.edit(f, { op: 'delete', title: 'Nope' }), { error: 'that note is no longer in the file' });
  assert.strictEqual(fs.readFileSync(f, 'utf8'), before);
});

test('a title cannot break the format', () => {
  const f = file('principles.md');
  assert.deepStrictEqual(notes.edit(f, { op: 'add', title: '' }), { error: 'a note needs a title' });
  notes.edit(f, { op: 'add', title: '## Sneaky\nsecond line', text: '## not a note' }, '2026-12-19');
  const list = notes.list(fs.readFileSync(f, 'utf8'), 'principles.md');
  assert.strictEqual(list.at(-1).title, 'Sneaky second line');
  assert.strictEqual(list.length, 4);
});

test('an unknown operation is refused', () => {
  assert.deepStrictEqual(notes.edit(file('x.md'), { op: 'nope' }), { error: 'not found' });
});
