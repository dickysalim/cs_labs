#!/usr/bin/env node
// Updates the star counts of the curated skills. The commit each entry names is left as it is: move it only after
// reading what changed, because the install prompt sends people to that commit. Needs the gh command.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const file = path.join(__dirname, '..', 'ui', 'src', 'skills.json');
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const stars = new Map();
for (const skill of data.skills) {
  if (!stars.has(skill.repo)) stars.set(skill.repo, Number(execFileSync('gh', ['api', `repos/${skill.repo}`, '--jq', '.stargazers_count']).toString()));
  skill.stars = stars.get(skill.repo);
}
data.checked = new Date().toISOString().slice(0, 10);
fs.writeFileSync(file, `${JSON.stringify(data, null, 1)}\n`);
console.log(`${data.skills.length} skills, stars as of ${data.checked}`);
