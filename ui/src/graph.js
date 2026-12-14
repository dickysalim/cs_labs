// Lays commits (newest first, children before parents) into branch lanes. Lane 0 is the checked-out branch,
// starting at the "Current file" row. Each row gets the line segments that cross it.
export function lanes(commits, tip) {
  let open = [tip || null];
  const rows = [{ lane: 0, through: [], into: [], out: tip ? [0] : [] }];
  for (const commit of commits) {
    const before = [...open];
    let lane = before.indexOf(commit.hash);
    if (lane < 0) lane = open.indexOf(null) < 0 ? open.length : open.indexOf(null);
    const into = before.flatMap((hash, i) => (hash === commit.hash ? [i] : []));
    into.forEach((i) => { open[i] = null; });
    open[lane] = null;
    const out = commit.parents.map((parent, n) => {
      // the first parent keeps the commit's own lane (so a branch stays one straight line until it forks)
      let i = n === 0 ? lane : open.indexOf(parent);
      if (i < 0) i = open.indexOf(null) < 0 ? open.length : open.indexOf(null);
      open[i] = parent;
      return i;
    });
    const through = before.flatMap((hash, i) => (hash && hash !== commit.hash ? [i] : []));
    rows.push({ lane, through, into, out });
  }
  return { rows, width: Math.max(1, ...rows.flatMap((r) => [r.lane, ...r.through, ...r.into, ...r.out].map((i) => i + 1))) };
}

const x = (lane) => 16 + lane * 14;
const line = (lane, x1, y1, x2, y2) => `<line class="l${lane % 5}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
// one row of the drawing: the dot sits 18px down, and lanes change over the 18px under it
export const draw = ({ lane, through, into, out }, hollow) => `<svg class="graph" aria-hidden="true">${[
  ...through.map((i) => line(i, x(i), 0, x(i), '100%')),
  ...into.map((i) => line(i, x(i), 0, x(lane), 18)),
  ...out.map((i) => line(i, x(lane), 18, x(i), 36) + line(i, x(i), 36, x(i), '100%')),
].join('')}<circle class="l${lane % 5}${hollow ? ' hollow' : ''}" cx="${x(lane)}" cy="18" r="5"/></svg>`;
