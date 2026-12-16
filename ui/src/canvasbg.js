// The canvas behind a page: its pattern and colour, kept with the lab in canvas.json.
const HEX = /^#[0-9a-f]{6}$/i;
const dark = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return 0.299 * r + 0.587 * g + 0.114 * b < 115; };

export function backdrop({ stage, button, menu, save, changed }) {
  let project = null, view = { z: 1, x: 0, y: 0 };
  const now = () => ({ pattern: 'dots', color: '', size: 24, ...project?.canvas });
  const color = () => (HEX.test(now().color) ? now().color : '#1e1e1e');
  const ink = () => (dark(color()) ? 'dark' : 'light');
  // the pattern moves and zooms with the page
  function paint(look = view) {
    view = look;
    let step = now().size * view.z;
    while (step < 12) step *= 2; // zoomed far out, fewer dots
    stage.dataset.pattern = now().pattern;
    stage.dataset.ink = ink();
    for (const [name, value] of [['--canvas', color()], ['--step', `${step}px`], ['--at-x', `${view.x}px`], ['--at-y', `${view.y}px`]]) stage.style.setProperty(name, value);
  }
  function mark() {
    const { pattern, color: chosen } = now();
    menu.querySelectorAll('[data-pattern]').forEach((b) => { b.ariaPressed = b.dataset.pattern === pattern; });
    menu.querySelectorAll('[data-color]').forEach((b) => { b.ariaPressed = b.dataset.color === chosen; });
    menu.querySelector('input[type=color]').value = color();
    const size = menu.querySelector('input[type=range]');
    size.value = now().size;
    size.disabled = now().pattern === 'plain';
    menu.querySelector('output').textContent = `${now().size} px`;
  }
  function set(more, keep = true) {
    if (!project) return;
    project.canvas = { ...now(), ...more };
    paint();
    mark();
    changed();
    if (keep) save(project, project.canvas);
  }
  const show = (open) => { menu.hidden = !open; button.ariaExpanded = open; };
  button.onclick = () => show(menu.hidden);
  menu.onclick = (e) => {
    const b = e.target.closest('button');
    if (b) set('pattern' in b.dataset ? { pattern: b.dataset.pattern } : { color: b.dataset.color });
  };
  const size = menu.querySelector('input[type=range]');
  size.oninput = () => set({ size: Number(size.value) }, false);
  size.onchange = () => set({ size: Number(size.value) });
  const any = menu.querySelector('input[type=color]');
  any.oninput = () => set({ color: any.value }, false);
  any.onchange = () => set({ color: any.value });
  addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target) && e.target !== button) show(false); });
  return { use(next) { project = next; mark(); }, paint, ink, show };
}
