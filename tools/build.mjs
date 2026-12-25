#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, rmSync, renameSync, readdirSync, cpSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fromSuisou } from './from-suisou.mjs';

const ONLINE_BASE = 'https://pickker.shiro-ka.workers.dev';

const args = process.argv.slice(2);
const unknown = args.filter(a => a !== '--check' && a !== '--update-suisou');
if (unknown.length) {
  console.error(`✗ 知らない引数: ${unknown.join(' ')} (使えるのは --check と --update-suisou だけ)`);
  process.exit(1);
}
const CHECK = args.includes('--check');
const UPDATE_SUISOU = args.includes('--update-suisou');
const SUISOU_URL = 'https://suisou.pages.dev/v3/suisou.css';

const at = p => fileURLToPath(new URL('../' + p, import.meta.url));
const read = (dir, name) => readFileSync(at(dir + name), 'utf8');
const readAsset = (dir, name) => {
  const s = read(dir, name);
  if (/<\/(script|style)/i.test(s)) throw new Error(`${dir + name} に </script か </style がある (埋め込むとそこで切れる)`);
  return s;
};
const SHARED = ['theme.xml', 'app.js', 'early.js', 'feed.js', 'related.js'];
const SHARED_MARK = /^[ \t]*(?:\/\/@@(css|suisou|end)|<!--@@(css|suisou|end)-->)[ \t]*$/;
const COMMON = Object.fromEntries(readFileSync(at('shared/common.js'), 'utf8').split('\n').filter(Boolean).map(line => {
  const m = line.match(/^const (\w+) = /);
  if (!m) throw new Error(`shared/common.js は1行に const を1つずつ書く: ${line.slice(0, 40)}`);
  return [m[1], line];
}));
const SHARED_USE = /^([ \t]*)\/\/@@use (\w+)(?=\n?$)/;
const splitShared = (name, target) => {
  let mode = null;
  const out = readFileSync(at('shared/' + name), 'utf8').split(/(?<=\n)/).filter((line, i) => {
    const m = line.replace(/\n$/, '').match(SHARED_MARK);
    if (!m) return mode === null || mode === target;
    const kind = m[1] || m[2];
    if ((kind === 'end') === (mode === null)) throw new Error(`shared/${name}:${i + 1} の @@${kind} の対応が取れていない`);
    mode = kind === 'end' ? null : kind;
    return false;
  });
  if (mode !== null) throw new Error(`shared/${name} の @@${mode} が閉じていない`);
  return out.map(line => line.replace(SHARED_USE, (_, indent, key) => {
    if (!COMMON[key]) throw new Error(`shared/${name} の @@use ${key} が shared/common.js に無い`);
    return indent + COMMON[key];
  })).join('');
};
const cssFrom = suisou => `@layer base {\n${fromSuisou(suisou)}${readFileSync(at('src/base.css'), 'utf8')}}\n\n${readFileSync(at('src/site.css'), 'utf8')}`;
const liveSuisou = (() => {
  try { return execFileSync('curl', ['-sf', '-L', '--max-time', '15', SUISOU_URL], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; }
})();
if (UPDATE_SUISOU) {
  if (!liveSuisou) throw new Error(`${SUISOU_URL} を取れなかった`);
  writeFileSync(at('src/suisou.css'), liveSuisou);
}
const sharedOutputs = {
  ...Object.fromEntries(SHARED.flatMap(name => [['src/' + name, splitShared(name, 'css')], ['suisou/' + name, splitShared(name, 'suisou')]])),
  'src/style.css': cssFrom(readFileSync(at('src/suisou.css'), 'utf8')),
};
for (const [file, s] of Object.entries(sharedOutputs)) {
  if (existsSync(at(file)) && readFileSync(at(file), 'utf8') === s) continue;
  if (CHECK) {
    console.error(`✗ ${file} が元と一致しない。shared/ か src/base.css・src/site.css・src/suisou.css を直して node tools/build.mjs で作り直すこと。`);
    process.exit(1);
  }
  writeFileSync(at(file), s);
  console.log(`✓ ${file} を元から生成`);
}
if (liveSuisou === null) console.log(`・${SUISOU_URL} を取れなかったので、Suisou の更新は見ていない`);
else if (liveSuisou === readFileSync(at('src/suisou.css'), 'utf8')) console.log('✓ src/suisou.css は公開中の Suisou と同じ');
else {
  const dir = mkdtempSync(tmpdir() + '/pickker-suisou-');
  writeFileSync(dir + '/now.css', sharedOutputs['src/style.css']);
  writeFileSync(dir + '/next.css', cssFrom(liveSuisou));
  let d = '';
  try { execFileSync('git', ['diff', '--no-index', '--no-color', '-U1', 'now.css', 'next.css'], { cwd: dir, encoding: 'utf8' }); } catch (e) { d = e.stdout; }
  rmSync(dir, { recursive: true, force: true });
  console.log(d ? `! 公開中の Suisou が src/suisou.css より新しい。取り込むと src/style.css はこう変わる (取り込むなら node tools/build.mjs --update-suisou):\n${d}` : '! 公開中の Suisou は src/suisou.css と違うが、src/style.css は変わらない');
}
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const asciiJS = s => s.replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const asciiCSS = (s, name) => {
  if (/[^\x00-\x7f]/.test(s)) throw new Error(`${name} に ASCII 以外の文字がある (全部入りの XML に埋め込むと Blogger が書き換える)`);
  return s;
};
const indented = (s, indent) => esc(s.replace(/\n+$/, '')).split('\n').map(l => l ? indent + l : '').join('\n');

const MARKER = /^([ \t]*)@@(STYLE|SCRIPT):([\w./-]+)@@[ \t]*$/gm;
const INLINE = /^([ \t]*)@@INLINE:([\w./-]+)@@[ \t]*$/gm;
const assetsOf = dir => [...read(dir, 'theme.xml').matchAll(MARKER)].map(m => m[3]);

const versionOf = files => createHash('sha256').update(files.map(([name, s]) => name + '\0' + s).join('\0')).digest('hex').slice(0, 10);
const VERSION = versionOf(assetsOf('suisou/').map(name => [name, readAsset('suisou/', name)]));
const VERSION_DIR = /^[0-9a-f]{10}$/;
const VERSION_URL = /workers\.dev\/([0-9a-f]{10})\//;
const LEGACY_ROOT = 'ccd613a1e4';

const git = (...a) => execFileSync('git', ['-C', at(''), ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
const shippedVersions = () => {
  const found = new Map();
  for (const c of git('rev-list', 'HEAD', '--', 'suisou/').split('\n').filter(Boolean)) {
    let online;
    try { online = git('show', `${c}:suisou/pickker-suisou-online.xml`); } catch { continue; }
    const v = online.match(VERSION_URL)?.[1];
    if (!v) continue;
    if (found.has(v)) continue;
    const names = [...git('show', `${c}:suisou/theme.xml`).matchAll(MARKER)].map(m => m[3]);
    const files = names.map(name => [name, git('show', `${c}:suisou/${name}`)]);
    if (versionOf(files) !== v) throw new Error(`${c.slice(0, 7)} の online の XML は ${v} を読むが、そのコミットの suisou から組むと ${versionOf(files)} になる`);
    found.set(v, files);
  }
  return found;
};

const render = {
  inline: {
    STYLE: (dir, i, name) => `${i}<style>\n${indented(asciiCSS(readAsset(dir, name), name), i + '  ')}\n${i}</style>`,
    SCRIPT: (dir, i, name) => `${i}<script>\n${i}//&lt;![CDATA[\n${indented(asciiJS(readAsset(dir, name)), i)}\n${i}//]]&gt;\n${i}</script>`,
  },
  online: {
    STYLE: (dir, i, name) => `${i}<link href='${ONLINE_BASE}/${VERSION}/${name}' rel='stylesheet'/>`,
    SCRIPT: (dir, i, name) => `${i}<script src='${ONLINE_BASE}/${VERSION}/${name}'></script>`,
  },
};

const build = (dir, mode) => {
  const xml = read(dir, 'theme.xml')
    .replace(INLINE, (_, indent, name) => render.inline.SCRIPT(dir, indent, name))
    .replace(MARKER, (_, indent, kind, name) => render[mode][kind](dir, indent, name));
  if (/@@[A-Z]+:/.test(xml)) throw new Error('展開されなかった @@…@@ がある (1行に単独で書くこと)');
  return xml;
};

const outputs = {
  'pickker.xml': build('src/', 'inline'),
  'suisou/pickker-suisou.xml': build('suisou/', 'inline'),
  'suisou/pickker-suisou-online.xml': build('suisou/', 'online'),
};
if (/suisou/i.test(outputs['pickker.xml'])) throw new Error('pickker.xml に suisou が入っている');

const lint = file => {
  try {
    execFileSync('xmllint', ['--noout', file], { stdio: 'inherit' });
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    execFileSync('python3', ['-c', 'import sys,xml.dom.minidom; xml.dom.minidom.parse(sys.argv[1])', file], { stdio: 'inherit' });
  }
};

if (CHECK) {
  let ok = true;
  for (const [file, xml] of Object.entries(outputs)) {
    if (readFileSync(at(file), 'utf8') !== xml) {
      console.error(`✗ ${file} が原本と一致しない。node tools/build.mjs で作り直すこと。`);
      ok = false;
    }
  }
  if (!ok) process.exit(1);
  console.log(`✓ ${Object.keys(outputs).join(' / ')} は原本と一致している`);
  for (const file of Object.keys(outputs)) lint(at(file));
} else {
  const tmp = file => at(file) + '.tmp';
  const tmpDist = at('suisou/dist.tmp');
  try {
    for (const [file, xml] of Object.entries(outputs)) writeFileSync(tmp(file), xml);
    for (const file of Object.keys(outputs)) lint(tmp(file));
    rmSync(tmpDist, { recursive: true, force: true });
    mkdirSync(tmpDist);
    const dist = at('suisou/dist');
    if (existsSync(dist)) for (const d of readdirSync(dist)) if (VERSION_DIR.test(d)) cpSync(dist + '/' + d, tmpDist + '/' + d, { recursive: true });
    const shipped = shippedVersions();
    if (!shipped.has(LEGACY_ROOT)) throw new Error(`直下に置く ${LEGACY_ROOT} が履歴に無い`);
    shipped.set(VERSION, assetsOf('suisou/').map(name => [name, readAsset('suisou/', name)]));
    for (const [v, files] of shipped) {
      mkdirSync(tmpDist + '/' + v, { recursive: true });
      for (const [name, s] of files) writeFileSync(tmpDist + '/' + v + '/' + name, s);
    }
    for (const [name, s] of shipped.get(LEGACY_ROOT)) writeFileSync(tmpDist + '/' + name, s);
  } catch (e) {
    for (const file of Object.keys(outputs)) rmSync(tmp(file), { force: true });
    rmSync(tmpDist, { recursive: true, force: true });
    console.error('✗ 作り直しをやめた。元のファイルはそのまま。');
    throw e;
  }
  for (const [file, xml] of Object.entries(outputs)) {
    renameSync(tmp(file), at(file));
    console.log(`✓ ${file} を生成 (${xml.split('\n').length} 行)`);
  }
  rmSync(at('suisou/dist'), { recursive: true, force: true });
  renameSync(tmpDist, at('suisou/dist'));
  console.log(`✓ suisou/dist/ と suisou/dist/${VERSION}/ に ${assetsOf('suisou/').join(' / ')}`);
}
console.log('✓ XML well-formed');
