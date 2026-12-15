// Scales fixed-size mockups (.lab-device) so each .lab-screen fits the window.
// Loaded by pages as /_lab/lab.js, after the mockups exist. Rules: LAB_GUIDE.md.
(() => {
  const MIN = 0.55; // a laptop window leaves about 600px of height  // smaller than this is not comfortable to read
  const px = (v) => parseFloat(v) || 0;

  function fit(screen) {
    const row = screen.querySelector('.lab-row');
    const devices = row ? [...row.querySelectorAll('.lab-device')] : [];
    if (!devices.length) return;
    const items = devices.map((d) => d.closest('.lab-item') || d);
    devices.forEach((d, i) => {
      d.style.zoom = 1;
      if (items[i] === d) return;
      items[i].style.width = items[i].style.gap = '';
      for (const c of around(items[i], d)) c.style.zoom = '';
    });
    screen.querySelector('.lab-head')?.style.removeProperty('zoom');

    const size = devices.map((d) => [d.offsetWidth, d.offsetHeight]);
    // captions are measured at their narrowest, so they cannot grow after scaling
    items.forEach((it, i) => { if (it !== devices[i]) it.style.width = `${size[i][0] * MIN}px`; });
    const extra = Math.max(...items.map((it, i) => it.offsetHeight - size[i][1]), 0);

    const css = getComputedStyle(screen);
    const head = screen.querySelector('.lab-head');
    const width = screen.clientWidth - px(css.paddingLeft) - px(css.paddingRight);
    const height = innerHeight - px(css.paddingTop) - px(css.paddingBottom) - extra
      - (head ? head.offsetHeight + px(css.rowGap) : 0);

    const narrow = innerWidth <= 800; // phones: one per line, page scrolls
    const gaps = px(getComputedStyle(row).columnGap) * (devices.length - 1);
    const wanted = narrow
      ? width / Math.max(...size.map((s) => s[0]))
      : height / Math.max(...size.map((s) => s[1]));
    const across = narrow ? 1 : (width - gaps) / size.reduce((a, s) => a + s[0], 0); // never cut off sideways
    const scale = Math.min(1, across, narrow ? wanted : Math.max(MIN, wanted));

    devices.forEach((d, i) => { d.style.zoom = scale; if (items[i] !== d) items[i].style.width = `${size[i][0] * scale}px`; });
    screen.dataset.labScale = scale.toFixed(2);
    if (!narrow && Math.min(wanted, across) < MIN) console.warn(`lab: section does not fit at ${innerWidth}x${innerHeight}. Move some of it to a new section.`);
  }

  // the canvas is seen from far out: words and buttons about a mockup grow with its width (a phone stays as it is)
  const near = (width) => Math.min(3, Math.max(1, width / 420));
  const around = (item, device) => [...item.children].filter((c) => !c.contains(device));
  // on the app's canvas nothing is shrunk, and a caption is no wider than its mockup
  function whole(screen) {
    let widest = 0;
    for (const d of screen.querySelectorAll('.lab-row .lab-device')) {
      const item = d.closest('.lab-item');
      d.style.zoom = 1;
      widest = Math.max(widest, d.offsetWidth);
      if (item && item !== d) {
        item.style.width = `${d.offsetWidth}px`;
        item.style.gap = `${10 * near(d.offsetWidth)}px`;
        for (const c of around(item, d)) c.style.zoom = near(d.offsetWidth);
      }
    }
    const head = screen.querySelector('.lab-head');
    if (head) head.style.zoom = near(widest);
    screen.dataset.labScale = '1.00';
  }
  // An alternative that asks for it (.lab-device[data-full]) opens on its own, filling the window like the real thing.
  let open = null, back = null;
  const say = (on) => { if (self !== top) parent.postMessage({ csLabs: { type: 'full', on } }, '*'); };
  const button = (className, textContent, onclick) => Object.assign(document.createElement('button'), { type: 'button', className, textContent, onclick });
  function fill() {
    const bare = open.firstElementChild?.classList.contains('lab-desktop'); // the window stands for the browser
    const gap = bare ? 0 : 24;
    open.style.scale = String(Math.min(bare ? Infinity : 1.25, (innerWidth - gap * 2) / open.offsetWidth, (innerHeight - gap * 2) / open.offsetHeight));
  }
  function show(device) {
    open = device;
    device.classList.add('lab-open');
    document.documentElement.setAttribute('data-lab-full', '');
    back = button('lab-close', 'Back', hide);
    document.body.append(back);
    say(true);
    fill();
  }
  function hide() {
    if (!open) return;
    open.classList.remove('lab-open');
    open.style.scale = '';
    back.remove();
    open = null;
    document.documentElement.removeAttribute('data-lab-full');
    say(false);
  }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented) hide(); });
  for (const device of document.querySelectorAll('.lab-device[data-full]')) {
    const full = button('lab-full', 'Open full', () => show(device));
    const item = device.closest('.lab-item');
    if (item && item !== device) item.append(full); else device.after(full);
  }

  const run = () => {
    if (open) { fill(); return; }
    document.querySelectorAll('.lab-screen').forEach(document.documentElement.hasAttribute('data-lab-board') ? whole : fit);
  };
  let frame;
  addEventListener('resize', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(run); });
  document.fonts?.ready.then(run);
  run();
})();
