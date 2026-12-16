// CS Labs: one app over the HTML pages of the projects you added. A project is a folder of its own with its
// own git (guide/format.md), and everything about it stays inside it. This file holds no data of anyone's.
//   node server.cjs [--port 4005]      then open the address it prints
// History comes from git. Listens on this machine only.
// It answers on two addresses. The app and everything that can change a file are on one; pages are served from
// the other. A page is code an agent wrote, and from a different address the browser stops it reading the app's
// answers or sending it changes.
const http = require('http');
const talk = require('./chat.cjs');
const fs = require('fs');
const path = require('path');
const { execFileSync, execFile } = require('child_process');

const ROOT = __dirname;
const readJson = (file, none) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (error) { if (error.code === 'ENOENT') return none; throw error; } };
const readText = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch (error) { if (error.code === 'ENOENT') return ''; throw error; } };
// The projects the user added are listed in one file in the home folder, so an agent can find it wherever
// CS Labs is installed.
const REGISTRY = path.join(require('os').homedir(), '.cs-labs', 'projects.json');
const registry = () => {
  const saved = readJson(REGISTRY, {});
  return Array.isArray(saved.projects) ? saved.projects : [];
};
const ID = /^\d{9,11}_[a-z0-9]+(-[a-z0-9]+)*$/;
// what stops an added folder from being opened
function problems(root) {
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) return ['the folder is not there'];
  let p;
  try { p = readJson(path.join(root, 'project.json'), null); } catch { return ['project.json is not valid JSON']; }
  if (!p) return ['there is no project.json'];
  const found = [];
  if (p.format !== 1) found.push('project.json "format" must be 1');
  if (typeof p.id !== 'string' || !ID.test(p.id)) found.push('project.json "id" must be {epochsecond}_{project-name}');
  if (typeof p.name !== 'string' || !p.name.trim()) found.push('project.json needs a "name"');
  if (p.folders !== undefined && !(Array.isArray(p.folders) && p.folders.every((dir) => typeof dir === 'string' && !path.isAbsolute(dir) && !dir.split('/').includes('..')))) found.push('project.json "folders" must be folders inside the project');
  return found;
}
// a folder that cannot be opened still has its card, which says why
const broken = (root, n, error) => ({ id: `broken-${n}`, name: path.basename(root), root, folders: [], added: true, error });
const projects = () => {
  const all = [];
  registry().forEach((entry, n) => {
    const root = String(entry?.path || '');
    if (!path.isAbsolute(root)) return;
    const wrong = problems(root);
    if (wrong.length) return all.push(broken(root, n, wrong.join('; ')));
    const p = readJson(path.join(root, 'project.json'), {});
    if (all.some((other) => other.id === p.id)) return all.push(broken(root, n, `another project already has the id ${p.id}`));
    all.push({ ...p, root, folders: p.folders || ['.'], added: true });
  });
  return all.sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name));
};
// "<id>~generated_assets" is the same project seen through its other pile of files
const project = (id) => {
  const [own, shelf] = String(id).split('~');
  const p = projects().find((x) => x.id === own && !x.error);
  return p && shelf ? (shelf === 'generated_assets' ? { ...p, shelf } : undefined) : p;
};
function addProject(input) {
  const typed = String(input || '').trim().replace(/^['"]|['"]$/g, '').replace(/^~(?=\/|$)/, require('os').homedir());
  if (!path.isAbsolute(typed)) throw new Error('give the full path of the folder');
  if (!fs.existsSync(typed)) throw new Error('there is no folder at that path');
  const root = fs.realpathSync(typed);
  const wrong = problems(root);
  if (wrong.length) throw new Error(wrong.join('; '));
  const { id, name } = readJson(path.join(root, 'project.json'), {});
  if (projects().some((p) => p.id === id || p.root === root)) throw new Error('that project is already in CS Labs');
  fs.mkdirSync(path.dirname(REGISTRY), { recursive: true });
  fs.writeFileSync(REGISTRY, JSON.stringify({ projects: [...registry(), { path: root }] }, null, 2) + '\n');
  return { id, name };
}

// "## Title", then an optional date line, then the note
const noteFile = require('./notes.cjs');
const events = require('./events.cjs');
const notes = (p, name) => noteFile.list(readText(path.join(p.root, name)), name);
// the pages the user starred: kept out of git, in .cs-labs/
const starred = (p) => { const list = readJson(path.join(p.root, '.cs-labs', 'starred.json'), []); return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : []; };
// why each concern's pages are being made: { concern: goal }
const goals = (p) => readJson(path.join(p.root, 'goals.json'), {});
// how the lab's canvas looks behind its pages: { pattern, color }
const canvasLook = (p) => readJson(path.join(p.root, 'canvas.json'), {});
const sidebar = (p) => ({ loose: [], sections: [], ...readJson(path.join(p.root, 'sidebar.json'), {}) });

// ---------- reference: any file, one flat folder ----------
// two piles of files per project, each with its own list of folders
const SHELVES = ['reference', 'generated_assets'];
const configOf = (p) => `${p.shelf || 'reference'}_config.json`;
const refDir = (p) => path.join(p.root, p.shelf || 'reference');
const okName = (name) => typeof name === 'string' && name.length > 0 && name.length <= 200 && !name.startsWith('.') && !/[\/\\\x00-\x1f]/.test(name) && !SHELVES.some((shelf) => name === `${shelf}_config.json`);
function reference(p) {
  const saved = readJson(path.join(refDir(p), configOf(p)), {});
  const folders = saved.folders || [];
  const files = (fs.existsSync(refDir(p)) ? fs.readdirSync(refDir(p), { withFileTypes: true }) : [])
    .filter((e) => e.isFile() && okName(e.name))
    .map((e) => {
      const { size, mtimeMs } = fs.statSync(path.join(refDir(p), e.name));
      const folder = saved.files?.[e.name]?.folder || '';
      return { name: e.name, folder: folders.includes(folder) ? folder : '', size, edited: mtimeMs };
    });
  return { folders, files, links: saved.links || [] };
}

// everything CS Labs makes about a project stays in it, out of its git
const thumbs = (p) => path.join(p.root, '.cs-labs', 'thumbs');
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml', woff2: 'font/woff2', glb: 'model/gltf-binary', wav: 'audio/wav', mp3: 'audio/mpeg' };
const typeOf = (name) => TYPES[path.extname(name).slice(1).toLowerCase()];
const isPage = (name) => /^[\w-]+(\.[\w-]+)*\.html$/.test(name);
// never hidden files, never up out of the project, only the types above
const safe = (rel) => !!typeOf(rel) && rel.split('/').every((part) => part && !part.startsWith('.'));
const inFolders = (p, rel) => rel === DESIGN || p.folders.some((dir) => dir === '.' || rel.startsWith(dir + '/'));
// one per project, at its root: the rules every page in the project follows
const DESIGN = 'design_system.html';
const SKIP = new Set(['node_modules', 'dist', ...SHELVES]);

// every file of a project outside hidden and library folders: path under its root
function files(p) {
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(path.join(p.root, dir), { withFileTypes: true })) {
      const rel = path.posix.join(dir, entry.name);
      // a project reads nothing outside itself, so its links are left alone
      if (entry.name.startsWith('.') || SKIP.has(entry.name) || entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) walk(rel);
      else if (safe(rel)) found.push(rel);
    }
  };
  p.folders.filter((dir) => fs.existsSync(path.join(p.root, dir))).forEach(walk);
  if (!found.includes(DESIGN) && fs.existsSync(path.join(p.root, DESIGN))) found.push(DESIGN);
  return found;
}
// the file a URL means: that path inside the project, and nothing else
function find(p, rel) {
  if (!safe(rel) || !inFolders(p, rel)) return null;
  const direct = path.join(p.root, rel);
  return fs.existsSync(direct) && fs.statSync(direct).isFile() && fs.realpathSync(direct).startsWith(fs.realpathSync(p.root) + path.sep) ? rel : null;
}
// "13-2" is page 2 of concern 13: the start of the file name. A file named otherwise has no number.
function numbered(list) {
  for (const page of list) {
    const own = page.path !== DESIGN && page.file.match(/^(\d+)(?:-(\d+))?/);
    if (!own) continue;
    page.number = `${String(Number(own[1])).padStart(2, '0')}-${Number(own[2] || 1)}`;
    page.major = Number(own[1]);
  }
  return list;
}
const pages = (p) => numbered(files(p).filter((rel) => isPage(path.posix.basename(rel))).map((rel) => {
  const full = path.join(p.root, rel);
  const { birthtimeMs, mtimeMs } = fs.statSync(full);
  const html = fs.readFileSync(full, 'utf8');
  const head = html.slice(0, 6000);
  const title = head.match(/<title>([^<]*)<\/title>/);
  const plain = (text) => text.replace(/&middot;/g, '·').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const meta = Object.fromEntries([...head.matchAll(/<meta name="lab:([a-z]+)" content="([^"]*)">/g)].map((m) => [m[1], plain(m[2])])); // see guide/pages.md
  const file = path.posix.basename(rel);
  return { file, path: rel, meta, fits: head.includes('/_lab/lab.css'), canvas: head.includes('/_lab/lab.css') && html.includes('lab-device'), title: title ? plain(title[1]) : file, created: meta.created && meta.created !== new Date(birthtimeMs).toLocaleDateString('en-CA') ? Date.parse(meta.created) || birthtimeMs : birthtimeMs, edited: mtimeMs };
}));

// History comes from git in the project. A folder without git, or a file git ignores, simply has none.
const git = (root, ...args) => {
  try {
    return execFileSync('git', ['-C', root, ...args], { maxBuffer: 20e6, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
};
// The commits of one file on every local branch, children before parents, with parents rewritten to the
// nearest listed commit so the hub can draw the branch lines. A move that changed nothing (R100) is not a version.
function history(p, name) {
  const none = { branch: '', tip: '', commits: [] };
  const rel = find(p, name);
  if (!rel) return none;
  const text = (...args) => (git(p.root, ...args) || '').toString().trim();
  // every name the file has had, in any folder
  const names = new Set([path.posix.basename(rel), ...text('log', '--follow', '-M', '--name-status', '--format=', '--', rel).split('\n').flatMap((line) => line.split('\t').slice(1).map((f) => path.posix.basename(f)))]);
  // every project has a design system of the same name: only this project's own history counts
  const paths = ['--', ...(rel === DESIGN ? [DESIGN] : [...names].map((n) => `:(top,glob)**/${n}`))];
  const moved = new Map();
  let commits = text('log', '--branches', 'HEAD', '--date-order', '--parents', '-M', '--name-status', '--format=%x00%h%x09%p%x09%ct%x09%s', ...paths)
    .split('\0').filter(Boolean).map((entry) => {
      const [line, ...status] = entry.split('\n').filter(Boolean);
      const [hash, parents, at, ...subject] = line.split('\t');
      const commit = { hash, parents: parents ? parents.split(' ') : [], at: at * 1000, subject: subject.join(' '), branches: [] };
      if (status.some((s) => s.startsWith('R100'))) moved.set(hash, commit.parents);
      return commit;
    });
  const real = (hash) => (moved.has(hash) ? moved.get(hash).flatMap(real) : [hash]);
  commits = commits.filter((c) => !moved.has(c.hash));
  const bodies = new Map(text('log', '--branches', 'HEAD', '--format=%x00%h%x09%b', ...paths).split('\0').filter(Boolean).map((entry) => { const i = entry.indexOf('\t'); return [entry.slice(0, i), entry.slice(i + 1).trim().slice(0, 800)]; }));
  commits.forEach((c) => { c.body = bodies.get(c.hash) || ''; });
  commits.forEach((c) => { c.parents = [...new Set(c.parents.flatMap(real))]; });
  const newest = (ref) => real(text('log', '-1', '--format=%h', ref, ...paths)).filter(Boolean)[0] || '';
  // a branch is labelled on the newest version of this file that it holds
  for (const branch of text('for-each-ref', '--format=%(refname:short)', 'refs/heads').split('\n').filter(Boolean)) {
    commits.find((c) => c.hash === newest(`refs/heads/${branch}`))?.branches.push(branch);
  }
  return { branch: text('rev-parse', '--abbrev-ref', 'HEAD'), tip: newest('HEAD'), commits };
}
// a file as it was in that commit, wherever it sat then (paths from the top of the repository)
function at(p, hash, rel) {
  if (!safe(rel)) return null;
  const name = path.posix.basename(rel);
  const all = (git(p.root, 'ls-tree', '-r', '--full-tree', '--name-only', hash) || '').toString().split('\n').filter((f) => path.posix.basename(f) === name);
  const own = (git(p.root, 'rev-parse', '--show-prefix') || '').toString().trim() + rel;
  const then = all.includes(own) ? own : rel !== DESIGN && (all.find((f) => f === rel || f.endsWith(`/${rel}`)) || all[0]);
  return then ? git(p.root, 'show', `${hash}:${then}`) : null;
}

// The way back to the app, added as a page is served so no page file carries it.
const back = (app) => `<a id="lab-hub" href="${app}/" style="position:fixed;top:10px;right:10px;z-index:2147483000;padding:8px 14px;border-radius:10px;background:#1b2033;color:#fff;font:600 13px system-ui,sans-serif;text-decoration:none">CS Labs</a><script>if (self !== top) document.getElementById('lab-hub').remove();</script>`;
const withBack = (html, app) => {
  const end = html.lastIndexOf('</body>');
  return end < 0 ? html + back(app) : html.slice(0, end) + back(app) + html.slice(end);
};
// the gestures that move and zoom a page, added as it is shown (see canvas.js)
const canvas = () => `<script>${fs.readFileSync(path.join(ROOT, 'frame/canvas.js'), 'utf8')}</script>`;
const withCanvas = (html) => (/<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + canvas()) : canvas() + html);
const send = (res, status, type, body) => {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
};
const sendJson = (res, value, status = 200) => send(res, status, 'application/json', JSON.stringify(value));
const sendFile = (res, file, otherwise) => (fs.existsSync(file) ? send(res, 200, typeOf(file), fs.readFileSync(file)) : otherwise());

// A reference file, with ranges so video and sound can be searched. Anything that could run is sandboxed.
const REF_TYPES = { ...TYPES, md: 'text/plain; charset=utf-8', txt: 'text/plain; charset=utf-8', csv: 'text/plain; charset=utf-8', pdf: 'application/pdf', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', heic: 'image/heic', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', ogg: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac' };
function sendRef(req, res, file, name) {
  const type = REF_TYPES[path.extname(name).slice(1).toLowerCase()] || 'application/octet-stream';
  const { size } = fs.statSync(file);
  const headers = { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes' };
  if (type !== 'application/pdf') headers['Content-Security-Policy'] = 'sandbox';
  if (type === 'application/octet-stream') headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(name)}`;
  const range = String(req.headers.range || '').match(/^bytes=(\d*)-(\d*)$/);
  let start = 0;
  let end = size - 1;
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
    if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  }
  headers['Content-Length'] = Math.max(0, end - start + 1);
  res.writeHead(headers['Content-Range'] ? 206 : 200, headers);
  if (!size) return res.end();
  fs.createReadStream(file, { start, end }).pipe(res);
}
// a picture of any other file (PDF, documents) from macOS Quick Look, made once
function sendRefThumb(res, p, name, missing) {
  const file = path.join(refDir(p), name);
  const dir = path.join(thumbs(p), '_ref', p.shelf || 'reference', String(Math.round(fs.statSync(file).mtimeMs)));
  const made = path.join(dir, `${name}.png`);
  if (fs.existsSync(made)) return send(res, 200, 'image/png', fs.readFileSync(made));
  fs.mkdirSync(dir, { recursive: true });
  execFile('qlmanage', ['-t', '-s', '480', '-o', dir, file], { timeout: 15000 }, () => sendFile(res, made, missing));
}

// everything the hub needs to know about one project
function describe(p, decorate = (page) => page) {
  const empty = { folders: [], files: [], links: [] };
  const base = { id: p.id, name: p.name, root: p.root };
  const nothing = (error) => ({ ...base, error, pages: [], parked: [], principles: [], starred: [], goals: {}, canvas: {}, sidebar: { loose: [], sections: [] }, reference: empty, generated_assets: empty });
  if (p.error) return nothing(p.error);
  try {
    return { ...base, pages: pages(p).map((page) => decorate(page)), parked: notes(p, 'parked.md'), principles: notes(p, 'principles.md'), starred: starred(p), goals: goals(p), canvas: canvasLook(p), sidebar: sidebar(p), reference: reference(p), generated_assets: reference({ ...p, shelf: 'generated_assets' }) };
  } catch (error) {
    return nothing(error.message);
  }
}

// ---------- the only writes: reference files and the two arrangement files ----------
const MAX_UPLOAD = 1024 * 1024 * 1024;
const text = (value, max = 80) => String(value ?? '').slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []).slice(0, 2000);
const writeJson = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n'); };
const free = (dir, name) => {
  const ext = path.extname(name);
  let next = name;
  for (let n = 2; fs.existsSync(path.join(dir, next)); n++) next = `${name.slice(0, name.length - ext.length)}-${n}${ext}`;
  return next;
};
const body = (req, res, done) => {
  let raw = '';
  req.on('data', (d) => { raw += d; if (raw.length > 500000) req.destroy(); });
  req.on('end', () => { try { done(JSON.parse(raw)); } catch { sendJson(res, { error: 'bad request' }, 400); } });
};

// the changes the hub and the desktop app can make to a project
function change(p, what, value) {
  const names = (v) => list(v).map((n) => text(n));
  if (what === 'reference') {
    const folders = [...new Set(names(value.folders).filter(Boolean))];
    const files = Object.fromEntries(Object.entries(value.files || {}).filter(([f, v]) => okName(f) && folders.includes(v?.folder)).map(([f, v]) => [f, { folder: v.folder }]));
    const links = list(value.links).map((l) => ({ title: text(l.title), note: text(l.note, 300), page: text(l.page, 200), folder: folders.includes(l.folder) ? l.folder : '' }));
    writeJson(path.join(refDir(p), configOf(p)), { folders, files, links });
  } else if (what === 'trash') {
    const from = okName(value.name) && path.join(refDir(p), value.name);
    if (!from || !fs.existsSync(from)) return { error: 'not found' };
    const bin = path.join(refDir(p), '.trash');
    fs.mkdirSync(bin, { recursive: true });
    fs.renameSync(from, path.join(bin, free(bin, value.name)));
  } else if (what === 'sidebar') {
    writeJson(path.join(p.root, 'sidebar.json'), { loose: names(value.loose), sections: list(value.sections).map((s) => ({ name: text(s.name), closed: !!s.closed, concerns: names(s.concerns) })), names: Object.fromEntries(Object.entries(value.names || {}).slice(0, 2000).map(([key, name]) => [text(key), text(name)]).filter(([, name]) => name)) });
  } else if (what === 'chat') {
    // only ever the person's words: an agent answers through chat.cjs, never through the app
    if (value.stop) return talk.stop(p.root, text(value.stop, 60));
    return talk.post(p.root, 'user', value.text, { to: text(value.to, 60), picks: value.picks, ...(value.page && { page: text(value.page, 300) }) });
  } else if (what === 'canvas') {
    const pattern = ['dots', 'grid', 'plain'].includes(value.pattern) ? value.pattern : 'dots';
    const color = /^#[0-9a-f]{6}$/i.test(value.color) ? value.color : '';
    // the gap between dots or lines, in pixels; left out while it is the usual 24
    const size = Math.round(Math.max(8, Math.min(64, Number(value.size) || 24)));
    writeJson(path.join(p.root, 'canvas.json'), { pattern, color, ...(size !== 24 && { size }) });
  } else if (what === 'starred') {
    // one page at a time, on top of what is there now
    const page = text(value.path, 300);
    if (!page || page.includes('..') || !['add', 'remove'].includes(value.op)) return { error: 'not found' };
    const rest = starred(p).filter((x) => x !== page);
    writeJson(path.join(p.root, '.cs-labs', 'starred.json'), value.op === 'add' ? [...rest, page] : rest);
  } else if (what === 'principles' || what === 'parked') {
    // the list as it now stands goes back, so the app shows what the file holds
    return noteFile.edit(path.join(p.root, `${what}.md`), value);
  } else if (what === 'goals') {
    const concern = text(value.concern, 200);
    const goal = String(value.goal ?? '').trim().slice(0, 2000);
    const all = Object.fromEntries(Object.entries(goals(p)).filter(([key]) => key !== concern));
    writeJson(path.join(p.root, 'goals.json'), goal ? { ...all, [concern]: goal } : all);
  } else return { error: 'not found' };
  return { ok: true };
}

// Answers a PUT or POST. The caller checks the Host header first. A page of another site cannot send these:
// the Origin must be this hub, and the extra header forces a preflight that is never answered.
function writeHub(req, res) {
  if (req.headers.origin !== `http://${req.headers.host}` || req.headers['x-cs-labs'] !== '1') return sendJson(res, { error: 'wrong origin' }, 403);
  let parts;
  try { parts = req.url.split('?')[0].split('/').map(decodeURIComponent); } catch { parts = []; }
  const [, api, what, id, name] = parts;
  if (api === 'api' && what === 'add-project' && req.method === 'POST') {
    return body(req, res, (value) => {
      try { sendJson(res, addProject(value.path)); } catch (error) { sendJson(res, { error: error.message }, 400); }
    });
  }
  const p = api === 'api' && project(id);
  if (!p) return sendJson(res, { error: 'not found' }, 404);
  if (req.method === 'PUT' && what === 'file' && okName(name)) {
    if (Number(req.headers['content-length']) > MAX_UPLOAD) return sendJson(res, { error: 'file is over 1 GB' }, 413);
    fs.mkdirSync(refDir(p), { recursive: true });
    const part = path.join(refDir(p), `.upload-${process.pid}-${Date.now()}`);
    const out = fs.createWriteStream(part);
    let size = 0;
    req.on('data', (d) => { size += d.length; if (size > MAX_UPLOAD) req.destroy(); });
    req.on('aborted', () => out.destroy());
    out.on('close', () => { if (!out.writableFinished) fs.rmSync(part, { force: true }); });
    out.on('error', () => sendJson(res, { error: 'could not save' }, 500));
    out.on('finish', () => {
      const saved = free(refDir(p), name);
      fs.renameSync(part, path.join(refDir(p), saved));
      sendJson(res, { name: saved });
    });
    return req.pipe(out);
  }
  if (req.method === 'POST' && ['reference', 'trash', 'sidebar', 'goals', 'canvas', 'chat', 'starred', 'principles', 'parked'].includes(what)) {
    return body(req, res, (value) => {
      const answer = change(p, what, value);
      sendJson(res, answer, answer.error ? 404 : 200);
    });
  }
  return sendJson(res, { error: 'not found' }, 404);
}

// Answers a GET on the app's address. The caller checks the Host header first.
function serveHub(req, res, pagesAt) {
  const missing = () => sendJson(res, { error: 'not found' }, 404);
  let url;
  try {
    url = decodeURIComponent(req.url.split('?')[0]);
  } catch {
    return missing();
  }
  const query = new URL(req.url, 'http://x').searchParams;
  if (url === '/api/projects') {
    return sendJson(res, { title: 'CS Labs', pagesAt, projects: projects().map((p) => describe(p)) });
  }
  if (url === '/api/events') return events.stream(req, res, projects().filter((p) => !p.error).map((p) => p.root), git);
  if (url === '/api/agents') {
    // who is waiting in each lab: the chat dock lists them by project
    return sendJson(res, projects().filter((p) => !p.error).map((p) => ({ id: p.id, name: p.name, agents: talk.agents(p.root) })));
  }
  if (url === '/api/chat') {
    const p = project(query.get('project'));
    return p ? sendJson(res, talk.chat(p.root, query.get('who'))) : missing();
  }
  if (url === '/api/history') {
    const p = project(query.get('project'));
    const file = query.get('file') || '';
    return sendJson(res, p && isPage(path.posix.basename(file)) ? history(p, file) : { branch: '', tip: '', commits: [] });
  }
  // the hub itself is the Vite build in dist/
  if (url === '/') return sendFile(res, path.join(__dirname, 'dist', 'index.html'), () => send(res, 503, 'text/plain; charset=utf-8', 'The app is not built. In ui/: npm install && npm run build'));
  const asset = url.match(/^\/_hub\/([\w-]+(\.[\w-]+)*\.(js|css|woff2))$/);
  if (asset) return sendFile(res, path.join(__dirname, 'dist', '_hub', asset[1]), missing);
  const thumb = url.match(/^\/thumbs\/([\w-]+)\/([\w-]+(\.[\w-]+)*\.png)$/);
  if (thumb) {
    const owner = project(thumb[1]);
    return owner ? sendFile(res, path.join(thumbs(owner), thumb[2]), missing) : missing();
  }

  // /ref/<project>/<name> and /ref-thumb/<project>/<name>
  const ref = url.match(/^\/(ref|ref-thumb)\/([\w~-]+)\/([^/]+)$/);
  if (ref) {
    const owner = project(ref[2]);
    const file = owner && okName(ref[3]) && path.join(refDir(owner), ref[3]);
    if (!file || !fs.existsSync(file) || !fs.lstatSync(file).isFile()) return missing();
    return ref[1] === 'ref' ? sendRef(req, res, file, ref[3]) : sendRefThumb(res, owner, ref[3], missing);
  }
  return missing();
}
// Answers a GET on the pages' address: the pages, what they load, and nothing else.
function servePages(req, res, appAt) {
  const missing = () => sendJson(res, { error: 'not found' }, 404);
  let url;
  try {
    url = decodeURIComponent(req.url.split('?')[0]);
  } catch {
    return missing();
  }
  const query = new URL(req.url, 'http://x').searchParams;
  const frame = url.match(/^\/_lab\/(lab\.(css|js))$/); // page frame shared by every project, see guide/pages.md
  if (frame) return sendFile(res, path.join(ROOT, 'frame', frame[1]), missing);
  // /p/<project>/<file>, or /p/<project>/@<commit>/<file> for a file as it was then
  const scoped = url.match(/^\/p\/([\w-]+)\/(.+)$/);
  const p = scoped && project(scoped[1]);
  if (!p) return missing();
  let rel = scoped[2];
  const old = rel.match(/^@([0-9a-f]{7,40})\/(.+)$/);
  if (old) rel = old[2];
  const found = !old && find(p, rel);
  // library files are not in git: an old page uses the ones there now
  const then = old && (at(p, old[1], rel) || (rel.includes('node_modules/') && safe(rel) && fs.existsSync(path.join(p.root, rel)) && fs.readFileSync(path.join(p.root, rel))));
  const content = old ? then : found && fs.readFileSync(path.join(p.root, found));
  if (!content) return missing();
  const name = path.posix.basename(rel);
  // ?bare leaves the page as it is, for the viewer and the thumbnails
  send(res, 200, typeOf(name), !isPage(name) ? content : query.has('bare') ? withCanvas(content.toString()) : withBack(content.toString(), appAt));
}
module.exports = { history, at, serveHub, servePages, writeHub, ROOT, projects, pages, notes, sidebar, reference, find, files, isPage, okName, refDir, free, change, describe, addProject, problems, project, thumbs };

if (require.main === module) {
  const asked = Number(process.argv[process.argv.indexOf('--port') + 1]);
  const given = process.argv.includes('--port') && asked > 0;
  const first = given ? asked : 4005;
  // only this machine, and not another site reaching in through a rebound name
  const known = (req, port) => [`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host);
  const named = (req, port) => `http://${req.headers.host.split(':')[0]}:${port}`;
  // the port asked for, or the next free one when nobody asked
  const listen = (server, port, fixed) => new Promise((done, fail) => {
    const taken = (error) => (error.code === 'EADDRINUSE' && !fixed && port < first + 20 ? server.listen(++port, '127.0.0.1') : fail(error));
    server.on('error', taken);
    server.once('listening', () => done(port));
    server.listen(port, '127.0.0.1');
  });
  let appPort, pagePort;
  const app = http.createServer((req, res) => {
    if (!known(req, appPort)) return send(res, 403, 'text/plain', 'forbidden');
    res.setHeader('Content-Security-Policy', "frame-ancestors 'self'"); // no page can put the app inside itself
    return req.method === 'GET' ? serveHub(req, res, named(req, pagePort)) : writeHub(req, res);
  });
  const shown = http.createServer((req, res) => {
    if (!known(req, pagePort) || req.method !== 'GET') return send(res, 403, 'text/plain', 'forbidden');
    return servePages(req, res, named(req, appPort));
  });
  (async () => {
    appPort = await listen(app, first, given);
    pagePort = await listen(shown, appPort + 1, false);
    console.log(`CS Labs on http://127.0.0.1:${appPort}`);
  })().catch((error) => { console.error(`CS Labs could not start: ${error.message}`); process.exit(1); });
}
