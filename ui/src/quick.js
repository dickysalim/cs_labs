// Q: a floating glass chat beside the cursor, for one quick message to one agent. The design is 05-2 in the
// CS Labs lab. chat.js owns the messages and the picks; this draws them and moves.
import './quick.css';
import { markdown } from './markdown.js';

const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
const MAX = 116; // five lines of 20px and the field's padding, then the field scrolls
const WIDE = 560, TALL = 360; // the size until the person drags another, which is then kept
const KEY = 'cs-labs-quick';
const within = (v, low, high) => Math.max(low, Math.min(v, high));
function kept() {
  try { const { wide, tall } = JSON.parse(localStorage.getItem(KEY)); if (wide > 0 && tall > 0) return { wide, tall }; } catch { /* no store, or nothing kept */ }
  return { wide: WIDE, tall: TALL };
}
const KEPT = 12;
const WORD = { working: 'Working', idle: 'Idle', busy: 'Busy' };

// motion: springs in, shrinks out. Each pane moves by itself, so the glass keeps working
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const move = (n, frames, more) => n.animate(frames, { duration: 380, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'backwards', ...more, ...(still && { duration: 1, delay: 0 }) });
const pop = (n, from = 0.3) => move(n, [{ opacity: 0, transform: `scale(${from})` }, { opacity: 1, transform: 'none' }], { duration: 300 });
const GLIDE = 'cubic-bezier(.2,.8,.2,1)';

