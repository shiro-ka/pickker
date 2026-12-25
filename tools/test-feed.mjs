#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (dir, name) => readFileSync(join(ROOT, dir, name), 'utf8');

const FEED = {
  feed: {
    updated: { $t: '2026-12-25T13:12:32.784+09:00' },
    'openSearch$totalResults': { $t: '30' },
    entry: [{
      link: [{ rel: 'alternate', href: 'https://example.com/2026/04/post.html' }],
      title: { $t: 'テスト記事' },
      published: { $t: '2026-04-01T00:00:00.000+09:00' },
      category: [{ term: 'Blogger' }],
      media$thumbnail: { url: 'https://img/s72-c/x.png' },
    }],
  },
};

const unescape = s => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]);

function run(dir, url, feed = FEED, fetchImpl = null) {
  const u = new URL(url);
  const requested = [];
  const el = () => {
    const n = {
      dataset: {}, innerHTML: '', kids: [], _text: '', ls: {},
      addEventListener(t, f) { n.ls[t] = f; }, append(...c) { n.kids.push(...c); }, remove() { n.removed = true; }, setAttribute() {}, removeAttribute() {},
    };
    Object.defineProperty(n, 'textContent', {
      get: () => n._text,
      set: v => { n._text = v; n.kids.length = 0; },
    });
    return n;
  };
  const nodes = {
    '.js-feed-index': el(), '.js-feed-pagination': el(), '.js-feed-heading': el(),
  };
  const sandbox = {
    document: {
      documentElement: { dataset: { home: 'https://example.com/' } },
      querySelector: s => nodes[s] ?? null,
      createElement: () => el(),
    },
    location: { pathname: u.pathname, search: u.search, origin: u.origin, href: url },
    history: { pushState() {}, replaceState() {} },
    fetch: f => (requested.push(f), fetchImpl ? fetchImpl(f) : Promise.resolve({ ok: true, json: () => Promise.resolve(feed) })),
    URL, URLSearchParams, Date, Math, console,
    scrollTo() {}, addEventListener() {},
  };
  vm.createContext(sandbox);
  vm.runInContext(read(dir, 'feed.js'), sandbox);

  const wait = (ms = 10) => new Promise(r => setTimeout(r, ms));
  return new Promise(r => setTimeout(() => r({
    nodes, requested, wait,
    feed: decodeURIComponent(requested.find(f => f.includes('start-index')) || ''),
    heading: nodes['.js-feed-heading'].kids.map(k => k.textContent).join(' / '),
    pages: [...nodes['.js-feed-pagination'].innerHTML.matchAll(/href='([^']*)'/g)].map(m => unescape(m[1])),
    pagHTML: nodes['.js-feed-pagination'].innerHTML,
    grid: nodes['.js-feed-index'].innerHTML,
  }), 10));
}

const BASE = 'https://example.com/feeds/posts/summary';
const Q = 'alt=json&max-results=12&start-index=';
const cases = [
  ['ホーム', 'https://example.com/', {
    feed: `${BASE}?${Q}1`, heading: '', pages: ['/', '/?page=2', '/?page=3'] }],
  ['ラベル', 'https://example.com/search/label/Blogger%20Tips', {
    feed: `${BASE}/-/Blogger Tips?${Q}1`, heading: 'Blogger Tips / 30 件',
    pages: ['/search/label/Blogger%20Tips', '/search/label/Blogger%20Tips?page=2', '/search/label/Blogger%20Tips?page=3'] }],
  ['検索', 'https://example.com/search?q=pico', {
    feed: `${BASE}?${Q}1&q=pico`, heading: '“pico” の検索結果 / 30 件',
    pages: ['/search?q=pico', '/search?q=pico&page=2', '/search?q=pico&page=3'] }],
  ['検索の3ページ目', 'https://example.com/search?q=pico&page=3', {
    feed: `${BASE}?${Q}25&q=pico`, heading: '“pico” の検索結果 / 30 件',
    pages: ['/search?q=pico', '/search?q=pico&page=2', '/search?q=pico&page=3'] }],
  ['月アーカイブ', 'https://example.com/2026/04/', {
    feed: `${BASE}?${Q}1&published-min=2026-04-01T00:00:00+09:00&published-max=2026-05-01T00:00:00+09:00`, heading: '2026年4月の記事 / 30 件',
    pages: ['/2026/04/', '/2026/04/?page=2', '/2026/04/?page=3'] }],
  ['月アーカイブ(末尾の / なし)', 'https://example.com/2026/04', {
    feed: `${BASE}?${Q}1&published-min=2026-04-01T00:00:00+09:00&published-max=2026-05-01T00:00:00+09:00`, heading: '2026年4月の記事 / 30 件' }],
  ['12月のアーカイブ', 'https://example.com/2026/12/', {
    feed: `${BASE}?${Q}1&published-min=2026-12-01T00:00:00+09:00&published-max=2027-01-01T00:00:00+09:00`, heading: '2026年12月の記事 / 30 件' }],
  ['年アーカイブ', 'https://example.com/2026/', {
    feed: `${BASE}?${Q}1&published-min=2026-01-01T00:00:00+09:00&published-max=2027-01-01T00:00:00+09:00`, heading: '2026年の記事 / 30 件',
    pages: ['/2026/', '/2026/?page=2', '/2026/?page=3'] }],
];

