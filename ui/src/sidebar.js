// A project's sidebar: its Concerns (the page groups), which the user puts into sections by dragging.
// layout = { loose: [concern keys, in order], sections: [{ name, closed, concerns }], names: { key: shown name } },
// kept in sidebar.json. A concern's key is the name its pages carry; renaming it only changes what is shown.
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

// the saved layout against the concerns that exist now: new ones join the loose list, gone ones drop out
export function arrange(saved, names) {
  const used = new Set();
  const keep = (list = []) => list.filter((n) => names.includes(n) && !used.has(n) && used.add(n));
  const sections = (saved.sections || []).map((s) => ({ name: s.name, closed: !!s.closed, concerns: keep(s.concerns) }));
  const loose = keep(saved.loose);
  return { loose: [...loose, ...names.filter((n) => !used.has(n))], sections, names: { ...saved.names } };
}

export function concerns({ box, layout, link, shown, rename, edit, changed }) {
  let drag = null;
  let naming = null; // the section, or the concern key, whose name is being typed
  const lists = () => [layout.loose, ...layout.sections.map((s) => s.concerns)];
  const take = (name) => lists().forEach((l) => { const i = l.indexOf(name); if (i >= 0) l.splice(i, 1); });
  const done = () => { render(); changed(); };

  // a place something can be dropped: `put(after)` does the move, `half` shows a line above or below
  function target(node, accepts, put, half = false) {
    if (!edit) return;
    const after = (e) => half && e.clientY > node.getBoundingClientRect().top + node.offsetHeight / 2;
    const clear = () => node.classList.remove('over', 'above', 'below');
    node.addEventListener('dragover', (e) => {
      if (!drag || !accepts(drag)) return;
      e.preventDefault();
      e.stopPropagation();
      clear();
      node.classList.add(half ? (after(e) ? 'below' : 'above') : 'over');
    });
    node.addEventListener('dragleave', clear);
    node.addEventListener('drop', (e) => {
      if (!drag || !accepts(drag)) return;
      e.preventDefault();
      e.stopPropagation();
      clear();
      put(after(e));
      done();
    });
  }
  function draggable(node, what) {
    if (!edit) return;
    node.draggable = true;
    node.addEventListener('dragstart', (e) => { drag = what; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', what.name || what.section.name); node.classList.add('dragged'); });
    node.addEventListener('dragend', () => { drag = null; node.classList.remove('dragged'); });
  }
  const concern = (d) => !!d.name;
  // the box a name is typed in: Enter or clicking away keeps it, Escape does not
  function field(value, label, apply) {
    const input = el('input', { value, maxLength: 60, ariaLabel: label });
    let finished = false;
    const finish = (keep) => {
      if (finished) return;
      finished = true;
      naming = null;
      apply(keep ? input.value.trim() : null);
      done();
    };
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); };
    input.onblur = () => finish(true);
    setTimeout(() => { input.focus(); input.select(); });
    return input;
  }
  const row = (name, list) => {
    // an emptied name goes back to the one the pages carry
    if (naming === name) return el('div', { className: 'concern-row' }, field(shown(name), 'Name', (to) => { if (to !== null) rename(name, to); }));
    const a = link(name);
    draggable(a, { name });
    target(a, (d) => concern(d) && d.name !== name, (after) => { const moved = drag.name; take(moved); list.splice(list.indexOf(name) + (after ? 1 : 0), 0, moved); }, true);
    if (!edit) return a;
    return el('div', { className: 'concern-row' }, a, el('button', { type: 'button', className: 'tool', textContent: '✎', title: 'Rename', ariaLabel: `Rename ${shown(name)}`, onclick: () => { naming = name; render(); } }));
  };

  const title = (section) => el('div', { className: 'section-head' }, field(section.name, 'Section name', (to) => {
    if (to) section.name = to;
    if (!section.name) layout.sections.splice(layout.sections.indexOf(section), 1);
  }));
  function head(section) {
    if (naming === section) return title(section);
    const toggle = el('button', { type: 'button', className: 'section-name', textContent: section.name, ariaExpanded: !section.closed });
    toggle.onclick = () => { section.closed = !section.closed; done(); };
    const line = el('div', { className: 'section-head' }, toggle);
    if (edit) {
      line.append(
        el('button', { type: 'button', className: 'tool', textContent: '✎', title: 'Rename section', ariaLabel: `Rename ${section.name}`, onclick: () => { naming = section; render(); } }),
        el('button', { type: 'button', className: 'tool', textContent: '×', title: 'Remove section (what is in it stays)', ariaLabel: `Remove section ${section.name}`, onclick: () => { layout.loose.push(...section.concerns); layout.sections.splice(layout.sections.indexOf(section), 1); done(); } }),
      );
    }
    draggable(line, { section });
    target(line, concern, () => { const moved = drag.name; take(moved); section.concerns.push(moved); section.closed = false; });
    target(line, (d) => d.section && d.section !== section, (after) => {
      const moved = drag.section;
      layout.sections.splice(layout.sections.indexOf(moved), 1);
      layout.sections.splice(layout.sections.indexOf(section) + (after ? 1 : 0), 0, moved);
    }, true);
    return line;
  }

  function render() {
    const label = el('div', { className: 'label' });
    if (edit) {
      label.append(el('button', { type: 'button', className: 'tool shown', textContent: '+ Section', onclick: () => { const section = { name: '', closed: false, concerns: [] }; layout.sections.push(section); naming = section; render(); } }));
    }
    target(label, concern, () => { const moved = drag.name; take(moved); layout.loose.push(moved); });
    const loose = el('div', { className: 'sections' }, ...layout.loose.map((n) => row(n, layout.loose)));
    const sections = layout.sections.map((s) => {
      const inside = el('div', { className: 'sections' }, ...s.concerns.map((n) => row(n, s.concerns)));
      if (!s.concerns.length && edit) inside.append(el('p', { className: 'drop-here', textContent: 'Drag here' }));
      target(inside, concern, () => { const moved = drag.name; take(moved); s.concerns.push(moved); });
      return el('div', { className: `user-section${s.closed ? ' closed' : ''}` }, head(s), inside);
    });
    box.replaceChildren(...(edit ? [label] : []), loose, ...sections);
    box.dispatchEvent(new Event('rendered'));
  }
  render();
}
