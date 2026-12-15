// Checks a lab folder against guide/format.md.
//   node check_project.cjs <folder>          list what breaks the format
//   node check_project.cjs <folder> --add    check it, then add it to CS Labs
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const hub = require('./server.cjs');

const [folder, flag] = process.argv.slice(2);
if (!folder) { console.error('usage: node check_project.cjs <folder> [--add]'); process.exit(2); }
const root = path.resolve(folder);
const read = (name) => { try { return fs.readFileSync(path.join(root, name), 'utf8'); } catch { return ''; } };
const wrong = hub.problems(root);
const notes = [];

if (fs.existsSync(root)) {
  if (!read('AGENTS.md') && !read('CLAUDE.md')) wrong.push('there is no AGENTS.md or CLAUDE.md');
  if (!read('design_system.html')) wrong.push('there is no design_system.html');
  let top = '';
  try { top = execFileSync('git', ['-C', root, 'rev-parse', '--show-toplevel'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* not a repository */ }
  if (!top) wrong.push('it is not a git repository: run git init');
  else if (fs.realpathSync(top) !== fs.realpathSync(root)) wrong.push(`it sits inside the repository ${top}; a lab has its own, outside any other`);
  const ignored = read('.gitignore');
  for (const name of hub.problems(root).length ? [] : ['reference', 'generated_assets', '.cs-labs']) if (!ignored.includes(name)) wrong.push(`.gitignore does not list ${name}/`);
}
if (fs.existsSync(root) && !hub.problems(root).length) {
  const settings = JSON.parse(read('project.json'));
  const project = { ...settings, root, folders: settings.folders || ['.'], added: true };
  const found = hub.pages(project);
  const taken = new Map(); // number -> the page or concern that has it
  const majors = new Map();
  for (const page of found) {
    if (!page.number) continue;
    if (taken.has(page.number)) notes.push(`${page.path}: number ${page.number} is also ${taken.get(page.number)}`);
    taken.set(page.number, page.path);
    const concern = page.meta.concern;
    if (concern && majors.has(page.major) && majors.get(page.major) !== concern) notes.push(`${page.path}: concerns "${concern}" and "${majors.get(page.major)}" share number ${page.major}`);
    if (concern) majors.set(page.major, concern);
  }
  // the pile of generated files is flat: folders exist only in its config
  const pile = path.join(root, 'generated_assets');
  if (fs.existsSync(pile)) {
    for (const entry of fs.readdirSync(pile, { withFileTypes: true })) if (entry.isDirectory() && !entry.name.startsWith('.')) notes.push(`generated_assets/${entry.name}/: CS Labs does not show sub-folders; list the folder in the config instead`);
    try {
      const saved = JSON.parse(read('generated_assets/generated_assets_config.json') || '{}');
      for (const [name, value] of Object.entries(saved.files || {})) {
        if (!(saved.folders || []).includes(value?.folder)) notes.push(`generated_assets config: ${name} names a folder that is not in "folders"`);
        if (!fs.existsSync(path.join(pile, name))) notes.push(`generated_assets config: ${name} is not there`);
      }
    } catch { wrong.push('generated_assets_config.json is not valid JSON'); }
  }
  for (const page of found) {
    if (page.path === 'design_system.html') continue;
    const missing = ['concern', 'status', 'created', 'target', 'ask', 'summary'].filter((key) => !page.meta[key]);
    if (missing.length) notes.push(`${page.path}: missing lab:${missing.join(', lab:')}`);
    if (!page.canvas && page.path !== 'design_system.html') notes.push(`${page.path}: legacy, not built for the canvas (guide/pages.md)`);
    if (/["'(]\/(?!_lab\/|\/)[\w-]+\//.test(read(page.path))) notes.push(`${page.path}: has a path from the root; use a relative path`);
  }
}

for (const line of wrong) console.log(`WRONG  ${line}`);
for (const line of notes) console.log(`note   ${line}`);
if (wrong.length) process.exit(1);
if (flag === '--add') {
  try {
    const { name } = hub.addProject(root);
    console.log(`added ${name} to CS Labs`);
  } catch (error) {
    console.log(`WRONG  ${error.message}`);
    process.exit(1);
  }
} else console.log('ok');
