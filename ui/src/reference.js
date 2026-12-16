// Assets, drawn as the design draws it. On disk there are two flat piles, reference/ (yours) and
// generated_assets/ (the agent's); the folders exist only in their config files. Here they are one view:
// `assets` says how a file is kept (see main.js). A file the agent made (src 'ai') can be looked at,
// opened and downloaded, never moved, renamed or deleted from here.
import { filterMenu } from './menu.js';
import { markdown } from './markdown.js';
import { navIcon, toast } from './browse.js';
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const KINDS = { image: /\.(png|jpe?g|gif|webp|avif|svg)$/i, video: /\.(mp4|m4v|mov|webm)$/i, audio: /\.(mp3|wav|m4a|aac|ogg|flac)$/i, md: /\.(md|markdown)$/i, pdf: /\.pdf$/i, html: /\.html?$/i, text: /\.(txt|csv|json|js|ts|css)$/i };
const LABEL = { image: 'Image', video: 'Video', audio: 'Sound', md: 'Markdown', pdf: 'PDF', html: 'HTML', text: 'Text', other: 'File' };
const kindOf = (name) => Object.keys(KINDS).find((k) => KINDS[k].test(name)) || 'other';
const extOf = (name) => (name.includes('.') ? name.split('.').pop() : 'file').toUpperCase().slice(0, 5);
const sizeOf = (n) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1)} MB`);
const hueOf = (name) => { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

// what is picked and typed survives a redraw (live reload), but not a move to another folder or project
let picked = new Set(), pickedIn = '', query = '';
let unlisten = () => {};
let shut = () => {}; // closes the preview

export function referenceWindow({ list, bar, note, project, pageOf, source, folder, go, redraw, assets }) {
  const ref = project.reference;
  const say = (text) => { note.textContent = text; note.hidden = !text; };
  const fail = (error) => toast(`Not saved: ${error.message}`);
  const save = () => {
    const kept = assets.persist(ref);
    redraw();
    kept.catch(fail);
  };

  async function upload(files, into) {
    const failed = [];
    for (const [i, file] of [...files].entries()) {
      say(`Saving ${i + 1} of ${files.length}: ${file.name}`);
      try {
        const name = await source.upload(project, file, file.name.replace(/^\.+/, ''));
        ref.files.push({ name, folder: into, size: file.size, edited: Date.now(), src: 'you', shelf: 'reference' });
      } catch (error) { failed.push(`${file.name} (${error.message})`); }
    }
    say('');
    save();
    if (failed.length) say(`Not saved: ${failed.join(', ')}`);
  }

  const here = `${project.id}/${folder}`;
  if (pickedIn !== here) { picked = new Set(); pickedIn = here; query = ''; shut(); }
  const keyOf = (item) => (item.name ? `file:${item.shelf || ''}:${item.name}` : `link:${item.page}:${item.title}`);
  const mine = (file) => file.src !== 'ai';
  const mixed = (name) => ref.files.some((f) => f.folder === name && f.src === 'ai'); // a folder that holds agent files is the agent's to rename
  const all = () => [...ref.files, ...ref.links];
  let tiles = []; // what can be picked, in the order shown
  let anchor = null, counted = null, count = '';
  function paint() {
    tiles.forEach((t) => { t.box.classList.toggle('sel', picked.has(t.key)); t.box.setAttribute('aria-selected', picked.has(t.key)); });
    if (counted) counted.textContent = picked.size > 1 ? `${count} · ${picked.size} selected` : count;
  }
  function choose(key, e) {
    const from = tiles.findIndex((t) => t.key === anchor), to = tiles.findIndex((t) => t.key === key);
    if (e.shiftKey && from >= 0) tiles.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((t) => picked.add(t.key));
    else if (e.metaKey || e.ctrlKey) { if (picked.has(key)) picked.delete(key); else picked.add(key); anchor = key; }
    else { picked = new Set([key]); anchor = key; }
    paint();
  }

  // drag an item onto a folder (or back to the top); files from the computer can be dropped the same way
  let dragged = null; // the items being moved
  function target(node, into) {
    node.addEventListener('dragover', (e) => {
      if (!dragged && !e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();
      e.stopPropagation();
      node.classList.add('dz');
    });
    node.addEventListener('dragleave', () => node.classList.remove('dz'));
    node.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      node.classList.remove('dz');
      if (dragged) { dragged.forEach((item) => { item.folder = into; }); dragged = null; picked.clear(); save(); } else if (e.dataTransfer.files.length) upload(e.dataTransfer.files, into);
    });
  }
  // one click picks, two open
  function selectable(node, item, open, movable) {
    const key = keyOf(item);
    tiles.push({ key, box: node, item });
    node.tabIndex = 0;
    node.onclick = (e) => { if (!e.target.closest('button')) choose(key, e); };
    node.ondblclick = (e) => { if (!e.target.closest('button')) open(); };
    node.onkeydown = (e) => { if (e.key === 'Enter' && e.target === node) open(); };
    if (!movable) return;
    node.draggable = true;
    node.ondragstart = (e) => {
      if (!picked.has(key)) { picked = new Set([key]); anchor = key; paint(); }
      dragged = tiles.filter((t) => picked.has(t.key) && (!t.item.name || mine(t.item))).map((t) => t.item);
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragged.map((i) => i.name || i.title).join('\n'));
      if (dragged.length > 1) { // the pointer carries the count
        const badge = el('div', { className: 'drag-count', textContent: `${dragged.length} items` });
        document.body.append(badge);
        e.dataTransfer.setDragImage(badge, -8, -8);
        setTimeout(() => badge.remove());
      }
    };
    node.ondragend = () => { dragged = null; };
  }

  // ---------- the small picture ----------
  const tag = (text) => el('span', { className: 'pv-tag', textContent: text });
  const sheet = (title, cls = '') => el('div', { className: `pv-sheet ${cls}` }, el('b', { textContent: title }), ...Array.from({ length: 6 }, (_, i) => el('i', { className: i % 3 === 2 ? 's' : '' })));
  function thumb(file) {
    const kind = kindOf(file.name);
    const box = el('div', { className: 'pv-th' });
    const picture = (src) => el('img', { src, alt: '', loading: 'lazy', draggable: false, onerror: (e) => e.target.replaceWith(sheet(file.name)) });
    if (kind === 'image' || kind === 'video') {
      if (kind === 'video') box.append(el('span', { className: 'pv-play', textContent: '▶' }));
      if (kind === 'video' && !source.app) source.url(project, file).then((src) => box.prepend(el('video', { src: `${src}#t=0.5`, preload: 'metadata', muted: true, tabIndex: -1 }))).catch(() => {});
      else source.thumb(project, file).then((src) => { if (src) box.prepend(picture(src)); }).catch(() => {});
    } else if (kind === 'audio') {
      const hue = hueOf(file.name);
      box.append(el('div', { className: 'pv-wave' }, ...Array.from({ length: 24 }, (_, i) => el('i', { style: `height:${18 + Math.abs(Math.sin((i + 1) * (hue % 7 + 3) * 0.37)) * 82}%` }))), tag(extOf(file.name)));
    } else if (kind === 'html') {
      const hue = hueOf(file.name);
      box.append(el('div', { className: 'pv-win' }, el('span', {}, el('i'), el('i'), el('i')), el('div', {}, el('b', { style: `background:hsl(${hue} 45% 55%)` }), el('i'), el('i', { style: 'width:70%' }), el('em', { style: `background:hsl(${hue} 40% 85%)` }))), tag('HTML'));
    } else if (kind === 'pdf' && source.app) {
      box.append(sheet(file.name, 'pdf'));
      source.thumb(project, file).then((src) => { if (src) box.replaceChildren(picture(src), tag('PDF')); }).catch(() => {});
    } else {
      const paper = sheet(file.name, kind === 'pdf' ? 'pdf' : '');
      box.append(paper, tag(extOf(file.name)));
      if (kind === 'md') source.text(project, file, 700).then((t) => { const title = t.match(/^#\s+(.+)$/m)?.[1]; if (title) paper.querySelector('b').textContent = title; }).catch(() => {});
    }
    return box;
  }

  // ---------- the big preview ----------
  // a browser downloads the file; the installed app shows where it is
  const fetchButton = (file, textContent, className) => el('button', {
    type: 'button', className, textContent,
    title: source.reveal ? 'Show in Finder' : 'Download', ariaLabel: `${source.reveal ? 'Show in Finder' : 'Download'}: ${file.name}`,
    onclick: (e) => {
      e.stopPropagation();
      if (source.reveal) source.reveal(project, file).catch((error) => toast(`Not shown: ${error.message}`));
      else source.url(project, file).then((href) => el('a', { href, download: file.name }).click()).catch((error) => toast(`Not downloaded: ${error.message}`));
    },
  });
  function content(file) {
    const kind = kindOf(file.name);
    const holder = el('div', { className: 'pv-big' }, el('p', { className: 'muted', textContent: 'Loading…' }));
    const show = (node) => holder.replaceChildren(node);
    const none = (text) => show(el('p', { className: 'muted', textContent: text }));
    const failed = (error) => none(`No preview: ${error.message}`);
    const title = file.name;
    if (kind === 'md') source.text(project, file).then((t) => show(el('article', { className: 'pv-doc' }, ...markdown(t)))).catch(failed);
    else if (kind === 'text') source.text(project, file).then((t) => show(el('article', { className: 'pv-doc' }, el('pre', { textContent: t })))).catch(failed);
    else if (kind === 'html') source.text(project, file).then((t) => show(el('div', { className: 'pv-web' }, el('span', {}, el('i'), el('i'), el('i'), ` ${title}`), Object.assign(document.createElement('iframe'), { title, sandbox: 'allow-scripts', srcdoc: t })))).catch(failed);
    else if (kind === 'image') source.url(project, file).then((src) => show(el('img', { src, alt: title }))).catch(failed);
    else if (kind === 'video' || kind === 'audio') source.url(project, file).then((src) => show(el('div', { className: kind === 'video' ? 'pv-player' : 'pv-sound' }, el(kind, { src, controls: true, autoplay: true })))).catch(failed);
    else if (kind === 'pdf' && !source.app) source.url(project, file).then((src) => show(el('div', { className: 'pv-web' }, el('span', { textContent: title }), el('iframe', { src, title })))).catch(failed);
    else if (source.app) source.thumb(project, file).then((src) => (src ? show(el('img', { src, alt: `First page of ${title}` })) : none('Press Open to see this file.'))).catch(failed);
    else none(`${title} cannot be previewed.`);
    return holder;
  }
  function view(first) {
    shut();
    const shown = tiles.map((t) => t.item).filter((i) => i.name);
    let at = shown.indexOf(first);
    const box = el('div', { className: 'view', role: 'dialog', ariaLabel: 'Preview' });
    const draw = () => {
      const file = shown[at];
      const step = (by, textContent) => el('button', { type: 'button', textContent, disabled: !shown[at + by], onclick: () => { at += by; draw(); } });
      box.replaceChildren(el('div', { className: 'pic' }, content(file)), el('footer', {},
        el('span', {}, el('b', { textContent: file.name }), ' ', el('span', { className: 'muted', textContent: `${LABEL[kindOf(file.name)]} · ${file.folder || 'No folder'} · ${sizeOf(file.size)}` })),
        step(-1, '←'), step(1, '→'),
        ...(mine(file) ? [el('button', { type: 'button', className: 'bad', textContent: 'Delete', title: 'Moves to reference/.trash', onclick: () => source.change(project, 'trash', { name: file.name }).then(() => { ref.files.splice(ref.files.indexOf(file), 1); shut(); save(); toast(`${file.name} moved to reference/.trash.`); }).catch(fail) })] : []),
        ...(source.open ? [el('button', { type: 'button', textContent: 'Open', onclick: () => source.open(project, file).catch((error) => toast(`Not opened: ${error.message}`)) })] : []),
        fetchButton(file, source.reveal ? 'Show in Finder' : 'Download', 'go'),
        el('button', { type: 'button', textContent: 'Close', onclick: () => shut() })));
    };
    const keys = (e) => {
      if (e.key === 'Escape') shut();
      else if (e.key === 'ArrowLeft' && shown[at - 1]) { at -= 1; draw(); }
      else if (e.key === 'ArrowRight' && shown[at + 1]) { at += 1; draw(); }
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener('keydown', keys, true);
    shut = () => { document.removeEventListener('keydown', keys, true); box.remove(); shut = () => {}; };
    draw();
    document.getElementById('browse').append(box);
  }

  // ---------- folders are named where they are made: an input stands in for the name ----------
  function nameFolder(old, done) {
    const input = el('input', { value: old || '', placeholder: 'Folder name, then Enter', maxLength: 60, ariaLabel: 'Folder name' });
    let finished = false;
    const finish = (keep) => {
      if (finished) return;
      finished = true;
      const name = input.value.trim();
      if (!keep || !name || name === old || ref.folders.includes(name)) { done(); return; }
      if (old) {
        ref.folders[ref.folders.indexOf(old)] = name;
        all().forEach((i) => { if (i.folder === old) i.folder = name; });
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
    all().forEach((i) => { if (i.folder === name) i.folder = ''; });
    save();
    if (folder === name) go('');
  };

  // ---------- what is in the list ----------
  const picker = el('input', { type: 'file', multiple: true, hidden: true });
  picker.onchange = () => upload(picker.files, folder);
  let naming = false;
  const folderArt = () => el('div', { className: 'fthumb', innerHTML: navIcon('folder') });
  const pill = (file) => el('span', { className: `srcpill ${file.src}`, textContent: file.src === 'ai' ? 'AI generated' : 'Uploaded' });

  function draw() {
    const rows = assets.layout === 'list';
    const q = query.trim().toLowerCase();
    tiles = [];
    const wanted = (f) => !assets.srcf || f.src === assets.srcf;
    const folders = folder || q ? [] : ref.folders;
    const files = ref.files.filter((f) => (q ? f.name.toLowerCase().includes(q) : f.folder === folder) && wanted(f)).sort((a, b) => b.edited - a.edited);
    const links = ref.links.filter((l) => (q ? l.title.toLowerCase().includes(q) : l.folder === folder) && assets.srcf !== 'ai');
    const n = folders.length + files.length + links.length;
    count = `${q ? 'Search results, ' : ''}${n} ${n === 1 ? 'item' : 'items'}`;
    counted = el('span', { textContent: count });
    const line = el('div', { className: 'count' });
    if (folder && !q) {
      const back = el('button', { type: 'button', textContent: `‹ ${folder}`, title: 'Back to Assets', onclick: () => go('') });
      target(back, '');
      line.append(back);
    }
    line.append(counted);
    if (folder && !q && !mixed(folder)) {
      const acts = el('div', { className: 'acts2 mine' });
      const rename = el('button', { type: 'button', textContent: 'Rename folder', onclick: () => rename.replaceWith(nameFolder(folder, redraw)) });
      acts.append(rename, el('button', { type: 'button', textContent: 'Remove folder', title: 'Its files move back to Assets', onclick: () => dropFolder(folder) }));
      line.append(acts);
    }

    const size = (name) => all().filter((i) => i.folder === name).length;
    const inside = (name) => `${size(name)} ${size(name) === 1 ? 'item' : 'items'}`;
    const folderNode = (name) => {
      const node = rows
        ? el('div', { className: 'line fold' }, folderArt(), el('b', { textContent: name }), el('span', { className: 'muted', textContent: 'Folder' }), el('span', { className: 'muted', textContent: inside(name) }), el('span'))
        : el('div', { className: 'folder' }, folderArt(), el('div', { className: 'info' }, el('div', {}, el('b', { textContent: name }), el('span', { className: 'muted', textContent: inside(name) }))));
      node.tabIndex = 0;
      node.onclick = () => { picked.clear(); paint(); node.classList.add('sel'); };
      node.ondblclick = () => go(name);
      node.onkeydown = (e) => { if (e.key === 'Enter') go(name); };
      target(node, name);
      return node;
    };
    const fileNode = (file) => {
      const node = rows
        ? el('div', { className: 'line' }, thumb(file), el('b', { textContent: file.name, title: file.name }), el('span', {}, pill(file)), el('span', { className: 'muted', textContent: sizeOf(file.size) }), fetchButton(file, '⤓', 'dl row'))
        : el('div', { className: 'afile' }, thumb(file), fetchButton(file, '⤓', 'dl'), el('div', { className: 'info' }, el('div', {}, el('b', { textContent: file.name, title: file.name }), pill(file))));
      selectable(node, file, () => view(file), mine(file));
      return node;
    };
    // a lab page kept as a reference
    const linkNode = (link) => {
      const page = pageOf(link.page);
      const art = el('div', { className: 'pv-th' });
      if (page?.thumb) art.append(el('img', { src: page.thumb, alt: '', draggable: false }));
      else art.append(sheet(link.title), tag('PAGE'));
      const sub = el('span', { className: 'muted', textContent: link.note || 'Lab page' });
      const node = rows
        ? el('div', { className: 'line' }, art, el('b', { textContent: link.title }), sub, el('span'), el('span'))
        : el('div', { className: 'afile' }, art, el('div', { className: 'info' }, el('div', {}, el('b', { textContent: link.title }), sub)));
      selectable(node, link, () => { if (page) location.hash = page.hash; }, true);
      return node;
    };

    const fresh = naming ? el('div', { className: 'folder' }, folderArt(), el('div', { className: 'info' }, nameFolder('', () => { naming = false; draw(); }))) : null;
    const drop = el('div', { className: rows ? 'line new' : 'dropnew', tabIndex: 0 }, ...(rows ? ['+ Drop new item here'] : [el('b', { textContent: '+' }), el('span', { textContent: 'Drop new item here' })]));
    drop.onclick = () => picker.click();
    drop.onkeydown = (e) => { if (e.key === 'Enter') picker.click(); };
    target(drop, folder);
    const nodes = [...folders.map(folderNode), ...(fresh ? [fresh] : []), ...links.map(linkNode), ...files.map(fileNode), drop];
    list.replaceChildren(line, picker, el('div', { className: rows ? 'rows arows' : 'grid shelfgrid' }, ...nodes));
    picked = new Set(tiles.filter((t) => picked.has(t.key)).map((t) => t.key));
    paint();
  }

  // ---------- the row above the list: it stays while the list under it is searched ----------
  const views = el('div', { className: 'pill', role: 'group', ariaLabel: 'View' }, ...[['grid', 'Grid'], ['list', 'List']].map(([v, textContent]) => el('button', { type: 'button', textContent, ariaPressed: String(assets.layout === v), onclick: () => assets.setLayout(v) })));
  const search = el('input', { type: 'search', className: 'tsearch', value: query, placeholder: 'Search files', ariaLabel: 'Search files' });
  search.oninput = () => { query = search.value; draw(); };
  const bySource = filterMenu({
    label: 'Source', value: assets.srcf, onPick: assets.setSrc,
    options: [{ value: '', text: 'All' }, { value: 'you', text: 'Uploaded' }, { value: 'ai', text: 'AI generated' }],
  });
  const acts = el('div', { className: 'acts' });
  if (!folder) acts.append(el('button', { type: 'button', textContent: '+ New folder', onclick: () => { naming = true; query = search.value = ''; draw(); } }));
  acts.append(el('button', { type: 'button', className: 'go', textContent: 'Upload', onclick: () => picker.click() }));
  bar.replaceChildren(views, search, bySource, acts);
  bar.hidden = false;
  draw();

  // the whole window takes files from the computer
  const main = list.closest('main');
  main.ondragover = (e) => { if (!dragged && e.dataTransfer.types.includes('Files')) { e.preventDefault(); main.classList.add('dropping'); } };
  main.ondragleave = (e) => { if (!main.contains(e.relatedTarget)) main.classList.remove('dropping'); };
  main.ondrop = (e) => { main.classList.remove('dropping'); if (!dragged && e.dataTransfer.files.length) { e.preventDefault(); upload(e.dataTransfer.files, folder); } };

  // a box dragged over empty space picks every tile it touches
  unlisten();
  const escape = (e) => { if (e.key === 'Escape' && picked.size) { picked.clear(); paint(); } };
  document.addEventListener('keydown', escape);
  unlisten = () => document.removeEventListener('keydown', escape);
  main.onpointerdown = (e) => {
    if (e.button !== 0 || e.pointerType !== 'mouse' || e.target.closest('.afile, .folder, .line, .dropnew, .tools, .top, button, a, input, select')) return;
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
  return 1; // the list says itself how much it holds
}
export const leaveReference = (main) => { unlisten(); main.ondragover = main.ondrop = main.ondragleave = main.onpointerdown = null; main.classList.remove('dropping'); };
export const closePreview = () => shut();
