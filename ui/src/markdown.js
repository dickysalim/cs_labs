// The Markdown an agent writes, as elements. Text only ever goes in as text, so nothing in it can run.
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

function inline(text) {
  const out = [];
  const marks = /`([^`]+)`|\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|(?<![\w*])\*([^*\n]+)\*(?![\w*])/g;
  let at = 0;
  for (const m of text.matchAll(marks)) {
    out.push(text.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[1]) out.push(el('code', { textContent: m[1] }));
    else if (m[2]) out.push(el('strong', {}, ...inline(m[2])));
    // only a web address becomes a link: a file path would lead nowhere from here
    else if (m[3]) out.push(/^https?:\/\//.test(m[4]) ? el('a', { href: m[4], target: '_blank', rel: 'noreferrer', textContent: m[3] }) : m[3]);
    else out.push(el('em', {}, ...inline(m[5])));
  }
  out.push(text.slice(at));
  return out;
}

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
const ITEM = /^\s*([-*]|\d+\.)\s+/;
const STARTS = /^(```|#{1,6}\s|\s*([-*]|\d+\.)\s|\||>)/;

export function markdown(source) {
  const lines = String(source).split('\n');
  const out = [];
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    if (!line.trim()) i++;
    else if (line.startsWith('```')) {
      const drawing = line.slice(3).trim() === 'svg';
      const code = [];
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) code.push(lines[i]);
      i++;
      // a drawing is shown as a picture: inside one, nothing runs and nothing is fetched
      out.push(drawing ? el('img', { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(code.join('\n'))}`, alt: 'Drawing' }) : el('pre', {}, el('code', { textContent: code.join('\n') })));
    } else if (/^#{1,6}\s/.test(line)) {
      out.push(el('h4', {}, ...inline(line.replace(/^#+\s+/, ''))));
      i++;
    } else if (line.startsWith('|') && /^\|?[\s:|-]+$/.test(lines[i + 1] || '')) {
      const row = (text, tag) => el('tr', {}, ...cells(text).map((c) => el(tag, {}, ...inline(c))));
      const table = el('table', {}, row(line, 'th'));
      for (i += 2; i < lines.length && lines[i].startsWith('|'); i++) table.append(row(lines[i], 'td'));
      out.push(el('div', { className: 'wide' }, table));
    } else if (ITEM.test(line)) {
      const list = el(/^\s*\d/.test(line) ? 'ol' : 'ul', {});
      for (; i < lines.length && ITEM.test(lines[i]); i++) list.append(el('li', {}, ...inline(lines[i].replace(ITEM, ''))));
      out.push(list);
    } else if (line.startsWith('>')) {
      const quote = [];
      for (; i < lines.length && lines[i].startsWith('>'); i++) quote.push(lines[i].replace(/^>\s?/, ''));
      out.push(el('blockquote', {}, ...inline(quote.join('\n'))));
    } else {
      const text = [line];
      for (i++; i < lines.length && lines[i].trim() && !STARTS.test(lines[i]); i++) text.push(lines[i]);
      out.push(el('p', {}, ...inline(text.join('\n'))));
    }
  }
  return out;
}
