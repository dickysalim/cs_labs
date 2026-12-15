// The chat window: what is typed here reaches the agent waiting in the lab (see app/chat.cjs), and a Claude
// session is shown as the Claude apps show it (app/mirror.cjs).
import { markdown } from './markdown.js';
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const keep = {
  get: (key) => { try { return window.localStorage.getItem(key); } catch { return null; } },
  set: (key, value) => { try { window.localStorage.setItem(key, value); } catch { /* not kept */ } },
};

// point(on, ids) tells the page in view whether to let the person point, and which picks to keep outlined
export function chatPanel(source, point) {
  const toggles = [...document.querySelectorAll('.chat-toggle')];
  const state = el('p', { className: 'state', role: 'status' });
  const log = el('ol', { ariaLive: 'polite' });
  const halt = el('button', { type: 'button', className: 'btn stop', textContent: 'Stop listening', hidden: true });
  const about = el('p', { className: 'about', hidden: true });
  const who = el('div', { className: 'who', role: 'group', ariaLabel: 'Send to', hidden: true });
  const problem = el('p', { className: 'problem', role: 'alert', hidden: true });
  const input = el('textarea', { rows: 3, maxLength: 8000, ariaLabel: 'Message to your agent', placeholder: 'Tell your agent what to change' });
  const tools = [...document.querySelectorAll('[data-pick]')]; // Select and Free form, in the bar under the page
  const chips = el('div', { className: 'picks', hidden: true });
  const form = el('form', {}, about, chips, input, problem, el('div', { className: 'foot' }, el('button', { type: 'submit', className: 'btn', textContent: 'Send' })));
  const shut = el('button', { type: 'button', className: 'btn', textContent: 'Close' });
  const head = el('header', {}, el('b', { textContent: 'Chat' }), halt, shut);
  const panel = el('aside', { id: 'chat', hidden: true, ariaLabel: 'Chat with your agent' }, head, state, who, log, form);
  const dock = document.getElementById('dock');
  dock.append(panel);

  // the dock: fixed to the right of the window; the page steps aside while it is open
  const sync = () => {
    dock.hidden = panel.hidden;
    document.body.classList.toggle('docked', !panel.hidden);
    dispatchEvent(new Event('resize')); // the page in view fits its new room
  };

  let project = null, page = null, data = null, drawn = '', timer = 0;
  const drafts = new Map();
  let picks = [], pointing = ''; // what the next message points at, and the tool in hand
  const tell = () => point(pointing, picks.map((p) => p.id));
  function showPicks() {
    for (const t of tools) t.ariaPressed = String(t.dataset.pick === pointing);
    chips.hidden = !picks.length;
    chips.replaceChildren(...picks.map((p, i) => {
      const drop = el('button', { type: 'button', textContent: '×', ariaLabel: `Remove ${p.label}` });
      drop.onclick = () => { picks = picks.filter((x) => x !== p); showPicks(); tell(); };
      return el('span', {}, el('b', { textContent: String(i + 1) }), el('i', { textContent: p.label, title: p.elements.map((n) => n.selector).join('\n') }), drop);
    }));
  }
  const setPointing = (on) => { pointing = on; showPicks(); tell(); };
  const seenKey = () => `hub-chat-seen:${project.id}`;
  const waiting = () => !!data && (data.working || data.items.at(-1)?.from === 'user');
  let picked = ''; // the agent shown and written to; '*' is all of them
  const recipient = () => (picked === '*' && (data?.agents.length || 0) > 1 ? '*' : data?.who || '');

  // the agents of every project, grouped by project. Only the open project's can be chosen. The others are read
  // from one call, only while the dock is open and the window is in front, and slowly: each read costs energy.
  let others = [], othersTimer = 0;
  const NOTE = { listening: 'Listening', working: 'Working', away: 'Busy' };
  function choose() {
    const agents = data?.agents || [];
    const to = recipient();
    halt.hidden = !agents.length;
    halt.textContent = to === '*' ? 'Stop all' : 'Stop listening';
    const rest = others.filter((g) => g.id !== project?.id && g.agents.length);
    who.hidden = !agents.length && !rest.length;
    const signature = `${to}|${data?.working}|${agents.map((a) => a.name + a.listening).join()}|${rest.map((g) => g.id + g.agents.map((a) => a.name + a.listening).join()).join()}`;
    if (who.dataset.drawn === signature) return;
    who.dataset.drawn = signature;
    const row = (a, mine) => {
      const mode = a.listening === false ? 'away' : mine && data?.working && (a.name === to || to === '*') ? 'working' : 'listening';
      const b = el(mine ? 'button' : 'div', { className: `session ${mode}` }, el('i', { className: 'ring' }), el('b', { textContent: a.name === '*' ? 'All agents' : a.name }), el('small', { textContent: a.name === '*' ? '' : NOTE[mode] }));
      if (mine) {
        b.type = 'button';
        b.ariaPressed = String(a.name === to);
        b.onclick = () => { picked = a.name; drawn = ''; read(); input.focus(); };
      }
      return b;
    };
    const mineRows = agents.length > 1 ? [...agents, { name: '*' }] : agents;
    who.replaceChildren(
      ...(mineRows.length ? [el('h5', { textContent: project?.name || '' }), ...mineRows.map((a) => row(a, true))] : []),
      ...rest.flatMap((g) => [el('h5', { textContent: g.name }), ...g.agents.map((a) => row(a, false))]),
    );
  }
  async function readOthers() {
    clearTimeout(othersTimer);
    if (panel.hidden || !source.agents) return;
    if (!document.hidden) {
      try { others = await source.agents(); choose(); } catch { /* the list of other projects is only a hint */ }
    }
    if (!panel.hidden) othersTimer = setTimeout(readOthers, 15000);
  }

  // what the agent did between two things it said, folded into one line
  const blocks = (items) => items.reduce((all, item) => {
    const last = all.at(-1);
    if (item.from === 'tool' && last?.from === 'tool') last.steps.push(item);
    else all.push(item.from === 'tool' ? { key: item.key, from: 'tool', steps: [item] } : item);
    return all;
  }, []);

  const nodes = new Map(); // what is on screen, so only what is new moves
  function build(block) {
    if (block.from === 'tool') {
      const n = block.steps.length;
      return el('li', { className: 'did' }, el('details', {}, el('summary', { textContent: n > 1 ? `${n} steps · ${block.steps.at(-1).text}` : block.steps[0].text }), ...block.steps.map((s) => el('p', { textContent: s.text }))));
    }
    const mine = block.from === 'user';
    const names = [mine && block.to?.length > 1 && `To ${block.to.join(', ')}`, !mine && block.name, block.page && block.page.split('/').pop().replace(/\.html$/, '')].filter(Boolean);
    const item = el('li', { className: mine ? 'mine' : block.from === 'note' ? 'recap' : 'said' });
    if (names.length) item.append(el('small', { textContent: names.join(' · ') }));
    if (block.picks?.length) item.append(el('small', { className: 'pointed', textContent: block.picks.map((label, i) => `${i + 1} ${label}`).join(' · ') }));
    item.append(el('div', { className: 'text' }, ...(mine ? [el('p', { textContent: block.text })] : markdown(block.text))));
    return item;
  }

  function draw() {
    const items = data?.items || [];
    const said = items.filter((m) => m.from === 'agent').at(-1)?.at || 0;
    if (!panel.hidden) keep.set(seenKey(), String(said));
    const unread = said > (Number(keep.get(seenKey())) || 0);
    for (const t of toggles) { t.classList.toggle('unread', unread); t.ariaExpanded = String(!panel.hidden); }
    const on = (data?.agents || []).filter((a) => a.listening).map((a) => a.name);
    state.textContent = !data ? 'Loading…' : on.length ? `Listening: ${on.join(', ')}.`
      : data.agents.length ? 'Busy. It reads your message when it next listens.'
        : 'No agent is listening. Ask yours to “listen to the CS Labs chat”.';
    state.classList.toggle('on', on.length > 0);
    choose();
    const list = blocks(items);
    const signature = `${project.id}|${recipient()}|${data?.working}|${list.length}|${list.at(-1)?.key}|${list.at(-1)?.steps?.length || 0}`;
    if (drawn === signature) return;
    const first = !drawn || drawn.split('|')[1] !== recipient();
    drawn = signature;
    const atEnd = first || log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    if (first) nodes.clear();
    const shown = list.map((block) => {
      const version = block.steps?.length || 0;
      let had = nodes.get(block.key);
      if (had?.version !== version) {
        const node = build(block);
        if (had) node.querySelector('details').open = had.node.querySelector('details').open;
        else if (!first) node.classList.add('new');
        had = { node, version };
        nodes.set(block.key, had);
      }
      return had.node;
    });
    if (data?.working) shown.push(el('li', { className: 'working', ariaLabel: 'Working' }, el('i', {}), el('i', {}), el('i', {})));
    log.replaceChildren(...shown);
    if (atEnd) log.scrollTop = log.scrollHeight;
  }

  // reads the chat, and keeps reading while it is open or an answer is due
  async function read() {
    clearTimeout(timer);
    const asked = project;
    if (!asked) return;
    try {
      const wanting = picked;
      const answer = await source.chat(asked, wanting);
      if (asked !== project || wanting !== picked) return;
      data = answer;
      draw();
    } catch (error) {
      if (asked !== project) return;
      state.textContent = `The chat could not be read: ${error.message}.`;
    }
    clearTimeout(timer);
    // slower while the window is in the background: each read costs energy
    if (!panel.hidden || waiting()) timer = setTimeout(read, !document.hasFocus() ? 15000 : source.app ? 3000 : 1200);
  }

  addEventListener('focus', () => { if (!panel.hidden || waiting()) read(); });

  function open(shown) {
    panel.hidden = !shown;
    sync();
    keep.set('hub-chat-open', shown ? '1' : '');
    if (!shown) setPointing('');
    if (shown) { drawn = ''; input.focus(); }
    read();
    readOthers();
  }
  for (const t of toggles) t.onclick = () => open(panel.hidden);
  shut.onclick = () => open(false);
  // a tool brings up the chat its picks go into
  for (const t of tools) {
    t.onclick = () => {
      const tool = pointing === t.dataset.pick ? '' : t.dataset.pick;
      if (tool && panel.hidden) open(true);
      setPointing(tool);
    };
  }
  halt.onclick = () => {
    const asked = project, to = recipient();
    if (!asked || !to) return;
    picked = '';
    source.change(asked, 'chat', { stop: to }).then(read).catch((error) => {
      problem.textContent = `Not stopped: ${error.message}.`;
      problem.hidden = false;
    });
  };
  panel.onkeydown = (e) => { if (e.key !== 'Escape') return; if (pointing) setPointing(''); else open(false); };
  input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
  form.onsubmit = (e) => {
    e.preventDefault();
    const asked = project, text = input.value.trim();
    if (!asked || (!text && !picks.length)) return;
    const sent = picks;
    picks = [];
    setPointing('');
    input.value = '';
    problem.hidden = true;
    source.change(asked, 'chat', { text, to: recipient(), ...(page && { page: page.path }), ...(sent.length && { picks: sent }) }).then(read).catch((error) => {
      if (!input.value) input.value = text;
      if (!picks.length) { picks = sent; showPicks(); tell(); }
      problem.textContent = `Not sent: ${error.message}.`;
      problem.hidden = false;
    });
  };
  if (keep.get('hub-chat-open')) panel.hidden = false;
  sync();

  return {
    typing: () => !panel.hidden && (!!input.value.trim() || picks.length > 0),
    picked(pick) {
      if (!pointing || picks.length >= 8) return;
      picks = [...picks, pick];
      showPicks();
      tell();
    },
    stopPointing: () => { if (pointing) setPointing(''); },
    // a new frame knows nothing yet
    ready: tell,
    // which project and page the next message is about
    at(nextProject, nextPage = null) {
      if (nextPage?.path !== page?.path || nextProject !== project) { picks = []; pointing = ''; }
      page = nextPage;
      showPicks();
      about.hidden = !page;
      about.textContent = page ? `About ${page.round ? `${page.round} · ` : ''}${page.name}` : '';
      for (const t of toggles) t.hidden = !nextProject;
      if (nextProject === project) return;
      if (project) drafts.set(project.id, input.value);
      project = nextProject;
      data = null;
      picked = '';
      who.hidden = true;
      drawn = '';
      log.replaceChildren();
      input.value = (project && drafts.get(project.id)) || '';
      const wanted = !!keep.get('hub-chat-open');
      panel.hidden = !project || !wanted;
      sync();
      read();
      readOthers();
    },
  };
}
