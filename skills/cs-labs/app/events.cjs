// Tells the browser hub when a lab gets a commit, over one event stream. As in the desktop app: a commit, not a save.
// Only each lab's git log is looked at, once a second, and only while a hub is open.
const fs = require('fs');
const path = require('path');

const EMPTY = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'; // git's empty tree, for a lab's first commit
const clients = new Set();
const watched = new Map(); // lab root -> how to stop watching it

function start(root, git) {
  const log = path.join(root, '.git', 'logs', 'HEAD');
  const text = (...args) => (git(root, ...args) || '').toString().trim();
  let head = text('rev-parse', 'HEAD');
  const look = () => {
    const next = text('rev-parse', 'HEAD');
    if (!next || next === head) return;
    const files = text('diff', '--name-only', '--no-renames', head || EMPTY, next).split('\n').filter(Boolean);
    head = next;
    const data = JSON.stringify({ paths: [log, ...files.map((f) => path.join(root, f))] });
    for (const res of clients) res.write(`data: ${data}\n\n`);
  };
  fs.watchFile(log, { interval: 1000 }, look);
  watched.set(root, () => fs.unwatchFile(log, look));
}

function stream(req, res, roots, git) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
  res.write(': listening\n\n');
  clients.add(res);
  for (const root of roots) if (!watched.has(root)) start(root, git);
  req.on('close', () => {
    clients.delete(res);
    if (clients.size) return;
    for (const stop of watched.values()) stop();
    watched.clear();
  });
}

module.exports = { stream };
