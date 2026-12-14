// Makes a small sample lab, with its own git history, for a made-up plant care app.
//   node make.cjs <new folder>
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const [target] = process.argv.slice(2);
if (!target) { console.error('usage: node make.cjs <new folder>'); process.exit(2); }
const root = path.resolve(target);
if (fs.existsSync(root)) { console.error(`${root} is already there`); process.exit(1); }
const write = (rel, body) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), body); };
const git = (...args) => execFileSync('git', ['-C', root, '-c', 'user.name=CS Labs sample', '-c', 'user.email=sample@example.com', ...args], { stdio: 'ignore' });
const commit = (message) => { git('add', '-A'); git('commit', '-qm', message); };

const page = ({ title, concern, summary, screens }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<meta name="lab:concern" content="${concern}">
<meta name="lab:status" content="open">
<meta name="lab:created" content="${new Date().toLocaleDateString('en-CA')}">
<meta name="lab:target" content="Pocket Garden app">
<meta name="lab:ask" content="Show ${title.toLowerCase()} for the sample.">
<meta name="lab:summary" content="${summary}">
<link rel="stylesheet" href="/_lab/lab.css">
<style>.g{box-sizing:border-box;height:100%;padding:64px 28px;display:flex;flex-direction:column;gap:14px;background:#f4f7f0;color:#1f3a2b;font:16px system-ui}.g h3{margin:0;font-size:28px}.g b{padding:18px;border-radius:14px;background:#fff}.g button{margin-top:auto;padding:16px;border:0;border-radius:14px;background:#2f6b47;color:#fff;font:600 16px system-ui}</style>
</head>
<body>
<section class="lab-screen">
  <header class="lab-head"><div><h1>${title}</h1><p>${summary}</p></div><div></div></header>
  <div class="lab-row">
${screens.map(([name, body], i) => `    <div class="lab-item"><div><h2>${i + 1} · ${name}</h2></div><div class="lab-device"><div class="lab-phone"><div class="g">${body}</div></div></div></div>`).join('\n')}
  </div>
</section>
<script src="/_lab/lab.js"></script>
</body>
</html>
`;

write('project.json', JSON.stringify({ format: 1, id: `${Math.floor(Date.now() / 1000)}_pocket-garden`, name: 'Pocket Garden' }, null, 2) + '\n');
write('AGENTS.md', '# Pocket Garden\n\nWhat we are working on: a made-up plant care app, to try CS Labs.\n');
write('CLAUDE.md', '@AGENTS.md\n');
write('design_system.html', fs.readFileSync(path.join(__dirname, '../skills/cs-labs/app/template/design_system.html')));
write('.gitignore', 'reference/*\n!reference/reference_config.json\ngenerated_assets/*\n!generated_assets/generated_assets_config.json\n.cs-labs/\n');
write('parked.md', '## Watering reminders\n2026-01-01\nDecide later how often the app reminds.\n');

const home = 'pages/01_home/01-1_today.html';
const today = (summary, ...screens) => write(home, page({ title: 'Today', concern: 'Home', summary, screens }));
const list = '<h3>Today</h3><b>Monstera · water</b><b>Basil · move to sun</b><b>Fern · mist</b><button>Done for today</button>';
git('init', '-q', '-b', 'main') ;
today('A plain list of what needs care.', ['List', list]);
commit('Round 1: a plain list');
today('The list, and one plant at a time.', ['List', list], ['One at a time', '<h3>Monstera</h3><b>Needs water. Last watered 6 days ago.</b><button>Watered</button>']);
commit('Round 2: add one plant at a time');
today('The list now says how many are left.', ['List', list.replace('<h3>Today</h3>', '<h3>3 left today</h3>')], ['One at a time', '<h3>Monstera</h3><b>Needs water. Last watered 6 days ago.</b><button>Watered</button>']);
commit('Round 3: show how many are left');
write('pages/02_plants/02-1_add_plant.html', page({ title: 'Add a plant', concern: 'Plants', summary: 'Two ways to add one.', screens: [['By name', '<h3>Add a plant</h3><b>Type its name</b><button>Add</button>'], ['By photo', '<h3>Add a plant</h3><b>Take a photo of a leaf</b><button>Open camera</button>']] }));
commit('Add a plant: by name or photo');

execFileSync(process.execPath, [path.join(__dirname, '../skills/cs-labs/app/check_project.cjs'), root, '--add'], { stdio: 'inherit' });
