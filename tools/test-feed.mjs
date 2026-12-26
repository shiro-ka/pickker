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

const searchFeed = (matches, cap = Infinity) => f => {
  const u = new URL(f), size = +u.searchParams.get('max-results'), from = +u.searchParams.get('start-index') - 1;
  const left = Math.max(0, Math.min(size, matches - from));
  const entry = Array.from({ length: Math.min(left, cap) }, (_, i) => ({ ...FEED.feed.entry[0], title: { $t: `検索 ${from + i + 1} 番` } }));
  return Promise.resolve({ ok: true, json: () => Promise.resolve({ feed: { ...FEED.feed, 'openSearch$totalResults': { $t: String(left) }, entry } }) });
};

const unescape = s => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]);

function run(dir, url, feed = FEED, fetchImpl = null, early = false) {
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
    '.js-feed-cards': el(), '.js-feed-pages': el(), '.js-feed-heading': el(),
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
    URL, URLSearchParams, Date, Math, console, setTimeout: (f, ms) => setTimeout(f, ms).unref(), clearTimeout, AbortSignal,
    scrollTo() {}, addEventListener() {},
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  if (early) vm.runInContext(read(dir, 'early.js'), sandbox);
  vm.runInContext(read(dir, 'feed.js'), sandbox);

  const wait = (ms = 10) => new Promise(r => setTimeout(r, ms));
  return new Promise(r => setTimeout(() => r({
    nodes, requested, wait, waiting: 'listWait' in sandbox.document.documentElement.dataset,
    feed: decodeURIComponent(requested.find(f => f.includes('start-index')) || ''),
    heading: nodes['.js-feed-heading'].kids.map(k => k.textContent).join(' / '),
    pages: [...nodes['.js-feed-pages'].innerHTML.matchAll(/href='([^']*)'/g)].map(m => unescape(m[1])),
    pagesHTML: nodes['.js-feed-pages'].innerHTML,
    cards: nodes['.js-feed-cards'].innerHTML,
  }), 10));
}

