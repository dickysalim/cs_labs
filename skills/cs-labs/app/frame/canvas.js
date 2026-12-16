// Put into every page CS Labs shows. A page runs in its own sandbox and keeps its own mouse and keyboard, so this
// tells the app about the gestures that move and zoom the view: ⌘/Ctrl-scroll, pinch, the space bar and the zoom keys.
// When the chat asks, it also lets the person point at things: click an element, or drag a box over any area.
// On the app's canvas the page is laid out whole instead of in a window, and tells the app how big it is.
(() => {
  if (self === top) return;
  const say = (msg) => parent.postMessage({ csLabs: msg }, '*');
  const typing = (t) => !!t?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable=false])');
  // can something under the pointer still scroll that way? then the wheel is the page's
  const scrolls = (node, dx, dy) => {
    for (let n = node; n && n.nodeType === 1; n = n.parentElement) {
      const root = n === document.documentElement || n === document.body;
      const s = getComputedStyle(n);
      if (dy && n.scrollHeight > n.clientHeight && (root || /auto|scroll/.test(s.overflowY)) && (dy < 0 ? n.scrollTop > 0 : n.scrollTop + n.clientHeight < n.scrollHeight - 1)) return true;
      if (dx && n.scrollWidth > n.clientWidth && (root || /auto|scroll/.test(s.overflowX)) && (dx < 0 ? n.scrollLeft > 0 : n.scrollLeft + n.clientWidth < n.scrollWidth - 1)) return true;
    }
    return false;
  };
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); say({ type: 'zoom', dy: e.deltaY, x: e.clientX, y: e.clientY }); }
    else if (!e.defaultPrevented && !scrolls(e.target, e.deltaX, e.deltaY)) say({ type: 'pan', dx: e.deltaX, dy: e.deltaY });
  }, { passive: false });
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
    if (e.key === ' ') {
      if (e.target.closest?.('button, a')) return;
      e.preventDefault();
      if (!e.repeat) say({ type: 'space', down: true });
    } else if (['h', 'H', '+', '=', '-', '0', 'c', 'C', 'e', 'E', 'f', 'F', 'q', 'Q'].includes(e.key) && !(e.repeat && 'hHeEfF'.includes(e.key))) say({ type: 'key', key: e.key, ...('qQ'.includes(e.key) && where()) });
  });
  // where the pointer is and what is pointed at, so the app's Q box can open beside the one and clear of the other
  let pointer = null;
  let where = () => ({ at: pointer, avoid: [] });
  // the app is told as well: pointing keeps the keys in the app, so Q is often pressed there
  let told_at = 0;
  const tell = () => say({ type: 'at', ...where() });
  addEventListener('pointermove', (e) => {
    pointer = { x: e.clientX, y: e.clientY };
    if (Date.now() - told_at > 80) { told_at = Date.now(); tell(); }
  }, true);
  addEventListener('pointerup', () => setTimeout(tell), true);
  // a tool key held down borrows its tool, so the app hears it let go too
  addEventListener('keyup', (e) => {
    if (e.key === ' ') say({ type: 'space', down: false });
    else if (['h', 'H', 'e', 'E', 'f', 'F'].includes(e.key)) say({ type: 'keyup', key: e.key });
  });
  // Esc goes to the app only when the page had no use for it: not typing, not pointing, not opened full
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !e.isTrusted || typing(e.target) || picking || document.documentElement.hasAttribute('data-lab-full')) return;
    setTimeout(() => { if (!e.defaultPrevented) say({ type: 'key', key: 'Escape' }); });
  }, true);
  // the app has the keyboard and wants "Open full" left
  addEventListener('message', (e) => { if (e.source === parent && e.data?.csLabsEsc) dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });

  // ---- the canvas ----
  // the page is as big as what is on it, and has no background of its own
  const BOARD = `html,body{background:transparent!important;scroll-snap-type:none!important;height:auto!important;min-height:0!important}
body{width:max-content!important;min-width:0!important}
.lab-screen{min-height:0!important}
html:not([data-lab-full]),html:not([data-lab-full]) *{scrollbar-width:none!important}
.lab-row{flex-wrap:nowrap!important}
[data-lab-board=dark] :is(.lab-head,.lab-head :is(h1,h2,p),.lab-item>div:not(.lab-device),.lab-item>div:not(.lab-device)>:is(h2,h3,p)){color:#ecebf1!important}`;
  let board = null, told = '', since = 0, times = 0;
  function measure() {
    if (!board || document.documentElement.hasAttribute('data-lab-full')) return;
    const side = (a, b) => Math.min(20000, Math.ceil(Math.max(a, b)));
    const w = side(document.body.offsetWidth, document.body.scrollWidth), h = side(document.body.offsetHeight, document.body.scrollHeight);
    if (`${w}x${h}` === told) return;
    // a page sized from its window would grow for ever: give up for a moment
    if (performance.now() - since > 2000) { since = performance.now(); times = 0; }
    if ((times += 1) > 20) return;
    told = `${w}x${h}`;
    say({ type: 'size', w, h });
  }
  addEventListener('DOMContentLoaded', () => say({ type: 'hello' }));
  addEventListener('message', (e) => {
    const ask = e.source === parent && e.data?.csLabsBoard;
    if (!ask) return;
    // only pages with fixed-size mockups have a size of their own
    if (!document.querySelector('.lab-row .lab-device')) { say({ type: 'noboard' }); return; }
    document.documentElement.setAttribute('data-lab-board', ask.ink === 'dark' ? 'dark' : 'light');
    if (!board) {
      board = document.createElement('style');
      board.textContent = BOARD;
      document.head.append(board);
      new ResizeObserver(measure).observe(document.body);
      dispatchEvent(new Event('resize')); // lab.js puts the mockups back to their real size
    }
    told = '';
    requestAnimationFrame(() => requestAnimationFrame(measure));
    setTimeout(measure, 500);
  });

  // ---- pointing ----
  // picking is 'element', 'free' or false; path is the box being dragged, from the corner it started at
  let picking = false, path = null, from = null, hover = null, layer = null;
  const picks = new Map(); // id -> what to keep outlined: an element, or the outline drawn
  let shown = 1; // how large the app draws the page: labels and the ✕ stay readable when zoomed out
  // the ✕ on a drawn area drops it, with or without a tool in hand; listens before the pointing below
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick']) {
    addEventListener(type, (e) => {
      const id = e.target.dataset?.csUnpick;
      if (!id || !layer?.contains(e.target)) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (type !== 'pointerdown' || e.button !== 0) return;
      picks.delete(id);
      say({ type: 'unpicked', id });
      paint();
    }, true);
  }
  const short = (value, max) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
  const classes = (n) => [...n.classList].slice(0, 2).map((c) => `.${CSS.escape(c)}`).join('');
  const only = (selector) => { try { return document.querySelectorAll(selector).length === 1; } catch { return false; } };
  function selector(node) {
    const steps = [];
    for (let n = node; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      if (n.id && only(`#${CSS.escape(n.id)}`)) return [`#${CSS.escape(n.id)}`, ...steps].join(' > ');
      const same = [...(n.parentElement?.children || [])].filter((c) => c.tagName === n.tagName);
      steps.unshift(`${n.tagName.toLowerCase()}${classes(n)}${same.length > 1 ? `:nth-of-type(${same.indexOf(n) + 1})` : ''}`);
      if (only(steps.join(' > '))) return steps.join(' > ');
    }
    return steps.join(' > ') || 'body';
  }
  const about = (n) => ({ selector: selector(n), text: short(n.innerText || n.getAttribute('aria-label') || n.getAttribute('alt'), 120), html: short(n.outerHTML, 400) });
  const name = (n) => { const text = short(n.innerText || n.getAttribute('aria-label'), 24); return `${n.tagName.toLowerCase()}${classes(n)}${text ? ` “${text}”` : ''}`; };
  const rectOf = (n) => { const r = n.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  const bounds = (points) => { const xs = points.map((p) => p.x), ys = points.map((p) => p.y); const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };
  where = () => ({ at: pointer, avoid: [...picks.values()].map((p) => (p.node ? rectOf(p.node) : bounds(p.points))) });
  // is the point within the drawn outline: it is, when a line out of it crosses the outline an odd number of times
  const within = (x, y, points) => points.reduce((odd, a, i) => {
    const b = points[(i + 1) % points.length];
    return (a.y > y) !== (b.y > y) && x < a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x) ? !odd : odd;
  }, false);
  // the elements a drawn area takes in: the largest ones whose middle lies inside it
  function inside(points) {
    const area = bounds(points);
    const fits = (n) => { const r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.width <= area.w * 1.15 && r.height <= area.h * 1.15 && within(r.left + r.width / 2, r.top + r.height / 2, points); };
    const found = [...document.body.querySelectorAll('*')].filter((n) => n !== layer && !layer?.contains(n) && fits(n));
    return found.filter((n) => !found.includes(n.parentElement)).slice(0, 6);
  }
  const BLUE = 'rgb(91,91,240)', WASH = 'rgba(91,91,240,.12)';
  const badge = (label, x, y) => {
    const tag = document.createElement('b');
    tag.textContent = label;
    tag.style.cssText = `position:fixed;left:${x}px;top:${y}px;padding:0 6px;border-radius:4px;background:${BLUE};color:#fff;font:600 11px/16px system-ui`;
    return tag;
  };
  function outline(rect, solid) {
    const mark = document.createElement('div');
    mark.style.cssText = `position:fixed;left:${rect.x}px;top:${rect.y}px;width:${rect.w}px;height:${rect.h}px;box-sizing:border-box;border:2px ${solid ? 'solid' : 'dashed'} ${BLUE};border-radius:4px;background:${WASH}`;
    return mark;
  }
  function shape(points, closed) {
    const svg = (tag, attrs) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
    const all = svg('svg', { width: '100%', height: '100%' });
    all.style.cssText = 'position:fixed;left:0;top:0';
    all.append(svg(closed ? 'polygon' : 'polyline', { points: points.map((p) => `${p.x},${p.y}`).join(' '), fill: closed ? WASH : 'none', stroke: BLUE, 'stroke-width': 2, 'stroke-linejoin': 'round', ...(!closed && { 'stroke-dasharray': '6 4' }) }));
    return all;
  }
  function cross(id, area) {
    const x = document.createElement('button');
    x.type = 'button';
    x.textContent = '✕';
    x.title = 'Remove this selection';
    x.dataset.csUnpick = id;
    const left = Math.max(0, Math.min(innerWidth - 20 / shown, area.x + area.w - 10 / shown)), top = Math.max(0, area.y - 10 / shown);
    x.style.cssText = `position:fixed;left:${left}px;top:${top}px;width:20px;height:20px;padding:0;border:0;border-radius:50%;background:${BLUE};color:#fff;font:700 11px/20px system-ui;cursor:pointer;pointer-events:auto;transform:scale(${1 / shown});transform-origin:0 0`;
    return x;
  }
  function paint() {
    if (!layer?.isConnected) {
      layer = document.createElement('div');
      layer.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none';
      document.documentElement.append(layer);
    }
    const marks = [...picks].flatMap(([id, p], i) => {
      const at = p.node ? rectOf(p.node) : bounds(p.points);
      const label = badge(String(i + 1), at.x, at.y);
      label.style.cssText += `;transform:scale(${1 / shown});transform-origin:0 0`;
      return [p.node ? outline(at, true) : shape(p.points, true), label, ...(p.node ? [] : [cross(id, at)])];
    });
    if (path) marks.push(shape(path, true));
    else if (picking === 'element' && hover) marks.push(outline(rectOf(hover), false));
    layer.replaceChildren(...marks);
  }
  const point = (e) => ({ x: e.clientX, y: e.clientY });
  const box = (a, b) => [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }];
  const round = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.round(v)]));
  function add(keep, nodes, more) {
    if (!nodes.length || picks.size >= 8) return;
    const id = `${Date.now()}-${picks.size}`;
    picks.set(id, keep);
    say({ type: 'picked', pick: {
      id, label: more ? `free form${nodes.length > 1 ? ` of ${nodes.length}` : ''}: ${name(nodes[0])}` : name(nodes[0]),
      elements: nodes.map(about), view: { w: innerWidth, h: innerHeight }, ...more,
    } });
  }
  function drawn(points) {
    const area = bounds(points);
    // a click or a twitch draws nothing
    if (area.w < 8 && area.h < 8) return;
    let nodes = inside(points);
    if (!nodes.length) { const n = document.elementFromPoint(area.x + area.w / 2, area.y + area.h / 2); if (n) nodes = [n]; }
    add({ points }, nodes, { shape: 'free', area: round(area) });
  }
  // while pointing, the page itself does not react
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart', 'touchend']) {
    addEventListener(type, (e) => {
      if (!picking) return;
      e.stopImmediatePropagation();
      if (e.cancelable && type !== 'pointermove') e.preventDefault();
      if (type === 'pointerdown' && e.button === 0) {
        if (picking === 'free') { from = point(e); path = [from]; try { e.target.setPointerCapture(e.pointerId); } catch { /* not every target can */ } }
        else {
          const n = document.elementFromPoint(e.clientX, e.clientY);
          const had = [...picks].find(([, p]) => p.node === n);
          if (had) { picks.delete(had[0]); say({ type: 'unpicked', id: had[0] }); } else if (n) add({ node: n }, [n]);
        }
        paint();
      } else if (type === 'pointermove') {
        if (path) path = box(from, point(e));
        hover = picking === 'element' ? document.elementFromPoint(e.clientX, e.clientY) : null;
        if (layer?.contains(hover)) hover = null;
        paint();
      } else if (type === 'pointerup' && path) {
        const points = box(from, point(e));
        path = null;
        drawn(points);
        paint();
      }
    }, { capture: true, passive: false });
  }
  // the pointer left the page, for the chat or a bar over it: nothing is under it any more
  addEventListener('pointerout', (e) => { if (hover && !e.relatedTarget) { hover = null; paint(); } }, true);
  // a dragged picture or text would take the pointer away half way through
  for (const type of ['dragstart', 'selectstart']) addEventListener(type, (e) => { if (picking) e.preventDefault(); }, true);
  addEventListener('pointercancel', () => { path = null; if (picking || picks.size) paint(); }, true);
  addEventListener('keydown', (e) => { if (picking && e.key === 'Escape') { e.preventDefault(); say({ type: 'pickend' }); } }, true);
  for (const type of ['scroll', 'resize']) addEventListener(type, () => { if (picks.size || picking) paint(); }, true);
  addEventListener('message', (e) => {
    const k = e.source === parent && Number(e.data?.csLabsScale);
    if (!k || k === shown) return;
    shown = k;
    if (picks.size) paint();
  });
  // a box drawn from the bare canvas around the page: the app hands over its two corners
  addEventListener('message', (e) => {
    const ends = e.source === parent && picking === 'free' && e.data?.csLabsDraw;
    if (!ends) return;
    drawn(box(ends[0], ends[1]));
    paint();
  });
  // the app says whether pointing is on and which picks are still attached
  addEventListener('message', (e) => {
    const ask = e.source === parent && e.data?.csLabsPick;
    if (!ask) return;
    picking = ask.on === 'element' || ask.on === 'free' ? ask.on : false;
    path = null;
    if (picking !== 'element') hover = null;
    for (const id of picks.keys()) if (!ask.keep?.includes(id)) picks.delete(id);
    document.documentElement.style.cursor = picking ? 'crosshair' : '';
    if (document.body) paint();
  });
})();
