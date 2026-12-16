// How the installed desktop app reads and changes the labs, with no server: it runs this with one request as
// JSON on stdin. The answer is written to a file only this user can read, and the file's path is printed, so a
// large answer is never cut. Nothing from a request reaches a shell.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const hub = require('./server.cjs');
const talk = require('./chat.cjs');

// answers hold page text, so they go to the system's temporary folder, closed to other users
const ANSWERS = path.join(os.tmpdir(), `cs-labs-${process.getuid ? process.getuid() : 'user'}`);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml', woff2: 'font/woff2', wav: 'audio/wav', mp3: 'audio/mpeg', glb: 'model/gltf-binary', json: 'application/json' };
const posix = path.posix;
const extOf = (name) => path.extname(name).slice(1).toLowerCase();
const project = (id) => {
  const p = hub.project(id);
  if (!p) throw new Error('no such project');
  return p;
};
const idOf = (file) => file.replace(/\.html$/, '');

// a small JPEG of a picture, as a data URL, made once per change of the picture
function small(p, png, width = 640) {
  const { mtimeMs } = fs.statSync(png);
  const made = path.join(p.root, '.cs-labs', 'cache', `${crypto.createHash('sha1').update(`${png} ${mtimeMs} ${width}`).digest('hex')}.jpg`);
  if (!fs.existsSync(made)) {
    fs.mkdirSync(path.dirname(made), { recursive: true });
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '70', '--resampleWidth', String(width), png, '--out', made], { stdio: 'ignore' });
  }
  return `data:image/jpeg;base64,${fs.readFileSync(made).toString('base64')}`;
}
const thumbFile = (p, page) => path.join(hub.thumbs(p), `${idOf(page.file)}.png`);
const hidden = (p, page) => (p.private || []).includes(page.file);

