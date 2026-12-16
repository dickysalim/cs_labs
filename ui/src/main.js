import './browse.css';
import './style.css';
import { backdrop } from './canvasbg.js';
import { arrange, concerns } from './sidebar.js';
import { referenceWindow, leaveReference, closePreview } from './reference.js';
import { skillsWindow, skillCount, leaveSkills } from './skills.js';
import { chatPanel } from './chat.js';
import { projectsWindow } from './projects.js';
import { filterMenu } from './menu.js';
import { notesWindow, notesTyping, stopNotes } from './notes.js';
import { navIcon, cardMenu, closeMenu, askAgent, toast, ago } from './browse.js';
import { backend, STATIC } from './backend.js';

// Nothing project-specific lives here: every project folder tells the hub its own pages, concerns and notes.
const $ = (id) => document.getElementById(id);
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const slug = (name) => name.toLowerCase().replace(/\W+/g, '-');
const day = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const SORTS = { edited: (a, b) => b.edited - a.edited, name: (a, b) => a.name.localeCompare(b.name) };
// the lists every project has, above its concerns
const BOARDS = [
  ['assets', 'Assets', 'Nothing here yet. Drop files on this window.'],
  ['principles', 'Principles', 'No principles saved yet.'],
  ['parked', 'Parked Tasks', 'Nothing parked. Say “Park it” to keep something for later.'],
  ['skills', 'Skills library', 'No skill fits both filters.'],
];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
// storage can be refused inside a sandboxed frame
const store = {
  getItem: (key) => { try { return window.localStorage.getItem(key); } catch { return null; } },
  setItem: (key, value) => { try { window.localStorage.setItem(key, value); } catch { /* not kept */ } },
};
let source = null; // see backend.js
let talk = null; // the chat drawer, see chat.js
let dropHand = () => {}; // set by the viewer
let updated = () => location.reload(); // what a change on disk does; the address keeps the open page

const icon = (d) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  pointer: icon('<path d="m5 3 14 7-6 2-2 6z"/>'),
  element: icon('<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 3"/><path d="m11 11 7 3-3 1-1 3z"/>'),
  free: icon('<rect x="3" y="6" width="18" height="12" stroke-dasharray="3 3"/>'),
  hand: icon('<path d="M8 12V6a1.5 1.5 0 0 1 3 0v5m0-1V4.5a1.5 1.5 0 0 1 3 0V11m0-4a1.5 1.5 0 0 1 3 0v7a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-3l-2-3a1.5 1.5 0 0 1 2.4-1.7L8 14"/>'),
  sync: icon('<path d="M7 7h11l-3-3M17 17H6l3 3"/>'),
  settings: icon('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>'),
  search: icon('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  star: icon('<path d="m12 3 2.6 5.6 6 .7-4.5 4.2 1.2 6L12 16.4 6.7 19.5l1.2-6-4.5-4.2 6-.7z"/>'),
  recent: icon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  waiting: icon('<path d="M7 3h10M7 21h10M8 3v4l4 5-4 5v4M16 3v4l-4 5 4 5v4"/>'),
  back: icon('<path d="M19 12H5M12 19l-7-7 7-7"/>'),
  prev: icon('<path d="m15 18-6-6 6-6"/>'),
  next: icon('<path d="m9 18 6-6-6-6"/>'),
  history: icon('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>'),
  grid: icon('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'),
  rows: icon('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
  parked: icon('<path d="M6 4h12v17l-6-4-6 4z"/>'),
  principles: icon('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>'),
  reference: icon('<path d="M4 5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0-2 2zM4 20a2 2 0 0 0 2 1h14"/>'),
  generated_assets: icon('<path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 16l5-5 4 4 3-3 6 6"/>'),
  assets: icon('<path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 16l5-5 4 4 3-3 6 6"/>'),
  design: icon('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 21V9"/>'),
  skills: icon('<path d="m12 3 2.6 5.6 6 .7-4.5 4.2 1.2 6L12 16.4 6.7 19.5l1.2-6-4.5-4.2 6-.7z"/>'),
};
document.querySelectorAll('[data-icon]').forEach((n) => { n.innerHTML = ICONS[n.dataset.icon]; });

// Runs a screen change as a view transition where the browser has them; otherwise just does it.
function transition(kind, update) {
  if (!document.startViewTransition || calm.matches || document.hidden) { update(); return Promise.resolve(); }
  root.dataset.vt = kind;
  const t = document.startViewTransition(update);
  t.ready.catch(() => {});
  return t.finished.catch(() => {}).finally(() => { delete root.dataset.vt; });
}

// a button in the top bar of the grid
const barButton = (label, onclick) => { const b = el('button', { type: 'button', textContent: label, onclick }); document.querySelector('.top .chat-toggle').before(b); return b; };

const pad = (n) => String(n).padStart(2, '0'); // a concern's number as the file names write it

// the user types or pastes the folder's path: a page cannot be told it by a folder picker
function addProject() {
  const input = el('input', { type: 'text', placeholder: '/Users/you/Documents/project/my_lab', required: true });
  const said = el('p', { role: 'alert' });
  const close = el('button', { type: 'button', className: 'pw-quiet', textContent: 'Cancel' });
  const form = el('form', {}, el('h3', { textContent: 'Add project' }), el('label', {}, 'Full path of the folder that holds project.json', input), said, el('footer', {}, close, el('button', { type: 'submit', className: 'pw-open', textContent: 'Add' })));
  const box = el('dialog', { className: 'add pw-add' }, form);
  close.onclick = () => box.close();
  box.onclose = () => box.remove();
  form.onsubmit = (e) => {
    e.preventDefault();
    source.addProject(input.value).then(() => location.reload()).catch((error) => { said.textContent = `Not added: ${error.message}.`; });
  };
  document.body.append(box);
  box.showModal();
}

// the installed app's icon on the Dock: the logo, drawn to a PNG
function dockIcon(desktop) {
  const logo = new Image();
  logo.onload = () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
    canvas.getContext('2d').drawImage(logo, 0, 0, 256, 256);
    desktop?.app?.dock?.setIcon(canvas.toDataURL('image/png')).catch(() => {});
  };
  logo.src = document.querySelector('link[rel=icon]').href.replace("viewBox", "width='256' height='256' viewBox");
}

// what the install screen covers cannot be reached by keyboard either
// a page made before the canvas; the design system is not one of a concern's pages
const legacy = (p) => !p.canvas && p !== p.project.design;
const behind = (covered) => document.querySelectorAll('#browse, #chat, #viewer').forEach((e) => { e.inert = covered; });

// The desktop page needs the installed app and leave to use files. Until it has both, one screen stands in
// front of everything and says the next step. It first shows only the logo, while the app answers.
function gate() {
  const logo = $('logo').content.firstElementChild.cloneNode(true);
  const screen = el('div', { id: 'gate' });
  screen.append(el('div', {}));
  screen.firstChild.append(logo);
  document.body.append(screen);
  behind(true);
  return screen;
}

async function blocked({ desktop, state }, screen) {
  const installed = !state && (await desktop?.install?.state().catch(() => null)) === 'installed';
  const act = async () => {
    if (state) {
      const asked = state === 'denied' ? desktop.permissions.manage() : desktop.permissions.request(['full-access']);
      await asked.catch(() => {});
      if ((await desktop.permissions.state('full-access')) === 'granted') location.reload();
    } else if (installed) await desktop.install.open?.();
    else await desktop.install.request();
  };
  const [title, lead, label] = state === 'denied'
    ? ['File access is off', 'CS Labs cannot read your projects. Turn file access on for it, then come back.', 'Open permissions']
    : state
    ? ['Allow file access', 'CS Labs reads and writes your projects on this computer.', 'Use my files']
    : installed ? ['CS Labs is installed', 'Your projects open in the app.', 'Open app']
      : ['Install CS Labs', 'Your projects live on this computer, so CS Labs runs as an app.', desktop?.install ? 'Install app' : ''];
  const card = screen.firstChild;
  card.append(el('h1', { textContent: title }), el('p', { textContent: lead }));
  if (label) {
    const button = el('button', { type: 'button', className: 'primary', textContent: label });
    button.onclick = () => act().catch(() => {});
    card.append(button);
  } else card.append(el('p', { className: 'how', textContent: 'Open this page in the Claude desktop app to install it.' }));
  if (!state && !installed) {
    const steps = el('ol', {});
    steps.append(...['Install the app', 'Open it from your apps', 'Allow file access'].map((textContent) => el('li', { textContent })));
    card.append(steps, el('p', { className: 'other', textContent: 'Rather not install? Ask your agent to “open CS Labs” to use it in the browser.' }));
  }
  // not asked yet for this version: bring the question up without a hunt for the button
  if (state === 'prompt' && !document.hidden) act().catch(() => {});
}

