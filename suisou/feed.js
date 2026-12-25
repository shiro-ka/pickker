(() => {
  const PER = 12;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  const grid = document.querySelector('.js-feed-index');
  const pag = document.querySelector('.js-feed-pagination');
  const heading = document.querySelector('.js-feed-heading');
  if (!grid || !pag) return;

  const HOME = (u => u.origin + u.pathname)(new URL(document.documentElement.dataset.home || '/', location.href));

  const labelMatch = location.pathname.match(/^\/search\/label\/([^/]+)/);
  const archiveMatch = location.pathname.match(/^\/(\d{4})(?:\/(\d{2}))?\/?$/);
  const label = labelMatch ? decodeURIComponent(labelMatch[1]) : '';
  const query = new URLSearchParams(location.search).get('q') || '';

  const zone = archiveMatch
    ? fetch(HOME + 'feeds/posts/summary?alt=json&max-results=0')
      .then(r => r.json())
      .then(d => (d.feed.updated.$t.match(/(?:[+-]\d\d:\d\d|Z)$/) || ['Z'])[0])
      .catch(() => 'Z')
    : Promise.resolve('');

  const feedURL = (n, tz) => {
    const base = HOME + 'feeds/posts/summary' + (label ? '/-/' + encodeURIComponent(label) : '');
    const p = new URLSearchParams({ alt: 'json', 'max-results': PER, 'start-index': (n - 1) * PER + 1 });
    if (query) p.set('q', query);
    if (archiveMatch) {
      const [, y, m] = archiveMatch;
      const day = (y, m) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01T00:00:00${tz}`;
      p.set('published-min', m ? day(+y, +m) : day(+y, 1));
      p.set('published-max', m ? (+m === 12 ? day(+y + 1, 1) : day(+y, +m + 1)) : day(+y + 1, 1));
    }
    return base + '?' + p;
  };

  const cache = {};
  const fetchPage = n => cache[n] ??= zone.then(tz => fetch(feedURL(n, tz)))
    .then(r => { if (!r.ok) throw new Error(`feed ${r.status}`); return r.json(); })
    .catch(e => { delete cache[n]; throw e; });

  const archiveTitle = () => {
    const [, y, m] = archiveMatch;
    return m ? `${y}年${+m}月の記事` : `${y}年の記事`;
  };
  const title = label ? label : query ? `“${query}” の検索結果` : archiveMatch ? archiveTitle() : '';
  const setHeading = count => {
    if (!heading) return;
    if (!title) { heading.remove(); return; }
    heading.textContent = '';
    const h = document.createElement('h1');
    h.textContent = title;
    heading.append(h);
    if (count != null) {
      const p = document.createElement('p');
      p.textContent = `${count} 件`;
      heading.append(p);
    }
  };
  setHeading(null);

  const cardHTML = (p, i) => {
    const url = p.link.find(l => l.rel === 'alternate').href;
    const thumb = (p.media$thumbnail?.url || '').replace(/\/(?:s\d+|w\d+-h\d+)[-\w]*\//, '/w600-rw/').replace(/=(?:s\d+|w\d+-h\d+)[-\w]*$/, '=w600-rw');
    const [y, m, d] = p.published.$t.slice(0, 10).split('-');
    const date = `${+y}/${+m}/${+d}`;
    const labels = (p.category || []).map(c => `<a data-suisou-item='tag' href='${esc(HOME + 'search/label/' + encodeURIComponent(c.term))}'>${esc(c.term)}</a>`).join('');
    return `<article class='feed-card' data-suisou-tray='link' data-suisou-layout='stack gap-1'>
      ${thumb ? `<img class='feed-card-image' data-suisou-tray='bleed' src='${esc(thumb)}' loading='${i < 4 ? 'eager' : 'lazy'}' alt=''/>` : ''}
      <time data-suisou-text='fs-12' datetime='${esc(p.published.$t)}'>${date}</time>
      <h2 data-suisou-text='fs-16 fw-500'><a href='${esc(url)}' data-suisou-tray='stretch'>${esc(p.title.$t || 'タイトルなし')}</a></h2>
      ${labels ? `<p class='feed-card-labels'>${labels}</p>` : ''}
    </article>`;
  };
  const loadingHTML = `<progress class='feed-loading' aria-label='読み込み中'></progress>`;
  const emptyHTML = `<p class='feed-empty' data-suisou-tray=''>記事が見つかりませんでした。</p>`;
  const errorHTML = `<div class='feed-empty' data-suisou-tray=''><p>記事を読み込めませんでした。</p><button type='button' data-suisou-button='' class='js-feed-retry'>もう一度読み込む</button></div>`;

  const pageURL = n => {
    const p = new URLSearchParams(location.search);
    n === 1 ? p.delete('page') : p.set('page', n);
    const q = p.toString();
    return location.pathname + (q ? '?' + q : '');
  };
  const pagHTML = (n, total) => {
    if (total <= 1) return '';
    const lo = Math.max(2, n - 1), hi = Math.min(total - 1, n + 1);
    const pages = [1];
    if (lo > 2) pages.push(null);
    for (let i = lo; i <= hi; i++) pages.push(i);
    if (hi < total - 1) pages.push(null);
    pages.push(total);
    return `<ul class='feed-pages-list'>` + pages.map(p =>
      p === null ? `<li><span aria-hidden='true'>…</span></li>`
      : p === n  ? `<li><a data-suisou-button='' href='${esc(pageURL(p))}' aria-current='page'>${p}</a></li>`
      :            `<li><a data-suisou-button='' class='js-pg' data-page='${p}' href='${esc(pageURL(p))}'>${p}</a></li>`
    ).join('') + '</ul>';
  };

  let current = 0;
  const loadPage = n => {
    current = n;
    grid.innerHTML = loadingHTML;
    grid.setAttribute('aria-busy', 'true');
    fetchPage(n).then(data => {
      if (n !== current) return;
      const entries = data.feed.entry || [];
      const total = +data.feed['openSearch$totalResults'].$t;
      const totalPages = Math.ceil(total / PER);
      setHeading(total);
      grid.innerHTML = entries.length ? entries.map(cardHTML).join('') : emptyHTML;
      pag.innerHTML = pagHTML(n, totalPages);
      if (n > 1) fetchPage(n - 1).catch(() => {});
      if (n < totalPages) fetchPage(n + 1).catch(() => {});
    }).catch(() => {
      if (n !== current) return;
      grid.innerHTML = errorHTML;
      pag.innerHTML = '';
    }).finally(() => { if (n === current) grid.removeAttribute('aria-busy'); });
  };
  const go = n => { history.pushState({ page: n }, '', pageURL(n)); loadPage(n); scrollTo(0, 0); };

  pag.addEventListener('mouseover', e => {
    const a = e.target.closest('.js-pg');
    if (a) fetchPage(+a.dataset.page).catch(() => {});
  });
  pag.addEventListener('click', e => {
    const a = e.target.closest('.js-pg');
    if (!a) return;
    e.preventDefault();
    go(+a.dataset.page);
  });
  grid.addEventListener('click', e => {
    if (e.target.closest('.js-feed-retry')) loadPage(current);
  });
  addEventListener('popstate', e => { loadPage(e.state?.page || 1); scrollTo(0, 0); });

  const pageOf = s => { const n = Number(s); return Number.isInteger(n) && n >= 1 ? n : 1; };
  const cur = pageOf(new URLSearchParams(location.search).get('page'));
  history.replaceState({ page: cur }, '');
  loadPage(cur);
})();
