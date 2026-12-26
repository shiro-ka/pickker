(() => {
  const HOME = (u => u.origin + u.pathname)(new URL(document.documentElement.dataset.home || '/', location.href));
  const PER = 12;
  const feedFetch = url => fetch(url, { signal: AbortSignal.timeout(30000) });
  const BATCH = 150;
  const label = (m => { try { return m ? decodeURIComponent(m[1]) : ''; } catch { return m[1]; } })(location.pathname.match(/^\/search\/label\/([^/]+)/));
  const query = new URLSearchParams(location.search).get('q') || '';
  const archiveMatch = location.pathname.match(/^\/(\d{4})(?:\/(\d{2}))?\/?$/);
  const pageOf = s => { const n = Number(s); return Number.isInteger(n) && n >= 1 ? n : 1; };
  const cur = pageOf(new URLSearchParams(location.search).get('page'));
  const feedURL = (start, more = {}) => HOME + 'feeds/posts/summary' + (label ? '/-/' + encodeURIComponent(label) : '') + '?' + new URLSearchParams({ alt: 'json', 'max-results': query ? BATCH : PER, 'start-index': start, ...(query && { q: query }), ...more });
  const { dataset } = document.documentElement;
  dataset.listWait = '';
  setTimeout(() => delete dataset.listWait, 5000);
  if (archiveMatch) return;
  const url = feedURL(query ? 1 : (cur - 1) * PER + 1);
  window.pickkerEarlyFeed = { url, response: feedFetch(url).catch(() => null) };
})();
