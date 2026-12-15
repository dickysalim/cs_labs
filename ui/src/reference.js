// The Reference window: any file, shown as thumbnails and arranged into folders. On disk the files stay one
// flat pile in <project>/reference/; the folders exist only in reference_config.json.
// As Assets it is both piles in one view: `assets` says how a file is kept (see main.js). A file the agent made
// (src 'ai') can be looked at, opened and downloaded, never moved, renamed or deleted from here.
import { filterMenu } from './menu.js';
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const KINDS = { image: /\.(png|jpe?g|gif|webp|avif|svg)$/i, video: /\.(mp4|m4v|mov|webm)$/i, audio: /\.(mp3|wav|m4a|aac|ogg|flac)$/i, text: /\.(md|txt|csv|json|js|ts|css|html)$/i, pdf: /\.pdf$/i };
const kindOf = (name) => Object.keys(KINDS).find((k) => KINDS[k].test(name)) || 'other';
const extOf = (name) => (name.includes('.') ? name.split('.').pop() : 'file').toUpperCase().slice(0, 5);
const sizeOf = (n) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1)} MB`);

// what is picked survives a redraw (live reload), but not a move to another folder or project
let picked = new Set(), pickedIn = '';
let unlisten = () => {};

export function referenceWindow({ list, bar, note, project, pageOf, source, folder, go, redraw, assets }) {
  const ref = project.reference;
  const edit = true;
  const say = (text) => { note.textContent = text; note.hidden = !text; };
  const fail = (error) => say(`Not saved: ${error.message}`);
  const save = () => {
    const files = Object.fromEntries(ref.files.filter((f) => f.folder).map((f) => [f.name, { folder: f.folder }]));
    const kept = assets ? assets.persist(ref) : source.change(project, 'reference', { folders: ref.folders, files, links: ref.links });
    redraw();
    kept.catch(fail);
  };

  async function upload(files, into) {
    const failed = [];
    for (const [i, file] of [...files].entries()) {
      say(`Saving ${i + 1} of ${files.length}: ${file.name}`);
      try {
        const name = await source.upload(project, file, file.name.replace(/^\.+/, ''));
        ref.files.push({ name, folder: into, size: file.size, edited: Date.now() });
      } catch (error) { failed.push(`${file.name} (${error.message})`); }
    }
    say('');
    save();
    if (failed.length) say(`Not saved: ${failed.join(', ')}`);
  }

  // picking several: ⌘/Ctrl-click, Shift-click for a run, or drag a box over empty space
  const here = `${project.id}/${folder}`;
  if (pickedIn !== here) { picked = new Set(); pickedIn = here; }
  const keyOf = (item) => (item.name ? `file:${item.shelf || ''}:${item.name}` : `link:${item.page}:${item.title}`);
  const mixed = (name) => !!assets && ref.files.some((f) => f.folder === name && f.src === 'ai'); // a folder that holds agent files is the agent's to rename
  const tiles = []; // the tiles that can be picked, in the order shown
  let anchor = null, hint = null;
  const idle = edit ? 'Drop files here. Drag to select, then drag onto a folder.' : '';
  function paint() {
    tiles.forEach((t) => { t.box.classList.toggle('selected', picked.has(t.key)); t.box.setAttribute('aria-selected', picked.has(t.key)); });
    if (hint && edit) hint.textContent = picked.size ? `${picked.size} selected. Drag onto a folder, or press Esc.` : idle;
  }
  function choose(key, e) {
    const from = tiles.findIndex((t) => t.key === anchor), to = tiles.findIndex((t) => t.key === key);
    if (e.shiftKey && from >= 0) tiles.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((t) => picked.add(t.key));
    else { if (picked.has(key)) picked.delete(key); else picked.add(key); anchor = key; }
    paint();
  }

  // drag an item onto a folder (or back to the top); files from the computer can be dropped the same way
  let dragged = null; // the items being moved
  function target(node, into) {
    if (!edit) return;
    node.addEventListener('dragover', (e) => {
      if (!dragged && !e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();
      e.stopPropagation();
      node.classList.add('over');
    });
    node.addEventListener('dragleave', () => node.classList.remove('over'));
    node.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      node.classList.remove('over');
      if (dragged) { dragged.forEach((item) => { item.folder = into; }); dragged = null; picked.clear(); save(); } else if (e.dataTransfer.files.length) upload(e.dataTransfer.files, into);
    });
  }
  function draggable(node, item) {
    if (!edit) return;
    const key = keyOf(item);
    tiles.push({ key, box: node, item });
    node.draggable = true;
    node.addEventListener('click', (e) => {
      if (e.target.closest('.tool')) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey) { e.preventDefault(); e.stopPropagation(); choose(key, e); } else { picked.clear(); anchor = key; paint(); }
    }, true);
    node.addEventListener('dragstart', (e) => {
      if (!picked.has(key)) { picked = new Set([key]); anchor = key; paint(); }
      dragged = tiles.filter((t) => picked.has(t.key)).map((t) => t.item);
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragged.map((i) => i.name || i.title).join('\n'));
      if (dragged.length > 1) { // the pointer carries the count
        const badge = el('div', { className: 'drag-count', textContent: `${dragged.length} items` });
        document.body.append(badge);
        e.dataTransfer.setDragImage(badge, -8, -8);
        setTimeout(() => badge.remove());
      }
    });
    node.addEventListener('dragend', () => { dragged = null; });
  }

  function view(file) {
    const kind = kindOf(file.name);
    const body = el('p', { textContent: 'Loading…' });
    const holder = el('div', {}, body);
    const close = el('button', { type: 'button', className: 'btn', textContent: 'Close' });
    const header = el('header', {}, el('b', { textContent: file.name }));
    // the app hands a file to its own program; a browser downloads it
    if (source.open) {
      header.append(
        el('button', { type: 'button', className: 'btn', textContent: 'Open', onclick: () => source.open(project, file).catch((error) => say(`Not opened: ${error.message}`)) }),
        el('button', { type: 'button', className: 'btn', textContent: 'Show in Finder', onclick: () => source.reveal(project, file).catch((error) => say(`Not shown: ${error.message}`)) }),
      );
    }
    header.append(close);
    const dialog = el('dialog', { className: 'lightbox' }, header, holder);
    close.onclick = () => dialog.close();
    dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); };
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
    const none = (text) => holder.replaceChildren(el('p', { textContent: text }));
    const show = (node) => holder.replaceChildren(node);
    const failed = (error) => none(`No preview: ${error.message}`);
    if (kind === 'text') source.text(project, file).then((t) => show(el('pre', { textContent: t }))).catch(failed);
    else if (kind === 'image' || kind === 'video' || kind === 'audio') {
      source.url(project, file).then((src) => show(kind === 'image' ? el('img', { src, alt: file.name }) : el(kind, { src, controls: true, autoplay: true }))).catch(failed);
    } else if (kind === 'pdf' && !source.app) source.url(project, file).then((src) => show(el('iframe', { src, title: file.name }))).catch(failed);
    else if (source.app) source.thumb(project, file).then((src) => (src ? show(el('img', { src, alt: `First page of ${file.name}` })) : none('Press Open to see this file.'))).catch(failed);
    else source.url(project, file).then((src) => show(el('a', { className: 'btn', href: src, download: file.name, textContent: 'Download' }))).catch(failed);
  }

  const blank = (text) => el('span', { className: 'blank', textContent: text });
  const picture = (src, name) => {
    const img = el('img', { src, alt: '', loading: 'lazy', draggable: false });
    img.onerror = () => img.replaceWith(blank(extOf(name)));
    return img;
  };
  // the picture arrives when it is ready; the kind of file holds the place
  function thumb(file) {
    const kind = kindOf(file.name);
    if (kind === 'audio') return blank(`♪ ${extOf(file.name)}`);
    if (kind === 'text') {
      const pre = el('pre', {});
      source.text(project, file, 700).then((t) => { pre.textContent = t; }).catch(() => {});
      return pre;
    }
    const held = blank(extOf(file.name));
    if (kind === 'video' && !source.app) source.url(project, file).then((src) => held.replaceWith(el('video', { src: `${src}#t=0.5`, preload: 'metadata', muted: true, tabIndex: -1 })));
    else source.thumb(project, file).then((src) => { if (src) held.replaceWith(picture(src, file.name)); }).catch(() => {});
    return held;
  }

  // a tile: the link or button opens it, the small buttons beside it manage it
  function tile(open, art, name, sub, tools) {
    open.className = 'surface';
    open.append(el('div', { className: 'thumb' }, art), el('div', { className: 'text' }, el('b', { textContent: name, title: name }), typeof sub === 'string' ? el('p', { textContent: sub }) : el('p', {}, sub)));
    const box = el('div', { className: 'card tile' }, open);
    if (edit && tools.length) box.append(el('div', { className: 'tools' }, ...tools));
    return box;
  }
  const tool = (text, label, onclick) => el('button', { type: 'button', className: 'tool', textContent: text, title: label, ariaLabel: label, onclick });
  const button = () => el('button', { type: 'button' });

  // folders are named where they are made: an input stands in for the name
  function nameFolder(old) {
    const input = el('input', { value: old || '', placeholder: 'Folder name', maxLength: 60, ariaLabel: 'Folder name', className: 'folder-name' });
    let finished = false;
    const finish = (keep) => {
      if (finished) return;
      finished = true;
      const name = input.value.trim();
      if (!keep || !name || name === old || ref.folders.includes(name)) { redraw(); return; }
      if (old) {
        ref.folders[ref.folders.indexOf(old)] = name;
        [...ref.files, ...ref.links].forEach((i) => { if (i.folder === old) i.folder = name; });
        if (folder === old) { save(); go(name); return; }
      } else ref.folders.push(name);
      save();
    };
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); };
    input.onblur = () => finish(true);
    setTimeout(() => { input.focus(); input.select(); });
    return input;
  }
  const dropFolder = (name) => {
    ref.folders.splice(ref.folders.indexOf(name), 1);
    [...ref.files, ...ref.links].forEach((i) => { if (i.folder === name) i.folder = ''; });
    save();
    if (folder === name) go('');
  };

  // ---------- the bar: where you are, and adding ----------
  const crumbs = [];
  if (folder) {
    const top = el('button', { type: 'button', className: 'btn', textContent: '← All files', onclick: () => go('') });
    target(top, '');
    crumbs.push(top, el('b', { textContent: folder }));
  }
  const actions = [];
  if (edit) {
    const picker = el('input', { type: 'file', multiple: true, hidden: true });
    picker.onchange = () => upload(picker.files, folder);
    const make = el('button', { type: 'button', className: 'btn', textContent: 'New folder' });
    make.onclick = () => make.replaceWith(nameFolder(''));
    actions.push(picker, make, el('button', { type: 'button', className: 'btn', textContent: 'Add files', onclick: () => picker.click() }));
    if (folder && !mixed(folder)) actions.unshift(el('button', { type: 'button', className: 'btn', textContent: 'Rename folder', onclick: (e) => e.target.replaceWith(nameFolder(folder)) }), el('button', { type: 'button', className: 'btn', textContent: 'Remove folder', title: 'Its files move back to All files', onclick: () => dropFolder(folder) }));
  }
  if (assets) {
    actions.unshift(filterMenu({
      label: 'Source', value: assets.srcf, onPick: assets.setSrc,
      options: [{ value: '', text: 'Any' }, { value: 'you', text: 'Uploaded' }, { value: 'ai', text: 'AI generated' }],
    }));
  }
  hint = el('span', { className: 'hint', textContent: edit ? idle : ref.local ? `${ref.local} files stay on your computer: open CS Labs there to see them.` : '' });
  bar.replaceChildren(el('div', {}, ...crumbs), hint, el('div', {}, ...actions));
  bar.hidden = false;

  // ---------- the tiles ----------
  const folders = folder ? [] : ref.folders.map((name) => {
    const count = [...ref.files, ...ref.links].filter((i) => i.folder === name).length;
    const open = button();
    open.onclick = () => go(name);
    const box = tile(open, el('span', { className: 'blank folder' }), name, `${count} ${count === 1 ? 'item' : 'items'}`, []);
    target(box, name);
    return box;
  });
  const links = ref.links.filter((l) => l.folder === folder && (!assets || assets.srcf !== 'ai')).map((l) => {
    const page = pageOf(l.page);
    const open = el('a', page ? { href: page.hash } : {});
    const box = tile(open, page?.thumb ? picture(page.thumb, 'PAGE') : blank('PAGE'), l.title, l.note || 'Lab page', []);
    draggable(box, l);
    return box;
  });
  const files = ref.files.filter((f) => f.folder === folder && (!assets || !assets.srcf || f.src === assets.srcf)).sort((a, b) => b.edited - a.edited).map((file) => {
    const open = button();
    open.onclick = () => view(file);
    const mine = !assets || file.src !== 'ai';
    const flag = assets ? el('span', { className: `srcpill ${file.src}`, textContent: file.src === 'ai' ? 'AI generated' : 'Uploaded' }) : `${extOf(file.name)} · ${sizeOf(file.size)}`;
    const box = tile(open, thumb(file), file.name, flag, !mine ? [] : [
      tool('×', 'Move to reference/.trash', () => source.change(project, 'trash', { name: file.name }).then(() => { ref.files.splice(ref.files.indexOf(file), 1); save(); }).catch(fail)),
    ]);
    if (mine) draggable(box, file);
    return box;
  });
  const all = [...folders, ...links, ...files];
  all.forEach((box, i) => box.style.setProperty('--i', Math.min(i, 9)));
  list.replaceChildren(...all);
  picked = new Set(tiles.filter((t) => picked.has(t.key)).map((t) => t.key));
  paint();

  // the whole window takes files from the computer
  const main = list.closest('main');
  main.ondragover = edit ? (e) => { if (!dragged && e.dataTransfer.types.includes('Files')) { e.preventDefault(); main.classList.add('dropping'); } } : null;
  main.ondragleave = (e) => { if (!main.contains(e.relatedTarget)) main.classList.remove('dropping'); };
  main.ondrop = edit ? (e) => { main.classList.remove('dropping'); if (!dragged && e.dataTransfer.files.length) { e.preventDefault(); upload(e.dataTransfer.files, folder); } } : null;

  // a box dragged over empty space picks every tile it touches
  unlisten();
  const escape = (e) => { if (e.key === 'Escape' && picked.size && !document.querySelector('dialog[open]')) { picked.clear(); paint(); } };
  document.addEventListener('keydown', escape);
  unlisten = () => document.removeEventListener('keydown', escape);
  main.onpointerdown = !edit ? null : (e) => {
    if (e.button !== 0 || e.pointerType !== 'mouse' || e.target.closest('.tile, button, a, input, select, dialog')) return;
    if (e.offsetX > e.target.clientWidth) return; // the scrollbar
    e.preventDefault();
    const before = e.metaKey || e.ctrlKey || e.shiftKey ? new Set(picked) : new Set();
    const box = el('div', { className: 'marquee' });
    const move = (m) => {
      const left = Math.min(e.clientX, m.clientX), top = Math.min(e.clientY, m.clientY), right = Math.max(e.clientX, m.clientX), bottom = Math.max(e.clientY, m.clientY);
      Object.assign(box.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
      if (!box.isConnected && right - left + bottom - top > 4) document.body.append(box);
      if (!box.isConnected) return;
      picked = new Set(before);
      tiles.forEach((t) => { const r = t.box.getBoundingClientRect(); if (r.left < right && r.right > left && r.top < bottom && r.bottom > top) picked.add(t.key); });
      paint();
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      if (!box.isConnected) { picked = before; paint(); } // a plain click on empty space clears
      box.remove();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  };
  return all.length;
}
export const leaveReference = (main) => { unlisten(); main.ondragover = main.ondrop = main.ondragleave = main.onpointerdown = null; main.classList.remove('dropping'); };
