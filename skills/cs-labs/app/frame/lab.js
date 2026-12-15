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
    devices.forEach((d, i) => { d.style.zoom = 1; if (items[i] !== d) items[i].style.width = ''; });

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

  // on the app's canvas nothing is shrunk, and a caption is no wider than its mockup
  function whole(screen) {
    for (const d of screen.querySelectorAll('.lab-row .lab-device')) {
      const item = d.closest('.lab-item');
      d.style.zoom = 1;
      if (item && item !== d) item.style.width = `${d.offsetWidth}px`;
    }
    screen.dataset.labScale = '1.00';
  }
  const run = () => document.querySelectorAll('.lab-screen').forEach(document.documentElement.hasAttribute('data-lab-board') ? whole : fit);
  let frame;
  addEventListener('resize', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(run); });
  document.fonts?.ready.then(run);
  run();
})();
