// The chat between the person in CS Labs and the agents working in a lab. The app writes what the person types
// into the lab's .cs-labs/ (kept out of git); each agent waits for its messages here and answers.
//   node chat.cjs wait <lab folder>          blocks until there is a new message, prints it, exits
//   node chat.cjs reply <lab folder> < text  answers
// An agent goes by its session's name; --as <name> says it for one that has none here.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { mirror, recordOf } = require('./mirror.cjs');

const MAX = 8000;
const BEAT = 2000; // how often a waiting agent says it is there
const AWAY = 30 * 60 * 1000; // an agent stays in the list this long while it works on something
const at = (root, ...file) => path.join(root, '.cs-labs', ...file);
const read = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return ''; } };
// a name is also a file name; '*' alone means everyone
const okName = (name) => typeof name === 'string' && name !== '*' && /^[^./\\\x00-\x1f][^/\\\x00-\x1f]{0,59}$/.test(name);

// the name the Claude apps show for this session, from the session's own record: the one the user gave, else
// the one Claude made up
function sessionName(home = os.homedir(), id = process.env.CLAUDE_CODE_SESSION_ID) {
  const record = read(recordOf(id, home));
  const found = {};
  for (const line of record.split('\n')) {
    if (!/"type":"(custom|ai)-title"/.test(line)) continue;
    try {
      const entry = JSON.parse(line);
      if (entry.type === 'custom-title') found.custom = entry.customTitle;
      if (entry.type === 'ai-title') found.ai = entry.aiTitle;
    } catch { /* half written */ }
  }
  return String(found.custom || found.ai || '').replace(/[/\\\x00-\x1f]+/g, '-').replace(/^[.\s]+/, '').slice(0, 60).trim();
}

function messages(root) {
  return read(at(root, 'chat.jsonl')).split('\n').flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
}

// each agent has one file: its age says when it last waited; inside, the last message it was given, and the
// waiting process while there is one
const state = (file) => { try { return JSON.parse(read(file)); } catch { return {}; } };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
function agents(root) {
  let names = [];
  try { names = fs.readdirSync(at(root, 'chat_agents')); } catch { /* nobody yet */ }
  return names.filter(okName).sort().flatMap((name) => {
    try {
      const file = at(root, 'chat_agents', name);
      const age = Date.now() - fs.statSync(file).mtimeMs;
      const { pid } = state(file);
      return age < AWAY ? [{ name, listening: age < BEAT * 3 && !!pid && alive(pid) }] : [];
    } catch { return []; }
  });
}

// what the person pointed at, kept to a size. It comes out of a page, so it is data about it, nothing more
function pointed(picks) {
  const cut = (value, max) => String(value ?? '').slice(0, max);
  const numbers = (value) => value && Object.fromEntries(['x', 'y', 'w', 'h'].filter((k) => Number.isFinite(value[k])).map((k) => [k, value[k]]));
  return (Array.isArray(picks) ? picks : []).slice(0, 8).map((p) => ({
    label: cut(p?.label, 100),
    elements: (Array.isArray(p?.elements) ? p.elements : []).slice(0, 6).map((n) => ({ selector: cut(n?.selector, 300), text: cut(n?.text, 120), html: cut(n?.html, 400) })),
    ...(p?.shape === 'free' && { shape: 'free' }),
    ...(p?.area && { area: numbers(p.area) }),
    ...(p?.view && { view: numbers(p.view) }),
    ...(/^[0-9a-f]{7,40}$/.test(p?.commit) && { commit: p.commit }),
  }));
}

// `to` from the person: an agent's name, '*' for all in the list, or nothing for whoever listens first
function post(root, from, value, more = {}) {
  const picks = pointed(more.picks);
  const text = String(value ?? '').trim().slice(0, MAX) || (picks.length ? 'Look at what I pointed at.' : '');
  if (!text) return { error: 'empty message' };
  const last = messages(root).at(-1)?.id || 0;
  const message = { id: Math.max(Date.now(), last + 1), from, text, ...more };
  if (picks.length) message.picks = picks;
  else delete message.picks;
  if (from === 'user') message.to = more.to === '*' ? agents(root).map((a) => a.name) : [more.to].filter(okName);
  fs.mkdirSync(at(root), { recursive: true });
  fs.appendFileSync(at(root, 'chat.jsonl'), JSON.stringify(message) + '\n');
  return { ok: true };
}

