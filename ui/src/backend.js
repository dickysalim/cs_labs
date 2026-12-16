// Where the app gets the projects from. Two ways, one shape:
//   server  the local server (server.cjs)
//   app     the installed desktop app: reads and writes the folders itself, through bridge.cjs
// A page shown by the app runs in a sandbox, so it cannot use the app's access to the disk.
export const STATIC = import.meta.env.MODE === 'static';
const json = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(`${url} answered ${r.status}`); return r.json(); });
const IMAGE = /\.(png|jpe?g|gif|webp|avif|svg)$/i;
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', flac: 'audio/flac' };

function server() {
  let pagesAt = ''; // pages come from their own address, so one cannot reach the app (see server.cjs)
  const id = (p) => encodeURIComponent(p.id);
  const url = (kind, p, file) => `/${kind}/${id(p)}/${encodeURIComponent(file.name)}?v=${Math.round(file.edited || 0)}`;
  const send = (address, method, body) => fetch(address, { method, body, headers: { 'X-CS-Labs': '1' } }).then(async (r) => {
    const answer = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(answer.error || `the hub answered ${r.status}`);
    return answer;
  });
  return {
    load: () => json('/api/projects').then((data) => {
      pagesAt = data.pagesAt;
      for (const p of data.projects) for (const page of p.pages) page.thumb = `/thumbs/${p.id}/${page.file.replace(/\.html$/, '')}.png?v=${Math.round(page.edited)}`;
      return data;
    }),
    history: (page) => json(`/api/history?project=${page.project.id}&file=${encodeURIComponent(page.path)}`),
    frame: (frame, page, hash) => {
      // its own origin is kept (modules, fetch, storage), and it may not take over the app's window
      frame.sandbox = 'allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads';
      frame.src = `${pagesAt}/p/${page.project.id}/${hash ? `@${hash}/` : ''}${page.path}?bare`;
    },
    chat: (p, who) => json(`/api/chat?project=${id(p)}&who=${encodeURIComponent(who)}`),
    agents: () => json('/api/agents'),
    // live update: the server says which files a new commit changed
    watch: (projects, changed) => { new EventSource('/api/events').onmessage = (e) => changed(JSON.parse(e.data).paths); },
    change: (p, what, value) => send(`/api/${what}/${id(p)}`, 'POST', JSON.stringify(value)),
    addProject: (path) => send('/api/add-project', 'POST', JSON.stringify({ path })),
    upload: (p, file, name) => send(`/api/file/${id(p)}/${encodeURIComponent(name)}`, 'PUT', file).then((a) => a.name),
    url: async (p, file) => url('ref', p, file),
    thumb: async (p, file) => (IMAGE.test(file.name) ? url('ref', p, file) : url('ref-thumb', p, file)),
    text: (p, file, max) => fetch(url('ref', p, file), max ? { headers: { Range: `bytes=0-${max - 1}` } } : {}).then((r) => r.text()),
  };
}