const BASE = 'https://example.com/feeds/posts/summary';
const Q = 'alt=json&max-results=12&start-index=';
const ALL = 'alt=json&max-results=150&start-index=1';
const cases = [
  ['ホーム', 'https://example.com/', {
    feed: `${BASE}?${Q}1`, heading: '', pages: ['/', '/?page=2', '/?page=3'] }],
  ['ラベル', 'https://example.com/search/label/Blogger%20Tips', {
    feed: `${BASE}/-/Blogger Tips?${Q}1`, heading: 'Blogger Tips / 30 件',
    pages: ['/search/label/Blogger%20Tips', '/search/label/Blogger%20Tips?page=2', '/search/label/Blogger%20Tips?page=3'] }],
  ['検索', 'https://example.com/search?q=pico', {
    feed: `${BASE}?${ALL}&q=pico`, heading: '“pico” の検索結果 / 30 件',
    pages: ['/search?q=pico', '/search?q=pico&page=2', '/search?q=pico&page=3'] }],
  ['検索の3ページ目', 'https://example.com/search?q=pico&page=3', {
    feed: `${BASE}?${ALL}&q=pico`, heading: '“pico” の検索結果 / 30 件',
    pages: ['/search?q=pico', '/search?q=pico&page=2', '/search?q=pico&page=3'] }],
  ['壊れたラベル', 'https://example.com/search/label/%E3%81', { heading: '%E3%81 / 30 件' }],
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
    const got = await run(dir, url, FEED, url.includes('?q=') ? searchFeed(30) : null);
    for (const k of Object.keys(want)) check(`${dir} ${label} の ${k}`, got[k], want[k]);
  }
  for (const [label, url, want] of cases) {
    const got = await run(dir, url, FEED, url.includes('?q=') ? searchFeed(30) : null, true);
    for (const k of Object.keys(want)) check(`${dir} 先に読む ${label} の ${k}`, got[k], want[k]);
    check(`${dir} 先に読む ${label} で同じ URL を2回読まない`, got.requested.length, new Set(got.requested.map(String)).size);
  }
  for (const [why, first] of [['500', () => Promise.resolve({ ok: false, status: 500 })], ['通信の失敗', () => Promise.reject(new Error('x'))]]) {
    let n = 0;
    const again = await run(dir, 'https://example.com/', FEED, () => ++n === 1 ? first() : Promise.resolve({ ok: true, json: () => Promise.resolve(FEED) }), true);
    check(`${dir} 先に読んで${why}なら読み直す`, [again.requested[0] === again.requested[1], again.cards.includes('テスト記事')], [true, true]);
  }
  const third = await run(dir, 'https://example.com/search?q=pico&page=3', FEED, searchFeed(30));
  check(`${dir} 検索の3ページ目は25番から30番まで`, [...third.cards.matchAll(/検索 (\d+) 番/g)].map(m => +m[1]), [25, 26, 27, 28, 29, 30]);
  check(`${dir} 検索は1回だけ読む`, third.requested.length, 1);
  for (const [matches, reads, shown = `${matches} 件`, cap] of [[160, 2], [150, 2], [0, 1], [142, 2, '142 件', 107], [300, 5, '300 件', 70], [2000, 5, '750 件以上']]) {
    const many = await run(dir, 'https://example.com/search?q=pico', FEED, searchFeed(matches, cap), true);
    check(`${dir} 検索 ${matches} 件(1回に ${cap ?? 150} 件まで返る)`, [many.heading, many.requested.length], [`“pico” の検索結果 / ${shown}`, reads]);
  }
  const quote = await run(dir, "https://example.com/search/x'a='1'", { feed: { ...FEED.feed, entry: [{ ...FEED.feed.entry[0], category: [{ term: "Tom's" }] }] } });
  check(`${dir} パスの ' がページ送りの属性から出ない`, quote.pages.length > 0 && quote.pages.every(h => h.startsWith("/search/x'a='1'")), true);
  const home = await run(dir, 'https://example.com/');
  check(`${dir} カードの日付は記事の日付のまま`, home.cards.includes('>2026/4/1</time>'), true);
  const negative = await run(dir, 'https://example.com/?page=-1');
  check(`${dir} ?page=-1 は1ページ目`, negative.feed, `${BASE}?${Q}1`);

  let calls = 0;
  const flaky = await run(dir, 'https://example.com/', FEED, () => ++calls === 1 ? Promise.resolve({ ok: false, status: 500 }) : Promise.resolve({ ok: true, json: () => Promise.resolve(FEED) }));
  check(`${dir} 失敗のあとも、隠したサイドを戻す`, flaky.waiting, false);
  check(`${dir} 失敗のときは読み込めなかったと出す`, flaky.nodes['.js-feed-cards'].innerHTML.includes('js-feed-retry'), true);
  flaky.nodes['.js-feed-cards'].ls.click({ target: { closest: s => s === '.js-feed-retry' ? {} : null } });
  await flaky.wait();
  check(`${dir} もう一度で取り直す`, flaky.requested.length >= 2 && flaky.nodes['.js-feed-cards'].innerHTML.includes('テスト記事'), true);

  const byStart = f => { const i = +new URL(f).searchParams.get('start-index'); return { ...FEED.feed, entry: [{ ...FEED.feed.entry[0], title: { $t: `start ${i}` } }] }; };
  const slow = await run(dir, 'https://example.com/', FEED, f => {
    const i = +new URL(f).searchParams.get('start-index');
    const ms = i === 109 ? 60 : 1;
    return new Promise(r => setTimeout(() => r({ ok: true, json: () => Promise.resolve({ feed: { ...byStart(f), 'openSearch$totalResults': { $t: '300' } } }) }), ms));
  });
  await slow.wait();
  const click = n => slow.nodes['.js-feed-pages'].ls.click({ preventDefault() {}, target: { closest: s => s === '.js-feed-page' ? { dataset: { page: String(n) } } : null } });
  click(10); click(2);
  await slow.wait(120);
  check(`${dir} 遅い10ページ目が、あとで押した2ページ目を上書きしない`, slow.nodes['.js-feed-cards'].innerHTML.includes('start 13'), true);
  check(`${dir} ラベルの ' がリンクで切れない`, /href='https:\/\/example\.com\/search\/label\/Tom&#39;s'/.test(quote.cards), true);
}

if (failed) {
  console.error(`✗ ${failed} 件が期待と違う`);
  process.exit(1);
}
console.log('✓ feed.js (src・suisou) が期待どおり');