// a picture a page loads from the web, as a data URL: the desktop app lets a page load nothing from outside.
// Fetched once, https pictures only, and kept in the lab's cache. Null leaves the address as it was.
function remote(p, url, until) {
  const made = path.join(p.root, '.cs-labs', 'cache', `${crypto.createHash('sha1').update(url).digest('hex')}.url`);
  if (fs.existsSync(made)) return fs.readFileSync(made, 'utf8');
  const left = Math.ceil((until - Date.now()) / 1000);
  if (left <= 0) return null;
  const part = `${made}.part`;
  try {
    fs.mkdirSync(path.dirname(made), { recursive: true });
    const type = execFileSync('curl', ['-sSfL', '--proto', '=https', '--proto-redir', '=https', '--max-time', String(Math.min(left, 15)), '--max-filesize', '5000000', '-w', '%{content_type}', '-o', part, '--', url], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().split(';')[0].trim();
    if (!/^image\/(jpeg|png|webp|gif|avif|svg\+xml)$/.test(type)) return null;
    const data = `data:${type};base64,${fs.readFileSync(part).toString('base64')}`;
    fs.writeFileSync(made, data);
    return data;
  } catch { return null; } finally { fs.rmSync(part, { force: true }); }
}

// ---------- a page as one document: its local scripts, styles and pictures are written into it ----------
function bundle(p, rel, hash) {
  const source = (name) => (hash ? hub.at(p, hash, name) : fs.readFileSync(path.join(p.root, name)));
  let html = source(rel)?.toString();
  if (html === undefined) throw new Error('no such version');
  const dir = posix.dirname(rel);
  // an old round loads its scripts and pictures as they were in that commit, not as they are now
  const then = new Map();
  const read = (file) => then.get(file) ?? fs.readFileSync(file);
  // the same rule as the server: the path from the page's folder
  const locate = (ref) => {
    const clean = ref.split(/[?#]/)[0];
    if (/^(https?:|data:|\/\/)/.test(clean) || !clean) return null;
    const lab = clean.match(/^\/_lab\/(lab\.(?:js|css))$/);
    if (lab) return path.join(hub.ROOT, 'frame', lab[1]);
    const near = posix.join(dir, clean);
    if (near.startsWith('..')) return null;
    const file = path.join(p.root, near);
    const old = hash && hub.at(p, hash, near);
    if (old) then.set(file, old);
    // what git does not keep (libraries, ignored files) is the one there now
    return old || hub.find(p, near) ? file : null;
  };
  let version = '';
  for (const folder of ['.', ...p.folders]) {
    const three = path.join(p.root, folder, 'node_modules/three/package.json');
    if (fs.existsSync(three)) version = JSON.parse(fs.readFileSync(three, 'utf8')).version;
  }
  const safeScript = (code) => code.replace(/<\/script/gi, '<\\/script');
  const dataUrl = (file) => `data:${MIME[extOf(file)]};base64,${read(file).toString('base64')}`;
  const assets = (text) => text.replace(/(["'`(])((?:\.{0,2}\/)?(?:[\w@.-]+\/)*[\w-]+(?:\.[\w-]+)*\.(?:png|jpe?g|svg|woff2|wav|mp3|glb))(?=["'`)])/g, (m, quote, ref) => {
    const file = locate(ref);
    return file ? quote + dataUrl(file) : m;
  });
  html = assets(html.replace(/(?:\.{1,2}\/)*(?:shared\/)?node_modules\/three\//g, `https://cdn.jsdelivr.net/npm/three@${version}/`));
  html = html.replace(/<script\b([^>]*?)\ssrc="([^"]+)"([^>]*)><\/script>/g, (m, before, ref, after) => {
    const file = locate(ref);
    return file ? `<script${before}${after}>${safeScript(assets(read(file).toString()))}</script>` : m;
  });
  html = html.replace(/<link\b[^>]*\shref="([^"]+\.css[^"]*)"[^>]*>/g, (m, ref) => {
    const file = locate(ref);
    return file ? `<style>${assets(read(file).toString())}</style>` : m;
  });
  const until = Date.now() + 30000; // for all the pictures of one page
  html = html.replace(/(<img\b[^>]*?\ssrc=["']|url\(["']?)(https:\/\/[^"'\s)<>]+)/g, (m, before, url) => before + (remote(p, url.replace(/&amp;/g, '&'), until) ?? url));
  // The page runs in a sandbox with no storage of its own, and its links to other lab pages ask the app to open them.
  const shim = `<script>for (const k of ['localStorage', 'sessionStorage']) { try { window[k].length; } catch { const m = new Map(); Object.defineProperty(window, k, { value: { getItem: (n) => (m.has(n) ? m.get(n) : null), setItem: (n, v) => m.set(n, String(v)), removeItem: (n) => m.delete(n), clear: () => m.clear() } }); } }
addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (!a) return; const h = a.getAttribute('href'); if (h.startsWith('#') || /^[a-z]+:/i.test(h) || !/\\.html([?#]|$)/.test(h)) return; e.preventDefault(); parent.postMessage({ csLabsOpen: h.split(/[?#]/)[0].split('/').pop() }, '*'); });</script>`;
  const added = shim + `<script>${safeScript(fs.readFileSync(path.join(hub.ROOT, 'frame', 'canvas.js'), 'utf8'))}</script>`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + added) : added + html;
}

const ops = {
  projects: () => ({
    title: 'CS Labs',
    projects: hub.projects().map((p) => hub.describe(p, (page) => (!hidden(p, page) && fs.existsSync(thumbFile(p, page)) ? { ...page, thumb: small(p, thumbFile(p, page)) } : page))),
  }),
  add: ({ path: folder }) => hub.addProject(folder),
  history: ({ project: id, file }) => (hub.isPage(posix.basename(String(file))) ? hub.history(project(id), file) : { branch: '', tip: '', commits: [] }),
  page: ({ project: id, path: rel, hash }) => {
    const p = project(id);
    if (!hub.pages(p).some((page) => page.path === rel) || (hash && !/^[0-9a-f]{7,40}$/.test(hash))) throw new Error('no such page');
    return { html: bundle(p, rel, hash) };
  },
  change: ({ project: id, what, value }) => hub.change(project(id), what, value),
  chat: ({ project: id, who }) => talk.chat(project(id).root, who),
  agents: () => hub.projects().filter((p) => !p.error).map((p) => ({ id: p.id, name: p.name, agents: talk.agents(p.root) })),
  // the app has written the bytes to reference/.upload-…; give the file its name
  adopt: ({ project: id, part, name }) => {
    const dir = hub.refDir(project(id));
    if (!/^\.upload-[\w-]+$/.test(part) || !hub.okName(name)) throw new Error('that name cannot be used');
    const saved = hub.free(dir, name);
    fs.renameSync(path.join(dir, part), path.join(dir, saved));
    return { name: saved };
  },
  // pictures of reference files, from macOS Quick Look
  refThumbs: ({ project: id }) => {
    const p = project(id);
    const out = {};
    for (const { name, edited } of hub.reference(p).files) {
      if (/\.(md|txt|csv|json|js|ts|css|html|mp3|wav|m4a|aac|ogg|flac)$/i.test(name)) continue;
      const dir = path.join(hub.thumbs(p), '_ref', 'reference', String(Math.round(edited)));
      const made = path.join(dir, `${name}.png`);
      try {
        if (!fs.existsSync(made)) {
          fs.mkdirSync(dir, { recursive: true });
          execFileSync('qlmanage', ['-t', '-s', '480', '-o', dir, path.join(hub.refDir(p), name)], { stdio: 'ignore', timeout: 15000 });
        }
        if (fs.existsSync(made)) out[name] = small(p, made, 420);
      } catch { /* no picture: the tile shows the kind of file */ }
    }
    return out;
  },
  // pictures of pages that have none, or have changed since
  shots: ({ project: id, limit = 6 }) => {
    const p = project(id);
    const out = {};
    if (!fs.existsSync(CHROME)) return out;
    const stale = hub.pages(p).filter((page) => !hidden(p, page) && !(fs.existsSync(thumbFile(p, page)) && fs.statSync(thumbFile(p, page)).mtimeMs >= page.edited)).slice(0, limit);
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-labs-'));
    for (const page of stale) {
      const png = thumbFile(p, page);
      try {
        const file = path.join(work, page.file);
        fs.writeFileSync(file, bundle(p, page.path));
        fs.mkdirSync(path.dirname(png), { recursive: true });
        execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${path.join(work, 'profile')}`, '--window-size=1280,800', '--virtual-time-budget=5000', `--screenshot=${png}`, `file://${file}`], { stdio: 'ignore', timeout: 40000 });
      } catch { /* Chrome can write the picture and still not exit in time */ }
      if (fs.existsSync(png)) out[idOf(page.file)] = small(p, png);
    }
    fs.rmSync(work, { recursive: true, force: true });
    return out;
  },
};

if (require.main === module) {
  let input = '';
  process.stdin.on('data', (d) => { input += d; });
  process.stdin.on('end', () => {
    let answer;
    try {
      const request = JSON.parse(input);
      if (!Object.hasOwn(ops, request.op)) throw new Error('unknown request');
      answer = ops[request.op](request);
    } catch (error) {
      answer = { error: error.message };
    }
    fs.mkdirSync(ANSWERS, { recursive: true, mode: 0o700 });
    fs.chmodSync(ANSWERS, 0o700);
    // answers nobody collected
    for (const f of fs.readdirSync(ANSWERS)) if (f.startsWith('answer-') && Date.now() - fs.statSync(path.join(ANSWERS, f)).mtimeMs > 600000) fs.rmSync(path.join(ANSWERS, f), { force: true });
    const file = path.join(ANSWERS, `answer-${crypto.randomUUID()}.json`);
    fs.writeFileSync(file, JSON.stringify(answer), { mode: 0o600 });
    process.stdout.write(file);
  });
} else module.exports = { bundle };
