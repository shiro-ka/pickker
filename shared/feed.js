(() => {
  //@@use PER
  //@@use feedFetch
  //@@use BATCH
  //@@use esc

  const cards = document.querySelector('.js-feed-cards');
  const pageNav = document.querySelector('.js-feed-pages');
  const heading = document.querySelector('.js-feed-heading');
  if (!cards || !pageNav) return;

  //@@use HOME

  //@@use label
  //@@use query
  //@@use archiveMatch
  //@@use feedURL

  const zone = archiveMatch
    ? feedFetch(HOME + 'feeds/posts/summary?alt=json&max-results=0')
      .then(r => r.json())
      .then(d => (d.feed.updated.$t.match(/(?:[+-]\d\d:\d\d|Z)$/) || ['Z'])[0])
      .catch(() => 'Z')
    : Promise.resolve('');

  const archiveRange = tz => {
    if (!archiveMatch) return {};
    const [, y, m] = archiveMatch;
    const day = (y, m) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01T00:00:00${tz}`;
    return {
      'published-min': m ? day(+y, +m) : day(+y, 1),
      'published-max': m ? (+m === 12 ? day(+y + 1, 1) : day(+y, +m + 1)) : day(+y + 1, 1),
    };
  };
  const request = async url => {
    const early = window.pickkerEarlyFeed;
    if (early?.url === url) {
      delete window.pickkerEarlyFeed;
      const r = await early.response;
      if (r?.ok) return r;
    }
    return feedFetch(url);
  };

  const readFeed = async start => {
    const r = await request(feedURL(start, archiveRange(await zone)));
    if (!r.ok) throw new Error(`feed ${r.status}`);
    const { feed } = await r.json();
    return { entries: feed.entry || [], total: +feed['openSearch$totalResults'].$t };
  };
  const MAX_READS = 5;
  const searchAll = async () => {
    const found = [];
    for (let reads = 0; reads < MAX_READS; reads++) {
      const { entries, total } = await readFeed(found.length + 1);
      found.push(...entries);
      if (!entries.length || (total < BATCH && entries.length >= total)) return { found, more: false };
    }
    return { found, more: true };
  };

  let searched = null;
  const pageCache = {};
  const fetchPage = n => pageCache[n] ??= (query
    ? (searched ??= searchAll()).then(({ found, more }) => ({ entries: found.slice((n - 1) * PER, n * PER), total: found.length, more }))
    : readFeed((n - 1) * PER + 1)
  ).catch(e => { delete pageCache[n]; searched = null; throw e; });

  const archiveTitle = () => {
    const [, y, m] = archiveMatch;
    return m ? `${y}年${+m}月の記事` : `${y}年の記事`;
  };
  const title = label ? label : query ? `“${query}” の検索結果` : archiveMatch ? archiveTitle() : '';
  const setHeading = (count, more) => {
    if (!heading) return;
    if (!title) { heading.remove(); return; }
    heading.textContent = '';
    const h = document.createElement('h1');
    h.textContent = title;
    heading.append(h);
    if (count != null) {
      const note = document.createElement('p');
      note.textContent = `${count} 件${more ? '以上' : ''}`;
      heading.append(note);
    }
  };
  setHeading(null);

  const postCardHTML = (post, i) => {
    const url = post.link.find(l => l.rel === 'alternate').href;
    const thumb = (post.media$thumbnail?.url || '').replace(/\/(?:s\d+|w\d+-h\d+)[-\w]*\//, '/w600-rw/').replace(/=(?:s\d+|w\d+-h\d+)[-\w]*$/, '=w600-rw');
    const [y, m, d] = post.published.$t.slice(0, 10).split('-');
    const date = `${+y}/${+m}/${+d}`;
    //@@css
    const labels = (post.category || []).map(c => `<a class='tag' href='${esc(HOME + 'search/label/' + encodeURIComponent(c.term))}'>${esc(c.term)}</a>`).join('');
    return `<article class='feed-card panel panel-link'>
      ${thumb ? `<img class='feed-card-image panel-bleed' src='${esc(thumb)}' loading='${i < 4 ? 'eager' : 'lazy'}' alt='' onerror='this.remove()'/>` : ''}
      <time class='feed-card-date' datetime='${esc(post.published.$t)}'>${date}</time>
      <h2 class='feed-card-title'><a class='panel-stretch' href='${esc(url)}'>${esc(post.title.$t || 'タイトルなし')}</a></h2>
    //@@end
    //@@suisou
    const labels = (post.category || []).map(c => `<a data-suisou-item='tag' href='${esc(HOME + 'search/label/' + encodeURIComponent(c.term))}'>${esc(c.term)}</a>`).join('');
    return `<article class='feed-card' data-suisou-tray='link' data-suisou-layout='stack gap-1'>
      ${thumb ? `<img class='feed-card-image' data-suisou-tray='bleed' src='${esc(thumb)}' loading='${i < 4 ? 'eager' : 'lazy'}' alt='' onerror='this.remove()'/>` : ''}
      <time data-suisou-text='fs-12' datetime='${esc(post.published.$t)}'>${date}</time>
      <h2 data-suisou-text='fs-16 fw-500'><a href='${esc(url)}' data-suisou-tray='stretch'>${esc(post.title.$t || 'タイトルなし')}</a></h2>
    //@@end
      //@@css
      ${labels ? `<p class='feed-card-labels'>${labels}</p>` : ''}
      //@@end
      //@@suisou
      ${labels ? `<p class='feed-card-labels' data-suisou-layout='row wrap stretch gap-1'>${labels}</p>` : ''}
      //@@end
    </article>`;
  };
  const loadingHTML = `<progress class='feed-loading' aria-label='読み込み中'></progress>`;
  //@@css
  const emptyHTML = `<p class='feed-empty panel'>記事が見つかりませんでした。</p>`;
  const errorHTML = `<div class='feed-empty panel'><p>記事を読み込めませんでした。</p><button type='button' class='button js-feed-retry'>もう一度読み込む</button></div>`;
  //@@end
  //@@suisou
  const emptyHTML = `<p class='feed-empty' data-suisou-layout='stack center' data-suisou-text='center' data-suisou-tray=''>記事が見つかりませんでした。</p>`;
  const errorHTML = `<div class='feed-empty' data-suisou-layout='stack center' data-suisou-text='center' data-suisou-tray=''><p>記事を読み込めませんでした。</p><button type='button' data-suisou-button='' class='js-feed-retry'>もう一度読み込む</button></div>`;
  //@@end

  const pageURL = n => {
    const params = new URLSearchParams(location.search);
    n === 1 ? params.delete('page') : params.set('page', n);
    const q = params.toString();
    return location.pathname + (q ? '?' + q : '');
  };
  const pagesHTML = (n, total) => {
    if (total <= 1) return '';
    const lo = Math.max(2, n - 1), hi = Math.min(total - 1, n + 1);
    const pages = [1];
    if (lo > 2) pages.push(null);
    for (let i = lo; i <= hi; i++) pages.push(i);
    if (hi < total - 1) pages.push(null);
    pages.push(total);
    //@@css
    return `<ul class='feed-pages-list'>` + pages.map(page =>
    //@@end
    //@@suisou
    return `<ul class='feed-pages-list' data-suisou='mt-3' data-suisou-layout='row wrap stretch middle gap-1'>` + pages.map(page =>
    //@@end
      page === null ? `<li><span aria-hidden='true'>…</span></li>`
      //@@css
      : page === n  ? `<li><a class='button' href='${esc(pageURL(page))}' aria-current='page'>${page}</a></li>`
      :            `<li><a class='button js-feed-page' data-page='${page}' href='${esc(pageURL(page))}'>${page}</a></li>`
      //@@end
      //@@suisou
      : page === n  ? `<li><a data-suisou-button='' href='${esc(pageURL(page))}' aria-current='page'>${page}</a></li>`
      :            `<li><a data-suisou-button='' class='js-feed-page' data-page='${page}' href='${esc(pageURL(page))}'>${page}</a></li>`
      //@@end
    ).join('') + '</ul>';
  };

  let current = 0, waitTimer;
  const loadPage = n => {
    current = n;
    cards.innerHTML = loadingHTML;
    cards.setAttribute('aria-busy', 'true');
    document.documentElement.dataset.listWait = '';
    clearTimeout(waitTimer);
    waitTimer = setTimeout(() => delete document.documentElement.dataset.listWait, 5000);
    fetchPage(n).then(({ entries, total, more }) => {
      if (n !== current) return;
      const totalPages = Math.ceil(total / PER);
      setHeading(total, more);
      cards.innerHTML = entries.length ? entries.map(postCardHTML).join('') : emptyHTML;
      pageNav.innerHTML = pagesHTML(n, totalPages);
      if (n > 1) fetchPage(n - 1).catch(() => {});
      if (n < totalPages) fetchPage(n + 1).catch(() => {});
    }).catch(() => {
      if (n !== current) return;
      cards.innerHTML = errorHTML;
      pageNav.innerHTML = '';
    }).finally(() => {
      if (n !== current) return;
      cards.removeAttribute('aria-busy');
      delete document.documentElement.dataset.listWait;
    });
  };
  const go = n => { history.pushState({ page: n }, '', pageURL(n)); loadPage(n); scrollTo(0, 0); };

  pageNav.addEventListener('mouseover', e => {
    const a = e.target.closest('.js-feed-page');
    if (a) fetchPage(+a.dataset.page).catch(() => {});
  });
  pageNav.addEventListener('click', e => {
    const a = e.target.closest('.js-feed-page');
    if (!a) return;
    e.preventDefault();
    go(+a.dataset.page);
  });
  cards.addEventListener('click', e => {
    if (e.target.closest('.js-feed-retry')) loadPage(current);
  });
  addEventListener('popstate', e => { loadPage(e.state?.page || 1); scrollTo(0, 0); });

  //@@use pageOf
  //@@use cur
  history.replaceState({ page: cur }, '');
  loadPage(cur);
})();
