// The chat window: what is typed here reaches the agent waiting in the lab (see app/chat.cjs), and a Claude
// session is shown as the Claude apps show it (app/mirror.cjs).
import { markdown } from './markdown.js';
import { quickBox } from './quick.js';
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const keep = {
  get: (key) => { try { return window.localStorage.getItem(key); } catch { return null; } },
  set: (key, value) => { try { window.localStorage.setItem(key, value); } catch { /* not kept */ } },
};

// point(on, ids) tells the page in view whether to let the person point, and which picks to keep outlined
export function chatPanel(source, point) {
  const toggles = [...document.querySelectorAll('.chat-toggle')];
  // the panel is drawn as the design's chat dock: a list of sessions, and one session's chat
  const state = el('p', { className: 'away', role: 'status', hidden: true });
  const onpage = el('div', { className: 'onpage', hidden: true });
  const log = el('div', { className: 'log', ariaLive: 'polite' });
  const halt = el('button', { type: 'button', className: 'stop', textContent: 'Stop listening', hidden: true });
  const about = el('p', { className: 'about', hidden: true });
  const who = el('div', { className: 'slist', role: 'group', ariaLabel: 'Chat sessions' });
  const problem = el('p', { className: 'problem', role: 'alert', hidden: true });
  const input = el('textarea', { rows: 3, maxLength: 8000, ariaLabel: 'Message to your agent', placeholder: 'Tell your agent what to change' });
  const tools = [...document.querySelectorAll('[data-pick]')]; // Select and Free form, in the bar under the page
  const chips = el('div', { className: 'picks', hidden: true });
  const form = el('form', { className: 'compose' }, about, chips, input, problem, el('div', {}, el('span', { className: 'muted', textContent: 'Enter sends, Shift Enter for a new line' }), el('button', { type: 'submit', className: 'send', textContent: 'Send' })));
  const shutter = () => el('button', { type: 'button', className: 'x', textContent: '✕', title: 'Close chat', ariaLabel: 'Close chat', onclick: () => open(false) });
  const back = el('button', { type: 'button', className: 'back', textContent: '‹', title: 'All chat sessions', ariaLabel: 'All chat sessions' });
  const title = el('b', {});
  const badge = el('span', {});
  const listHead = el('div', { className: 'dhead' }, el('h4', { textContent: 'Chat sessions' }), shutter());
  const listView = el('div', { className: 'view-list' }, listHead, who);
  const threadView = el('div', { className: 'view-thread' }, el('div', { className: 'dhead' }, back, el('div', { className: 'ttl' }, title, badge), halt, shutter()), el('div', {}, onpage, state), log, form);
  const panel = el('aside', { id: 'chat', hidden: true, ariaLabel: 'Chat with your agent' }, listView, threadView);
  const dock = document.getElementById('dock');
  dock.append(panel);

  let inside = false; // whether one session's chat is shown, not the list
  function turn(to, focus = true) {
    inside = to;
    listView.hidden = to;
    threadView.hidden = !to;
    if (to) { drawn = ''; if (data) draw(); if (focus) input.focus(); }
  }
  back.onclick = () => { turn(false); if (data) draw(); };

  // the dock: fixed to the right of the window; the page steps aside while it is open
  const sync = () => {
    dock.hidden = panel.hidden;
    document.body.classList.toggle('docked', !panel.hidden);
    dispatchEvent(new Event('resize')); // the page in view fits its new room
  };

  let project = null, page = null, data = null, drawn = '', timer = 0;
  // Q: the floating chat beside the cursor (quick.js). It shows what was said since the app was loaded, so a
  // refresh clears it
  const since = Date.now();
  let qbox = null, pending = null; // pending: just sent from the box, not yet read back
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
    quickDraw();
    document.dispatchEvent(new Event('pointing'));
  }
  const setPointing = (on) => { pointing = on; showPicks(); tell(); };
  const seenKey = () => `hub-chat-seen:${project.id}`;
  const waiting = () => !!data && (data.working || data.items.at(-1)?.from === 'user');
  let picked = ''; // the agent shown and written to; '*' is all of them
  const recipient = () => (picked === '*' && (data?.agents.length || 0) > 1 ? '*' : data?.who || '');

  // the agents of every project, grouped by project. Only the open project's can be chosen. The others are read
  // from one call, only while the dock is open and the window is in front, and slowly: each read costs energy.
  let others = [], othersTimer = 0;
  const WORD = { working: 'Working', idle: 'Idle', inactive: 'Busy' };
  const initials = (name) => name.split(' - ').pop().split(/[\s_-]+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase();
  const modeOf = (a, mine) => (a.listening === false ? 'inactive' : mine && data?.working && (a.name === recipient() || recipient() === '*') ? 'working' : 'idle');
  function choose() {
    const agents = data?.agents || [];
    const to = recipient();
    halt.hidden = !agents.length;
    halt.textContent = to === '*' ? 'Stop all' : 'Stop';
    halt.title = to === '*' ? 'Stop all agents listening' : 'Stop listening';
    const rest = others.filter((g) => g.id !== project?.id && g.agents.length);
    const signature = `${project?.id}|${to}|${data?.working}|${agents.map((a) => a.name + a.listening).join()}|${rest.map((g) => g.id + g.agents.map((a) => a.name + a.listening).join()).join()}`;
    if (who.dataset.drawn === signature) return;
    who.dataset.drawn = signature;
    const row = (a, mine) => {
      const all = a.name === '*';
      const mode = modeOf(a, mine);
      const name = all ? 'All agents' : a.name || 'No agent yet';
      const note = all ? 'Send to every agent here' : !a.name ? 'Ask yours to listen to the CS Labs chat' : mode === 'inactive' ? 'Your message waits until it listens again' : mine ? (mode === 'working' ? 'Working on your message' : 'Listening') : 'Open that project to chat';
      const b = el('button', { type: 'button', className: 'srow withring', disabled: !mine },
        el('span', { className: `ring ${mode}`, textContent: all ? '∗' : a.name ? initials(a.name) : '?' }), el('b', { textContent: name, title: name }),
        el('small', { textContent: !a.name || all ? '' : WORD[mode] }), el('p', { textContent: note }));
      if (mine) {
        b.ariaCurrent = String(a.name === to && !!a.name);
        b.onclick = () => { picked = a.name; turn(true); read(); };
      }
      return b;
    };
    const mineRows = agents.length > 1 ? [...agents, { name: '*' }] : agents.length ? agents : [{ name: '', listening: false }];
    who.replaceChildren(
      el('h5', { textContent: project?.name || '' }), ...mineRows.map((a) => row(a, true)),
      ...rest.flatMap((g) => [el('h5', { textContent: g.name }), ...g.agents.map((a) => row(a, false))]),
    );
  }
  // the head of one chat: who it is, what it is doing, and the page it was last on
  function head() {
    const agents = data?.agents || [];
    const to = recipient();
    const a = agents.find((x) => x.name === to);
    title.textContent = to === '*' ? 'All agents' : to || 'No agent yet';
    title.title = title.textContent;
    const on = agents.some((x) => x.listening && (to === '*' || x.name === to));
    const mode = data?.working ? 'working' : on ? 'idle' : 'inactive';
    badge.className = `ring ${mode}`;
    badge.title = WORD[mode];
    badge.textContent = to === '*' ? '∗' : to ? initials(to) : '?';
    input.placeholder = to && to !== '*' ? `Message ${to}` : 'Tell your agent what to change';
    badge.hidden = !data;
    state.textContent = !data || on ? '' : a || to === '*' ? 'Busy. It reads your message when it next listens.' : 'No agent is listening. Ask yours to “listen to the CS Labs chat”.';
    state.hidden = !state.textContent;
    const last = (data?.items || []).findLast((m) => m.page);
    const at = last && project?.pages?.find((x) => x.path === last.page);
    onpage.hidden = !at;
    if (at) {
      onpage.replaceChildren(el('span', {}, `${data.working ? 'Working on' : 'Last on'} `, el('b', { textContent: `${at.round ? `${at.round} · ` : ''}${at.name}` })),
        el('button', { type: 'button', textContent: 'Go to page', onclick: () => { location.hash = at.hash; } }));
    }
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
  let mine_last; // the person's latest message on screen
  function build(block) {
    if (block.from === 'tool') {
      const n = block.steps.length;
      return el('details', { className: 'did' }, el('summary', { textContent: n > 1 ? `${n} steps · ${block.steps.at(-1).text}` : block.steps[0].text }), ...block.steps.map((s) => el('p', { textContent: s.text })));
    }
    const mine = block.from === 'user';
    const names = [mine && block.to?.length > 1 && `To ${block.to.join(', ')}`, !mine && recipient() === '*' && block.name, block.page && block.page.split('/').pop().replace(/\.html$/, '')].filter(Boolean);
    const item = el('div', { className: `msg ${mine ? 'me' : 'them'}${block.from === 'note' ? ' recap' : ''}` });
    if (names.length) item.append(el('small', { textContent: names.join(' · ') }));
    if (block.picks?.length) item.append(el('small', { className: 'pointed', textContent: block.picks.map((label, i) => `${i + 1} ${label}`).join(' · ') }));
    item.append(el('div', { className: 'text' }, ...(mine ? [el('p', { textContent: block.text })] : markdown(block.text))));
    return item;
  }
  const dayOf = (at) => {
    const d = new Date(at);
    if (!at || Number.isNaN(d.getTime())) return '';
    return d.toDateString() === new Date().toDateString() ? 'Today' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  function draw() {
    const items = data?.items || [];
    const said = items.filter((m) => m.from === 'agent').at(-1)?.at || 0;
    const reading = !panel.hidden && inside;
    if (reading) keep.set(seenKey(), String(said));
    const unread = said > (Number(keep.get(seenKey())) || 0);
    for (const t of toggles) { t.classList.toggle('unread', unread); t.ariaExpanded = String(!panel.hidden); }
    choose();
    head();
    quickDraw();
    if (!inside) return;
    const list = blocks(items);
    const signature = `${project.id}|${recipient()}|${data?.working}|${list.length}|${list.at(-1)?.key}|${list.at(-1)?.steps?.length || 0}`;
    if (drawn === signature) return;
    const first = !drawn || drawn.split('|')[1] !== recipient();
    drawn = signature;
    // a message of the person's always brings the chat to its end
    const said_last = list.findLast((b) => b.from === 'user')?.key;
    const atEnd = first || said_last !== mine_last || log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    mine_last = said_last;
    if (first) nodes.clear();
    let day = '';
    const shown = list.flatMap((block) => {
      const version = block.steps?.length || 0;
      let had = nodes.get(block.key);
      if (had?.version !== version) {
        const node = build(block);
        if (had) node.open = had.node.open;
        else if (!first) node.classList.add('new');
        had = { node, version };
        nodes.set(block.key, had);
      }
      const on = dayOf(block.at || block.steps?.[0]?.at);
      if (!on || on === day) return [had.node];
      day = on;
      return [el('span', { className: 'day', textContent: on }), had.node];
    });
    if (data?.working) shown.push(el('div', { className: 'typing', ariaLabel: 'Working' }, el('i', {}), el('i', {}), el('i', {})));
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
      state.hidden = false;
    }
    clearTimeout(timer);
    // slower while the window is in the background: each read costs energy
    if (!panel.hidden || qbox || waiting()) timer = setTimeout(read, !document.hasFocus() ? 15000 : source.app ? 3000 : 1200);
  }

  addEventListener('focus', () => { if (!panel.hidden || waiting()) read(); });

  function open(shown) {
    panel.hidden = !shown;
    sync();
    keep.set('hub-chat-open', shown ? '1' : '');
    if (!shown) setPointing('');
    if (shown) { drawn = ''; if (inside) input.focus(); }
    read();
    readOthers();
  }
  for (const t of toggles) t.onclick = () => open(panel.hidden);
  // a tool never opens the chat: its picks wait in the session's box
  for (const t of tools) {
    t.onclick = () => {
      const tool = pointing === t.dataset.pick ? '' : t.dataset.pick;
      if (tool) turn(true, false); // no focus, so the tool keys keep working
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
  panel.onkeydown = (e) => { if (e.key !== 'Escape') return; if (pointing) setPointing(''); else if (inside && e.target !== input) back.onclick(); else open(false); };
  input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
  // one way to send: the dock and the quick ask both end here. `failed(text, message)` puts the words back.
  function send(text, to, failed) {
    const asked = project;
    if (!asked || (!text && !picks.length)) return false;
    const sent = picks;
    picks = [];
    setPointing('');
    problem.hidden = true;
    source.change(asked, 'chat', { text, to, ...(page && { page: page.path }), ...(sent.length && { picks: sent }) }).then(read).catch((error) => {
      if (!picks.length) { picks = sent; showPicks(); tell(); }
      problem.textContent = `Not sent: ${error.message}.`;
      problem.hidden = false;
      failed(text, problem.textContent);
    });
    return true;
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (send(text, recipient(), (t) => { if (!input.value) input.value = t; })) { input.value = ''; log.scrollTop = log.scrollHeight; }
  };

  function quickDraw() {
    if (!qbox) return;
    const agents = data?.agents || [];
    const to = recipient();
    const items = (data?.items || []).filter((m) => m.from !== 'tool' && m.at >= since);
    if (pending && items.some((m) => m.from === 'user' && m.at >= pending.at - 5000)) pending = null;
    const messages = [...items, ...(pending ? [pending] : [])].map((m) => ({ key: m.key, me: m.from === 'user', who: m.name || data?.who || 'Agent', text: m.text, quiet: m.from === 'user' }));
    const listened = agents.some((a) => a.listening !== false && (to === '*' || a.name === to));
    qbox.update({
      agents: agents.map((a) => ({ name: a.name, mode: modeOf(a, true) === 'inactive' ? 'busy' : modeOf(a, true) })),
      chosen: to,
      picks,
      messages,
      thinking: data?.working || (pending && listened) ? (to === '*' ? 'All agents' : to) : '',
    });
  }
  function quick(on = !qbox, at, avoid) {
    if (!on) {
      qbox?.close();
      qbox = pending = null;
      return;
    }
    if (!project || qbox) return;
    qbox = quickBox({
      send(text) {
        const box = qbox;
        const sent = send(text, recipient(), (t, why) => { pending = null; box.fail(t, why); quickDraw(); });
        if (sent) {
          pending = { key: `sent-${Date.now()}`, at: Date.now(), from: 'user', text: text || 'Look at what I pointed at.' };
          quickDraw();
        }
        return sent;
      },
      pick(name) { picked = name; read(); },
      drop(p) { picks = picks.filter((x) => x !== p); showPicks(); tell(); },
      shut: () => quick(false),
    });
    quickDraw();
    qbox.open(at || { x: innerWidth / 2, y: innerHeight / 2 }, avoid);
    read();
  }
  turn(false);
  if (keep.get('hub-chat-open')) panel.hidden = false;
  sync();

  return {
    agents: () => data?.agents || [],
    // a message written outside the dock: a request for a new concern or page
    say: (text, to, failed) => send(text, to, (_, message) => failed(message)),
    typing: () => (!panel.hidden && (!!input.value.trim() || picks.length > 0)) || !!qbox?.words(),
    picked(pick) {
      if (!pointing || picks.length >= 8) return;
      picks = [...picks, pick];
      showPicks();
      tell();
    },
    stopPointing: () => { if (pointing) setPointing(''); },
    pointing: () => pointing,
    // a page says a picked element was clicked again
    unpick(id) { picks = picks.filter((p) => p.id !== id); showPicks(); tell(); },
    quick,
    quickOpen: () => !!qbox,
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
      if (!nextPage || nextProject !== project) quick(false);
      if (nextProject === project) return;
      if (project) drafts.set(project.id, input.value);
      project = nextProject;
      data = null;
      picked = '';
      who.replaceChildren();
      delete who.dataset.drawn;
      turn(false);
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
