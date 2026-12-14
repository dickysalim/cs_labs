// Copies the app to ~/.cs-labs/app, a fixed place: the desktop app and every agent run it from there.
// Run again after an update.   node setup.cjs
const fs = require('fs');
const os = require('os');
const path = require('path');

const to = path.join(os.homedir(), '.cs-labs', 'app');
if (path.resolve(__dirname) === to) { console.log('already in place'); process.exit(0); }
if (Number(process.versions.node.split('.')[0]) < 18) { console.error('CS Labs needs Node 18 or later'); process.exit(1); }
try { require('child_process').execFileSync('git', ['--version'], { stdio: 'ignore' }); } catch { console.error('CS Labs needs git'); process.exit(1); }
fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(__dirname, to, { recursive: true });
console.log(`CS Labs is in ${to}\nOpen it with: node "${path.join(to, 'server.cjs')}"`);
