// The Open project window: one card per project folder, over the whole app, chat included.
// The caller says what Open, Cancel and Add project do; this draws the window and keeps the choice.
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const waiting = (p) => p.pages.filter((x) => x.meta?.status === 'open').length;

// projects: the hub's projects (a folder that cannot be opened has an `error`). selected: the id to start on.
// cancel: leaves the window without choosing; leave it out on the first launch, when there is nothing to go back to.
export function projectsWindow({ projects, selected, current, cancel, open, add, day }) {
  let chosen = projects.find((p) => p.id === selected && !p.error) || projects.find((p) => !p.error) || null;
  const nodes = new Map();
  const path = el('span', { className: 'pw-path' });
  const go = el('button', { type: 'button', className: 'pw-open', textContent: 'Open', onclick: () => chosen && open(chosen) });
  const list = el('div', { className: 'pw-list', role: 'listbox', ariaLabel: 'Projects' });

  function select(p) {
    chosen = p;
    for (const [project, node] of nodes) {
      node.classList.toggle('sel', project === p);
      node.ariaSelected = String(project === p);
    }
    path.textContent = p ? p.root : 'Choose a project to open';
    go.disabled = !p || !!p.error;
  }

  function card(p) {
    const thumb = el('div', { className: 'pw-thumb' });
    const none = () => el('span', { textContent: 'No preview' });
    const latest = p.error ? null : [...p.pages].sort((a, b) => b.edited - a.edited).find((x) => x.thumb);
    if (latest) {
      const img = el('img', { src: latest.thumb, alt: '', draggable: false });
      img.onerror = () => img.replaceWith(none());
      thumb.append(img);
    } else thumb.append(none());
    const lines = p.error
      ? [el('small', { textContent: `Cannot be opened: ${p.error}.` })]
      : [
        el('small', { textContent: `${p.pages.length} pages · ${p.concerns.length} concerns · ${waiting(p)} waiting` }),
        el('small', { textContent: p.pages.length ? `Edited ${day(Math.max(...p.pages.map((x) => x.edited)))}` : 'No pages yet' }),
      ];
    const node = el('div', { className: `pw-card${p.error ? ' bad' : ''}`, tabIndex: 0, role: 'option' }, thumb, el('div', { className: 'pw-meta' }, el('b', { textContent: p.name }, ...(p.id === current ? [el('small', { textContent: ' (open)' })] : [])), ...lines));
    node.onclick = () => select(p);
    node.ondblclick = () => { select(p); if (!p.error) open(p); };
    node.onkeydown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); select(p); if (!p.error) open(p); } else if (e.key === ' ') { e.preventDefault(); select(p); }
    };
    nodes.set(p, node);
    return node;
  }

  if (projects.length) list.append(...projects.map(card));
  else list.append(el('p', { className: 'pw-none', textContent: 'No projects yet. Add the folder of a lab to start.' }));
  select(chosen);

  const foot = el('footer', {}, path);
  if (cancel) foot.append(el('button', { type: 'button', className: 'pw-quiet', textContent: 'Cancel', onclick: cancel }));
  foot.append(go);
  const box = el('div', { className: 'pw-box' },
    el('header', {}, el('h3', { textContent: 'Open project' }), el('button', { type: 'button', className: 'pw-ghost', textContent: 'Add project', onclick: add })),
    list, foot);
  const win = el('div', { className: `pw${cancel ? '' : ' first'}`, role: 'dialog', ariaModal: 'true', ariaLabel: 'Open project' }, box);
  const key = (e) => { if (e.key === 'Escape' && cancel) { e.preventDefault(); e.stopPropagation(); cancel(); } };
  addEventListener('keydown', key, true);
  document.body.append(win);
  (chosen ? nodes.get(chosen) : go).focus({ preventScroll: true });

  return { close: () => { removeEventListener('keydown', key, true); win.remove(); } };
}
