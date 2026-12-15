// Reads a Claude session's own record, so the chat in CS Labs shows what the Claude apps show: what the person
// typed, what the agent said, and one line for each thing it did. Read only.
const fs = require('fs');
const os = require('os');
const path = require('path');

const TAIL = 2 * 1024 * 1024; // the recent end of a long record is enough
const found = new Map(), parsed = new Map();

function recordOf(id, home = os.homedir()) {
  if (!/^[\w-]+$/.test(id || '')) return '';
  const known = found.get(`${home} ${id}`);
  if (known && fs.existsSync(known)) return known;
  try {
    const projects = path.join(home, '.claude', 'projects');
    const file = fs.readdirSync(projects).map((dir) => path.join(projects, dir, `${id}.jsonl`)).find((f) => fs.existsSync(f)) || '';
    if (file) found.set(`${home} ${id}`, file);
    return file;
  } catch { return ''; }
}

function tail(file, size) {
  const start = Math.max(0, size - TAIL);
  const buffer = Buffer.alloc(size - start);
  const handle = fs.openSync(file, 'r');
  try { fs.readSync(handle, buffer, 0, buffer.length, start); } finally { fs.closeSync(handle); }
  const lines = buffer.toString('utf8').split('\n');
  return start ? lines.slice(1) : lines;
}

const QUIET = /(update_plan|TodoWrite|ToolSearch|SubagentHandback)$/;
const clip = (value, max) => String(value ?? '').slice(0, max);
const typed = (content) => (Array.isArray(content) ? content.filter((b) => b.type === 'text').map((b) => b.text).join('\n') : String(content ?? ''))
  .replace(/<system-reminder[\s\S]*?<\/system-reminder[^>]*>/g, '').trim();

// one line for a thing the agent did
function step(name, input = {}) {
  const tool = name.split('__').pop();
  const about = input.description || input.file_path?.split('/').pop() || input.pattern || input.query || input.url || input.skill || input.action || '';
  return clip(about ? `${tool} · ${about}` : tool, 200);
}

function items(entry, n) {
  const at = Date.parse(entry.timestamp) || 0;
  const key = entry.uuid || `${at}-${n}`;
  if (entry.isSidechain || entry.isMeta || entry.isCompactSummary) return [];
  const person = (content, origin) => {
    const text = typed(content);
    // what a person typed; not the notes the app writes in their place
    return text && (origin ? origin.kind === 'human' : !text.startsWith('<')) ? [{ key, at, from: 'user', text: clip(text, 20000) }] : [];
  };
  if (entry.type === 'attachment' && entry.attachment?.type === 'queued_command') return person(entry.attachment.prompt, entry.attachment.origin);
  if (entry.type === 'user') return person(entry.message?.content, entry.origin);
  if (entry.type !== 'assistant' || !Array.isArray(entry.message?.content)) return [];
  return entry.message.content.flatMap((b, i) => {
    const id = `${key}-${i}`;
    if (b.type === 'text' && b.text.trim()) return [{ key: id, at, from: 'agent', text: clip(b.text.trim(), 20000) }];
    // the chat's own plumbing is not something the person needs to watch
    if (b.type !== 'tool_use' || QUIET.test(b.name) || /cs-labs\/app\/chat\.cjs/.test(b.input?.command || '')) return [];
    if (/wrap_up$/.test(b.name)) return [{ key: id, at, from: 'note', text: [b.input?.recap, b.input?.ask].filter(Boolean).join('\n\n') }];
    if (b.name === 'AskUserQuestion') return [{ key: id, at, from: 'note', text: `${(b.input?.questions || []).map((q) => q.question).join('\n')}\n\nAnswer this one in the Claude app.` }];
    return [{ key: id, at, from: 'tool', text: step(b.name, b.input) }];
  });
}

// { items, working } for a session, or null when it has no record on this computer
function mirror(id, home) {
  const file = recordOf(id, home);
  if (!file) return null;
  let stat;
  try { stat = fs.statSync(file); } catch { return null; }
  const version = `${stat.size} ${stat.mtimeMs}`;
  let kept = parsed.get(file);
  if (kept?.version !== version) {
    const entries = tail(file, stat.size).flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
    const last = entries.filter((e) => (e.type === 'assistant' || e.type === 'user') && !e.isSidechain).at(-1);
    kept = { version, items: entries.flatMap(items).slice(-200), open: !!last && !(last.type === 'assistant' && last.message?.stop_reason === 'end_turn') };
    parsed.set(file, kept);
  }
  return { items: kept.items, working: kept.open && Date.now() - stat.mtimeMs < 120000 };
}

module.exports = { mirror, recordOf };