// the bend at the rim of each pane: a map of how far to look inward, one per size
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
let defs = null;
const lenses = new Set();
// map:start
// flat everywhere but the rim, so only the rim is worked out: this runs for every new size of pane
function bend(data, w, h, r, rim) {
  new Uint32Array(data.buffer).fill(new Uint32Array(new Uint8ClampedArray([128, 128, 128, 255]).buffer)[0]);
  const reach = Math.ceil(Math.max(rim, r)); // no rim pixel lies further in than this from the straight edges
  for (let y = 0; y < h; y += 1) {
    const inner = y > reach && y < h - reach;
    for (let x = 0; x < w; x += 1) {
      if (inner && x === reach + 1 && w - reach > x) x = w - reach;
      const cx = Math.min(Math.max(x, r), w - r), cy = Math.min(Math.max(y, r), h - r);
      let nx = x - cx, ny = y - cy, d;
      if (nx || ny) {
        const len = Math.hypot(nx, ny);
        d = r - len; nx /= len; ny /= len;
      } else {
        // the nearest edge; a tie goes to the left, then the right, then the top
        d = x; nx = -1;
        if (w - x < d) { d = w - x; nx = 1; }
        if (y < d) { d = y; nx = 0; ny = -1; }
        if (h - y < d) { d = h - y; nx = 0; ny = 1; }
      }
      if (d >= rim) continue;
      const k = (1 - (d > 0 ? d : 0) / rim) ** 2, i = (y * w + x) * 4;
      data[i] = 128 - nx * k * 127;
      data[i + 1] = 128 - ny * k * 127;
    }
  }
}
// map:end
function lens(w, h, r) {
  const key = `lg-${w}-${h}-${r}`;
  if (lenses.has(key)) return key;
  if (!defs) {
    defs = document.body.appendChild(svg('svg', { width: 0, height: 0 }));
    defs.style.position = 'absolute';
  }
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const paint = canvas.getContext('2d');
  const map = paint.createImageData(w, h);
  bend(map.data, w, h, r, Math.min(16, h / 2));
  paint.putImageData(map, 0, 0);
  const filter = svg('filter', { id: key, x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' });
  filter.append(svg('feImage', { href: canvas.toDataURL(), x: 0, y: 0, width: w, height: h, result: 'map' }), svg('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: 34, xChannelSelector: 'R', yChannelSelector: 'G' }));
  defs.append(filter);
  lenses.add(key);
  return key;
}
function glazier() {
  const waits = new WeakMap();
  return new ResizeObserver((list) => list.forEach(({ target: n }) => {
    clearTimeout(waits.get(n));
    const size = () => `${n.offsetWidth}x${n.offsetHeight}`;
    const fit = () => {
      const w = n.offsetWidth, h = n.offsetHeight;
      if (!w || !h) return;
      const r = Math.min(parseFloat(getComputedStyle(n).borderTopLeftRadius) || 0, h / 2);
      n.style.backdropFilter = `url(#${lens(w, h, r)}) blur(3px) saturate(1.8)`;
      n.dataset.lens = size();
    };
    if (n.dataset.lens === size()) return;
    if (!n.dataset.lens) { fit(); return; }
    n.style.backdropFilter = ''; // still changing size: plain glass until it settles
    delete n.dataset.lens;
    waits.set(n, setTimeout(fit, 220));
  }));
}

// Bubbles fade where there is more to scroll to. Each one is masked itself: a mask on the list would flatten the glass
function fade(list) {
  const edge = 24, tall = list.clientHeight, above = list.scrollTop > 1, below = list.scrollTop + tall < list.scrollHeight - 1;
  for (const n of list.children) {
    const at = n.offsetTop - list.scrollTop;
    const cut = (above && at < edge) || (below && at + n.offsetHeight > tall - edge);
    const stops = [above ? `transparent ${-at}px, #000 ${edge - at}px` : '#000 0', below ? `#000 ${tall - edge - at}px, transparent ${tall - at}px` : '#000 100%'].join(', ');
    n.style.maskImage = cut ? `linear-gradient(to bottom, ${stops})` : '';
    n.style.webkitMaskImage = n.style.maskImage;
  }
}

const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

// send(text), pick(name), drop(pick), shut()
export function quickBox({ send, pick, drop, shut }) {
  const glass = glazier();
  const x = el('button', { type: 'button', className: 'x', textContent: '✕', title: 'Close (Q)', ariaLabel: 'Close', onclick: () => shut() });
  const talk = el('div', { className: 'talk', ariaLive: 'polite' });
  const chips = el('div', { className: 'chips', hidden: true });
  const field = el('textarea', { rows: 1, maxLength: 8000, placeholder: 'Ask your agent about this', ariaLabel: 'Quick message' });
  const button = el('button', { type: 'button', ariaHasPopup: 'listbox', ariaExpanded: 'false' });
  const menu = el('div', { className: 'menu', role: 'listbox', hidden: true });
  const to = el('div', { className: 'to' }, button, menu);
  const nobody = el('p', { className: 'note none', textContent: 'No agent is listening. Ask yours to “listen to the CS Labs chat”.', hidden: true });
  const go = el('button', { type: 'button', className: 'send', textContent: 'Send' });
  const bad = el('p', { className: 'note bad', role: 'alert', hidden: true });
  const size = kept();
  const corner = el('button', { type: 'button', className: 'size', textContent: '⤡', title: 'Drag to resize', ariaLabel: 'Resize the chat', tabIndex: -1 });
  const grip = el('button', { type: 'button', className: 'grip', title: 'Drag to move', ariaLabel: 'Move the chat', tabIndex: -1 }, el('i', {}));
  const box = el('div', { className: 'qa', role: 'dialog', ariaLabel: 'Quick ask' }, el('div', { className: 'top' }, corner, grip, x), talk, chips, field, el('div', { className: 'row' }, to, nobody, go), bad);
  document.body.append(box);
  for (const n of [corner, grip, x, chips, field, button, menu, nobody, go, bad]) glass.observe(n);

  const atEnd = () => talk.scrollHeight - talk.scrollTop - talk.clientHeight < 60;
  const newest = () => { talk.scrollTop = talk.scrollHeight; fade(talk); };
  talk.onscroll = () => fade(talk);

  function grow() {
    const end = field.selectionStart === field.value.length, at = field.scrollTop, was = field.style.height || '36px';
    field.style.transition = 'none';
    field.style.height = '36px';
    const next = `${Math.min(MAX, Math.max(36, field.scrollHeight + 2))}px`;
    field.style.height = was;
    void field.offsetHeight;
    field.style.transition = '';
    field.style.height = next;
    field.style.overflowY = field.scrollHeight + 2 > MAX ? 'auto' : 'hidden';
    field.scrollTop = end ? field.scrollHeight : at;
  }

  function show(open) {
    button.ariaExpanded = String(open);
    if (open) {
      menu.hidden = false;
      move(menu, [{ opacity: 0, transform: 'translateY(10px) scale(.86)' }, { opacity: 1, transform: 'none' }], { duration: 320 });
      [...menu.children].forEach((o, i) => move(o, [{ opacity: 0, transform: 'translateX(-12px)' }, { opacity: 1, transform: 'none' }], { delay: 40 + i * 35, duration: 260 }));
    } else if (!menu.hidden) move(menu, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(6px) scale(.94)' }], { duration: 130, easing: 'ease-in' }).finished.then(() => { menu.hidden = true; });
  }
  button.onclick = () => show(menu.hidden);

  // the height the list may take with the box's foot where it is, field grown to its five lines
  const room = () => innerHeight - (parseFloat(box.style.bottom) || 12) - (box.offsetHeight - talk.offsetHeight + MAX - field.offsetHeight) - 12;
  const cap = () => { talk.style.maxHeight = `${within(size.tall, 140, Math.max(140, room()))}px`; };

  // drag(handle, start): start() gives what to do on each move; the pointer stays with the handle until let go
  function drag(handle, start, done) {
    handle.onpointerdown = (e) => {
      if (e.button !== 0) return;
      e.preventDefault(); // the field keeps the keys
      handle.setPointerCapture(e.pointerId);
      const step = start();
      handle.onpointermove = (m) => step(m.clientX - e.clientX, m.clientY - e.clientY);
      handle.onpointerup = handle.onpointercancel = () => { handle.onpointermove = null; done(); fade(talk); };
    };
  }
  // the grip moves the whole chat; it stays inside the window, and the list takes the room there then is
  drag(grip, () => {
    const left = box.offsetLeft, foot = parseFloat(box.style.bottom) || 12;
    return (dx, dy) => Object.assign(box.style, {
      left: `${within(left + dx, 12, innerWidth - box.offsetWidth - 12)}px`,
      bottom: `${within(foot - dy, 12, innerHeight - box.offsetHeight - 12)}px`,
    });
  }, cap);
  // the top left corner sizes it: left widens, up lets the list grow. The right edge holds while there is space
  drag(corner, () => {
    const wide = box.offsetWidth, right = box.offsetLeft + wide, tall = talk.offsetHeight || size.tall;
    return (dx, dy) => {
      size.wide = within(wide - dx, 360, Math.min(960, innerWidth - 24));
      size.tall = within(tall - dy, 140, Math.max(140, room()));
      Object.assign(box.style, { width: `${size.wide}px`, left: `${within(right - size.wide, 12, innerWidth - size.wide - 12)}px` });
      talk.style.maxHeight = `${size.tall}px`;
      fade(talk);
    };
  }, () => { grow(); try { localStorage.setItem(KEY, JSON.stringify(size)); } catch { /* kept for this time only */ } });

  let ready = false; // the first drawing comes in as one; after it, only what is new moves
  let drawn = { who: '', chips: '', talk: '' };
  let ids = [], folding = false;
  let mine; // the person's latest message on screen
  const nodes = new Map();

  function paintWho(agents, chosen) {
    const signature = JSON.stringify([agents, chosen]);
    if (signature === drawn.who) return;
    drawn.who = signature;
    const face = (a) => [el('span', { className: `ring ${a.mode}` }), el('span', { className: 'name', textContent: a.name, title: a.name }), el('small', { textContent: WORD[a.mode] || '' })];
    const all = { name: 'All agents', value: '*', mode: agents.some((a) => a.mode === 'working') ? 'working' : agents.some((a) => a.mode === 'idle') ? 'idle' : 'busy' };
    const list = agents.length > 1 ? [...agents, all] : agents;
    const current = list.find((a) => (a.value || a.name) === chosen) || list[0];
    to.hidden = !agents.length;
    nobody.hidden = !!agents.length;
    go.disabled = !agents.length;
    button.replaceChildren(...(current ? face(current) : []));
    menu.replaceChildren(...list.map((a) => el('button', { type: 'button', role: 'option', ariaSelected: String(a === current), onclick: () => { show(false); pick(a.value || a.name); field.focus(); } }, ...face(a))));
  }

  function paintChips(picks) {
    const signature = picks.map((p) => p.id).join();
    if (signature === drawn.chips || folding) return;
    drawn.chips = signature;
    const had = ids, height = chips.hidden ? 0 : chips.offsetHeight;
    ids = picks.map((p) => p.id);
    chips.hidden = !picks.length;
    chips.replaceChildren(...picks.map((p, i) => {
      const chip = el('span', { className: 'chip' }, el('b', { textContent: String(i + 1) }), el('i', { textContent: p.label, title: p.label }),
        el('button', { type: 'button', textContent: '✕', title: 'Remove', ariaLabel: `Remove ${p.label}`, onclick: () => { move(chip, [{ transform: 'none' }, { opacity: 0, transform: 'scale(.3)' }], { duration: 150, easing: 'ease-in', fill: 'forwards' }).finished.then(() => drop(p)); } }));
      if (ready && !had.includes(p.id)) pop(chip);
      return chip;
    }));
    if (ready && height && picks.length && chips.offsetHeight !== height) move(chips, [{ height: `${height}px` }, { height: `${chips.offsetHeight}px` }], { duration: 260, easing: GLIDE });
  }

  const bubble = (m) => {
    const n = el('div', { className: `bubble ${m.me ? 'me' : 'them'}` }, m.me ? null : el('b', { textContent: m.who }),
      el('div', { className: 'text' }, ...(m.me ? [el('p', { textContent: m.text })] : markdown(m.text))));
    if (n.querySelector('table, img, pre')) n.classList.add('rich');
    n.querySelectorAll('img').forEach((i) => { i.onload = () => { if (atEnd()) newest(); }; });
    return n;
  };
  // while the agent works on an answer: its name, three dots and a word that shimmers
  const dots = (who) => el('div', { className: 'typing', role: 'status' }, el('b', { textContent: who }), el('div', {}, el('i', {}), el('i', {}), el('i', {}), el('em', { textContent: 'Thinking' })));

  function paintTalk(messages, thinking) {
    const list = [...messages.slice(-KEPT), ...(thinking ? [{ key: `typing-${thinking}`, thinking }] : [])];
    const signature = list.map((m) => m.key).join();
    if (signature === drawn.talk) return;
    drawn.talk = signature;
    const sent = list.findLast((m) => m.me)?.key;
    const follow = !ready || sent !== mine || atEnd();
    mine = sent;
    const shown = list.map((m) => {
      let n = nodes.get(m.key);
      if (n) return n;
      n = m.thinking ? dots(m.thinking) : bubble(m);
      nodes.set(m.key, n);
      glass.observe(n);
      if (ready && !m.quiet) pop(n, 0.86);
      return n;
    });
    for (const [key, n] of nodes) if (!shown.includes(n)) { glass.unobserve(n); n.remove(); nodes.delete(key); }
    shown.forEach((n, i) => { if (talk.children[i] !== n) talk.insertBefore(n, talk.children[i] || null); });
    if (follow) requestAnimationFrame(() => { talk.scrollTo({ top: talk.scrollHeight, behavior: still || !ready ? 'auto' : 'smooth' }); fade(talk); });
  }

  const pieces = () => [...box.querySelectorAll('.size, .grip, .x, .bubble, .typing, .chips, textarea, .to > button, .send, .note')].filter((n) => n.offsetWidth);

  function submit() {
    const text = field.value.trim();
    if (go.disabled || (!text && !ids.length)) return;
    const height = chips.hidden ? 0 : chips.offsetHeight;
    bad.hidden = true;
    folding = !!height; // the selections fold away before they are taken out
    if (!send(text)) { folding = false; return; }
    field.value = '';
    grow();
    if (!height) return;
    const away = move(chips, [{ height: `${height}px`, opacity: 1 }, { height: '0px', paddingTop: 0, paddingBottom: 0, borderWidth: 0, marginBottom: '-6px', opacity: 0 }], { duration: 240, easing: GLIDE, fill: 'forwards' });
    away.finished.then(() => { away.cancel(); folding = false; ids = []; drawn.chips = ''; chips.hidden = true; chips.replaceChildren(); });
  }
  go.onclick = submit;
  field.oninput = () => { bad.hidden = true; grow(); };
  box.onkeydown = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (menu.hidden) shut(); else show(false); }
    // Q on an empty field closes it; with words in the field it is just a letter
    else if ((e.key === 'q' || e.key === 'Q') && !field.value && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); shut(); }
    else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target === field) { e.preventDefault(); submit(); }
  };

  return {
    // agents: [{ name, mode }], chosen: a name or '*', messages: [{ key, me, who, text }], thinking: who, or ''
    update({ agents, chosen, picks, messages, thinking }) {
      paintWho(agents, chosen);
      paintChips(picks);
      paintTalk(messages, thinking);
    },
    // The nearest spot to `at` that fits the window and covers nothing in `avoid`. The field's foot stays put,
    // so typing grows the box upward
    open(at, avoid = []) {
      const W = innerWidth - (document.body.classList.contains('docked') ? document.getElementById('dock').offsetWidth : 0), H = innerHeight;
      const gap = 16, edge = 12;
      const wide = Math.min(size.wide, W - 24);
      box.style.width = `${wide}px`;
      grow();
      talk.style.maxHeight = `${size.tall}px`;
      const tall = box.offsetHeight + MAX - 36;
      const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
      const spots = [];
      for (const a of [{ x: at.x, y: at.y, w: 0, h: 0 }, ...avoid]) {
        const cx = clamp(at.x - wide / 2, edge, W - wide - edge), cy = clamp(at.y - tall / 2, edge, H - tall - edge);
        for (const [left, top, up] of [[a.x + a.w + gap, a.y, false], [a.x - gap - wide, a.y, false], [cx, a.y + a.h + gap, false], [cx, a.y - gap - tall, true], [a.x + a.w + gap, cy, false], [a.x - gap - wide, cy, false], [a.x + a.w + gap, a.y + a.h - tall, true], [a.x - gap - wide, a.y + a.h - tall, true]]) {
          spots.push({ x: clamp(left, edge, W - wide - edge), y: clamp(top, edge, H - tall - edge), w: wide, h: tall, up });
        }
      }
      const away = (s) => Math.hypot(Math.max(s.x - at.x, 0, at.x - s.x - s.w), Math.max(s.y - at.y, 0, at.y - s.y - s.h));
      const cost = (s) => avoid.reduce((n, t) => n + overlap(s, t), 0) * 1000 + (away(s) < 8 ? 500 : away(s));
      const best = spots.reduce((a, b) => (cost(b) < cost(a) ? b : a));
      const rest = box.offsetHeight - talk.offsetHeight + MAX - 36;
      const foot = Math.max(edge, Math.min(H - best.y - (best.up ? best.h : box.offsetHeight), H - edge - rest - 140));
      talk.style.maxHeight = `${within(size.tall, 140, Math.max(140, H - foot - rest - edge))}px`;
      Object.assign(box.style, { left: `${Math.max(edge, best.x)}px`, bottom: `${foot}px` });
      newest();
      pieces().forEach((n, i) => move(n, [{ opacity: 0, transform: 'translateY(16px) scale(.84)' }, { opacity: 1, transform: 'none' }], { delay: i * 45 }));
      ready = true;
      field.focus({ preventScroll: true });
    },
    // the message did not go: the words come back, and say why
    fail(text, why) {
      if (!field.value) field.value = text;
      grow();
      bad.textContent = why;
      bad.hidden = false;
    },
    words: () => field.value.trim(),
    close() {
      box.inert = true;
      const gone = pieces().map((n) => move(n, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.92)' }], { duration: 140, easing: 'ease-in', fill: 'forwards' }));
      Promise.all(gone.map((a) => a.finished)).then(() => { glass.disconnect(); box.remove(); });
    },
  };
}
