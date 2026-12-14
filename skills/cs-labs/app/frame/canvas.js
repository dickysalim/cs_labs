// Put into every page CS Labs shows. A page runs in its own sandbox and keeps its own mouse and keyboard, so this
// tells the app about the gestures that move and zoom the view: ⌘/Ctrl-scroll, pinch, the space bar and the zoom keys.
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
    } else if (['h', 'H', '+', '=', '-', '0'].includes(e.key)) say({ type: 'key', key: e.key });
  });
  addEventListener('keyup', (e) => { if (e.key === ' ') say({ type: 'space', down: false }); });
})();
