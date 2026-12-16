// Principles and Parked tasks, drawn as the design draws them. Both are notes a lab keeps in principles.md and
// parked.md. The server reads the file as it is now for every change, so a note an agent just added is never lost,
// and answers with the list as it then stands.
import { filterMenu } from './menu.js';
import { toast } from './browse.js';
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const who = (by) => (by === 'you' ? 'You' : by || 'Agent');
const kept = { by: { principles: 'any', parked: 'any' }, q: { principles: '', parked: '' }, hideDone: true };
const ref = (n) => ({ title: n.title, date: n.date });
const same = (a, b) => !!a && !!b && a.title === b.title && a.date === b.date;

// the task whose text is being typed: { id, note } for one in the file, { id: null, under, after } for a new one
let editing = null;
export const notesTyping = () => !!editing;
export const stopNotes = () => { editing = null; };
// changes go to the file one after another, in the order they were made
let queue = Promise.resolve();

export function notesWindow({ kind, project, source, list, bar, redraw }) {
  const principles = kind === 'principles';
  const all = () => project[kind];
  const count = () => all().length;

  // answers true once the file holds the change
  const write = (value) => {
    queue = queue.then(() => source.change(project, kind, value)).then((answer) => {
      if (answer.error) throw new Error(answer.error);
      project[kind] = answer.notes;
      return true;
    }).catch((error) => { toast(`Not saved: ${error.message}.`); return false; });
    return queue;
  };
  const then = (value) => write(value).then(redraw);

  const mine = (n) => kept.by[kind] === 'any' || (n.by === 'you') === (kept.by[kind] === 'you');
  const found = (n) => `${n.title} ${n.note}`.toLowerCase().includes(kept.q[kind].toLowerCase());

  // deleting asks twice: the first press turns the button into "Sure?" for a few seconds
  const trash = (n) => {
    const b = el('button', { type: 'button', className: 'tdel', textContent: '✕', title: 'Delete', ariaLabel: `Delete ${n.title}` });
    let timer = 0;
    b.onclick = () => {
      if (b.classList.contains('sure')) { clearTimeout(timer); then({ op: 'delete', ...ref(n) }); return; }
      b.classList.add('sure'); b.textContent = 'Sure?';
      timer = setTimeout(() => { b.classList.remove('sure'); b.textContent = '✕'; }, 3000);
    };
    return b;
  };

  const addPrinciple = () => {
    const title = el('input', { maxLength: 200, placeholder: 'Gentle, never nagging' });
    const text = el('textarea', { maxLength: 2000, placeholder: 'What it means and why' });
    const said = el('p', { className: 'said', role: 'status' });
    const cancel = el('button', { type: 'button', textContent: 'Cancel' });
    const form = el('form', {}, el('h3', { textContent: 'Add a principle' }), el('label', {}, 'Principle title', title), el('label', {}, 'Principle content', text), said,
      el('div', { className: 'ends' }, cancel, el('button', { type: 'submit', className: 'go', textContent: 'Add principle' })));
    const box = el('div', { className: 'ask' }, form);
    cancel.onclick = () => box.remove();
    box.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') box.remove(); };
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!title.value.trim() || !text.value.trim()) { said.textContent = 'Give it a title and content.'; return; }
      // the window stays until the file has it, so nothing typed is lost
      write({ op: 'add', title: title.value, text: text.value }).then((ok) => { if (ok) { box.remove(); redraw(); toast('Principle added.'); } });
    };
    document.getElementById('browse').append(box);
    title.focus();
  };

  // ---- tasks ----
  const top = () => all();
  const flat = () => top().flatMap((t) => [{ note: t, parent: null }, ...t.subs.map((s) => ({ note: s, parent: t }))]);
  const spot = (n) => flat().find((x) => same(x.note, n));
  const newTask = (where = {}) => { editing = { id: null, under: null, after: null, ...where }; draw(); };

  // saves what is typed, then does `next` with the task as it now is (none when nothing was typed)
  function finish(value, next) {
    const now = editing;
    if (!now) return;
    editing = null;
    const text = value.replace(/\s+/g, ' ').trim();
    let saved = Promise.resolve(true);
    let task = now.note || null;
    if (now.note) {
      if (!text) { saved = write({ op: 'delete', ...ref(now.note) }); task = null; }
      else if (text !== now.note.title) { saved = write({ op: 'rename', ...ref(now.note), to: text }); task = { ...now.note, title: text }; }
    } else if (text) {
      const date = new Date().toLocaleDateString('en-CA');
      saved = write({ op: 'add', title: text, ...(now.after && { after: ref(now.after) }), ...(now.under && { under: ref(now.under) }) });
      task = { title: text, date };
    }
    saved.then((ok) => {
      // a failed save keeps the words in the box
      if (!ok) { editing = now; now.value = value; redraw(); return; }
      if (next) next(task); else redraw();
    });
  }
  const startEdit = (n) => { const at = spot(n); editing = at ? { id: true, note: at.note } : null; redraw(); };
  // Tab: under the task above. Shift Tab: back out.
  const nest = (n, back) => {
    const at = spot(n);
    if (!at) return redraw();
    let value = null;
    if (back) { if (at.parent) value = { op: 'outdent', ...ref(n) }; }
    else if (!at.parent && top().indexOf(at.note) > 0) value = { op: 'move', ...ref(n), target: ref(top()[top().indexOf(at.note) - 1]), where: 'into' };
    (value ? write(value) : Promise.resolve()).then(() => startEdit(n));
  };

  function field() {
    const input = el('input', { id: 'tedit', value: editing.value ?? editing.note?.title ?? '', placeholder: 'New task', ariaLabel: 'Task', maxLength: 200 });
    input.oninput = () => { editing.value = input.value; };
    input.onkeydown = (e) => {
      if (e.isComposing) return;
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        finish(input.value, (task) => { if (task) newTask({ after: task }); else redraw(); });
      } else if (e.key === 'Escape') { e.preventDefault(); finish(input.value); }
      else if (e.key === 'Tab') { e.preventDefault(); finish(input.value, (task) => { if (task) nest(task, e.shiftKey); else redraw(); }); }
    };
    // clicking away keeps it; a redraw takes the box out without that
    input.onblur = () => setTimeout(() => { if (input.isConnected) finish(input.value); });
    return input;
  }

  const zone = (e, row) => { const box = row.getBoundingClientRect(), y = (e.clientY - box.top) / box.height; return y < 0.28 ? 'before' : y > 0.72 ? 'after' : 'into'; };
  const unmark = () => { for (const r of list.querySelectorAll('.drop-before,.drop-after,.drop-into')) r.classList.remove('drop-before', 'drop-after', 'drop-into'); };
  let dragged = null;

  function taskRow(n, child) {
    const open = editing?.note && same(editing.note, n);
    const tick = el('button', { type: 'button', className: 'tick', role: 'checkbox', ariaChecked: String(n.done), ariaLabel: n.done ? 'Mark as not done' : 'Mark as done' });
    tick.onclick = () => then({ op: n.done ? 'undone' : 'done', ...ref(n) });
    const text = open ? field() : el('span', { className: 'ttext', textContent: n.title, tabIndex: 0 });
    if (!open) {
      text.onclick = () => startEdit(n);
      text.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); startEdit(n); } };
    }
    const row = el('div', { className: `trow${child ? ' sub' : ''}${n.done ? ' done' : ''}`, draggable: !open },
      tick,
      el('div', { className: 'twords' }, text, ...(n.note ? [el('span', { className: 'tnote', textContent: n.note })] : [])),
      el('span', { className: 'tmeta', textContent: n.done ? `Done · ${who(n.by)}` : who(n.by) }),
      trash(n));
    row.ondragstart = (e) => { dragged = n; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', n.title); };
    row.ondragend = () => { dragged = null; unmark(); };
    row.ondragover = (e) => { if (!dragged || same(dragged, n)) return; e.preventDefault(); unmark(); row.classList.add(`drop-${zone(e, row)}`); };
    row.ondrop = (e) => {
      if (!dragged || same(dragged, n)) return;
      e.preventDefault();
      const value = { op: 'move', ...ref(dragged), target: ref(n), where: zone(e, row) };
      dragged = null;
      then(value);
    };
    return row;
  }

  // a new task's box stands where the task will be
  const draftRow = (child) => el('div', { className: `trow${child ? ' sub' : ''}` }, el('span', { className: 'tick ghost' }), el('div', { className: 'twords' }, field()), el('span', { className: 'tmeta', textContent: 'You' }), el('span', {}));

  function draw() {
    let shown;
    const line = el('div', { className: 'count' });
    if (principles) {
      shown = all().filter((n) => mine(n) && found(n));
      line.append(el('span', { textContent: `${shown.length} ${shown.length === 1 ? 'principle' : 'principles'}` }));
      list.replaceChildren(line, shown.length
        ? el('ol', { className: 'rules' }, ...shown.map((n) => el('li', {},
          el('span', { className: 'rn', textContent: String(all().indexOf(n) + 1).padStart(2, '0') }),
          el('div', {}, el('b', { textContent: n.title }), ...(n.note ? [el('p', { textContent: n.note })] : [])),
          el('span', { className: 'rmeta' }, `Added by ${who(n.by)}`, el('br'), n.date),
          trash(n))))
        : el('p', { className: 'muted', textContent: count() ? 'None match.' : 'No principles yet.' }));
    } else {
      const open = top().filter((t) => !t.done).length;
      const done = flat().filter((x) => x.note.done).length;
      const visible = (n) => (!kept.hideDone || !n.done) && mine(n);
      const shows = (t) => (visible(t) && found(t)) || t.subs.some((s) => visible(s) && found(s));
      line.append(el('span', { textContent: `${open} open` }), ...(done ? [el('span', { textContent: `· ${done} finished${kept.hideDone ? ', hidden' : ''}` })] : []));
      const rows = [];
      const draftHere = (ref_, child) => { if (editing && !editing.note && same(editing.after, ref_)) rows.push(draftRow(child)); };
      for (const t of top().filter(shows)) {
        rows.push(taskRow(t));
        for (const s of t.subs.filter(visible)) { rows.push(taskRow(s, true)); draftHere(s, true); }
        if (editing && !editing.note && same(editing.under, t)) rows.push(draftRow(true));
        draftHere(t, false);
      }
      // nothing to stand next to: the box goes at the end
      if (editing && !editing.note && !rows.some((r) => r.querySelector('#tedit'))) rows.push(draftRow(false));
      const add = el('div', { className: 'tnew', tabIndex: 0 }, el('span', { className: 'tick ghost' }), el('span', { className: 'muted', textContent: 'New task' }));
      add.onclick = () => newTask();
      add.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); newTask(); } };
      list.replaceChildren(line, el('div', { className: 'tlist' }, ...rows, add), el('p', { className: 'muted thint', textContent: 'Tab makes a task a subtask, Shift Tab takes it back out. Drag a task onto another to put it inside.' }));
    }
    const box = list.querySelector('#tedit');
    if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
    return shown;
  }

  // the row above the list: it stays while the list under it is typed into
  if (bar.dataset.kind !== `${project.id}/${kind}`) {
    bar.dataset.kind = `${project.id}/${kind}`;
    editing = null;
  }
  const search = el('input', { type: 'search', className: 'tsearch', value: kept.q[kind], placeholder: `Search ${principles ? 'principles' : 'tasks'}`, ariaLabel: 'Search' });
  const by = filterMenu({
    label: 'Added by', value: kept.by[kind],
    options: [{ value: 'any', text: 'Anyone' }, { value: 'you', text: 'You' }, { value: 'agent', text: 'Agent' }],
    onPick: (v) => { kept.by[kind] = v; redraw(); },
  });
  const tools = [search, by];
  if (!principles) {
    const toggle = el('button', { type: 'button', className: 'switch', role: 'switch', ariaChecked: String(kept.hideDone) }, el('i'), 'Hide finished');
    toggle.onclick = () => { kept.hideDone = !kept.hideDone; redraw(); };
    tools.push(toggle);
  }
  tools.push(el('div', { className: 'acts' }, el('button', { type: 'button', className: 'go', textContent: principles ? '+ Add principle' : '+ New task', onclick: () => (principles ? addPrinciple() : newTask()) })));
  search.oninput = () => { kept.q[kind] = search.value; draw(); };
  bar.replaceChildren(...tools);
  bar.hidden = false;
  draw();
  return 1; // the list says itself when it is empty
}
