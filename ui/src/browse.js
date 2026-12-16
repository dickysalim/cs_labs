// The parts of the browse screen that open over it, drawn as the design draws them: the card's right-click menu,
// and the two requests to an agent (a new concern, a new page).
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const screen = () => document.getElementById('browse');

// the sidebar's icons, on the design's 16 grid
export const navIcon = (name) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${{
  recent: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM8 5v3l2 2',
  waiting: 'M3 12h10l-1.5-2V7a3.5 3.5 0 0 0-7 0v3zM6.5 14h3',
  design: 'M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9 9h4v4H9z',
  principles: 'M4 2h8v12H4zM6 5h4',
  skills: 'M4 2h8v12H4zM6 5h4',
  assets: 'M2 4h4l1.5 1.5H14V13H2z',
  folder: 'M2 4h4l1.5 1.5H14V13H2z',
  parked: 'M5 2h6v12l-3-2.5L5 14z',
}[name]}"/></svg>`;

let menu = null;
export function closeMenu() { menu?.remove(); menu = null; }
addEventListener('pointerdown', (e) => { if (menu && !menu.contains(e.target)) closeMenu(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu) { e.preventDefault(); e.stopPropagation(); closeMenu(); } }, true);

// at the pointer, kept inside the window
export function cardMenu(e, items) {
  closeMenu();
  const box = screen().getBoundingClientRect();
  menu = el('div', { className: 'menu', role: 'menu' }, ...items.map(([text, run]) => el('button', { type: 'button', role: 'menuitem', textContent: text, onclick: () => { closeMenu(); run(); } })));
  screen().append(menu);
  menu.style.left = `${Math.min(e.clientX - box.left, box.width - 210)}px`;
  menu.style.top = `${Math.min(e.clientY - box.top, box.height - menu.offsetHeight - 10)}px`;
}

// fields: [{ key, label, placeholder, lines, needed: 'what to say when it is empty', optional }]
export function askAgent({ heading, button, fields, agents, send }) {
  const inputs = new Map(fields.map((f) => [f.key, el(f.lines ? 'textarea' : 'input', { placeholder: f.placeholder, maxLength: f.lines ? 6000 : 200 })]));
  const who = el('select', { ariaLabel: 'Agent' }, ...agents.map((a) => el('option', { value: a.name, textContent: `${a.name}${a.listening === false ? ' (busy)' : ''}` })));
  const said = el('p', { className: 'said', role: 'status' });
  const cancel = el('button', { type: 'button', textContent: 'Cancel' });
  const form = el('form', {},
    el('h3', { textContent: heading }),
    ...fields.map((f) => el('label', {}, el('span', {}, f.label, ...(f.optional ? [el('span', { className: 'muted', textContent: ' (optional)' })] : [])), inputs.get(f.key))),
    agents.length ? el('label', { className: 'agentdd' }, 'Agent', who) : el('p', { className: 'muted', textContent: 'No agent is listening. It reads this when it next does.' }),
    said,
    el('div', { className: 'ends' }, cancel, el('button', { type: 'submit', className: 'go', textContent: button })));
  const box = el('div', { className: 'ask' }, form);
  const close = () => box.remove();
  cancel.onclick = close;
  box.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); };
  form.onsubmit = (e) => {
    e.preventDefault();
    const values = Object.fromEntries([...inputs].map(([key, input]) => [key, input.value.trim()]));
    const missing = fields.find((f) => f.needed && !values[f.key]);
    if (missing) { said.textContent = missing.needed; return; }
    close();
    send(values, agents.length ? who.value : '');
  };
  screen().append(box);
  inputs.values().next().value.focus();
}

let toastTimer = 0;
export function toast(text) {
  document.querySelector('.toast')?.remove();
  const box = el('div', { className: 'toast', role: 'status', textContent: text });
  screen().append(box);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.remove(), 3200);
}

export function ago(ms) {
  const minutes = Math.max(0, Math.round((Date.now() - ms) / 60000));
  const say = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;
  if (minutes < 1) return 'just now';
  if (minutes < 60) return say(minutes, 'minute');
  if (minutes < 1440) return say(Math.round(minutes / 60), 'hour');
  const days = Math.round(minutes / 1440);
  if (days === 1) return 'yesterday';
  if (days < 30) return say(days, 'day');
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