function app(desktop) {
  // a fixed command; the request goes in on stdin, so no file or folder name is ever part of a command
  const command = `N="$(command -v node || ls -d "$HOME"/.nvm/versions/node/*/bin/node | sort -V | tail -1)" && "$N" "$HOME/.cs-labs/app/bridge.cjs"`;
  const call = async (request, timeout = 60000) => {
    const { stdout, stderr, code } = await desktop.childProcess.exec(command, { input: JSON.stringify(request), timeout });
    if (code !== 0) throw new Error(stderr.trim().split('\n').pop() || 'the labs could not be read');
    const file = stdout.trim();
    const answer = JSON.parse(await desktop.fs.readFile(file, 'utf8'));
    desktop.fs.rm(file, { force: true }).catch(() => {});
    if (answer?.error) throw new Error(answer.error);
    return answer;
  };
  const shelf = (p) => `${p.root}/${p.shelf || 'reference'}`;
  const path = (p, file) => `${shelf(p)}/${file.name}`;
  const urls = new Map();
  const thumbs = new Map(); // project id -> the pictures of its reference files
  const url = async (p, file) => {
    const key = `${path(p, file)} ${file.edited}`;
    if (!urls.has(key)) urls.set(key, URL.createObjectURL(new Blob([await desktop.fs.readFile(path(p, file))], { type: MIME[file.name.split('.').pop().toLowerCase()] || 'application/octet-stream' })));
    return urls.get(key);
  };
  return {
    app: true,
    load: () => call({ op: 'projects' }),
    history: (page) => call({ op: 'history', project: page.project.id, file: page.path }),
    frame: (frame, page, hash) => {
      frame.sandbox = 'allow-scripts allow-forms allow-modals';
      call({ op: 'page', project: page.project.id, path: page.path, hash }).then(({ html }) => { frame.srcdoc = html; })
        .catch((error) => { frame.srcdoc = `<p style="font:15px system-ui;padding:24px">This page could not be opened: ${error.message.replace(/[<>&]/g, '')}</p>`; });
    },
    chat: (p, who) => call({ op: 'chat', project: p.id, who }),
    agents: () => call({ op: 'agents' }),
    change: (p, what, value) => call({ op: 'change', project: p.id, what, value }),
    addProject: (folder) => call({ op: 'add', path: folder }),
    upload: async (p, file, name) => {
      const part = `.upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      await desktop.fs.mkdir(shelf(p), { recursive: true });
      await desktop.fs.writeFile(`${shelf(p)}/${part}`, new Uint8Array(await file.arrayBuffer()));
      return (await call({ op: 'adopt', project: p.id, part, name })).name;
    },
    url,
    thumb: async (p, file) => {
      let made = thumbs.get(p.id);
      if (!made || !made.asked.has(file.name)) {
        made = { asked: new Set(p.reference.files.map((f) => f.name)), answer: call({ op: 'refThumbs', project: p.id }, 120000) };
        thumbs.set(p.id, made);
      }
      return (await made.answer)[file.name] || '';
    },
    text: async (p, file, max) => (await desktop.fs.readFile(path(p, file), 'utf8')).slice(0, max || 200000),
    open: (p, file) => desktop.shell.openPath(path(p, file)),
    reveal: (p, file) => desktop.shell.showItemInFolder(path(p, file)),
    shots: (p) => call({ op: 'shots', project: p.id }, 300000),
    // live update: on each new commit, say which pages, folders and notes it changed
    watch: (projects, changed) => {
      // Refresh on a commit, not on every save. Each round looks only at each lab's git log, one file per lab.
      // When the log moves, the lab's files are looked at once to tell which ones the commit changed.
      const look = (files) => Promise.all(files.map((f) => desktop.fs.stat(f).then((s) => s.mtimeMs, () => 0)));
      const groups = projects.map((p) => {
        const pages = p.pages.map((page) => page.path);
        const folders = new Set(pages.filter((rel) => rel.includes('/')).map((rel) => rel.slice(0, rel.lastIndexOf('/'))));
        // 'pages' is where a first page arrives. Not the piles or the root: the app writes there itself.
        const files = [...new Set([...pages, ...folders, 'pages', 'parked.md', 'principles.md', 'design_system.html'])].map((rel) => `${p.root}/${rel}`);
        return { log: `${p.root}/.git/logs/HEAD`, files, marks: null, seen: null, pending: null };
      });
      const ready = Promise.all(groups.map(async (g) => { g.marks = await look(g.files); }));
      const tick = async () => {
        await ready;
        if (!document.hidden) {
          const moved = [];
          for (const g of groups) {
            const [now] = await look([g.log]);
            g.seen ??= now;
            // act once the log has held still for one look, so a commit is never read half done
            if (now !== g.seen && now === g.pending) {
              g.seen = now;
              const marks = await look(g.files);
              moved.push(g.log, ...g.files.filter((f, i) => marks[i] !== g.marks[i]));
              g.marks = marks;
            }
            g.pending = now;
          }
          if (moved.length) changed(moved);
        }
        setTimeout(tick, document.hasFocus() ? 2000 : 15000);
      };
      tick();
    },
  };
}

// Picks the way. In the installed app the person has to allow access to files once for each new version.
export async function backend() {
  if (!STATIC) return { use: server() };
  const wait = new Promise((done) => setTimeout(() => done(null), 8000));
  const desktop = await Promise.race([window.claude?.use('desktop') ?? wait, wait]).catch(() => null);
  if (!desktop?.fs) return { desktop };
  const state = await desktop.permissions.state('full-access').catch(() => 'unavailable');
  return state === 'granted' ? { use: app(desktop), desktop } : { desktop, state };
}
