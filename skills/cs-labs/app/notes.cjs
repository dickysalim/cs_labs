// The notes a lab keeps in principles.md and parked.md. One note is
//
//   ## Title
//   2026-12-15 · you · done
//   The text.
//
// The line after the title is the date, then ` · ` and who added it (you, or an agent's name), then ` · done` for a
// finished parked task. A note with only a date is read the same way. Agents write these files too, so a change from
// the app always reads the file as it is now, changes the one note it names, and writes the file back.
const fs = require('fs');

const DATE = /^(\d{4}-\d{2}-\d{2})((?: · [^·\n]+)*)\s*$/;
const HEADS = { 'principles.md': '# Principles', 'parked.md': '# Parked' };

function blockOf(raw) {
  const [title, ...lines] = raw.replace(/\s+$/, '').split('\n');
  let date = '', by = '', done = false;
  const m = DATE.exec(lines[0] || '');
  if (m) {
    lines.shift();
    date = m[1];
    for (const tag of m[2].split(' · ').map((t) => t.trim()).filter(Boolean)) { if (tag === 'done') done = true; else by = tag; }
  }
  return { title: title.trim(), date, by, done, text: lines.join('\n').replace(/^\n+|\s+$/g, '') };
}

function parse(source, name) {
  const parts = source.split(/^## +/m);
  const head = parts.shift().replace(/\s+$/, '') || HEADS[name] || '';
  return { head, blocks: parts.map(blockOf) };
}

function render({ head, blocks }) {
  const body = blocks.map((b) => {
    const line = [b.date, b.by, b.done && 'done'].filter(Boolean).join(' · ');
    return `## ${b.title}${line ? `\n${line}` : ''}${b.text ? `\n${b.text}` : ''}`;
  });
  return `${[head, ...body].filter(Boolean).join('\n\n')}\n`;
}

// what the app and the guide read: the text of a note on one line, as before
const list = (source, name) => parse(source, name).blocks.map((b) => ({ title: b.title, date: b.date, by: b.by, done: b.done, note: b.text.replace(/\s*\n\s*/g, ' ') }));

const line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').replace(/^#+\s*/, '').trim().slice(0, max);
const body = (v, max) => String(v ?? '').trim().replace(/^(#{2}) /gm, ' $1 ').slice(0, max);

// op: add { title, text }, delete { title, date }, done { title, date }, undone { title, date }
function edit(file, value, today = new Date().toLocaleDateString('en-CA')) {
  const name = file.split('/').pop();
  let source = '';
  try { source = fs.readFileSync(file, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const doc = parse(source, name);
  const at = () => doc.blocks.findIndex((b) => b.title === line(value.title, 200) && (!value.date || b.date === value.date));
  if (value.op === 'add') {
    const title = line(value.title, 200);
    if (!title) return { error: 'a note needs a title' };
    doc.blocks.push({ title, date: today, by: 'you', done: false, text: body(value.text, 2000) });
  } else if (['delete', 'done', 'undone'].includes(value.op)) {
    const i = at();
    if (i < 0) return { error: 'that note is no longer in the file' };
    if (value.op === 'delete') doc.blocks.splice(i, 1);
    else {
      doc.blocks[i].done = value.op === 'done';
      doc.blocks[i].date ||= today;
    }
  } else return { error: 'not found' };
  fs.mkdirSync(require('path').dirname(file), { recursive: true });
  fs.writeFileSync(file, render(doc));
  return { ok: true };
}

module.exports = { parse, render, list, edit };
