(() => {
  const here = new URL(location.href);
  if (here.searchParams.has('m')) {
    here.searchParams.delete('m');
    history.replaceState(history.state, '', here);
  }
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => c.querySelectorAll(s);
  //@@use esc
  const motion = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

  //@@css
  const theme = () => document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  $('.js-theme-toggle')?.addEventListener('click', () => {
    const t = theme() === 'dark' ? 'light' : 'dark';
    const apply = () => { document.documentElement.dataset.theme = t; };
    if (motion === 'smooth' && document.startViewTransition) document.startViewTransition(apply);
    else apply();
    try { localStorage.theme = t; } catch {}
  });
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', e => {
    let saved;
    try { saved = localStorage.theme; } catch {}
    if (!saved) document.documentElement.dataset.theme = e.matches ? 'light' : 'dark';
  });
  //@@end
  const sideNav = $('.js-side-nav');
  sideNav?.addEventListener('click', e => {
    if (e.target.closest('a') && sideNav.matches(':popover-open')) sideNav.hidePopover();
  });

  const sizedImage = (url, size) => url
    .replace(/\/(?:s\d+|w\d+-h\d+)[-\w]*\/([^/]+)$/, `/${size}/$1`)
    .replace(/=(?:s\d+|w\d+-h\d+)[-\w]*$/, `=${size}`);
  const bigImage = url => sizedImage(url, 's0');
  const figureDepth = (html, depth) => {
    for (const m of html.matchAll(/<(\/?)figure\b/gi)) depth += m[1] ? -1 : 1;
    return depth;
  };
  const BLOGGER_IMAGE = /^https:\/\/(?:blogger\.googleusercontent\.com|[\w-]+\.bp\.blogspot\.com)\//;
  const normalizeBloggerImages = src => src
    .replace(/<a\b[^>]*\bhref="([^"]*)"[^>]*>\s*(?:<span\b[^>]*>\s*)?(<img\b[^>]*>)\s*(?:<\/span>\s*)?<\/a>/gi,
      (all, href, img) => BLOGGER_IMAGE.test(href) ? img : all)
    .replace(/<div\b[^>]*\bclass="separator"[^>]*>\s*(?:<span\b[^>]*>\s*)?(<img\b[^>]*>)\s*(?:<\/span>\s*)?<\/div>/gi, '$1')
    .replace(/<img\b[^>]*>/gi, img => {
      const url = (img.match(/\bsrc="([^"]*)"/i) || [])[1];
      if (!url || !BLOGGER_IMAGE.test(url)) return img;
      const alt = (img.match(/\balt="([^"]*)"/i) || [])[1] || '';
      return `<img src="${bigImage(url)}" alt="${alt}" loading="lazy">`;
    });
  const modal = $('.js-image-modal');
  const zoomable = t => t.tagName === 'IMG' && !t.classList.contains('emoji') && t.closest('.js-post-body') && !t.closest('a');
  if (modal) {
    const zoom = t => {
      const img = modal.querySelector('img');
      img.src = bigImage(t.src);
      img.alt = t.alt;
      modal.showModal();
    };
    document.addEventListener('click', e => { if (zoomable(e.target)) zoom(e.target); });
    document.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && zoomable(e.target)) {
        e.preventDefault();
        zoom(e.target);
      }
    });
    modal.addEventListener('click', e => { if (e.target === modal) modal.close(); });
  }

  document.addEventListener('DOMContentLoaded', () => {
    //@@css
    for (const step of [renderMarkdown, buildTOC, setupTOCHighlight, setupWideTables, keepPlace, markZoomable, loadLinkCards]) {
    //@@end
    //@@suisou
    for (const step of [renderMarkdown, markCarousel, buildTOC, setupTOCHighlight, setupWideTables, keepPlace, markZoomable, loadLinkCards]) {
    //@@end
      try { step(); } catch (e) { console.error(e); }
    }
  });

  const embedOf = href => {
    let u;
    try { u = new URL(href); } catch { return null; }
    const host = u.hostname.replace(/^(www|m)\./, '');
    if (host === 'youtu.be' || host === 'youtube.com' || host === 'music.youtube.com') {
      const id = host === 'youtu.be' ? u.pathname.slice(1)
        : u.pathname === '/watch' ? u.searchParams.get('v')
        : (u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/) || [])[1];
      if (!id || !/^[\w-]+$/.test(id)) return null;
      const t = u.searchParams.get('t') || u.searchParams.get('start') || '';
      const hms = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
      const start = hms ? (+(hms[1] || 0)) * 3600 + (+(hms[2] || 0)) * 60 + (+(hms[3] || 0)) : 0;
      return `<div class='embed embed-youtube'><iframe src='https://www.youtube-nocookie.com/embed/${id}${start ? `?start=${start}` : ''}' title='YouTube' loading='lazy' allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share' referrerpolicy='strict-origin-when-cross-origin' allowfullscreen></iframe></div>`;
    }
    if (host === 'open.spotify.com') {
      const m = u.pathname.match(/^\/(?:intl-[\w-]+\/)?(track|album|playlist|artist|episode|show)\/(\w+)/);
      if (!m) return null;
      const height = m[1] === 'track' || m[1] === 'episode' ? 152 : 352;
      return `<div class='embed embed-spotify'><iframe src='https://open.spotify.com/embed/${m[1]}/${m[2]}' title='Spotify' height='${height}' loading='lazy' allow='autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture'></iframe></div>`;
    }
    if (host === 'soundcloud.com' && u.pathname.split('/').filter(Boolean).length >= 1) {
      return `<div class='embed embed-soundcloud'><iframe src='https://w.soundcloud.com/player/?url=${encodeURIComponent(u.origin + u.pathname)}&amp;visual=true' title='SoundCloud' height='300' loading='lazy' allow='autoplay; encrypted-media'></iframe></div>`;
    }
    return null;
  };

  const CJK = [
    [0x1100, 0x115f], [0x2e80, 0x303e], [0x3041, 0x33ff], [0x3400, 0x4dbf], [0x4e00, 0x9fff],
    [0xa000, 0xa4cf], [0xa960, 0xa97f], [0xac00, 0xd7a3], [0xf900, 0xfaff], [0xfe10, 0xfe19],
    [0xfe30, 0xfe6f], [0xff00, 0xffef], [0x16fe0, 0x18aff], [0x1b000, 0x1b2ff], [0x1f200, 0x1f2ff],
    [0x20000, 0x3fffd],
  ];
  const isCjk = c => CJK.some(([from, to]) => from <= c && c <= to) && !/\p{Emoji_Presentation}/u.test(String.fromCodePoint(c));
  const cjkEmphasis = md => {
    const { isWhiteSpace, isMdAsciiPunct, isPunctChar } = md.utils;
    const punct = c => isMdAsciiPunct(c) || isPunctChar(String.fromCodePoint(c));
    md.inline.State = class extends md.inline.State {
      scanDelims(start, canSplitWord) {
        const marker = this.src.charCodeAt(start);
        let pos = start;
        while (pos < this.posMax && this.src.charCodeAt(pos) === marker) pos++;
        const length = pos - start;
        const before = start > 0 ? [...this.src.slice(Math.max(0, start - 2), start)].pop().codePointAt(0) : 0x20;
        const after = pos < this.posMax ? this.src.codePointAt(pos) : 0x20;
        if (isWhiteSpace(before) || isWhiteSpace(after)) return { can_open: !isWhiteSpace(after), can_close: !isWhiteSpace(before), length };
        const cjk = canSplitWord && (isCjk(before) || isCjk(after));
        return {
          can_open: punct(before) || (canSplitWord && (cjk || !punct(after))),
          can_close: punct(after) || (canSplitWord && (cjk || !punct(before))),
          length,
        };
      }
    };
  };

  const LT = '\u0001';
  const TEXT_LT = /<(?!(?:https?:\/\/|mailto:)[^\s<>]+>|[\w.+-]+@[\w-]+(?:\.[\w-]+)+>)/g;
  let md;
  function markdownToHTML(src) {
    if (!md) {
      md = window.markdownit({
        html: true, breaks: true, linkify: true, langPrefix: 'hljs language-',
        highlight: (code, lang) => {
          if (!window.hljs) return '';
          code = code.replaceAll(LT, '<');
          if (lang && window.hljs.getLanguage(lang)) return window.hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
          return lang ? '' : window.hljs.highlightAuto(code).value;
        },
      }).use(cjkEmphasis).disable('code');
      if (window.markdownitEmoji) md.use(window.markdownitEmoji);
      if (window.markdownitDeflist) md.use(window.markdownitDeflist);
      if (window.markdownitContainer) {
        md.use(window.markdownitContainer, 'details', {
          validate: params => /^details(\s|$)/.test(params.trim()),
          render: (tokens, idx) => {
            if (tokens[idx].nesting !== 1) return '</details>\n';
            const title = tokens[idx].info.trim().replace(/^details\s*/, '') || '詳細';
            return `<details><summary>${md.utils.escapeHtml(title)}</summary>\n`;
          },
        });
        md.use(window.markdownitContainer, 'message', {
          validate: params => /^message(\s|$)/.test(params.trim()),
          render: (tokens, idx) => {
            if (tokens[idx].nesting !== 1) return '</div>\n';
            const alert = /^message\s+alert\b/.test(tokens[idx].info.trim());
            //@@css
            return `<div class='notice${alert ? ' notice-error' : ''}'>\n`;
            //@@end
            //@@suisou
            return `<div data-suisou-item='notice'${alert ? " data-suisou='error'" : ''}>\n`;
            //@@end
          },
        });
      }
      md.core.ruler.push('embed', state => {
        const t = state.tokens;
        for (let i = 0; i + 2 < t.length; i++) {
          if (t[i].type !== 'paragraph_open' || t[i + 1].type !== 'inline' || t[i + 2].type !== 'paragraph_close') continue;
          const c = t[i + 1].children || [];
          if (c.length !== 3 || c[0].type !== 'link_open' || c[2].type !== 'link_close') continue;
          const href = c[0].attrGet('href');
          if (c[1].content.trim() !== href) continue;
          const html = embedOf(href);
          if (!html) continue;
          const block = new state.Token('html_block', '', 0);
          block.content = html + '\n';
          t.splice(i, 3, block);
        }
      });
      md.core.ruler.push('figure_images', state => {
        let inFigure = 0;
        const t = state.tokens;
        for (let i = 0; i < t.length; i++) {
          if (t[i].type === 'html_block') {
            inFigure = figureDepth(t[i].content, inFigure);
            continue;
          }
          if (inFigure <= 0 || t[i].type !== 'paragraph_open' || t[i + 2]?.type !== 'paragraph_close') continue;
          const c = t[i + 1].children || [];
          const images = c.filter(x => x.type === 'image');
          if (!images.length || !c.every(x => x.type === 'image' || x.type === 'softbreak' || x.type === 'hardbreak' || (x.type === 'text' && !x.content.trim()))) continue;
          t[i + 1].children = images;
          t[i].hidden = t[i + 2].hidden = true;
        }
      });
      const defaultImage = md.renderer.rules.image;
      md.renderer.rules.image = (tokens, idx, options, env, self) => {
        const token = tokens[idx];
        const src = token.attrGet('src');
        if (src && BLOGGER_IMAGE.test(src)) {
          token.attrSet('src', bigImage(src));
          token.attrSet('loading', 'lazy');
        }
        return defaultImage(tokens, idx, options, env, self);
      };
      const defaultLinkOpen = md.renderer.rules.link_open || ((t, i, o, e, s) => s.renderToken(t, i, o));
      md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
        const href = tokens[idx].attrGet('href');
        if (href && href.startsWith('http')) {
          tokens[idx].attrSet('target', '_blank');
          tokens[idx].attrSet('rel', 'noopener noreferrer');
        }
        return defaultLinkOpen(tokens, idx, options, env, self);
      };
      const defaultFence = md.renderer.rules.fence;
      md.renderer.rules.fence = (tokens, idx, options, env, self) => {
        const token = tokens[idx];
        const m = token.info.trim().match(/^([^\s:]*):(\S+)(.*)$/);
        if (!m) return defaultFence(tokens, idx, options, env, self);
        token.info = m[1] + m[3];
        return `<figure><figcaption>${md.utils.escapeHtml(m[2])}</figcaption>${defaultFence(tokens, idx, options, env, self)}</figure>\n`;
      };
    }
    return md.render(src).replaceAll(LT, '&lt;');
  }

  function renderMarkdown() {
    const el = $('.js-post-body');
    if (!el || !window.markdownit || document.documentElement.dataset.markdown === 'off') return;
    const decode = s => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value.replace(TEXT_LT, LT); };
    const html = el.innerHTML.replace(/<p(?=[\s>])[^>]*>\s*/gi, '').replace(/\s*<\/p>/gi, '\n\n');
    const TAG = /<!--[\s\S]*?-->|<\/?[a-zA-Z][^\s\/>]*(?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?>/g;
    let text = '', last = 0;
    for (const m of html.matchAll(TAG)) {
      text += decode(html.slice(last, m.index)) + m[0];
      last = m.index + m[0].length;
    }
    let src = normalizeBloggerImages(text + decode(html.slice(last)));
    const fences = [];
    let pos = 0, fence = null, start = 0;
    for (const line of src.split('\n')) {
      const f = line.match(/^ {0,3}(`{3,}|~{3,})/);
      if (fence) {
        if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !line.trim().slice(f[1].length).trim()) { fences.push([start, pos]); fence = null; }
      } else if (f) { fence = f[1]; start = pos; }
      pos += line.length + 1;
    }
    if (fence) fences.push([start, src.length]);
    let inFigure = 0, from = 0;
    src = src.replace(/\n{3,}/g, (m, at) => {
      if (fences.some(([a, b]) => at > a && at < b)) return m;
      inFigure = figureDepth(src.slice(from, at), inFigure);
      from = at;
      return inFigure > 0 ? '\n\n' : '\n\n' + '<br>\n\n'.repeat(m.length - 2);
    });
    el.innerHTML = markdownToHTML(src);
    if (window.twemoji) window.twemoji.parse(el, { base: 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@17.0.3/assets/' });
  }

  const wordsOf = el => {
    const words = el.cloneNode(true);
    words.querySelectorAll('img.emoji').forEach(i => i.replaceWith(i.alt));
    return words.textContent.replace(/\s+/g, ' ').trim();
  };

  function buildTOC() {
    const body = $('.js-post-body');
    const toc = $('.js-toc');
    if (!body || !toc) return;
    const headings = body.querySelectorAll('h2, h3, h4');
    if (!headings.length) {
      $('.js-side-toc')?.remove();
      return;
    }
    const stack = [];
    headings.forEach((el, i) => {
      if (!el.id) el.id = 'toc-' + i;
      const level = +el.tagName[1];
      const li = document.createElement('li');
      li.innerHTML = `<a href='#${esc(el.id)}'>${esc(wordsOf(el))}</a>`;
      while (stack.length && stack.at(-1).level >= level) stack.pop();
      if (!stack.length) toc.append(li);
      else {
        const parent = stack.at(-1).li;
        let sub = parent.querySelector(':scope > ul');
        if (!sub) { sub = document.createElement('ul'); parent.append(sub); }
        sub.append(li);
      }
      stack.push({ level, li });
    });
  }

  function setupTOCHighlight() {
    const toc = $('.js-toc');
    if (!toc) return;
    const links = [...toc.querySelectorAll('a')];
    const headings = [...$$('.js-post-body :is(h2, h3, h4)')];
    if (!headings.length) return;
    const LINE = 225;
    const box = $('.js-post-body').closest('article');
    const atEnd = () => innerHeight + scrollY >= document.documentElement.scrollHeight - 1
      || (box.scrollHeight > box.clientHeight + 1 && box.scrollTop + box.clientHeight >= box.scrollHeight - 1);
    let lastActive = null;

    const update = () => {
      let current = null;
      for (const h of headings) {
        if (h.getBoundingClientRect().top > LINE) break;
        current = h;
      }
      const target = headings.find(h => new URL('#' + h.id, location.href).hash === location.hash);
      const top = target?.getBoundingClientRect().top;
      if (target && top > LINE && top < innerHeight && atEnd()) current = target;
      links.forEach(a => {
        const on = !!current && a.getAttribute('href') === '#' + current.id;
        if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
        if (on && lastActive !== a) {
          lastActive = a;
          const offset = a.getBoundingClientRect().top - toc.getBoundingClientRect().top - toc.clientHeight / 2;
          toc.scrollBy({ top: offset, behavior: motion });
        }
      });
    };
    const io = new IntersectionObserver(update, { rootMargin: `-${LINE}px 0px 0px 0px` });
    headings.forEach(h => io.observe(h));
    addEventListener('scrollend', update, true);
    addEventListener('hashchange', update);
  }

  //@@suisou
  function markCarousel() {
    $$('.js-post-body figure.carousel').forEach(f => f.setAttribute('data-suisou-layout', 'carousel'));
  }

  //@@end
  function setupWideTables() {
    const tables = [...$$('.js-post-body table')];
    if (!tables.length) return;
    const fit = table => {
      const box = getComputedStyle(table.parentElement);
      const room = table.parentElement.clientWidth - parseFloat(box.paddingInlineStart) - parseFloat(box.paddingInlineEnd);
      if (room <= 0) return;
      table.classList.toggle('table-scroll', false);
      const wide = table.offsetWidth > Math.ceil(room);
      table.classList.toggle('table-scroll', wide);
      if (wide) table.setAttribute('tabindex', '0'); else table.removeAttribute('tabindex');
    };
    const widths = new Map();
    const ro = new ResizeObserver(entries => entries.forEach(({ target, contentRect }) => {
      if (widths.get(target) === contentRect.width) return;
      widths.set(target, contentRect.width);
      tables.filter(t => t.parentElement === target).forEach(fit);
    }));
    new Set(tables.map(t => t.parentElement)).forEach(p => ro.observe(p));
    document.fonts?.ready.then(() => tables.forEach(fit));
  }

  function keepPlace() {
    const box = $('.js-post-body')?.closest('article');
    if (!box) return;
    const parts = $('.js-post-body').children;
    const gap = el => el.getBoundingClientRect().top - box.getBoundingClientRect().top;
    const goBack = () => {
      const { place } = history.state || {};
      if (place && parts[place[0]]) box.scrollTop += gap(parts[place[0]]) - place[1];
    };
    if (!location.hash) goBack();
    addEventListener('popstate', goBack);
    let lowest = box.scrollTop;
    box.addEventListener('scroll', () => {
      const up = lowest - box.scrollTop;
      if (up > 0 && up <= 8) return;
      if (up > 8 && scrollY > 0) scrollTo({ top: 0, behavior: motion });
      lowest = box.scrollTop;
    }, { passive: true });
    box.addEventListener('scrollend', () => {
      const i = [...parts].findIndex(el => gap(el) + el.offsetHeight > 0);
      if (i >= 0) history.replaceState({ ...history.state, place: [i, gap(parts[i])] }, '');
    });
  }

  function markZoomable() {
    if (modal) $$('.js-post-body img').forEach(img => { if (zoomable(img)) img.tabIndex = 0; });
  }

  function loadLinkCards() {
    const KEY = 'card:', TTL = 7 * 864e5, RETRY = 864e5, LIMIT = 512e3, WAIT = 8000;
    const cardCache = {
      get(u) {
        try {
          const o = JSON.parse(localStorage.getItem(KEY + u) || 'null');
          if (!o || Date.now() - o.ts > (o.data.title ? TTL : RETRY)) { localStorage.removeItem(KEY + u); return null; }
          return o.data;
        } catch { return null; }
      },
      set(u, data) {
        const v = JSON.stringify({ ts: Date.now(), data });
        try { localStorage.setItem(KEY + u, v); return; } catch {}
        try {
          Object.keys(localStorage).forEach(k => k.startsWith(KEY) && localStorage.removeItem(k));
          localStorage.setItem(KEY + u, v);
        } catch {}
      }
    };
    try { Object.keys(localStorage).forEach(k => k.startsWith('ogp:') && localStorage.removeItem(k)); } catch {}
    const lang = document.documentElement.lang || 'en';
    let home = '';
    try { home = new URL(document.documentElement.dataset.home).hostname; } catch {}
    const clean = s => (s || '').replace(/\s+/g, ' ').trim();
    const webURL = (v, base) => {
      if (!v) return '';
      try { const u = new URL(v, base); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; }
    };
    const sameHost = (s, u) => {
      if (/\s/.test(s)) return false;
      try { return new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s).hostname === u.hostname; } catch { return false; }
    };
    const pick = v => typeof v === 'string' ? v : v ? v[lang] || v[v._default] || v['en-US'] || Object.values(v).find(x => typeof x === 'string' && x !== v._default) || '' : '';
    const get = url => fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(WAIT) })
      .then(r => { if (!r.ok) throw new Error(r.status); return r; });
    const getJSON = url => get(url).then(r => r.json());
    const fromPage = async url => {
      const r = await get(url);
      const type = r.headers.get('content-type') || '';
      if (!/html/i.test(type)) throw new Error(type);
      const reader = r.body.getReader(), chunks = [];
      for (let size = 0; size < LIMIT;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        size += value.length;
      }
      reader.cancel().catch(() => {});
      const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
      const head = new TextDecoder('windows-1252').decode(bytes.subarray(0, 4096));
      const charset = (type.match(/charset=["']?([\w-]+)/i) || head.match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1];
      let text;
      try { text = new TextDecoder(charset || 'utf-8').decode(bytes); } catch { text = new TextDecoder().decode(bytes); }
      const doc = new DOMParser().parseFromString(text, 'text/html');
      const meta = k => clean(doc.querySelector(`meta[property="${k}"], meta[name="${k}"]`)?.getAttribute('content'));
      const base = r.url || url;
      const title = meta('og:title') || clean(doc.title);
      if (!title || webURL(title) && /^\S+$/.test(title)) throw new Error('title');
      return { title, description: (meta('og:description') || meta('description')).slice(0, 300), image: webURL(meta('og:image') || meta('twitter:image'), base) };
    };
    const fromBlog = async u => {
      const j = await getJSON(`${location.origin}/feeds/posts/summary?alt=json&max-results=1&path=${encodeURIComponent(u.pathname)}`);
      const e = j.feed.entry?.[0];
      if (!e || new URL(e.link.find(l => l.rel === 'alternate').href).pathname !== u.pathname) throw new Error('entry');
      return { title: clean(e.title?.$t), image: webURL(sizedImage(e.media$thumbnail?.url || '', 'w600-rw')) };
    };
    const movedHere = u => new Promise((resolve, reject) => {
      const frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-same-origin');
      frame.hidden = true;
      frame.src = u.href;
      const end = (settle, v) => { clearInterval(poll); clearTimeout(limit); frame.remove(); settle(v); };
      const poll = setInterval(() => {
        try {
          const at = frame.contentWindow.location;
          if (at.href !== 'about:blank') at.pathname === u.pathname ? end(resolve) : end(reject, new Error('path'));
        } catch (e) { end(reject, e); }
      }, 50);
      const limit = setTimeout(() => end(reject, new Error('timeout')), WAIT);
      document.body.append(frame);
    });
    const fromOldBlog = async u => {
      const d = await fromBlog(u);
      await movedHere(u);
      return d;
    };
    const fromAMO = async u => {
      const slug = u.pathname.match(/^\/(?:[\w-]+\/)?(?:firefox|android)\/addon\/([^/]+)/)?.[1];
      if (!slug) throw new Error('slug');
      const j = await getJSON(`https://addons.mozilla.org/api/v5/addons/addon/${slug}/?lang=${encodeURIComponent(lang)}`);
      return { title: clean(pick(j.name)), description: clean(pick(j.summary)), icon: webURL(j.icons?.['128'] || j.icon_url) };
    };
    const fromGitHub = async u => {
      const [owner, repo] = u.pathname.split('/').filter(Boolean);
      if (!repo) throw new Error('repo');
      const j = await getJSON(`https://api.github.com/repos/${owner}/${repo.replace(/\.git$/, '')}`);
      return { title: clean(j.full_name), description: clean(j.description), icon: webURL(j.owner?.avatar_url) };
    };
    const lookup = u => {
      if (u.hostname === home) return fromBlog(u).catch(() => fromPage(u.href));
      if (/\.blogspot\.[a-z.]+$/.test(u.hostname)) return fromOldBlog(u).catch(() => fromPage(u.href));
      if (u.hostname === 'addons.mozilla.org') return fromAMO(u);
      if (u.hostname === 'github.com') return fromGitHub(u);
      return fromPage(u.href);
    };
    //@@css
    const linkCardHTML = (u, d) => `<div class='link-card'>
        <a class='media' href='${esc(u.href)}' target='_blank' rel='noopener noreferrer'>
          <span class='media-content'>
            <header><span class='clamp-2'>${esc(d.title)}</span>${d.host ? `<span>${esc(d.host)}</span>` : ''}</header>
            ${d.description ? `<span class='link-card-description clamp-2'>${esc(d.description)}</span>` : ''}
    //@@end
    //@@suisou
    const linkCardHTML = (u, d) => `<div class='link-card' data-suisou-item=''>
        <a data-suisou-item='media' href='${esc(u.href)}' target='_blank' rel='noopener noreferrer'>
          <span data-suisou-item='media-content'>
            <header><span data-suisou-text='clamp-2'>${esc(d.title)}</span>${d.host ? `<span>${esc(d.host)}</span>` : ''}</header>
            ${d.description ? `<span data-suisou-text='fs-12 clamp-2'>${esc(d.description)}</span>` : ''}
    //@@end
          </span>
          //@@css
          ${d.icon ? `<span class='link-card-icon media-tail'><img src='${esc(d.icon)}' alt='' loading='lazy' onerror='this.parentNode.remove()'/></span>` : ''}
          ${d.image ? `<img class='link-card-image media-tail' src='${esc(d.image)}' alt='' loading='lazy' onerror='this.remove()'/>` : ''}
          //@@end
          //@@suisou
          ${d.icon ? `<span class='link-card-icon' data-suisou-item='square large media-tail'><img src='${esc(d.icon)}' alt='' loading='lazy' onerror='this.parentNode.remove()'/></span>` : ''}
          ${d.image ? `<img class='link-card-image' data-suisou-item='media-tail' src='${esc(d.image)}' alt='' loading='lazy' onerror='this.remove()'/>` : ''}
          //@@end
        </a>
      </div>`;
    const readable = s => clean(s.replace(/(?:%[0-9a-f]{2})+/gi, m => { try { return decodeURI(m); } catch { return m; } }));
    const placeOf = u => readable(u.pathname + u.search + u.hash).replace(/\/$/, '');
    const insert = (u, a, p, d) => {
      const text = wordsOf(a);
      const name = text && !sameHost(text, u) ? text : '';
      const own = webURL(a.querySelector('img:not(.emoji)')?.getAttribute('src') || '', location.href);
      const page = u.hostname === 'github.com' && /^\/[^/]+\/[^/]+\/./.test(u.pathname) ? placeOf(u).split('/').slice(3).join('/') : '';
      const tpl = document.createElement('template');
      tpl.innerHTML = linkCardHTML(u, {
        title: d.title || name || u.hostname,
        host: d.title || name ? u.hostname : '',
        description: d.title ? page || d.description : name ? '' : placeOf(u),
        image: own || (d.title && d.image) || '',
        icon: own || !d.title ? '' : d.icon || ''
      }).trim();
      p.replaceWith(tpl.content.firstElementChild);
    };
    const fetchCard = (u, a, p) => {
      const c = cardCache.get(u.href);
      if (c) return insert(u, a, p, c);
      lookup(u).catch(() => ({})).then(d => {
        if (d.title || navigator.onLine) cardCache.set(u.href, d);
        insert(u, a, p, d);
      });
    };
    const targets = new Map();
    $$('.js-post-body a[href]').forEach(a => {
      const href = webURL(a.getAttribute('href'));
      if (!href || (a.querySelector('img:not(.emoji)') && !wordsOf(a))) return;
      const p = a.closest('p');
      if (p && p.children.length === 1 && p.firstElementChild === a && p.textContent.trim() === a.textContent.trim()) {
        targets.set(a, { u: new URL(href), p });
      }
    });
    const io = new IntersectionObserver((entries, ob) => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        ob.unobserve(e.target);
        const t = targets.get(e.target);
        if (t) fetchCard(t.u, e.target, t.p);
      });
    }, { rootMargin: '1500px', scrollMargin: '1500px' });
    targets.forEach((_, a) => io.observe(a));
  }
})();