// What the drawer shows. For one Claude session: its conversation, with what was typed here put in its place.
// For everyone, or an agent with no record here: the messages of the chat itself.
function chat(root, who, home) {
  const list = agents(root);
  const one = who === '*' ? null : list.find((a) => a.name === who) || list.find((a) => a.listening) || list[0];
  const sent = messages(root);
  const plain = (m) => ({ key: String(m.id), at: m.id, from: m.from, name: m.name, to: m.to, page: m.page, picks: m.picks?.map((p) => p.label), text: m.text });
  const session = one && mirror(state(at(root, 'chat_agents', one.name)).session, home);
  if (!session) return { agents: list, who: one?.name || who || '', items: sent.slice(-200).map(plain), working: false };
  const since = session.items[0]?.at || 0;
  const here = sent.filter((m) => m.from === 'user' && m.id >= since && (m.to?.length ? m.to.includes(one.name) : read(at(root, 'chat_claimed', String(m.id))) === one.name));
  return { agents: list, who: one.name, items: [...session.items, ...here.map(plain)].sort((a, b) => a.at - b.at).slice(-200), working: session.working };
}

// the person ends the listening from the app: the agent hears it now, or the next time it waits
function stop(root, who) {
  const names = who === '*' ? agents(root).map((a) => a.name) : [who].filter(okName);
  fs.mkdirSync(at(root, 'chat_stop'), { recursive: true });
  for (const name of names) {
    fs.writeFileSync(at(root, 'chat_stop', name), '');
    fs.rmSync(at(root, 'chat_agents', name), { force: true });
  }
  return { ok: true };
}

// a stop that was asked for lately and not yet heard
function stopped(root, name) {
  const file = at(root, 'chat_stop', name);
  try {
    const age = Date.now() - fs.statSync(file).mtimeMs;
    fs.rmSync(file, { force: true });
    return age < AWAY;
  } catch { return false; }
}

// a message for nobody in particular goes to one agent only: the first to make its mark
function claim(root, id, name) {
  fs.mkdirSync(at(root, 'chat_claimed'), { recursive: true });
  try { fs.writeFileSync(at(root, 'chat_claimed', String(id)), name, { flag: 'wx' }); return true; } catch { return false; }
}

// said with every message, so the agent does the right thing even if it forgot the guide
const HOW = {
  mirrored: 'This is the user, typing in CS Labs. Handle it like any message in this session: do the work and answer here as you normally would. CS Labs shows this session, so do not run `reply` and do not say you replied anywhere. Then wait again.',
  other: 'This is the user, typing in CS Labs. Do the work, answer with `reply`, then wait again.',
};
const mirrored = () => !!recordOf(process.env.CLAUDE_CODE_SESSION_ID);

module.exports = { chat, post, stop, messages, agents, sessionName };

function wait(root, name) {
  const started = process.ppid;
  const mine = at(root, 'chat_agents', name);
  if (agents(root).some((a) => a.name === name && a.listening)) {
    console.error(`"${name}" is already listening: pick another name`);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(mine), { recursive: true });
  const look = () => {
    // whoever started the wait is gone: leave the messages for the next one
    if (process.ppid !== started) process.exit(1);
    if (stopped(root, name)) {
      fs.rmSync(mine, { force: true });
      return console.log(JSON.stringify({ stopped: true, note: 'The user stopped the chat from CS Labs. Do not wait again unless they ask.' }));
    }
    const seen = state(mine).seen || 0;
    const fresh = messages(root).filter((m) => m.from === 'user' && (m.to?.length ? m.to.includes(name) && m.id > seen : claim(root, m.id, name)));
    fs.writeFileSync(mine, JSON.stringify({ seen: Math.max(seen, ...fresh.map((m) => m.id)), pid: fresh.length ? undefined : process.pid, session: process.env.CLAUDE_CODE_SESSION_ID }));
    if (fresh.length) return console.log([...fresh, { note: HOW[mirrored() ? 'mirrored' : 'other'] }].map((m) => JSON.stringify(m)).join('\n'));
    setTimeout(look, BEAT / 2);
  };
  look();
}

if (require.main === module) {
  const [what, folder, flag, given] = process.argv.slice(2);
  const name = given || sessionName() || 'Agent';
  const root = folder && path.resolve(folder);
  if (!['wait', 'reply'].includes(what) || !root || !fs.existsSync(path.join(root, 'project.json')) || (flag && flag !== '--as') || !okName(name)) {
    console.error('usage: node chat.cjs wait|reply <lab folder> [--as <name>]');
    process.exit(2);
  }
  if (what === 'wait') wait(root, name);
  else if (mirrored()) console.log('Not sent: CS Labs already shows this session. Write your answer here, as your normal reply.');
  else {
    const answer = post(root, 'agent', fs.readFileSync(0, 'utf8'), { name });
    if (answer.error) { console.error(answer.error); process.exit(1); }
    console.log('sent');
  }
}
