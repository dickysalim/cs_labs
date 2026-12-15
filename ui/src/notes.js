// Principles and Parked tasks: the notes a lab keeps in principles.md and parked.md, read and changed one note at a time.
// The server reads the file as it is now for every change, so a note an agent just added is never lost.
import { filterMenu } from './menu.js';
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const today = () => new Date().toLocaleDateString('en-CA');
const who = (by) => (by === 'you' ? 'You' : by || 'Agent');
const kept = { by: { principles: 'any', parked: 'any' }, hideDone: true };

// a small window asking for a title and, if wanted, a few lines; resolves to the answer, or null when cancelled
function ask({ heading, label, lines }) {
  return new Promise((done) => {
    const title = el('input', { type: 'text', ariaLabel: label, placeholder: label, required: true, maxLength: 200 });
    const text = lines ? el('textarea', { rows: 4, ariaLabel: 'Details', placeholder: 'Details (optional)', maxLength: 2000 }) : null;
    const cancel = el('button', { type: 'button', className: 'btn', textContent: 'Cancel' });
    const form = el('form', {}, el('b', { textContent: heading }), title, ...(text ? [text] : []), el('div', {}, cancel, el('button', { type: 'submit', className: 'btn', textContent: 'Add' })));
    const box = el('dialog', { className: 'add' }, form);
    let answer = null;
    cancel.onclick = () => box.close();
    form.onsubmit = (e) => { e.preventDefault(); answer = { title: title.value.trim(), text: text ? text.value.trim() : '' }; box.close(); };
    box.onclose = () => { box.remove(); done(answer); };
    document.body.append(box);
    box.showModal();
    title.focus();
  });
}

export function notesWindow({ kind, project, source, list, bar, day, redraw, say }) {
  const principles = kind === 'principles';
  const all = project[kind];
  const by = kept.by[kind];
  const mine = (n) => by === 'any' || (n.by === 'you') === (by === 'you');
  const finished = all.filter((n) => n.done).length;
  const items = all.filter((n) => mine(n) && (principles || !n.done || !kept.hideDone));

  // one change: the server does it on the file, then the list here follows
  const write = (value, apply) => source.change(project, kind, value).then(() => { apply(); redraw(); }).catch((error) => { say(`Not saved: ${error.message}.`); redraw(); });
  const add = async () => {
    const got = await ask(principles ? { heading: 'Add a principle', label: 'The rule', lines: true } : { heading: 'New task', label: 'What to do later', lines: true });
    if (got?.title) write({ op: 'add', ...got }, () => all.push({ title: got.title, date: today(), by: 'you', done: false, note: got.text.replace(/\s*\n\s*/g, ' ') }));
  };
  const remove = (n) => write({ op: 'delete', title: n.title, date: n.date }, () => all.splice(all.indexOf(n), 1));
  const tick = (n) => write({ op: n.done ? 'undone' : 'done', title: n.title, date: n.date }, () => { n.done = !n.done; });

  // deleting asks twice: the first press turns the button into "Sure?" for a few seconds
  const trash = (n) => {
    const b = el('button', { type: 'button', className: 'tdel', textContent: '✕', title: 'Delete', ariaLabel: `Delete ${n.title}` });
    let timer = 0;
    b.onclick = () => {
      if (b.classList.contains('sure')) { clearTimeout(timer); remove(n); return; }
      b.classList.add('sure'); b.textContent = 'Sure?';
      timer = setTimeout(() => { b.classList.remove('sure'); b.textContent = '✕'; }, 3000);
    };
    return b;
  };

  const meta = (n) => (n.done ? `Done · ${who(n.by)}` : `${who(n.by)}${n.date ? ` · ${day(Date.parse(n.date))}` : ''}`);
  let body;
  if (!items.length) body = el('p', { className: 'nonote', textContent: principles ? 'No principles yet.' : (all.length && kept.hideDone ? 'Nothing open. Finished tasks are hidden.' : 'Nothing parked. Say “Park it” to keep something for later.') });
  else if (principles) {
    body = el('ol', { className: 'rules' }, ...items.map((n) => el('li', {},
      el('span', { className: 'rn', textContent: String(all.indexOf(n) + 1).padStart(2, '0') }),
      el('div', {}, el('b', { textContent: n.title }), ...(n.note ? [el('p', { textContent: n.note })] : [])),
      el('span', { className: 'rmeta', textContent: meta(n) }), trash(n))));
  } else {
    body = el('div', { className: 'tasks' }, ...items.map((n) => {
      const box = el('button', { type: 'button', className: 'tick', role: 'checkbox', ariaChecked: String(n.done), ariaLabel: n.done ? 'Mark as not done' : 'Mark as done' });
      box.onclick = () => tick(n);
      return el('div', { className: `trow${n.done ? ' done' : ''}` }, box,
        el('div', { className: 'ttext' }, el('b', { textContent: n.title }), ...(n.note ? [el('p', { textContent: n.note })] : [])),
        el('span', { className: 'rmeta', textContent: meta(n) }), trash(n));
    }));
  }
  list.replaceChildren(body);

  const tools = [
    filterMenu({
      label: 'Added by', value: by,
      options: [{ value: 'any', text: 'Anyone' }, { value: 'you', text: 'You' }, { value: 'agent', text: 'Agents' }],
      onPick: (v) => { kept.by[kind] = v; redraw(); },
    }),
  ];
  if (!principles) {
    const toggle = el('button', { type: 'button', className: 'hide-done', role: 'switch', ariaChecked: String(kept.hideDone), textContent: `Hide finished${finished ? ` (${finished})` : ''}` });
    toggle.onclick = () => { kept.hideDone = !kept.hideDone; redraw(); };
    tools.push(toggle);
  }
  tools.push(el('button', { type: 'button', className: 'btn primary-add', textContent: principles ? '+ Add principle' : '+ New task', onclick: add }));
  bar.replaceChildren(el('div', { className: 'notebar' }, ...tools));
  bar.hidden = false;
  return items.length;
}
