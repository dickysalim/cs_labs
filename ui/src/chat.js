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
  const form = el('form', {}, who, about, chips, input, problem, el('div', { className: 'foot' }, el('button', { type: 'submit', className: 'btn', textContent: 'Send' })));
  const shut = el('button', { type: 'button', className: 'btn', textContent: 'Close' });
  const head = el('header', { title: 'Drag to move' }, el('b', { textContent: 'Chat' }), halt, shut);
  const panel = el('aside', { id: 'chat', hidden: true, ariaLabel: 'Chat with your agent' }, head, state, log, form);
  document.body.append(panel);

  // a floating window: dragged by its title, sized from any edge or corner, and kept where it was left
  const MIN = { w: 280, h: 340 }, GAP = 8;
  const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
  let rect = { w: 340, h: 480, x: innerWidth - 360, y: innerHeight - 500 };
  try { Object.assign(rect, JSON.parse(keep.get('hub-chat-rect'))); } catch { /* the first time */ }
  // shown inside the window, without forgetting the place it had on a larger one
  const fitted = () => {
    const w = clamp(rect.w, MIN.w, innerWidth - GAP * 2), h = clamp(rect.h, MIN.h, innerHeight - GAP * 2);
    return { w, h, x: clamp(rect.x, GAP, innerWidth - w - GAP), y: clamp(rect.y, GAP, innerHeight - h - GAP) };
  };
  const place = () => {
    const { x, y, w, h } = fitted();
    Object.assign(panel.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
  };
  function drag(handle, change) {
    handle.onpointerdown = (e) => {
      if (e.button || e.target.closest('button')) return;
      e.preventDefault();
      // the pointer stays with the handle, also over the page's frame
      handle.setPointerCapture(e.pointerId);
      const from = fitted(), x = e.clientX, y = e.clientY;
      handle.onpointermove = (m) => { rect = change(from, m.clientX - x, m.clientY - y); place(); };
      handle.onpointerup = handle.onpointercancel = () => { handle.onpointermove = null; keep.set('hub-chat-rect', JSON.stringify(rect)); };
    };
  }
  drag(head, (from, dx, dy) => ({ ...from, x: from.x + dx, y: from.y + dy }));
  for (const side of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) {
    const grip = el('i', { className: `grip ${side}` });
    panel.append(grip);
    drag(grip, (from, dx, dy) => {
      const to = { ...from };
      if (side.includes('e')) to.w = clamp(from.w + dx, MIN.w, innerWidth - GAP - from.x);
      if (side.includes('s')) to.h = clamp(from.h + dy, MIN.h, innerHeight - GAP - from.y);
      if (side.includes('w')) { to.w = clamp(from.w - dx, MIN.w, from.x + from.w - GAP); to.x = from.x + from.w - to.w; }
      if (side.includes('n')) { to.h = clamp(from.h - dy, MIN.h, from.y + from.h - GAP); to.y = from.y + from.h - to.h; }
      return to;
    });
  }
  addEventListener('resize', place);
  place();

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

  // one switch per agent, shown once there is a choice to make
  function choose() {
    const agents = data?.agents || [];
    who.hidden = agents.length < 2;
    const to = recipient();
    halt.hidden = !agents.length;
    halt.textContent = to === '*' ? 'Stop all' : 'Stop listening';
    const signature = `${to}|${agents.map((a) => a.name + a.listening).join()}`;
    if (who.dataset.drawn === signature) return;
    who.dataset.drawn = signature;
    who.replaceChildren(...[...agents, { name: '*' }].map((a) => {
      const chip = el('button', { type: 'button', className: `chip${a.listening === false ? ' away' : ''}`, textContent: a.name === '*' ? 'All' : a.name, ariaPressed: String(a.name === to), title: a.listening === false ? 'Busy or gone: it reads this when it listens again' : '' });
      chip.onclick = () => { picked = a.name; drawn = ''; read(); input.focus(); };
      return chip;
    }));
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
    keep.set('hub-chat-open', shown ? '1' : '');
    if (!shown) setPointing('');
    if (shown) { drawn = ''; input.focus(); }
    read();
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
      read();
    },
  };
}
