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

// In parked.md a `### Title` note is a subtask of the `## Title` above it. Elsewhere `###` is part of the text.
function parse(source, name) {
  const nested = name === 'parked.md';
  const parts = source.split(nested ? /^(?=###? +)/m : /^(?=## +)/m);
  const head = /^##/.test(parts[0]) ? '' : parts.shift().replace(/\s+$/, '');
  const blocks = [];
  for (const part of parts) {
    const sub = nested && part.startsWith('### ');
    const block = blockOf(part.replace(/^#+ +/, ''));
    if (sub && blocks.length) blocks.at(-1).subs.push(block);
    else blocks.push({ ...block, subs: [] });
  }
  return { head: head || HEADS[name] || '', blocks };
}

const one = (mark) => (b) => {
  const line = [b.date, b.by, b.done && 'done'].filter(Boolean).join(' · ');
  return `${mark} ${b.title}${line ? `\n${line}` : ''}${b.text ? `\n${b.text}` : ''}`;
};

function render({ head, blocks }) {
  const body = blocks.flatMap((b) => [one('##')(b), ...(b.subs || []).map(one('###'))]);
  return `${[head, ...body].filter(Boolean).join('\n\n')}\n`;
}

// what the app and the guide read: the text of a note on one line, as before
const flat = (b) => ({ title: b.title, date: b.date, by: b.by, done: b.done, note: b.text.replace(/\s*\n\s*/g, ' ') });
const shown = (blocks) => blocks.map((b) => ({ ...flat(b), subs: b.subs.map(flat) }));
const list = (source, name) => shown(parse(source, name).blocks);

const line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').replace(/^#+\s*/, '').trim().slice(0, max);
const body = (v, max) => String(v ?? '').trim().replace(/^(#{2,3}) /gm, ' $1 ').slice(0, max);

// the note a { title, date } names, with the list it stands in and, for a subtask, its task
function find(blocks, ref) {
  const title = line(ref?.title, 200);
  const same = (b) => b.title === title && (!ref.date || b.date === ref.date);
  for (const task of blocks) {
    if (same(task)) return { note: task, list: blocks, parent: null };
    const sub = task.subs.find(same);
    if (sub) return { note: sub, list: task.subs, parent: task };
  }
  return null;
}

// Puts a note before, after or into another one. A task keeps its subtasks: one level only, so a task that
// becomes a subtask brings them along beside it.
function move(blocks, value) {
  const from = find(blocks, value);
  const to = find(blocks, value.target);
  if (!from || !to) return false;
  if (from.note === to.note || from.note.subs?.includes(to.note)) return true;
  from.list.splice(from.list.indexOf(from.note), 1);
  const task = from.note;
  const kids = task.subs || [];
  delete task.subs;
  if (value.where === 'into' && !to.parent) to.note.subs.push(task, ...kids);
  else {
    const at = to.list.indexOf(to.note) + (value.where === 'before' ? 0 : 1);
    if (to.parent) to.list.splice(at, 0, task, ...kids);
    else to.list.splice(at, 0, { ...task, subs: kids });
  }
  return true;
}

// a subtask back out: it goes under its task, and takes the subtasks that followed it
function outdent(blocks, value) {
  const from = find(blocks, value);
  if (!from) return false;
  if (!from.parent) return true;
  const after = from.list.splice(from.list.indexOf(from.note)).slice(1);
  blocks.splice(blocks.indexOf(from.parent) + 1, 0, { ...from.note, subs: after });
  return true;
}

// op: add { title, text, under, after }, delete, done, undone, rename { to }, move { target, where }, outdent.
// A note is named by { title, date }. `under` and `after` name the task to add to, or to add next to.
function edit(file, value, today = new Date().toLocaleDateString('en-CA')) {
  const name = file.split('/').pop();
  const nested = name === 'parked.md';
  let source = '';
  try { source = fs.readFileSync(file, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const doc = parse(source, name);
  const gone = { error: 'that note is no longer in the file' };
  if (value.op === 'add') {
    const title = line(value.title, 200);
    if (!title) return { error: 'a note needs a title' };
    const note = { title, date: today, by: 'you', done: false, text: body(value.text, 2000) };
    const after = value.after && find(doc.blocks, value.after);
    const under = nested && value.under && find(doc.blocks, value.under);
    if ((value.after && !after) || (value.under && !under)) return gone;
    if (after) after.list.splice(after.list.indexOf(after.note) + 1, 0, after.parent ? note : { ...note, subs: [] });
    else if (under && !under.parent) under.note.subs.push(note);
    else doc.blocks.push({ ...note, subs: [] });
  } else if (['delete', 'done', 'undone', 'rename'].includes(value.op)) {
    const hit = find(doc.blocks, value);
    if (!hit) return gone;
    if (value.op === 'delete') hit.list.splice(hit.list.indexOf(hit.note), 1);
    else if (value.op === 'rename') {
      const title = line(value.to, 200);
      if (!title) return { error: 'a note needs a title' };
      hit.note.title = title;
      hit.note.date ||= today;
    } else {
      // finishing a task finishes what is under it
      for (const note of [hit.note, ...(value.op === 'done' ? hit.note.subs || [] : [])]) {
        note.done = value.op === 'done';
        note.date ||= today;
      }
    }
  } else if (nested && value.op === 'move' && ['before', 'after', 'into'].includes(value.where)) {
    if (!move(doc.blocks, value)) return gone;
  } else if (nested && value.op === 'outdent') {
    if (!outdent(doc.blocks, value)) return gone;
  } else return { error: 'not found' };
  fs.mkdirSync(require('path').dirname(file), { recursive: true });
  fs.writeFileSync(file, render(doc));
  return { ok: true, notes: shown(doc.blocks) };
}

module.exports = { parse, render, list, edit };
