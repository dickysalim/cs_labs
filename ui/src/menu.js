// A filter button that opens a menu: "Status  All ▾". One menu is open at a time; a click elsewhere or Esc closes it.
// options: [{ value, text, count }]; the first option is the "no filter" one.
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
let opened = null; // the close function of the menu that is open

addEventListener('pointerdown', (e) => { if (opened && !e.target.closest('.fm')) opened(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && opened) { e.preventDefault(); e.stopPropagation(); opened(); } }, true);

export function filterMenu({ label, options, value, onPick }) {
  const now = options.find((o) => o.value === value) || options[0];
  // every label is laid in one cell, so the button keeps the width of the longest
  const vals = el('span', { className: 'vals' }, ...options.map((o) => el('span', { textContent: o.text, className: o === now ? 'on' : '' })));
  const button = el('button', { type: 'button', className: `fb${now !== options[0] ? ' active' : ''}`, ariaHasPopup: 'menu', ariaExpanded: 'false' },
    el('span', { className: 'muted', textContent: label }), vals, el('span', { textContent: '▾' }));
  const wrap = el('span', { className: 'fm' }, button);
  let popup = null;
  const close = () => { popup?.remove(); popup = null; button.ariaExpanded = 'false'; if (opened === close) opened = null; };
  button.onclick = () => {
    if (popup) { close(); return; }
    opened?.();
    button.ariaExpanded = 'true';
    popup = el('div', { className: 'fpop', role: 'menu' }, ...options.map((o) => {
      const item = el('button', { type: 'button', role: 'menuitem', ariaCurrent: String(o === now) }, el('span', { textContent: o.text + (o === now ? ' ✓' : '') }), el('span', { className: 'muted', textContent: o.count ?? '' }));
      item.onclick = () => { close(); onPick(o.value); };
      return item;
    }));
    wrap.append(popup);
    opened = close;
  };
  return wrap;
}
