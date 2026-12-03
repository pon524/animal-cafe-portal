/* app.js — ブラウザ側の動き（状態・イベント・head の書き換え）。画面の部品は render.js。 */
(function () {
  'use strict';
  const SITE = window.SITE || {}, ANIMALS = window.ANIMALS || [], CAFES = window.CAFES || [];
  const BASE = String(window.BASE_URL || '').replace(/\/+$/, '');
  /* 静的ページ（/cafe/<id>/ など）は build が作る。file:// で開いたときは旧形式（cafe.html?id=）で動く */
  const STATIC = !!window.STATIC_PAGES && location.protocol !== 'file:';
  const ROOT = STATIC ? ((BASE ? BASE.replace(/^https?:\/\/[^/]+/, '') : '').replace(/\/+$/, '') + '/') : '';
  const FKEY = 'dcz-favs';
  const PAGE_SIZE = 24;
  const SORTS = { '': 'おすすめ順', price: '料金が安い順', name: '名前順' };
  const $app = document.getElementById('app');
  const page = document.body.dataset.page;
  const PRE = $app.dataset.prerendered || '';          // build が中身を入れてあるページの種類
  const CTX = window.PAGE_CTX || {};                   // 静的ページが埋める {animal, pref, cafe, path, listPath}

  /* ---- favorites ---- */
  const favs = {
    get() { try { return JSON.parse(localStorage.getItem(FKEY)) || []; } catch (e) { return []; } },
    set(a) { try { localStorage.setItem(FKEY, JSON.stringify(a)); } catch (e) { /* private mode */ } },
    has(id) { return this.get().includes(id); },
    toggle(id) { const a = this.get(), i = a.indexOf(id); i < 0 ? a.push(id) : a.splice(i, 1); this.set(a); updateBadge(); return i < 0; }
  };
  function updateBadge() {
    const b = document.getElementById('badge'); if (!b) return;
    const n = favs.get().filter(id => CAFES.some(c => c.id === id)).length;
    b.textContent = n; b.hidden = n === 0;
  }
  /* 静的に描かれたページはお気に入りの状態を知らないので、読み込み後に合わせる */
  function syncFavs() {
    document.querySelectorAll('[data-fav]').forEach(b => {
      const on = favs.has(b.dataset.fav);
      b.setAttribute('aria-pressed', on);
      if (b.classList.contains('favbig')) b.querySelector('span').textContent = on ? 'お気に入り済み' : 'お気に入りに追加';
    });
  }

  const R = window.Render(SITE, ANIMALS, CAFES, { staticPages: STATIC, root: ROOT, base: BASE, cleanUrls: !!window.CLEAN_URLS, isFav: id => favs.has(id) });
  const { esc, has, AMAP, SITE_NAME, SEARCH, href } = R;

  /* ---- motion (WAAPI。reduced-motion のときは何も動かさない) ---- */
  const RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const EASE = 'cubic-bezier(.2,.7,.2,1)';
  const canAnim = () => !RM.matches && typeof Element.prototype.animate === 'function';
  const rise = (el, delay, px, dur) => canAnim() && el.animate([{ opacity: 0, translate: '0 ' + px + 'px' }, { opacity: 1, translate: '0 0' }], { duration: dur || 280, delay: delay || 0, easing: EASE, fill: 'backwards' });
  function intro() { /* 読み込み時に一度だけ。スクロール連動なし */
    if (!canAnim()) return;
    const t = document.querySelector('.hero-txt');
    if (page === 'index' && t) {
      [...t.children].forEach((el, i) => rise(el, i * 50, 10));
      document.querySelectorAll('.collage .win').forEach((el, i) => el.animate([{ opacity: 0, scale: '.96' }, { opacity: 1, scale: '1' }], { duration: 280, delay: 160 + i * 30, easing: EASE, fill: 'backwards' }));
    } else { const h = document.querySelector('main h1'); if (h) rise(h, 0, 10); }
  }
  function pop(el) { if (el && canAnim()) el.animate([{ scale: '1' }, { scale: '1.25' }, { scale: '1' }], { duration: 180, easing: 'ease-out' }); }
  let countRaf = 0;
  function setCount(el, n, animate) {
    cancelAnimationFrame(countRaf);
    const from = Number(el.dataset.v);
    el.dataset.v = n;
    if (!animate || !canAnim() || !isFinite(from) || from === n) { el.textContent = n; return; }
    const t0 = performance.now(), D = 350;
    const step = now => {
      const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(from + (n - from) * e);
      if (k < 1) countRaf = requestAnimationFrame(step); else el.textContent = n;
    };
    countRaf = requestAnimationFrame(step);
  }
  /* カードの入れ替え（FLIP）：残る＝滑る／消える＝フェード／入る＝下からフェード（最大12枚ずらす） */
  function flip(grid, oldPos) {
    const seen = new Set(); let k = 0;
    grid.querySelectorAll(':scope > .card').forEach(el => {
      const id = el.dataset.id, o = oldPos.get(id); seen.add(id);
      if (o) {
        const dx = o.x - el.offsetLeft, dy = o.y - el.offsetTop;
        if (dx || dy) el.animate([{ translate: dx + 'px ' + dy + 'px' }, { translate: '0 0' }], { duration: 250, easing: EASE });
      } else { rise(el, Math.min(k, 11) * 30, 8, 240); k++; }
    });
    oldPos.forEach((o, id) => {
      if (seen.has(id)) return;
      const g = o.el;
      g.classList.add('ghost'); g.setAttribute('inert', ''); g.setAttribute('aria-hidden', 'true');
      g.style.cssText = `position:absolute;margin:0;pointer-events:none;left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.h}px`;
      grid.appendChild(g);
      const a = g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease-out', fill: 'forwards' });
      a.onfinish = () => g.remove();
    });
  }

  /* ---- head meta (title / description / OGP / canonical / JSON-LD) ---- */
  function metaTag(attr, key, content) {
    let el = document.head.querySelector(`meta[${attr}="${key}"]`);
    if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
    el.setAttribute('content', content);
  }
  function setMeta(o) {
    const title = o.title || SITE_NAME;
    const desc = (o.desc || SITE.description || '').replace(/\s+/g, ' ').trim();
    document.title = title;
    metaTag('name', 'description', desc);
    metaTag('property', 'og:title', title);
    metaTag('property', 'og:description', desc);
    metaTag('property', 'og:type', o.type || 'website');
    metaTag('property', 'og:image', R.abs(ROOT ? ROOT + 'img/ogp.png' : 'img/ogp.png'));
    if (BASE && o.path) {
      metaTag('property', 'og:url', R.abs(o.path));
      let l = document.head.querySelector('link[rel="canonical"]');
      if (!l) { l = document.createElement('link'); l.rel = 'canonical'; document.head.appendChild(l); }
      l.href = R.abs(o.path);
    }
  }
  function setLd(arr) {
    document.querySelectorAll('script[type="application/ld+json"][data-dyn]').forEach(s => s.remove());
    const s = document.createElement('script'); s.type = 'application/ld+json'; s.dataset.dyn = '1';
    s.textContent = R.ldJson(arr); document.head.appendChild(s);
  }
  function mainFrame(inner) {
    $app.innerHTML = R.frame(inner);
    $app.removeAttribute('data-prerendered');
    updateBadge();
  }
  function notFound(msg) {
    mainFrame(R.notFound(msg));
    setMeta({ title: msg + ' | ' + SITE_NAME });
    const m = document.head.querySelector('meta[name="robots"]') || Object.assign(document.createElement('meta'), { name: 'robots' });
    m.content = 'noindex'; document.head.appendChild(m);
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-fav]'); if (!b) return;
    e.preventDefault();
    const on = favs.toggle(b.dataset.fav);
    if (on) pop(b.querySelector('svg'));
    b.setAttribute('aria-pressed', on);
    if (b.classList.contains('favbig')) b.querySelector('span').textContent = on ? 'お気に入り済み' : 'お気に入りに追加';
    if (new URLSearchParams(location.search).get('fav') === '1' && b.classList.contains('fbtn')) render();
  });

  /* ---- list view (index / animal / pref) ---- */
  const GROUPS = [
    { key: 'animal', label: '動物' }, { key: 'pref', label: '都道府県' },
    { key: 'price', label: '料金' }, { key: 'feat', label: '特徴' }
  ];
  const state = { q: '', animal: [], pref: [], price: [], feat: [], sort: '' };
  let fixedAnimal = null, favOnly = false, openGroup = null, built = false, limit = PAGE_SIZE, animReady = false;
  /* 都道府県の静的ページ（/animal/cat/tokyo/、/pref/tokyo/）にいるあいだだけ、その都道府県を見出しと初期条件にする */
  const samePath = p => decodeURIComponent(location.pathname).replace(/\/?$/, '/') === String(p || '').replace(/\/?$/, '/');
  const ctxPref = () => (CTX.pref && CTX.path && samePath(CTX.path)) ? CTX.pref : null;

  function readState() {
    const p = new URLSearchParams(location.search);
    state.q = p.get('q') || '';
    GROUPS.forEach(g => state[g.key] = (p.get(g.key) || '').split(',').filter(Boolean));
    state.sort = SORTS[p.get('sort')] && p.get('sort') ? p.get('sort') : '';
    favOnly = p.get('fav') === '1';
    if (page === 'animal') { fixedAnimal = p.get('animal') || CTX.animal || null; state.animal = []; }
    if (ctxPref() && !p.has('pref')) state.pref = [ctxPref()];
  }
  function writeState(push) {
    const p = new URLSearchParams();
    if (page === 'animal' && fixedAnimal && !STATIC) p.set('animal', fixedAnimal);
    if (favOnly) p.set('fav', '1');
    if (state.q) p.set('q', state.q);
    GROUPS.forEach(g => { if (state[g.key].length) p.set(g.key, state[g.key].join(',')); });
    if (state.sort) p.set('sort', state.sort);
    const cp = ctxPref();
    if (cp) {
      /* 都道府県ページで条件が「その都道府県だけ」なら URL はそのまま。条件を変えたら親の一覧（/animal/cat/ や /）へ移る */
      const onlyCtx = !favOnly && !state.q && !state.sort && state.pref.length === 1 && state.pref[0] === cp && !state.animal.length && !state.price.length && !state.feat.length;
      if (onlyCtx) { history[push ? 'pushState' : 'replaceState'](null, '', location.pathname); return; }
      if (CTX.listPath) { history[push ? 'pushState' : 'replaceState'](null, '', CTX.listPath + (p.toString() ? '?' + p : '')); built = false; return; }
    }
    const url = location.pathname + (p.toString() ? '?' + p : '');
    history[push ? 'pushState' : 'replaceState'](null, '', url);
  }
  function haystack(c) {
    return [c.name, c.prefecture, c.area, c.address, c.access, c.description, (c.features || []).join(' '),
      (c.animals || []).map(id => (AMAP[id] || {}).name + ' ' + (AMAP[id] || {}).short).join(' ')].join(' ').toLowerCase();
  }
  function base() {
    let list = CAFES;
    if (page === 'animal') list = list.filter(c => (c.animals || []).includes(fixedAnimal));
    if (favOnly) { const f = favs.get(); list = list.filter(c => f.includes(c.id)); }
    return list;
  }
  function matches(c, skip) {
    const q = state.q.trim().toLowerCase();
    if (q && !q.split(/\s+/).every(w => haystack(c).includes(w))) return false;
    if (skip !== 'animal' && state.animal.length && !(c.animals || []).some(a => state.animal.includes(a))) return false;
    if (skip !== 'pref' && state.pref.length && !state.pref.includes(c.prefecture)) return false;
    if (skip !== 'price' && state.price.length && !state.price.includes(String(c.price_level))) return false;
    if (skip !== 'feat' && state.feat.length && !(c.features || []).some(f => state.feat.includes(f))) return false;
    return true;
  }
  function sorted(list) {
    if (!state.sort) return list;
    const idx = new Map(CAFES.map((c, i) => [c.id, i]));
    const out = list.slice();
    if (state.sort === 'price') out.sort((a, b) => (Number(a.price_level) || 99) - (Number(b.price_level) || 99) || idx.get(a.id) - idx.get(b.id));
    else out.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ja') || idx.get(a.id) - idx.get(b.id));
    return out;
  }
  function options(key) {
    const src = base().filter(c => matches(c, key)), cnt = new Map();
    const add = k => cnt.set(k, (cnt.get(k) || 0) + 1);
    src.forEach(c => {
      if (key === 'animal') (c.animals || []).forEach(add);
      else if (key === 'pref') has(c.prefecture) && add(c.prefecture);
      else if (key === 'price') c.price_level && add(String(c.price_level));
      else (c.features || []).forEach(add);
    });
    let items;
    if (key === 'animal') items = ANIMALS.map(a => ({ v: a.id, l: a.short }));
    else if (key === 'price') items = [1, 2, 3, 4].map(n => ({ v: String(n), l: R.PRICE[n] }));
    else {
      const all = new Set(); base().forEach(c => (key === 'pref' ? [c.prefecture] : c.features || []).forEach(x => x && all.add(x)));
      items = [...all].map(v => ({ v, l: v }));
      items.sort((a, b) => (cnt.get(b.v) || 0) - (cnt.get(a.v) || 0) || a.l.localeCompare(b.l, 'ja'));
    }
    return items.map(i => Object.assign(i, { n: cnt.get(i.v) || 0 }));
  }

  function buildShell() {
    const groups = GROUPS.filter(g => !(page === 'animal' && g.key === 'animal'));
    const a = page === 'animal' ? AMAP[fixedAnimal] : null;
    if (page === 'animal' && !a) { notFound('その動物カテゴリは見つかりませんでした'); return false; }
    const cp = ctxPref();
    const top = page === 'animal' ? R.animalHead(a, cp) : cp ? R.prefHead(cp) : R.hero();
    const head = favOnly ? R.sechead('お気に入り', 'Favorites') : R.sechead('お店を探す', 'Search');
    mainFrame(`${top}` + R.band('b-cream b-list', `${head}
      <div class="finder"><label class="search">${SEARCH}<input id="q" type="search" placeholder="店名・エリア・特徴で検索" autocomplete="off" aria-label="検索"></label>
      <div class="pills" id="pills">${groups.map(g => `<button class="pill" type="button" data-g="${g.key}" aria-expanded="false" aria-controls="panel-${g.key}">${g.label}<span class="n" hidden></span><i class="car"></i></button>`).join('')}<button class="clear" id="clear" type="button" hidden>条件をクリア</button></div>
      <div class="chips-row"><span class="lbl">AREA</span><div class="chips" id="chips" role="group" aria-label="都道府県で絞り込み"></div></div>
      ${groups.map(g => `<div class="panel" id="panel-${g.key}" hidden></div>`).join('')}</div>
      <div class="count"><span class="num" id="num">0</span><span class="en">Cafes</span><span class="shown" id="shown"></span>
        <label class="sortbox">並び替え<select id="sort" aria-label="並び替え">${Object.entries(SORTS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label></div>
      <div class="grid" id="grid"></div>
      <div class="more" id="more" hidden><button type="button" id="morebtn">もっと見る</button></div>`));
    animReady = false;
    const q = document.getElementById('q'); q.value = state.q;
    document.getElementById('sort').value = state.sort;
    q.addEventListener('input', () => { state.q = q.value; limit = PAGE_SIZE; writeState(false); render(); });
    document.getElementById('sort').addEventListener('change', e => { state.sort = e.target.value; limit = PAGE_SIZE; writeState(true); render(); });
    document.getElementById('morebtn').addEventListener('click', () => { limit += PAGE_SIZE; render(); });
    document.getElementById('pills').addEventListener('click', e => {
      const b = e.target.closest('.pill'); if (!b) return;
      openGroup = openGroup === b.dataset.g ? null : b.dataset.g; render();
    });
    document.getElementById('chips').addEventListener('click', e => {
      const b = e.target.closest('.chip'); if (!b) return;
      const arr = state.pref, i = arr.indexOf(b.dataset.pref);
      i < 0 ? arr.push(b.dataset.pref) : arr.splice(i, 1);
      limit = PAGE_SIZE; writeState(true); render();
    });
    document.getElementById('clear').addEventListener('click', () => {
      state.q = ''; GROUPS.forEach(g => state[g.key] = []); q.value = ''; limit = PAGE_SIZE; writeState(true); render();
    });
    groups.forEach(g => document.getElementById('panel-' + g.key).addEventListener('change', e => {
      const cb = e.target; if (cb.type !== 'checkbox') return;
      const arr = state[g.key], i = arr.indexOf(cb.value);
      cb.checked ? (i < 0 && arr.push(cb.value)) : (i >= 0 && arr.splice(i, 1));
      limit = PAGE_SIZE; writeState(true); render();
    }));
    /* title / canonical / JSON-LD。build が head に入れてあるページ（PRE あり）では JSON-LD を重ねない */
    const TOP = { name: 'TOP', href: href.home() };
    if (page === 'animal') {
      const m = cp ? R.meta.animalPref(a, cp) : R.meta.animal(a); setMeta(m);
      if (!PRE) setLd(R.ldList(cp ? R.byAnimalPref(a.id, cp) : R.byAnimal(a.id), m.title, [TOP, { name: a.name, href: href.animal(a.id) }].concat(cp ? [{ name: cp, href: href.animalPref(a.id, cp) }] : [])));
    } else if (favOnly) setMeta(R.meta.favs());
    else if (cp) { const m = R.meta.pref(cp); setMeta(m); if (!PRE) setLd(R.ldList(R.byPref(cp), m.title, [TOP, { name: cp, href: href.pref(cp) }])); }
    else { setMeta(R.meta.index()); if (!PRE) setLd(R.ldSite()); }
    return true;
  }
  function render() {
    if (!built) { readState(); built = buildShell(); if (!built) return; }
    const groups = GROUPS.filter(g => !(page === 'animal' && g.key === 'animal'));
    groups.forEach(g => {
      const panel = document.getElementById('panel-' + g.key), pill = document.querySelector(`.pill[data-g="${g.key}"]`);
      const opts = options(g.key).filter(o => o.n > 0 || state[g.key].includes(o.v));
      const focus = document.activeElement && panel.contains(document.activeElement) ? document.activeElement.value : null;
      panel.innerHTML = opts.length ? opts.map(o => `<label><input type="checkbox" value="${esc(o.v)}"${state[g.key].includes(o.v) ? ' checked' : ''}>${esc(o.l)}<small>${o.n}</small></label>`).join('') : '<span class="tag">候補がありません</span>';
      if (focus) { const el = [...panel.querySelectorAll('input')].find(i => i.value === focus); el && el.focus(); }
      panel.hidden = openGroup !== g.key;
      pill.setAttribute('aria-expanded', openGroup === g.key);
      const n = state[g.key].length, nb = pill.querySelector('.n');
      nb.hidden = !n; nb.textContent = n; pill.classList.toggle('on', n > 0);
    });
    // prefecture chips (count desc)
    const chips = document.getElementById('chips'), keep = chips.scrollLeft;
    const po = options('pref').filter(o => o.n > 0 || state.pref.includes(o.v));
    const hadFocus = document.activeElement && chips.contains(document.activeElement) ? document.activeElement.dataset.pref : null;
    const prevOn = new Map([...chips.children].map(b => [b.dataset.pref, b.getAttribute('aria-pressed')]));
    chips.innerHTML = po.length ? po.map(o => `<button type="button" class="chip" data-pref="${esc(o.v)}" aria-pressed="${state.pref.includes(o.v)}">${esc(o.v)}<small>${o.n}</small></button>`).join('') : '';
    chips.parentElement.hidden = !po.length;
    if (animReady && canAnim()) { /* 色の切り替えを 150ms で見せるため、前の状態から付け直す */
      const flipped = [...chips.children].filter(b => prevOn.has(b.dataset.pref) && prevOn.get(b.dataset.pref) !== b.getAttribute('aria-pressed'));
      flipped.forEach(b => { b.dataset.to = b.getAttribute('aria-pressed'); b.setAttribute('aria-pressed', prevOn.get(b.dataset.pref)); });
      if (flipped.length) { void chips.offsetWidth; flipped.forEach(b => { b.setAttribute('aria-pressed', b.dataset.to); delete b.dataset.to; }); }
    }
    chips.scrollLeft = keep;
    if (hadFocus) { const el = [...chips.children].find(b => b.dataset.pref === hadFocus); el && el.focus({ preventScroll: true }); }

    const list = sorted(base().filter(c => matches(c)));
    const shown = Math.min(limit, list.length);
    setCount(document.getElementById('num'), list.length, animReady);
    document.getElementById('shown').textContent = shown < list.length ? `（${shown}件表示中）` : '';
    document.getElementById('sort').value = state.sort;
    document.getElementById('clear').hidden = !(state.q || GROUPS.some(g => state[g.key].length));
    const pool = base(), grid = document.getElementById('grid');
    const oldPos = new Map();
    if (animReady) grid.querySelectorAll(':scope > .card:not(.ghost)').forEach(el => oldPos.set(el.dataset.id, { el, x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }));
    const emptyMsg = pool.length === 0 ? (favOnly ? 'お気に入りはまだありません。カードのハートで追加できます。' : '準備中です。店舗情報を調査しています。') : '条件に合うお店が見つかりませんでした。条件をゆるめてみてください。';
    grid.innerHTML = list.length ? list.slice(0, shown).map(R.card).join('') :
      `<div class="empty"><span class="empty-px" aria-hidden="true">${R.pix('cat')}</span><p>${emptyMsg}</p></div>`;
    if (animReady && canAnim()) flip(grid, oldPos);
    animReady = true;
    const more = document.getElementById('more');
    more.hidden = shown >= list.length;
    document.getElementById('morebtn').textContent = `もっと見る（残り${list.length - shown}件）`;
  }

  /* ---- detail ---- */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise((res, rej) => {
      try {
        const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); ok ? res() : rej();
      } catch (e) { rej(e); }
    });
  }
  function detail() {
    const id = CTX.cafe || new URLSearchParams(location.search).get('id');
    const c = CAFES.find(x => x.id === id);
    if (!c) { notFound('お店が見つかりませんでした'); return; }
    if (PRE === 'cafe' && STATIC && CTX.cafe === c.id) { syncFavs(); updateBadge(); } /* build が描いた中身をそのまま使う */
    else { mainFrame(R.detailMain(c)); setMeta(R.meta.cafe(c)); setLd(R.ldCafe(c)); }
    const btn = document.getElementById('copybtn'); let timer;
    btn.addEventListener('click', () => {
      copyText(location.href).then(() => {
        btn.textContent = 'コピーしました'; btn.classList.add('done');
        clearTimeout(timer); timer = setTimeout(() => { btn.textContent = 'URLをコピー'; btn.classList.remove('done'); }, 2000);
      }).catch(() => { btn.textContent = 'コピーできませんでした'; clearTimeout(timer); timer = setTimeout(() => { btn.textContent = 'URLをコピー'; }, 2000); });
    });
  }

  /* ---- about ---- */
  function about() {
    if (PRE === 'about' && STATIC) { updateBadge(); return; } /* file:// では相対リンクで描き直す */
    mainFrame(R.aboutMain());
    setMeta(R.meta.about());
  }

  /* ---- 旧URL（cafe.html?id=… / animal.html?animal=…）は静的ページへ転送する ---- */
  function redirectOld() {
    if (!STATIC || PRE) return false;
    const p = new URLSearchParams(location.search);
    if (page === 'cafe' && p.get('id') && CAFES.some(c => c.id === p.get('id'))) { location.replace(href.cafe(p.get('id'))); return true; }
    if (page === 'animal' && AMAP[p.get('animal')]) {
      const id = p.get('animal'); p.delete('animal');
      location.replace(href.animal(id) + (p.toString() ? '?' + p : '')); return true;
    }
    return false;
  }

  /* ---- boot ---- */
  if (redirectOld()) return;
  if (page === 'cafe') detail();
  else if (page === 'about') about();
  else { render(); window.addEventListener('popstate', () => { built = false; openGroup = null; limit = PAGE_SIZE; render(); }); }
  intro();
  window.addEventListener('storage', updateBadge);
})();