async function start() {
  const screen = STATIC ? gate() : null;
  const found = await backend();
  if (found.desktop) dockIcon(found.desktop);
  if (!found.use) { await blocked(found, screen); return null; }
  screen?.remove();
  behind(false);
  source = found.use;
  talk = chatPanel(source, (on, keep) => {
    // the hand's sheet lies over the page and would take the clicks
    if (on) dropHand();
    for (const frame of $('stage').querySelectorAll('iframe')) frame.contentWindow?.postMessage({ csLabsPick: { on, keep } }, '*');
  });
  const data = await source.load();
  if (source.app) barButton('Refresh', () => location.reload());
  source.watch?.(data.projects, (paths) => updated(paths));
  return data;
}

start().then((data) => {
  if (!data) return;
  const { title, projects } = data;
  const all = [];
  for (const project of projects) {
    for (const p of project.pages) {
      p.project = project;
      p.id = p.file.replace(/\.html$/, '');
      [p.name, p.line] = [p.title, p.meta.summary || ''];
      p.round = p.number || (p.id.match(/^\d+(-\d+)?/) || [''])[0]; // "13-2": concern 13, second file
      p.hash = `#/${project.id}/view/${p.id}`;
      p.concern = p.meta.concern || 'Other';
      all.push(p);
    }
    // the design system is not a page of any concern: it has its own place above the lists
    project.design = project.pages.find((p) => p.path === 'design_system.html');
    project.pages = project.pages.filter((p) => p !== project.design);
    // a page goes to the concern its metadata names
    project.concerns = [...new Set(project.pages.map((p) => p.concern))].sort((a, b) => (a === 'Other') - (b === 'Other')).map((name) => {
      const concern = { name, project, mine: project.pages.filter((p) => p.concern === name), hash: `#/${project.id}/${slug(name)}` };
      concern.latest = [...concern.mine].sort((a, b) => b.created - a.created)[0];
      concern.number = Math.min(...concern.mine.map((p) => p.major).filter(Number.isFinite));
      concern.mine.forEach((p) => { p.section = concern; });
      return concern;
    });
    project.boards = BOARDS.map(([key, name, none]) => ({ project, name, board: key, none, hash: `#/${project.id}/_${key}` }));
    project.stars = new Set(project.starred || []);
    const feed = (key, name, none, pick) => ({ project, name, feed: key, none, hash: `#/${project.id}/_${key}`, get mine() { return pick(project.pages); } });
    project.feeds = [
      feed('recent', 'Recents', 'No pages yet. Add an HTML file to the project folder and refresh.', (pages) => pages),
      feed('waiting', 'Waiting for you', 'Nothing is waiting for you.', (pages) => pages.filter((p) => p.meta.status === 'open')),
      feed('starred', 'Starred pages', 'Nothing starred yet. Star a page to find it here.', (pages) => pages.filter((p) => project.stars.has(p.path))),
    ];
    project.home = project.feeds[0];
    if (project.design) project.design.section = { project, name: 'Design System', hash: project.home.hash, mine: [project.design] };
    project.sidebar = arrange(project.sidebar || {}, project.concerns.map((c) => c.name));
    // `key` is the name the pages carry; `name` is what the user calls it
    for (const c of project.concerns) { c.key = c.name; c.name = project.sidebar.names[c.key] || c.key; }
  }
  const places = projects.flatMap((p) => [...p.feeds, ...p.concerns, ...p.boards]);

  let sort = SORTS[store.getItem('hub-sort')] ? store.getItem('hub-sort') : 'edited';
  // null is the project picker
  let current = null;
  let folder = ''; // the open folder of the Reference window
  let view = store.getItem('hub-view') === 'list' ? 'list' : 'grid';
  let viewing = null;
  let scroll = 0;
  let cameFrom = null; // the list a page was opened from: Back returns to it
  const query = () => $('search').value.trim().toLowerCase();
  const scroller = document.querySelector('#browse .body');

  // sidebar: Recents and Waiting for you, the project's own lists, then its concerns
  const links = new Map();
  let drawn = null; // the project the sidebar shows
  const goTo = (place) => () => { $('search').value = ''; $('pq').value = ''; scroll = 0; folder = ''; if (location.hash === place.hash) show('section'); else location.hash = place.hash; };
  const navItem = (glyph, name, onclick) => el('button', { type: 'button', className: 'nav', onclick }, el('span', { className: 'glyph', innerHTML: navIcon(glyph) }), el('span', { textContent: name }), el('small', {}));
  function side(project) {
    $('who').querySelector('i').textContent = project.name[0];
    $('who').querySelector('b').textContent = project.name;
    if (project === drawn) return;
    drawn = project;
    links.clear();
    const keep = (place, node) => { links.set(place, node); return node; };
    const feed = (key) => { const f = project.feeds.find((x) => x.feed === key); return keep(f, navItem(key, f.name, goTo(f))); };
    const board = (key) => { const b = project.boards.find((x) => x.board === key); return keep(b, navItem(key, b.name, goTo(b))); };
    const design = project.design && navItem('design', 'Design System', () => { project.design.section.hash = location.hash || project.home.hash; location.hash = project.design.hash; });
    const box = el('div', { className: 'concerns' });
    const found = (key) => project.concerns.find((c) => c.key === key);
    const link = (key) => {
      const c = found(key);
      const a = el('button', { type: 'button', className: 'nav', onclick: goTo(c) },
        el('span', { className: 'num', textContent: Number.isFinite(c.number) ? pad(c.number) : '' }),
        el('span', { className: 'glyph', innerHTML: navIcon('folder'), style: `color:${colorOf(key)}` }),
        el('span', { textContent: c.name }),
        el('span', { className: 'end' }, el('small', { textContent: c.mine.length }), el('i', { className: 'dots', textContent: '⋯', title: 'Rename' })));
      links.set(c, a);
      return a;
    };
    $('nav').replaceChildren(feed('recent'), feed('waiting'), el('h4', { textContent: 'Project' }), ...(design ? [design] : []), board('principles'), board('parked'), board('assets'), box, el('div', { className: 'last' }, board('skills')));
    concerns({
      box,
      layout: project.sidebar,
      link,
      shown: (key) => found(key).name,
      rename: (key, to) => {
        const names = project.sidebar.names;
        if (to && to !== key) names[key] = to; else delete names[key];
        found(key).name = to || key;
        show();
      },
      edit: true,
      changed: () => { mark(); source.change(project, 'sidebar', project.sidebar).catch((error) => { $('note').textContent = `The sidebar was not saved: ${error.message}.`; $('note').hidden = false; }); },
    });
  }
  const counted = (b) => (b.feed ? (b.feed === 'recent' ? 0 : b.mine.length) : b.board === 'skills' ? skillCount : b.board === 'parked' ? b.project.parked.filter((t) => !t.done).length : b.board === 'assets' ? b.project.reference.files.length + b.project.reference.links.length + b.project.generated_assets.files.length : (b.project[b.board] || []).length);
  function mark() {
    for (const [place, link] of links) {
      if (!query() && place === current) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
      if (place.board || (place.feed && place.feed !== 'recent')) link.querySelector('small').textContent = counted(place) || '';
    }
  }

  // the Open project window, while the address is the project picker: opening goes to the place the project was left at
  let chooser = null;
  let lastPlace = ''; // where Cancel goes back to: empty on the first launch
  const placeOf = (project) => { const kept = store.getItem(`hub-last-${project.id}`); return places.some((s) => s.project === project && s.hash === kept) ? kept : project.home.hash; };
  function chooseProject() {
    if (chooser) return;
    behind(true);
    chooser = projectsWindow({
      projects,
      selected: store.getItem('hub-project'),
      current: lastPlace ? store.getItem('hub-project') : null,
      cancel: lastPlace ? () => { location.hash = lastPlace; } : null,
      open: (project) => { location.hash = placeOf(project); },
      add: addProject,
      day,
    });
  }
  function leaveChoice() {
    if (!chooser) return;
    chooser.close();
    chooser = null;
    behind(false);
  }

  // a concern has no colour of its own in the lab, so each name gets a steady one
  const colorOf = (name) => { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 55% 58%)`; };
  const status = (p) => (p.meta.status ? el('span', { className: 'st' }, el('i', { className: `dot ${p.meta.status}` }), p.meta.status) : el('span', { className: 'st' }));
  const picture = (p, ...over) => {
    const img = el('img', { src: p.thumb || 'data:,', alt: '', loading: 'lazy', draggable: false });
    img.onerror = () => img.replaceWith(el('span', { className: 'blank', textContent: 'No preview' }));
    return el('div', { className: 'th shot' }, img, ...over);
  };
  const concernLine = (p) => el('span', { className: 'muted' }, el('i', { style: `background:${colorOf(p.section.key || p.section.name)}` }), p.section.name, ...(legacy(p) ? [' · Legacy'] : []));
  // one click picks a page, two open it
  let picked = '';
  const select = (hash) => {
    picked = hash;
    for (const c of $('list').querySelectorAll('[data-id]')) c.classList.toggle('sel', c.dataset.id === hash);
  };
  const openPage = (p) => { location.hash = p.hash; };
  const item = (p, className, ...kids) => {
    const node = el('div', { className: `${className}${picked === p.hash ? ' sel' : ''}`, tabIndex: 0 }, ...kids);
    node.dataset.id = p.hash;
    node.onclick = () => select(p.hash);
    node.ondblclick = () => openPage(p);
    node.onkeydown = (e) => { if (e.key === 'Enter' && e.target === node) openPage(p); };
    node.oncontextmenu = (e) => {
      e.preventDefault();
      select(p.hash);
      cardMenu(e, [['Open', () => openPage(p)], [starred(p) ? 'Remove from Starred' : 'Add to Starred', () => toggleStar(p)]]);
    };
    return node;
  };

  // stars: kept per lab, one page at a time. A star shows at once and goes back if it could not be saved.
  const starred = (p) => p.project.stars.has(p.path);
  function paintStars() {
    for (const b of document.querySelectorAll('.starbtn, #vstar')) {
      const p = b.id === 'vstar' ? viewing : all.find((x) => x.hash === b.dataset.star);
      if (!p) continue;
      b.classList.toggle('on', starred(p));
      b.ariaPressed = String(starred(p));
      b.textContent = starred(p) ? '★' : '☆';
      b.title = b.ariaLabel = starred(p) ? 'Remove from Starred pages' : 'Star this page';
    }
    mark();
  }
  function toggleStar(p) {
    const on = !starred(p);
    if (on) p.project.stars.add(p.path); else p.project.stars.delete(p.path);
    paintStars();
    source.change(p.project, 'starred', { op: on ? 'add' : 'remove', path: p.path }).then(() => { if (current?.feed === 'starred' || starf) show(); }).catch((error) => {
      if (on) p.project.stars.delete(p.path); else p.project.stars.add(p.path);
      paintStars();
      $('note').textContent = `The star was not saved: ${error.message}.`;
      $('note').hidden = false;
    });
  }
  const starButton = (p, extra = '') => {
    const b = el('button', { type: 'button', className: `starbtn ${extra}` });
    b.dataset.star = p.hash;
    b.onclick = (e) => { e.stopPropagation(); toggleStar(p); };
    b.ondblclick = (e) => e.stopPropagation();
    return b;
  };
  // grid: number and status on the picture; then the title, the concern, the last edit
  const card = (p) => item(p, 'file',
    starButton(p),
    picture(p, el('span', { className: 'numbadge', textContent: p.round || '', hidden: !p.round }), el('span', { className: 'stbadge', hidden: !p.meta.status }, status(p))),
    el('div', { className: 'pinfo' }, el('div', {}, el('b', { textContent: p.name, title: p.name }), concernLine(p), el('span', { className: 'muted', textContent: `Edited ${ago(p.edited)}` }))));
  const row = (p) => item(p, 'line',
    picture(p),
    el('span', { className: 'two' }, el('span', { className: 'ttl' }, el('b', { textContent: `${p.round ? `${p.round} ` : ''}${p.name}`, title: p.name }), starButton(p, 'row')), concernLine(p)),
    status(p), el('span', { className: 'muted', textContent: ago(p.edited) }));

  // why this concern's pages exist: read by the user and by agents, kept in goals.json
  let editingGoal = null; // the concern whose goal is being typed, so a redraw keeps the draft
  function goalOf(concern) {
    const box = $('goal');
    box.hidden = !concern;
    if (editingGoal && editingGoal === concern) return;
    editingGoal = null;
    if (!concern) return;
    const { project, key } = concern;
    const goal = Object.hasOwn(project.goals || {}, key) ? String(project.goals[key]) : '';
    const edit = () => {
      editingGoal = concern;
      const input = el('input', { value: goal, maxLength: 2000, ariaLabel: 'Goal', placeholder: 'What this concern must achieve' });
      const close = () => { editingGoal = null; goalOf(concern); };
      const save = () => {
        const value = input.value.trim();
        source.change(project, 'goals', { concern: key, goal: value }).then(() => {
          project.goals = { ...project.goals, [key]: value };
          close();
          toast(value ? 'Goal saved.' : 'Goal removed.');
        }).catch((error) => toast(`The goal was not saved: ${error.message}.`));
      };
      input.onkeydown = (e) => {
        if (e.key === 'Escape') { e.stopPropagation(); close(); }
        else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); save(); }
      };
      box.className = 'goal editing';
      box.replaceChildren(el('span', { textContent: 'Goal' }), input, el('button', { type: 'button', className: 'go', textContent: 'Save', onclick: save }), el('button', { type: 'button', textContent: 'Cancel', onclick: close }));
      input.focus();
    };
    box.className = `goal${goal ? '' : ' addgoal'}`;
    box.tabIndex = goal ? -1 : 0;
    box.onclick = goal ? null : () => { box.onclick = null; edit(); };
    box.onkeydown = goal ? null : (e) => { if (e.key === 'Enter' && e.target === box) { e.preventDefault(); box.onkeydown = null; edit(); } };
    box.replaceChildren(el('span', { textContent: 'Goal' }), el('p', { className: goal ? '' : 'muted', textContent: goal || 'No goal yet. Add one' }), ...(goal ? [el('button', { type: 'button', className: 'goaledit', textContent: 'Edit', onclick: (e) => { e.stopPropagation(); edit(); } })] : []));
  }

  // the bar's Status and Sort by menus. Status lists the statuses the pages in view have; none picked shows everything.
  const ORDER = ['open', 'picked', 'final', 'dropped'];
  const SORT_NAMES = [['edited', 'Last edited'], ['name', 'Alphabetical']];
  let assetSource = ''; // the Source menu of Assets: '', 'you' or 'ai'
  let statusPick = '';
  let starf = ''; // '' any, 'yes', 'no'
  let statusIn = null;
  function labelled(pages) {
    if (statusIn !== current) { statusPick = ''; starf = ''; statusIn = current; }
    // the four a page can be given, and any other one the pages here carry
    const labels = [...new Set([...ORDER, ...pages.map((p) => p.meta.status).filter(Boolean)])];
    if (!labels.includes(statusPick)) statusPick = '';
    const cap = (l) => `${l[0].toUpperCase()}${l.slice(1)}`;
    const menus = [filterMenu({
      label: 'Status', value: statusPick, onPick: (v) => { statusPick = v; show(); },
      options: [{ value: '', text: 'All' }, ...labels.map((l) => ({ value: l, text: cap(l) }))],
    })];
    menus.push(filterMenu({
      label: 'Starred', value: starf, onPick: (v) => { starf = v; show(); },
      options: [{ value: '', text: 'Any' }, { value: 'yes', text: 'Starred' }, { value: 'no', text: 'Not starred' }],
    }));
    menus.push(filterMenu({
      label: 'Sort by', value: sort, onPick: (v) => { sort = v; store.setItem('hub-sort', sort); transition('sort', () => show()); },
      options: SORT_NAMES.map(([value, text]) => ({ value, text })),
    }));
    $('filters').replaceChildren(...menus);
    return pages.filter((p) => (!statusPick || p.meta.status === statusPick) && (!starf || (starf === 'yes') === starred(p)));
  }

  // enter: 'section' plays the cards in, anything else just swaps them
  function show(enter) {
    if (current) leaveChoice();
    $('filters').replaceChildren();
    const q = current ? query() : '';
    const board = (!q || current?.board === 'skills') && current?.board;
    const main = document.querySelector('main');
    closeMenu();
    // the tools row and its two buttons belong to lists of pages
    $('tools').hidden = !current || !!board;
    // Principles and Parked Tasks have a row of their own, which they fill
    const notes = board === 'principles' || board === 'parked';
    $('boardtools').hidden = !notes && board !== 'assets' && board !== 'skills';
    $('boardtools').classList.toggle('sktools', board === 'skills');
    if (board !== 'skills') leaveSkills();
    if (!notes) { stopNotes(); delete $('boardtools').dataset.kind; }
    if (board !== 'assets') closePreview();
    $('newconcern').hidden = !current || !!board;
    $('newpage').hidden = !current || !!board || !!current.feed;
    document.body.classList.toggle('picker', !current);
    const files = board === 'assets';
    main.classList.toggle('board', !!board && !files);
    main.classList.toggle('reference', files);
    main.classList.toggle('assets', files);
    main.classList.toggle('skills', board === 'skills');
    leaveReference(main);
    $('note').hidden = true;
    goalOf(current && !board && !q && !current.feed ? current : null);
    talk.at(current?.project || null);
    // pages lie in the design's grid; the other windows still draw their own
    $('list').className = current && !board ? (view === 'list' ? 'rows tworows' : 'grid') : board ? '' : 'old-grid';
    if (enter === 'section') scroller.scrollTop = 0;
    let shown;
    let none = 'No pages yet. Add an HTML file to the project folder and refresh.';
    if (!current) {
      shown = projects;
      none = 'No project folders yet.';
      $('name').textContent = title || 'CS Labs';
      $('list').replaceChildren();
      chooseProject();
    } else if (board) {
      side(current.project);
      $('name').textContent = current.name;
      none = current.none;
      if (board === 'skills') {
        shown = { length: skillsWindow({ list: $('list'), bar: $('boardtools'), project: current.project, query: q, redraw: () => show() }) };
      } else if (board === 'assets') {
        // both piles in one view: what the user uploaded and what the agent made, each flagged
        const mine = current.project;
        const gen = { ...mine, id: `${mine.id}~generated_assets`, shelf: 'generated_assets', reference: mine.generated_assets };
        const of = (file) => (file.shelf === 'generated_assets' ? gen : mine);
        const through = { ...source, url: (_, f) => source.url(of(f), f), thumb: (_, f) => source.thumb(of(f), f), text: (_, f, max) => source.text(of(f), f, max) };
        if (source.open) { through.open = (_, f) => source.open(of(f), f); through.reveal = (_, f) => source.reveal(of(f), f); }
        const genOnly = new Set(mine.generated_assets.folders.filter((n) => !mine.reference.folders.includes(n)));
        const both = {
          ...mine,
          reference: {
            ...mine.reference,
            folders: [...new Set([...mine.reference.folders, ...mine.generated_assets.folders])],
            files: [...mine.reference.files.map((f) => ({ ...f, src: 'you', shelf: 'reference' })), ...mine.generated_assets.files.map((f) => ({ ...f, src: 'ai', shelf: 'generated_assets' }))],
          },
        };
        const n = referenceWindow({
          list: $('list'), bar: $('boardtools'), note: $('note'), project: both, folder,
          source: through,
          pageOf: (id) => mine.pages.find((p) => p.id === id),
          go: (to) => { folder = to; show('section'); },
          redraw: () => show(),
          assets: {
            srcf: assetSource,
            layout: view,
            setLayout,
            setSrc: (v) => { assetSource = v; show(); },
            // only the user's uploads are written; the agent's folders are written back only where an upload sits in them
            persist: (ref) => {
              const uploads = ref.files.filter((f) => f.src !== 'ai');
              const folders = ref.folders.filter((name) => !genOnly.has(name) || uploads.some((f) => f.folder === name));
              mine.reference.folders = folders;
              mine.reference.files = uploads.map(({ src, shelf, ...f }) => f);
              return source.change(mine, 'reference', { folders, files: Object.fromEntries(uploads.filter((f) => f.folder).map((f) => [f.name, { folder: f.folder }])), links: ref.links });
            },
          },
        });
        shown = { length: n };
      } else {
        shown = { length: notesWindow({
          kind: board, project: current.project, source, list: $('list'), bar: $('boardtools'), redraw: () => show(),
        }) };
      }
    } else {
      side(current.project);
      shown = (q ? current.project.pages.filter((p) => `${p.round} ${p.name} ${p.line} ${p.file} ${Object.values(p.meta).join(' ')}`.toLowerCase().includes(q)) : [...current.mine]).sort(SORTS[sort]);
      $('name').textContent = q ? 'Search results' : current.feed || !Number.isFinite(current.number) ? current.name : `${pad(current.number)} · ${current.name}`;
      if (current.feed) none = current.none;
      if (q) none = `Nothing matches “${q}”. Try a screen name or a round number.`;
      shown = labelled(shown);
      $('list').replaceChildren(...shown.map(view === 'list' ? row : card));
      paintStars();
    }
    $('empty').textContent = none;
    $('empty').hidden = shown.length > 0;
    for (const b of $('view').querySelectorAll('button')) b.ariaPressed = String(b.dataset.view === view);
    mark();
  }

  // the viewer: the page runs in a frame under the hub's bar; its picture holds the place until it loads
  let onscreen = ''; // the round in the frame: '' is the current file
  // V1 is the first saved round
  const roundOf = (hash) => { const i = past.findIndex((v) => v.hash === hash); return i < 0 ? '' : `V${past.length - i}`; };
  const named = () => { $('vround').textContent = onscreen ? roundOf(onscreen) : past.length ? `V${past.length}` : ''; };
  function open(p, hash) {
    if (comparing) { load(panes()[0], p, hash); return; } // History picks the older side
    onscreen = hash;
    $('newround').hidden = true;
    named();
    const frame = el('iframe', { title: p.name, allow: 'autoplay; microphone; clipboard-write' });
    source.frame(frame, p, hash);
    // the picture is dropped once the page has faded in, so it never shows around a page being refitted
    frame.onload = () => {
      // the desktop app's frame loads empty first, before its page is put in
      if (!frame.getAttribute('src') && !frame.srcdoc) return;
      talk.ready();
      // on the canvas the page shows once it has said how big it is
      if (frame === boarded) { lay(frame); setTimeout(() => frame.classList.add('ready'), 4000); } else frame.classList.add('ready');
      setTimeout(() => frame.isConnected && $('stage').style.setProperty('--poster', 'none'), 400);
    };
    // a new frame each time: no extra history entries, and sounds stop
    frame.dataset.fits = p.fits ? '1' : '';
    $('stage').replaceChildren(frame);
    board(p.canvas ? frame : null);
    sized();
    arm();
    $('stage').style.setProperty('--poster', hash || !p.thumb ? 'none' : `url("${p.thumb}")`);
  }
  // Zoom magnifies the whole page, text included. Auto grows it on windows larger than the 1440×800 the pages
  // are drawn for, and still fits the screen. Pages on the lab frame fit themselves, so Auto gives them exactly the
  // stage. Older pages (and a chosen percentage) get a window at least 800px tall, so they do not shrink their
  // mockups; the stage scrolls instead.
  // The canvas: a page built for it is not shown in a window but laid out whole on an endless surface.
  let boarded = null, touched = false; // the frame on the canvas, and whether the person has moved the view
  const scenery = backdrop({
    stage: $('stage'), button: $('bg'), menu: $('bgmenu'),
    changed: () => { if (boarded) lay(boarded); },
    save: (project, look) => source.change(project, 'canvas', look).catch((error) => { $('note').textContent = `The canvas was not saved: ${error.message}.`; $('note').hidden = false; }),
  });
  const lay = (frame) => frame.contentWindow?.postMessage({ csLabsBoard: { ink: scenery.ink() } }, '*');
  function board(frame) {
    boarded = frame;
    $('stage').classList.toggle('board', !!frame);
    $('bg').hidden = !frame;
    $('zoom').hidden = !!frame || comparing;
    if (!frame) { scenery.show(false); return; }
    scenery.use(viewing.project);
    Object.assign(frame.style, { width: '1440px', height: '800px' });
  }
  // the whole page in sight, clear of the tool rail on the left
  function frameAll() {
    if (boarded.classList.contains('solo')) return;
    const stage = $('stage'), w = boarded.offsetWidth, h = boarded.offsetHeight;
    const rail = 16, room = stage.clientWidth - rail * 2;
    const z = Math.max(0.05, Math.min(1, room / w, (stage.clientHeight - 32) / h));
    Object.assign(looks[0], { z, x: rail + (room - w * z) / 2, y: Math.max(16, (stage.clientHeight - h * z) / 2) });
    place();
  }
  new MutationObserver(() => { if (boarded) { lay(boarded); place(); } }).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  const zoomed = store.getItem('hub-zoom');
  $('zoom').value = [...$('zoom').options].some((o) => o.value === zoomed) ? zoomed : 'auto';
  const sized = () => {
    const stage = $('stage');
    if (comparing) { panes().forEach(fit); place(); return; }
    const frame = stage.querySelector('iframe');
    const choice = $('zoom').value;
    if (boarded) { stage.classList.remove('full'); if (!touched) frameAll(); else place(); return; }
    stage.classList.toggle('full', choice !== 'fit');
    if (!frame) return;
    if (choice === 'fit') { frame.style.cssText = ''; place(); return; }
    const k = choice === 'auto' ? Math.max(1, Math.min(1.6, stage.clientWidth / 1440, stage.clientHeight / 800)) : choice / 100;
    Object.assign(frame.style, { width: `${stage.clientWidth / k}px`, height: `${Math.max(stage.clientHeight / k, choice === 'auto' && frame.dataset.fits ? 0 : 800)}px`, transform: `scale(${k})` });
    place();
  };
  $('zoom').onchange = () => { store.setItem('hub-zoom', $('zoom').value); $('stage').scrollTop = 0; sized(); };
  // A panel or toolbar sliding changes the stage on every frame. Refitting the page each time makes it shake,
  // so it keeps its size (clipped, no scrollbars) and is fitted once the stage stops moving.
  let settle;
  new ResizeObserver(() => {
    $('stage').classList.add('moving');
    clearTimeout(settle);
    settle = setTimeout(() => { $('stage').classList.remove('moving'); sized(); }, 160);
  }).observe($('stage'));
  // looking around, as on a design canvas: ⌘/Ctrl-scroll or pinch zooms about the pointer, the space bar borrows
  // the hand. A page runs in its own sandbox, so shared/lab/canvas.js inside it passes these gestures out, and a
  // sheet laid over it does the dragging. In compare each side has its own view: whichever one the pointer is on.
  const fresh = () => ({ z: 1, x: 0, y: 0 });
  let looks = [fresh(), fresh()], pick = 0, synced = false;
  let tool = false; // the hand
  const hand = () => tool;
  const surfaces = () => (comparing ? panes().map((x) => x.querySelector('.body')) : [$('stage')]);
  const chosen = () => (comparing ? pick : 0);
  const targets = () => (!comparing ? [0] : synced ? [0, 1] : [pick]);
  const moved = (v) => v.z !== 1 || v.x !== 0 || v.y !== 0;
  // a mockup opened full is not moved or zoomed with the view behind it
  const shifted = (f, i) => !f.classList.contains('solo') && moved(looks[i]);
  function place() {
    surfaces().forEach((surface, i) => surface.querySelectorAll('iframe').forEach((f) => Object.assign(f.style, { transformOrigin: '0 0', translate: shifted(f, i) ? `${looks[i].x}px ${looks[i].y}px` : '', scale: shifted(f, i) ? String(looks[i].z) : '' })));
    const now = looks[chosen()];
    $('stage').classList.toggle('looking', !comparing && (moved(now) || hand()));
    const percent = Math.round(now.z * 100);
    $('zbtn').textContent = `${percent}%`;
    $('zslider').value = percent;
    if (document.activeElement !== $('znum')) $('znum').value = percent;
    $('hand').ariaPressed = hand();
    paintPointer();
    $('sync').checked = synced;
    panes().forEach((x, i) => x.classList.toggle('chosen', synced || i === pick));
    if (boarded) scenery.paint(looks[0]);
    scales();
  }
  // a page is told how large it is drawn, to keep its selection marks readable
  function scales() {
    for (const f of $('stage').querySelectorAll('iframe')) {
      if (f.clientWidth) f.contentWindow?.postMessage({ csLabsScale: f.getBoundingClientRect().width / f.clientWidth }, '*');
    }
  }
  document.addEventListener('pointing', () => scales());
  const choose = (i) => { if (comparing && i >= 0 && pick !== i) { pick = i; place(); } };
  // zoom about a point of the surface, so what is under the pointer stays there
  function zoomBy(factor, px, py) {
    touched = true;
    targets().forEach((i) => {
      const v = looks[i], box = surfaces()[i];
      const next = Math.max(boarded ? 0.05 : 0.25, Math.min(4, v.z * factor));
      const x = px ?? (box?.clientWidth || 0) / 2, y = py ?? (box?.clientHeight || 0) / 2;
      Object.assign(v, { x: x - (x - v.x) * (next / v.z), y: y - (y - v.y) * (next / v.z), z: next });
    });
    place();
  }
  const moveBy = (dx, dy) => { touched = true; targets().forEach((i) => { looks[i].x += dx; looks[i].y += dy; }); place(); };
  const rest = () => {
    touched = false;
    if (boarded) { frameAll(); return; }
    targets().forEach((i) => Object.assign(looks[i], { z: 1, x: 0, y: 0 }));
    place();
  };
  // a mouse wheel moves in big steps and a trackpad in small ones: cap one step so neither jumps
  const magnify = (dy) => Math.exp(-Math.max(-40, Math.min(40, dy)) * 0.01);
  function wheel(e, i) {
    e.preventDefault();
    choose(i);
    const r = surfaces()[chosen()].getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) zoomBy(magnify(e.deltaY), e.clientX - r.left, e.clientY - r.top);
    else moveBy(-e.deltaX, -e.deltaY);
  }
  function drag(node, e) {
    e.preventDefault();
    node.setPointerCapture(e.pointerId);
    node.classList.add('held');
    let lx = e.clientX, ly = e.clientY;
    node.onpointermove = (m) => { moveBy(m.clientX - lx, m.clientY - ly); lx = m.clientX; ly = m.clientY; };
    node.onpointerup = node.onpointercancel = () => { node.onpointermove = null; node.classList.remove('held'); };
  }
  // the bare canvas is dragged without the hand
  // with Free in hand it draws there instead: a box may start outside the page, which on a big window is most of it
  $('stage').addEventListener('pointerdown', (e) => {
    if (!boarded || e.target !== $('stage') || e.button > 1) return;
    if (e.button === 0 && talk.pointing() === 'free') marquee(e);
    else drag($('stage'), e);
  });
  function marquee(e) {
    e.preventDefault();
    const stage = $('stage'), frame = boarded, from = { x: e.clientX, y: e.clientY };
    const band = el('div', { className: 'marquee' });
    document.body.append(band);
    stage.setPointerCapture(e.pointerId);
    stage.onpointermove = (m) => Object.assign(band.style, { left: `${Math.min(from.x, m.clientX)}px`, top: `${Math.min(from.y, m.clientY)}px`, width: `${Math.abs(m.clientX - from.x)}px`, height: `${Math.abs(m.clientY - from.y)}px` });
    const done = () => { stage.onpointermove = stage.onpointerup = stage.onpointercancel = null; band.remove(); };
    stage.onpointercancel = done;
    stage.onpointerup = (u) => {
      done();
      const r = frame.getBoundingClientRect(), k = r.width / frame.clientWidth;
      const inPage = (p) => ({ x: (p.x - r.left) / k, y: (p.y - r.top) / k });
      if (k) frame.contentWindow?.postMessage({ csLabsDraw: [inPage(from), inPage({ x: u.clientX, y: u.clientY })] }, '*');
    };
  }
  function sheet(i) {
    const node = el('div', { className: 'grab' });
    node.onpointerdown = (e) => { if (e.button <= 1) { choose(i); drag(node, e); } };
    node.onpointerenter = () => choose(i);
    node.addEventListener('wheel', (e) => { e.stopPropagation(); wheel(e, i); }, { passive: false });
    node.ondblclick = rest;
    return node;
  }
  function arm() {
    const laid = $('stage').querySelectorAll('.grab');
    if (!hand()) { laid.forEach((n) => n.remove()); return; }
    if (laid.length === surfaces().length) return; // a held drag keeps its sheet
    laid.forEach((n) => n.remove());
    $('stage').scrollTop = 0;
    surfaces().forEach((surface, i) => surface.append(sheet(i)));
  }
  const holding = () => { tool = !tool; if (tool) talk.stopPointing(); arm(); place(); };
  $('hand').onclick = holding;
  $('pointer').onclick = () => { talk.stopPointing(); if (hand()) { tool = false; arm(); place(); } };
  function paintPointer() {
    $('pointer').ariaPressed = String(!hand() && !talk.pointing());
    $('stage').classList.toggle('drawing', talk.pointing() === 'free');
  }
  document.addEventListener('pointing', paintPointer);
  dropHand = () => { if (tool) holding(); };
  $('zin').onclick = () => zoomBy(1.25);
  $('zout').onclick = () => zoomBy(1 / 1.25);
  $('zreset').onclick = rest;
  const zoomTo = (percent) => zoomBy(Math.max(10, Math.min(400, percent)) / 100 / looks[chosen()].z);
  $('zfull').onclick = () => zoomTo(100);
  $('zslider').oninput = () => zoomTo(Number($('zslider').value));
  $('znum').onchange = () => zoomTo(Number($('znum').value) || 100);
  const zooming = (open) => { $('zpop').hidden = !open; $('zbtn').ariaExpanded = String(open); };
  $('zbtn').onclick = () => zooming($('zpop').hidden);
  addEventListener('pointerdown', (e) => { if (!$('zpop').hidden && !e.target.closest('.zm')) zooming(false); });
  // syncing starts from the side last looked at; after that whatever moves one moves the other
  $('sync').onclick = () => {
    synced = $('sync').checked;
    if (synced) looks[1 - pick] = { ...looks[pick] };
    place();
  };
  // Tool keys: a press toggles the tool; held down, it is borrowed and the one before comes back on release.
  const TOOL_KEYS = { ' ': 'hand', h: 'hand', e: 'element', f: 'free' };
  const inHand = () => (tool ? 'hand' : talk.pointing() || 'pointer');
  function use(name) {
    if (inHand() === name) return;
    (name === 'pointer' || name === 'hand' ? $(name) : document.querySelector(`[data-pick=${name}]`)).click();
  }
  let held = null; // the tool key that is down
  function keyDown(key) {
    const name = TOOL_KEYS[key];
    if (!name || held?.key === key) return;
    const now = inHand();
    held = { key, from: held ? held.from : now, was: now === name, at: performance.now(), used: false };
    use(name);
  }
  function keyUp(key) {
    if (held?.key !== key) return;
    const { from, was, at, used } = held;
    held = null;
    if (used || performance.now() - at > 300) use(from);
    else if (was) use('pointer');
  }
  const drop = () => { if (held) { use(held.from); held = null; } }; // the release was never heard
  const used = () => { if (held) held.used = true; };
  addEventListener('pointerdown', used, true);
  // where Q opens: beside the pointer, clear of what is pointed at
  let mouse = null;
  addEventListener('pointermove', (e) => { if (!e.target.closest?.('.qa')) mouse = { x: e.clientX, y: e.clientY }; }, true);
  let clear = []; // what is pointed at in the page last heard from, in the window's coordinates
  const shortcut = (key, spot) => {
    if (TOOL_KEYS[key.toLowerCase()]) keyDown(key.toLowerCase());
    else if (key === '+' || key === '=') zoomBy(1.25);
    else if (key === '-') zoomBy(1 / 1.25);
    else if (key === '0') rest();
    else if (key === 'c' || key === 'C') $('pointer').click();
    else if (key === 'q' || key === 'Q') talk.quick(undefined, spot?.at || mouse || undefined, spot?.avoid || clear);
    else if (key === 'Escape') escape();
  };
  // a page's own coordinates, as the window's
  const inWindow = (frame, { at, avoid }) => {
    if (!frame.clientWidth || !Array.isArray(avoid)) return null;
    const r = frame.getBoundingClientRect(), k = r.width / frame.clientWidth;
    return { at: at && { x: r.left + at.x * k, y: r.top + at.y * k }, avoid: avoid.slice(0, 8).map((a) => ({ x: r.left + a.x * k, y: r.top + a.y * k, w: a.w * k, h: a.h * k })) };
  };
  const typing = (e) => e.target.closest?.('input, select, textarea');
  addEventListener('keydown', (e) => {
    if (!viewing || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.repeat && TOOL_KEYS[e.key.toLowerCase()]) { e.preventDefault(); return; }
    if (e.key === ' ') { if (e.target.closest?.('#navtools') || !e.target.closest?.('button, a')) { e.preventDefault(); keyDown(' '); } }
    else if (e.key !== 'Escape') { if (e.key === 'q' || e.key === 'Q') e.preventDefault(); shortcut(e.key); } // Esc is read below; a page passes its own here
  });
  addEventListener('keyup', (e) => { if (e.key === ' ' && e.target.closest?.('#navtools')) e.preventDefault(); keyUp(e.key.toLowerCase()); });
  addEventListener('blur', () => { if (!$('stage').contains(document.activeElement)) drop(); });
  // ⌘/Ctrl-scroll over the stage around the pages: zoom the view, never the whole app
  $('stage').addEventListener('wheel', (e) => { if (viewing && (boarded || e.ctrlKey || e.metaKey)) wheel(e, chosen()); }, { passive: false });
  // the same gestures from inside a page
  addEventListener('message', (e) => {
    const msg = e.data?.csLabs;
    if (!viewing || !msg) return;
    const frame = [...$('stage').querySelectorAll('iframe')].find((f) => f.contentWindow === e.source);
    if (!frame) return;
    // only where the pointer is: it comes with every move, so it does nothing else, such as choosing a side
    if (msg.type === 'at') {
      const spot = !frame.classList.contains('solo') && inWindow(frame, msg);
      if (spot) { mouse = spot.at || mouse; clear = spot.avoid; }
      return;
    }
    if (comparing) choose(panes().findIndex((x) => x.contains(frame)));
    // an alternative opened on its own takes the whole stage, and the view behind it stays as it was
    if (msg.type === 'full') { frame.classList.toggle('solo', !!msg.on); $('stage').scrollTop = 0; place(); if (!msg.on) sized(); return; }
    if (frame.classList.contains('solo') && ['pan', 'zoom', 'space', 'key', 'keyup', 'size'].includes(msg.type)) return;
    if (msg.type === 'picked' || msg.type === 'unpicked') used();
    if (msg.type === 'picked') talk.picked({ ...msg.pick, commit: (comparing ? frame.closest('.body')?.parentElement.querySelector('select')?.value : onscreen) || undefined });
    else if (msg.type === 'pickend') talk.stopPointing();
    else if (msg.type === 'unpicked') talk.unpick(String(msg.id));
    else if (msg.type === 'space') (msg.down ? keyDown : keyUp)(' ');
    else if (msg.type === 'keyup') keyUp(String(msg.key).toLowerCase());
    else if (msg.type === 'key') shortcut(String(msg.key), inWindow(frame, msg));
    else if (msg.type === 'size' && frame === boarded) {
      Object.assign(frame.style, { width: `${Number(msg.w) || 1440}px`, height: `${Number(msg.h) || 800}px` });
      frame.classList.add('ready');
      if (!touched) frameAll(); else place();
    } else if (msg.type === 'hello' && frame === boarded) {
      lay(frame); // as soon as the page is read, without waiting for everything in it to load
    } else if (msg.type === 'noboard' && frame === boarded) {
      board(null);
      frame.style.cssText = '';
      frame.classList.add('ready');
      forget();
      sized();
    } else if (msg.type === 'pan') { if (boarded || moved(looks[chosen()])) moveBy(-Number(msg.dx) || 0, -Number(msg.dy) || 0); }
    else if (msg.type === 'zoom') {
      const box = surfaces()[chosen()].getBoundingClientRect(), r = frame.getBoundingClientRect();
      const k = frame.clientWidth ? r.width / frame.clientWidth : 1; // the page's pixels, as drawn
      zoomBy(magnify(Number(msg.dy) || 0), r.left - box.left + (Number(msg.x) || 0) * k, r.top - box.top + (Number(msg.y) || 0) * k);
    }
  });
  const forget = () => { looks = [fresh(), fresh()]; pick = 0; synced = false; tool = false; held = null; };

  // compare: two versions of the page side by side, each drawn at laptop width and scaled into its half
  let comparing = false, past = [];
  const panes = () => [...$('stage').querySelectorAll('.pane')];
  function fit(pane) {
    const body = pane.querySelector('.body');
    const frame = body.querySelector('iframe');
    if (!frame || !body.clientWidth) return;
    const k = Math.min(1, body.clientWidth / 1100);
    Object.assign(frame.style, { width: `${body.clientWidth / k}px`, height: `${body.clientHeight / k}px`, transform: `scale(${k})` });
  }
  function load(pane, p, hash) {
    const frame = el('iframe', { title: p.name, allow: 'autoplay; microphone; clipboard-write' });
    source.frame(frame, p, hash);
    frame.onload = () => frame.classList.add('ready');
    frame.dataset.hash = hash;
    pane.querySelector('select').value = hash;
    marks();
    pane.querySelector('.body').replaceChildren(frame);
    fit(pane);
    arm();
    place();
  }
  // the rounds a side can show; the one picked stays picked
  function choices(select) {
    const picked = select.value;
    const names = [['', 'Current file'], ...past.map((v, i) => [v.hash, `v${past.length - i} · ${v.subject}`])];
    select.replaceChildren(...names.map(([value, textContent]) => el('option', { value, textContent })));
    select.value = picked;
  }
  // how the two sides are laid: side by side, or one over the other with a wipe or a fade
  let cmpMode = 'side';
  function mode(next) {
    cmpMode = next;
    const stage = $('stage');
    stage.dataset.mode = next;
    stage.classList.toggle('over', next !== 'side');
    for (const b of $('cmpbar').querySelectorAll('[data-mode]')) b.ariaPressed = String(b.dataset.mode === next);
    stage.querySelector('.cmp-slider').hidden = next === 'side';
    stage.querySelector('.cmp-divider').hidden = next !== 'wipe';
    if (next !== 'side') { synced = true; looks[1 - pick] = { ...looks[pick] }; } // laid over each other, they have to move as one
    panes().forEach(fit);
    place();
  }
  function compare(p) {
    const stage = $('stage');
    const pane = (label) => {
      const select = el('select', { className: 'size', ariaLabel: label });
      choices(select);
      select.hidden = true; // holds which round the side shows; History's A and B set it
      const box = el('div', { className: 'pane' }, el('header', {}, el('span', { className: `sign ${label.toLowerCase()}` }, el('i', { textContent: label }), el('b', {})), select), el('div', { className: 'body' }));
      box.addEventListener('pointerenter', () => choose(panes().indexOf(box)));
      return box;
    };
    const before = pane('A'), after = pane('B');
    stage.classList.remove('full', 'moving');
    stage.classList.add('compare');
    stage.style.setProperty('--poster', 'none');
    const slider = el('input', { type: 'range', className: 'cmp-slider', min: 0, max: 100, value: 50, ariaLabel: 'Wipe or fade amount', hidden: true });
    slider.oninput = () => { stage.style.setProperty('--cut', `${slider.value}%`); stage.style.setProperty('--mix', slider.value); };
    stage.replaceChildren(before, after, el('i', { className: 'cmp-divider', hidden: true }), slider);
    stage.style.setProperty('--cut', '50%');
    stage.style.setProperty('--mix', '50');
    load(before, p, (past[1] || past[0]).hash);
    load(after, p, '');
    arm();
    mode('side');
  }
  // which side each row of History is on, and the signs over the sides
  function marks() {
    if (!comparing || panes().length < 2) return;
    const [a, b] = panes().map((x) => x.querySelector('select').value);
    const name = (hash) => roundOf(hash) || 'Current';
    for (const row of $('log').children) {
      for (const [side, hash] of [['a', a], ['b', b]]) {
        const on = row.dataset.hash === hash;
        row.classList.toggle(`is${side.toUpperCase()}`, on);
        row.querySelector(`.ab .${side}`).ariaPressed = String(on);
      }
    }
    panes().forEach((x, i) => { x.querySelector('.sign b').textContent = name(i ? b : a); });
    $('cmptitle').textContent = `Compare ${name(a)} to ${name(b)}`;
  }
  for (const b of $('cmpbar').querySelectorAll('[data-mode]')) b.onclick = () => mode(b.dataset.mode);
  $('cmpagain').onclick = () => panes().forEach((x) => load(x, viewing, x.querySelector('select').value));
  $('cmpdone').onclick = () => $('compare').click();
  function comparison(on) {
    comparing = on;
    $('viewer').classList.toggle('comparing', on);
    $('compare').ariaPressed = on;
    $('zoom').hidden = on;
    if (on) board(null);
    forget();
    if (!on) { $('stage').classList.remove('compare', 'over'); delete $('stage').dataset.mode; }
  }
  $('compare').onclick = () => {
    if (!viewing) return;
    comparison(!comparing);
    if (comparing) { panel(true); compare(viewing); return; }
    $('log').querySelectorAll('.commit').forEach((b, i) => b.toggleAttribute('aria-current', i === 0)); // back on the current file
    open(viewing, '');
  };

  // history: the file's commits drawn as one line, newest first; picking one loads the page as it was then
  function panel(shown) {
    $('panel').classList.toggle('open', shown);
    $('htoggle').ariaExpanded = shown;
  }
  $('htoggle').onclick = () => {
    const shown = !$('panel').classList.contains('open');
    store.setItem('hub-history', shown ? 'open' : '');
    panel(shown);
  };
  panel(store.getItem('hub-history') === 'open');

  function versions(p) {
    const when = (ms) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const node = (hash, name, meta, branches, n, body) => {
      // the commit that settled a page starts with "Final:" (see the page guide)
      const final = /^final:\s*/i.test(name);
      const title = el('b', { textContent: name.replace(/^final:\s*/i, '') });
      if (final) title.append(el('span', { className: 'tag final', textContent: 'final' }));
      const text = el('span', {}, title, el('small', { textContent: meta }));
      const desc = el('span', { className: 'desc', textContent: body || '', hidden: true });
      if (body) text.append(desc);
      if (branches.length) text.append(el('span', { className: 'branches' }, ...branches.map((b) => el('i', { textContent: b }))));
      const button = el('button', { type: 'button', className: 'commit' }, el('i', { className: 'node', textContent: n ? `V${n}` : '•' }), text);
      if (!hash) button.setAttribute('aria-current', 'true');
      button.onclick = () => {
        if (comparing) return; // A and B choose here
        desc.hidden = !desc.hidden;
        if (button.hasAttribute('aria-current')) return;
        $('log').querySelectorAll('.commit').forEach((b) => b.removeAttribute('aria-current'));
        button.setAttribute('aria-current', 'true');
        open(p, hash);
      };
      const side = (which, i) => el('button', { type: 'button', className: which, textContent: which.toUpperCase(), title: i ? 'Compare to this round' : 'Compare from this round', onclick: () => load(panes()[i], p, hash) });
      const row = el('li', {}, button, el('span', { className: 'ab' }, side('a', 0), side('b', 1)));
      row.dataset.hash = hash;
      return row;
    };
    const current = node('', 'Current file', `Edited ${when(p.edited)}`, []);
    $('path').textContent = p.path;
    $('log').replaceChildren(current);
    $('hcount').textContent = '';
    $('none').textContent = 'Loading…';
    past = [];
    $('compare').hidden = true;
    source.history(p).then(({ branch, commits }) => {
      if (viewing !== p) return;
      $('hcount').textContent = commits.length || '';
      $('none').textContent = commits.length ? '' : 'No saved versions yet.';
      if (!commits.length) return;
      past = commits;
      $('compare').hidden = false;
      $('path').textContent = `${p.path} · on ${branch}`;
      $('log').append(...commits.map((v, i) => node(v.hash, v.subject, `${when(v.at)} · ${v.hash}`, v.branches, commits.length - i, v.body)));
      named();
      if (comparing) panes().forEach((pane) => choices(pane.querySelector('select')));
      else if (onscreen) { // the list was read again: the older round on screen stays marked
        const marked = commits.findIndex((v) => v.hash === onscreen);
        [...$('log').querySelectorAll('.commit')].forEach((b, i) => b.toggleAttribute('aria-current', i === marked + 1));
      }
    }).catch(() => { if (viewing === p) $('none').textContent = 'History is unavailable. Check the server, then reopen the page.'; });
  }
  function step(link, p, label) {
    if (p) link.href = p.hash; else link.removeAttribute('href');
    link.ariaDisabled = !p;
    link.title = link.ariaLabel = p ? `${label}: ${p.name}` : `No ${label.toLowerCase()} page`;
  }

  function screen(p) {
    viewing = p;
    touched = false;
    comparison(false);
    place();
    $('browse').hidden = !!p;
    $('viewer').hidden = !p;
    document.title = p ? `${p.name} · ${title}` : title;
    if (!p) { $('stage').replaceChildren(); return; }
    paintStars();
    current = p.section;
    $('vname').textContent = p.round ? `${p.round} · ${p.name}` : p.name;
    if (legacy(p)) $('vname').append(el('span', { className: 'tag', textContent: 'Legacy' }));
    if (p.meta.status === 'final') $('vname').append(el('span', { className: 'tag final', textContent: 'final' }));
    $('back').href = cameFrom?.project === p.project ? cameFrom.hash : current.hash;
    $('cproject').textContent = p.project.name;
    $('cproject').href = p.project.home.hash;
    $('csection').textContent = current.name;
    // the design system sits straight under its project
    $('csection').hidden = $('csection').previousElementSibling.hidden = p === p.project.design;
    $('csection').href = current.hash;
    const order = [...current.mine].sort(SORTS[sort]);
    const at = order.indexOf(p);
    step($('prev'), order[at - 1], 'Previous');
    step($('next'), order[at + 1], 'Next');
    $('stage').scrollTop = 0;
    talk.at(p.project, p);
    versions(p);
    open(p, '');
  }

  const thumbOf = (p) => document.querySelector(`#list [data-id="${CSS.escape(p.hash)}"] .th`);

  // Something changed on disk. On a list, read everything again. On a page, only what is on screen changes, so
  // zoom and compare stay as they are; the rest is read when the page is left.
  let stale = false;
  updated = (paths) => {
    const p = viewing;
    if (!p) { if (editingGoal || talk.typing() || notesTyping()) stale = true; else location.reload(); return; }
    const file = `${p.project.root}/${p.path}`, commit = `${p.project.root}/.git/logs/HEAD`;
    if (paths.some((x) => x !== file && x !== commit)) stale = true;
    if (paths.includes(commit)) versions(p);
    if (!paths.includes(file)) return;
    p.edited = Date.now();
    if (comparing) panes().forEach((pane) => { if (!pane.querySelector('select').value) load(pane, p, ''); });
    // the new round shows itself. An older round in view, or a mockup opened full, is left alone and offered it
    else if (!onscreen && !$('stage').querySelector('iframe.solo')) open(p, '');
    else if (!onscreen) offer(p);
  };
  function offer(p) {
    $('newround').hidden = false;
    $('newround').onclick = () => { if (viewing === p) open(p, ''); };
  }

  // the open project, section or page is kept in the address, so a refresh stays on it
  function route(first) {
    if (stale && !all.some((p) => p.hash === location.hash)) return location.reload();
    const page = all.find((p) => p.hash === location.hash);
    if (page) {
      lastPlace = location.hash;
      // opening: the picture on the card grows into the page
      const from = !viewing && thumbOf(page);
      if (from) from.style.viewTransitionName = 'stage';
      if (!viewing) scroll = scroller.scrollTop;
      const change = () => { if (from) from.style.viewTransitionName = ''; screen(page); $('stage').style.viewTransitionName = 'stage'; };
      if (first) change(); else transition(viewing ? 'page' : 'open', change);
      return;
    }
    // an unknown address is the project picker
    const next = places.find((s) => s.hash === location.hash) || null;
    const left = viewing;
    // the window opens over what was on screen, which stays there
    if (!next && current && !left) return chooseProject();
    const moved = next !== current;
    current = next;
    if (next) {
      cameFrom = next;
      lastPlace = location.hash;
      store.setItem(`hub-last-${next.project.id}`, next.hash);
      store.setItem('hub-project', next.project.id);
    }
    if (moved) { folder = ''; $('search').value = $('pq').value = ''; }
    if (!left) {
      if (first || moved) show('section'); else show();
      return;
    }
    // closing: the page shrinks back into its card
    let to = null;
    transition('close', () => {
      $('stage').style.viewTransitionName = '';
      screen(null);
      show();
      scroller.scrollTop = scroll;
      to = thumbOf(left);
      if (to) to.style.viewTransitionName = 'stage';
    }).then(() => { if (to) to.style.viewTransitionName = ''; });
  }

  $('vstar').onclick = () => { if (viewing) toggleStar(viewing); };
  function setLayout(chosen) {
    if (!chosen || chosen === view) return;
    view = chosen;
    store.setItem('hub-view', view);
    transition('sort', () => show());
  }
  $('view').onclick = (e) => setLayout(e.target.closest('button')?.dataset.view);
  // two boxes, one search: the sidebar's and the one over the list
  $('search').oninput = () => { $('pq').value = $('search').value; show(); };
  $('pq').oninput = () => { $('search').value = $('pq').value; show(); };
  $('who').onclick = () => { location.hash = '#/'; };
  const request = (text, to, done) => {
    if (talk.say(text, to, (message) => toast(message))) toast(done);
  };
  $('newconcern').onclick = () => {
    askAgent({
      heading: 'Start a new concern', button: 'Start concern', agents: talk.agents(),
      fields: [
        { key: 'name', label: 'Concern name', placeholder: 'Checkout', needed: 'Name the concern.' },
        { key: 'prompt', label: 'Initial prompt', placeholder: 'What should the agent design first?', lines: true, needed: 'Say what to design first.' },
        { key: 'goal', label: 'Goal', placeholder: 'What this concern must achieve', optional: true },
      ],
      send: ({ name, prompt, goal }, to) => {
        request(`Start a new concern “${name}” in this lab. First page: ${prompt}${goal ? `\nGoal of the concern, save it in goals.json: ${goal}` : ''}`, to, `${name}: request sent. It appears once committed.`);
      },
    });
  };
  $('newpage').onclick = () => {
    const concern = current;
    askAgent({
      heading: `New page in ${concern.name}`, button: 'Ask for the page', agents: talk.agents(),
      fields: [{ key: 'prompt', label: 'Initial prompt', placeholder: 'What should this page show?', lines: true, needed: 'Say what the page should show.' }],
      send: ({ prompt }, to) => request(`Add a new page to the concern “${concern.key}”: ${prompt}`, to, 'Request sent. The page appears once committed.'),
    });
  };
  function escape() {
    const full = $('stage').querySelector('iframe.solo');
    if (talk.quickOpen()) talk.quick(false);
    else if (talk.pointing()) talk.stopPointing();
    else if (full) full.contentWindow.postMessage({ csLabsEsc: 1 }, '*');
    else if (comparing) $('compare').click();
    else if ($('back').href) location.hash = $('back').hash;
  }
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches('select, textarea')) return;
    if (viewing) {
      if (e.key === 'Escape') { escape(); return; }
      const link = e.key === 'ArrowLeft' ? $('prev') : e.key === 'ArrowRight' ? $('next') : null;
      if (link?.href) location.hash = link.hash;
    } else if (e.key === '/' && !e.target.matches('input')) {
      e.preventDefault();
      $('search').focus();
    } else if (e.key === 'Escape' && (e.target === $('search') || e.target === $('pq'))) {
      $('search').value = $('pq').value = '';
      e.target.blur();
      show();
    }
  });
  // a link inside a sandboxed page asks for another lab page
  addEventListener('message', (e) => {
    if (!viewing || e.source !== $('stage').querySelector('iframe')?.contentWindow) return;
    const to = viewing.project.pages.find((p) => p.file === e.data?.csLabsOpen);
    if (to) location.hash = to.hash;
  });
  addEventListener('hashchange', () => route(false));
  // a refresh on an open page still has its grid behind it
  const start = all.find((p) => p.hash === location.hash)?.section || places.find((s) => s.hash === location.hash);
  current = start || null;
  cameFrom = places.includes(current) ? current : null;
  show('section');
  route(true);
  // pictures for pages that are new or changed, a few at a time
  if (source.shots) {
    (async () => {
      for (const project of projects) {
        for (let round = 0; round < 20; round++) {
          const made = await source.shots(project);
          for (const [id, thumb] of Object.entries(made)) {
            const page = project.pages.find((p) => p.id === id);
            if (!page) continue;
            page.thumb = thumb;
            const holder = thumbOf(page);
            if (holder) holder.querySelector('img, .blank')?.replaceWith(el('img', { src: thumb, alt: '' }));
          }
          if (!Object.keys(made).length) break;
        }
      }
    })().catch(() => {});
  }
}).catch((error) => {
  $('empty').hidden = false;
  $('empty').textContent = `CS Labs could not load: ${error.message}. Refresh to try again.`;
});