let failed = 0;
const check = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) return;
  failed++;
  console.error(`✗ ${name}\n    期待: ${w}\n    結果: ${g}`);
};

for (const dir of ['src', 'suisou']) {
  for (const [label, url, want] of cases) {
    const got = await run(dir, url);
    for (const k of Object.keys(want)) check(`${dir} ${label} の ${k}`, got[k], want[k]);
  }
  const quote = await run(dir, "https://example.com/search/x'a='1'", { feed: { ...FEED.feed, entry: [{ ...FEED.feed.entry[0], category: [{ term: "Tom's" }] }] } });
  check(`${dir} パスの ' がページ送りの属性から出ない`, quote.pages.length > 0 && quote.pages.every(h => h.startsWith("/search/x'a='1'")), true);
  const home = await run(dir, 'https://example.com/');
  check(`${dir} カードの日付は記事の日付のまま`, home.grid.includes('>2026/4/1</time>'), true);
  const negative = await run(dir, 'https://example.com/?page=-1');
  check(`${dir} ?page=-1 は1ページ目`, negative.feed, `${BASE}?${Q}1`);

  let calls = 0;
  const flaky = await run(dir, 'https://example.com/', FEED, () => ++calls === 1 ? Promise.resolve({ ok: false, status: 500 }) : Promise.resolve({ ok: true, json: () => Promise.resolve(FEED) }));
  check(`${dir} 失敗のときは読み込めなかったと出す`, flaky.nodes['.js-feed-index'].innerHTML.includes('js-feed-retry'), true);
  flaky.nodes['.js-feed-index'].ls.click({ target: { closest: s => s === '.js-feed-retry' ? {} : null } });
  await flaky.wait();
  check(`${dir} もう一度で取り直す`, flaky.requested.length >= 2 && flaky.nodes['.js-feed-index'].innerHTML.includes('テスト記事'), true);

  const byStart = f => { const i = +new URL(f).searchParams.get('start-index'); return { ...FEED.feed, entry: [{ ...FEED.feed.entry[0], title: { $t: `start ${i}` } }] }; };
  const slow = await run(dir, 'https://example.com/', FEED, f => {
    const i = +new URL(f).searchParams.get('start-index');
    const ms = i === 109 ? 60 : 1;
    return new Promise(r => setTimeout(() => r({ ok: true, json: () => Promise.resolve({ feed: { ...byStart(f), 'openSearch$totalResults': { $t: '300' } } }) }), ms));
  });
  await slow.wait();
  const click = n => slow.nodes['.js-feed-pagination'].ls.click({ preventDefault() {}, target: { closest: s => s === '.js-pg' ? { dataset: { page: String(n) } } : null } });
  click(10); click(2);
  await slow.wait(120);
  check(`${dir} 遅い10ページ目が、あとで押した2ページ目を上書きしない`, slow.nodes['.js-feed-index'].innerHTML.includes('start 13'), true);
  check(`${dir} ラベルの ' がリンクで切れない`, /href='https:\/\/example\.com\/search\/label\/Tom&#39;s'/.test(quote.grid), true);
}

if (failed) {
  console.error(`✗ ${failed} 件が期待と違う`);
  process.exit(1);
}
console.log('✓ feed.js (src・suisou) が期待どおり');
