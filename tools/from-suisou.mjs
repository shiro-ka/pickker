const ATTR = {
  'theme': ':root',
  'theme~fjord': ':root',
  'body': 'body',
  'text~typeset': '.typeset',
  'text~toc': '.toc',
  'text~clamp-2': '.clamp-2',
  'text': ':is(.typeset, .toc, .clamp-2)',
  'button': '.button',
  'button~icon': '.button-icon',
  'button~outline': '.button-outline',
  'tray=': '.panel',
  'tray=link': '.panel-link',
  'tray=stretch': '.panel-stretch',
  'tray=bleed': '.panel-bleed',
  'tray~drawer': '.drawer',
  'tray~right': '',
  'tray~m:dock': '.dock',
  'tray': ':is(.panel, .panel-link, .drawer)',
  'item~media': '.media',
  'item~media-content': '.media-content',
  'item~media-tail': '.media-tail',
  'item~field': '.field',
  'item~tag': '.tag',
  'item~notice': '.notice',
  'item': ':is(.media, .media-content, .media-tail, .field, .tag, .notice)',
  'layout~carousel': '.carousel',
  'layout': '.carousel',
  '~container-l': '.container',
};

const SKIP = [/:not\(:root/, /\[aria-busy/, /\b(checkbox|radio)\b/, /progress:not\(:indeterminate\)/, /aria-invalid/, /:dir\(/, /\bselect\b/, /:disabled|aria-disabled/, /aria-pressed/];

const endString = (s, i) => {
  const q = s[i];
  for (let j = i + 1; j < s.length; j++) {
    if (s[j] === '\\') j++;
    else if (s[j] === q) return j + 1;
  }
  throw new Error('閉じていない文字列');
};

export const parse = s => {
  let i = 0;
  const block = () => {
    const out = [];
    let buf = '';
    while (i < s.length) {
      const c = s[i];
      if (c === '"' || c === "'") { const j = endString(s, i); buf += s.slice(i, j); i = j; continue; }
      if (c === '/' && s[i + 1] === '*') { i = s.indexOf('*/', i + 2) + 2; continue; }
      if (c === '{') { i++; const head = buf.trim(); buf = ''; out.push({ head, kids: block() }); continue; }
      if (c === '}') { i++; if (buf.trim()) out.push({ decl: buf.trim() }); return out; }
      if (c === ';') { i++; if (buf.trim()) out.push({ decl: buf.trim() }); buf = ''; continue; }
      buf += c; i++;
    }
    if (buf.trim()) out.push({ decl: buf.trim() });
    return out;
  };
  return block();
};

const splitTop = s => {
  const parts = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'") { i = endString(s, i) - 1; continue; }
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) { parts.push(s.slice(start, i)); start = i + 1; }
  }
  parts.push(s.slice(start));
  return parts.map(p => p.trim());
};

const closeOf = (s, i, open, close) => {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '"' || s[j] === "'") { j = endString(s, j) - 1; continue; }
    if (s[j] === open) depth++;
    else if (s[j] === close && --depth === 0) return j;
  }
  throw new Error(`閉じていない ${open}: ${s}`);
};

const FAIL = Symbol('fail');
const seen = new Set();

const mapComplex = sel => {
  let out = '';
  for (let i = 0; i < sel.length;) {
    if (sel.startsWith('[data-suisou', i)) {
      const j = closeOf(sel, i, '[', ']');
      const m = sel.slice(i, j + 1).match(/^\[data-suisou(?:-([a-z]+))?(?:([~*^|$]?=)"([^"]*)")?\]$/);
      if (!m) throw new Error(`読めない属性: ${sel.slice(i, j + 1)}`);
      const key = (m[1] || '') + (m[2] ? (m[2] === '~=' ? '~' : m[2]) + m[3] : '');
      if (!(key in ATTR)) return FAIL;
      seen.add(key);
      out += ATTR[key];
      i = j + 1;
      continue;
    }
    const pseudo = sel.slice(i).match(/^:(is|where|not|has)\(/);
    if (pseudo) {
      const open = i + pseudo[0].length - 1;
      const j = closeOf(sel, open, '(', ')');
      const alts = splitTop(sel.slice(open + 1, j)).map(mapComplex);
      const kept = alts.filter(a => a !== FAIL);
      const name = pseudo[1];
      if (name === 'not') {
        if (kept.includes('')) return FAIL;
        if (kept.length) out += `:not(${kept.join(', ')})`;
      } else {
        if (!kept.length) return FAIL;
        if (!kept.includes('') || name === 'has') out += `:${name}(${kept.join(', ')})`;
      }
      i = j + 1;
      continue;
    }
    if (sel[i] === '"' || sel[i] === "'") { const j = endString(sel, i); out += sel.slice(i, j); i = j; continue; }
    out += sel[i++];
  }
  return SKIP.some(r => r.test(out)) ? FAIL : out;
};

export const mapSelector = sel => {
  const kept = splitTop(sel.replace(/\s+/g, ' ')).map(mapComplex).filter(s => s !== FAIL && s !== '');
  return kept.length ? kept.join(', ') : null;
};

const rename = s => s.replace(/--suisou-/g, '--').replace(/\bsuisou-/g, '');

const DROP_AT = /^@media print\b/;

const transform = nodes => nodes.flatMap(n => {
  if (n.decl !== undefined) return [{ decl: rename(n.decl) }];
  if (n.head.startsWith('@')) {
    if (DROP_AT.test(n.head)) return [];
    const kids = transform(n.kids);
    return kids.length ? [{ head: rename(n.head), kids }] : [];
  }
  const head = mapSelector(n.head);
  return head ? [{ head, kids: transform(n.kids) }] : [];
});

const serialize = (nodes, indent = '') => nodes.map(n => {
  if (n.decl !== undefined) return `${indent}${n.decl};`;
  if (!n.kids.length) return `${indent}${n.head} {}`;
  return `${indent}${n.head} {\n${serialize(n.kids, indent + '  ')}\n${indent}}`;
}).join('\n');

const pruneUnused = nodes => {
  let text = serialize(nodes);
  const named = n => n.head && n.head.match(/^@(keyframes|property)\s+([\w-]+)/);
  let changed = true;
  while (changed) {
    changed = false;
    nodes = nodes.filter(n => {
      const m = named(n);
      if (!m) return true;
      const others = text.split(serialize([n])).join('');
      const used = new RegExp(`(^|[^\\w-])${m[2].replace(/[-]/g, '\\-')}($|[^\\w-])`).test(others);
      if (!used) changed = true;
      return used;
    });
    text = serialize(nodes);
  }
  return nodes;
};

export const fromSuisou = css => {
  seen.clear();
  const nodes = pruneUnused(transform(parse(css)).filter(n => !(n.decl && n.decl.startsWith('@import'))));
  const out = serialize(nodes) + '\n';
  const gone = Object.keys(ATTR).filter(k => !seen.has(k));
  if (gone.length) throw new Error(`Suisou に無くなった属性: ${gone.join(', ')} (tools/from-suisou.mjs の ATTR を直すこと)`);
  if (/suisou/i.test(out)) throw new Error('Suisou から作った CSS に suisou が残っている');
  return out;
};
