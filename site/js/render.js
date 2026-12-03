/* render.js — 画面の部品を HTML 文字列で作る。DOM には触らない。
   ブラウザ（app.js が window.Render を使う）と、build 時の Node（tools/prerender.js が
   静的ページを書き出す）の両方で同じコードを使う。見た目を直すときはここだけ直せばよい。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.Render = factory;
})(typeof self !== 'undefined' ? self : this, function (SITE, ANIMALS, CAFES, opts) {
  'use strict';
  opts = opts || {};
  SITE = SITE || {}; ANIMALS = ANIMALS || []; CAFES = CAFES || [];
  /* opts.staticPages: /cafe/<id>/ のような静的ページへリンクする（build が作る）。偽なら cafe.html?id= の旧形式
     opts.root: 静的ページのときのサイトの根（ふつう "/"）。旧形式では ""（相対リンク）
     opts.base: 公開URL（canonical / og:url 用）。空なら絶対URLは作らない
     opts.cleanUrls: about.html を /about で配信する置き場（Cloudflare Pages）か
     opts.isFav(id): お気に入りかどうか（ブラウザだけ） */
  const STATIC = !!opts.staticPages;
  const ROOT = STATIC ? (opts.root || '/') : '';
  const BASE = String(opts.base || '').replace(/\/+$/, '');
  const ORIGIN = BASE.replace(/^(https?:\/\/[^/]+).*$/, '$1');
  const CLEAN = !!opts.cleanUrls;
  const isFav = typeof opts.isFav === 'function' ? opts.isFav : function () { return false; };

  const AMAP = Object.fromEntries(ANIMALS.map(a => [a.id, a]));
  const PRICE = { 1: '〜1,000円', 2: '〜2,000円', 3: '〜3,000円', 4: '3,000円超' };
  const SITE_NAME = SITE.name || 'どうぶつカフェ図鑑';
  const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-4.6-9.3-9.1C1 8.6 2.8 5 6.3 5c2 0 3.7 1.1 4.7 2.7h2C14 6.1 15.7 5 17.7 5c3.500 0 5.3 3.6 3.600 6.900C19 16.4 12 21 12 21z"/></svg>';
  const SEARCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';
  const PREF_SLUG = { '北海道': 'hokkaido', '青森県': 'aomori', '岩手県': 'iwate', '宮城県': 'miyagi', '秋田県': 'akita', '山形県': 'yamagata', '福島県': 'fukushima', '茨城県': 'ibaraki', '栃木県': 'tochigi', '群馬県': 'gunma', '埼玉県': 'saitama', '千葉県': 'chiba', '東京都': 'tokyo', '神奈川県': 'kanagawa', '新潟県': 'niigata', '富山県': 'toyama', '石川県': 'ishikawa', '福井県': 'fukui', '山梨県': 'yamanashi', '長野県': 'nagano', '岐阜県': 'gifu', '静岡県': 'shizuoka', '愛知県': 'aichi', '三重県': 'mie', '滋賀県': 'shiga', '京都府': 'kyoto', '大阪府': 'osaka', '兵庫県': 'hyogo', '奈良県': 'nara', '和歌山県': 'wakayama', '鳥取県': 'tottori', '島根県': 'shimane', '岡山県': 'okayama', '広島県': 'hiroshima', '山口県': 'yamaguchi', '徳島県': 'tokushima', '香川県': 'kagawa', '愛媛県': 'ehime', '高知県': 'kochi', '福岡県': 'fukuoka', '佐賀県': 'saga', '長崎県': 'nagasaki', '熊本県': 'kumamoto', '大分県': 'oita', '宮崎県': 'miyazaki', '鹿児島県': 'kagoshima', '沖縄県': 'okinawa' };
  const PREFS = Object.keys(PREF_SLUG);
  const SLUG_PREF = Object.fromEntries(PREFS.map(p => [PREF_SLUG[p], p]));

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const has = v => !(v === null || v === undefined || String(v).trim() === '');
  const val = v => has(v) ? esc(v) : '—';
  const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';
  const enc = encodeURIComponent;
  const cleanPath = p => CLEAN ? p.replace(/^index\.html/, '').replace(/^(\w+)\.html/, '$1') : p;
  const asset = p => ROOT + p;

  /* ---- リンク先（静的ページがあるときは /cafe/<id>/ 形式、無いときは cafe.html?id= 形式） ---- */
  const href = {
    home: () => STATIC ? ROOT : 'index.html',
    about: () => STATIC ? ROOT + (CLEAN ? 'about' : 'about.html') : 'about.html',
    favs: () => (STATIC ? ROOT : 'index.html') + '?fav=1',
    animalsAnchor: () => (STATIC ? ROOT : 'index.html') + '#animals',
    cafe: id => STATIC ? ROOT + 'cafe/' + enc(id) + '/' : 'cafe.html?id=' + enc(id),
    animal: id => STATIC ? ROOT + 'animal/' + enc(id) + '/' : 'animal.html?animal=' + enc(id),
    animalPref: (id, pref) => STATIC && PREF_SLUG[pref] ? ROOT + 'animal/' + enc(id) + '/' + PREF_SLUG[pref] + '/'
      : href.animal(id) + (STATIC ? '?' : '&') + 'pref=' + enc(pref),
    pref: pref => STATIC && PREF_SLUG[pref] ? ROOT + 'pref/' + PREF_SLUG[pref] + '/' : (STATIC ? ROOT : 'index.html') + '?pref=' + enc(pref)
  };
  /* canonical / og:url 用の絶対URL。p は href.* が返す値か "about.html" のような旧形式 */
  const abs = p => {
    if (!BASE) return p;
    if (p.charAt(0) === '/') return ORIGIN + p;
    return BASE + '/' + cleanPath(p);
  };

  /* ---- 集計 ---- */
  const byAnimal = id => CAFES.filter(c => (c.animals || []).includes(id));
  const byPref = pref => CAFES.filter(c => c.prefecture === pref);
  const byAnimalPref = (id, pref) => CAFES.filter(c => (c.animals || []).includes(id) && c.prefecture === pref);
  function prefCounts(list) { /* 都道府県ごとの店数（多い順、同数は JIS の並び） */
    const m = new Map(); list.forEach(c => has(c.prefecture) && m.set(c.prefecture, (m.get(c.prefecture) || 0) + 1));
    return PREFS.filter(p => m.has(p)).map(p => ({ pref: p, n: m.get(p) })).sort((a, b) => b.n - a.n || PREFS.indexOf(a.pref) - PREFS.indexOf(b.pref));
  }
  function animalCounts(list) {
    return ANIMALS.map(a => ({ a, n: list.filter(c => (c.animals || []).includes(a.id)).length })).filter(x => x.n > 0);
  }

  /* ---- 共通の部品 ---- */
  /* ドット絵：img/pixel/<id>.png があれば本物、無ければ旧SVGにフォールバック */
  const pix = (id, cls) => `<img class="px ${cls || ''}" src="${asset('img/pixel/' + esc(id) + '.png')}" alt="" loading="lazy" onerror="this.onerror=null;this.classList.add('fb');this.src='${asset('img/' + esc(id) + '.svg')}'">`;
  const band = (cls, inner) => `<section class="band ${cls}"><div class="wrap">${inner}</div></section>`;
  const sechead = (ja, en, extra) => `<div class="sec-title"><span class="en">${esc(en)}</span><h2>${esc(ja)}</h2>${extra || ''}</div>`;
  const primary = c => AMAP[(c.animals || [])[0]] || { color: '#eee', id: 'other' };
  function thumb(c, ribbon) {
    const a = primary(c);
    const rb = ribbon && has(c.prefecture) ? `<span class="ribbon">${esc(c.prefecture)}</span>` : '';
    const inner = c.image ? `<img class="photo" src="${esc(c.image)}" alt="" loading="lazy">` : pix(a.id, 'ill');
    return `<div class="thumb">${inner}${rb}</div>`;
  }
  function badgesOf(c) {
    const b = [];
    const lv = Number(c.price_level);
    if (lv >= 1 && lv <= 4) b.push(`<span class="bdg" title="料金の目安：${esc(PRICE[lv])}">${'¥'.repeat(lv)}</span>`);
    if (has(c.reservation)) {
      const cls = c.reservation === '必須' ? ' rv-must' : c.reservation === '推奨' ? ' rv-reco' : '';
      b.push(`<span class="bdg${cls}">予約${esc(c.reservation)}</span>`);
    }
    return b.length ? `<div class="badges">${b.join('')}</div>` : '';
  }
  function tagsOf(c) {
    const an = (c.animals || []).map(id => AMAP[id]).filter(Boolean).map(a => `<span class="tag an" style="--c:${esc(a.color)}">${esc(a.short)}</span>`);
    const ft = (c.features || []).filter(has).map(x => `<span class="tag">#${esc(x)}</span>`);
    const t = an.concat(ft);
    return t.length ? `<div class="tags">${t.join('')}</div>` : '';
  }
  function card(c) {
    const area = [c.prefecture, c.area].filter(has).join(' ');
    const acc = has(c.access) ? ` ／ ${esc(c.access)}` : '';
    return `<article class="card" data-id="${esc(c.id)}" style="--c:${esc(primary(c).color)}">${thumb(c, true)}
      <button class="fbtn" data-fav="${esc(c.id)}" aria-pressed="${isFav(c.id)}" aria-label="お気に入り">${HEART}</button>
      <div class="body"><h3><a href="${href.cafe(c.id)}">${esc(c.name)}</a></h3>
      <div class="area">${area ? esc(area) : '—'}${acc}</div>${badgesOf(c)}${tagsOf(c)}<span class="detail-link" aria-hidden="true">DETAIL<i class="go">→</i></span></div></article>`;
  }
  const grid = list => `<div class="grid">${list.map(card).join('')}</div>`;

  function header() {
    return `<header class="hdr"><div class="wrap"><a class="logo" href="${href.home()}">${pix('cat', 'logo-px')}<span>${esc(SITE_NAME)}</span></a>
      <nav class="hnav" aria-label="メニュー"><a class="about-link" href="${href.about()}">このサイトについて</a>
      <a class="favlink" href="${href.favs()}" aria-label="お気に入り">${HEART}<span class="badge" id="badge" hidden>0</span></a></nav></div></header>`;
  }
  function footer() {
    const parts = [`<nav aria-label="フッター"><a href="${href.home()}">トップ</a><a href="${href.animalsAnchor()}">動物から探す</a><a href="${href.about()}">このサイトについて</a></nav>`];
    if (SITE.disclaimer) parts.push(`<p>${esc(SITE.disclaimer)}</p>`);
    if (SITE.updated) parts.push(`<p>データ更新：${esc(SITE.updated)}</p>`);
    parts.push(`<p>© ${esc(SITE_NAME)}</p>`);
    return `<footer class="ftr"><div class="wrap">${pix('cat', 'ftr-px')}${parts.join('')}</div></footer>`;
  }
  const frame = inner => header() + `<main>${inner}</main>` + footer();
  function notFound(msg) {
    return band('b-cream', `<div class="notfound"><div class="nf-px" aria-hidden="true">${pix('other')}</div><p class="eyebrow">Not Found</p><h1>${esc(msg)}</h1>
      <p>URLが変わったか、掲載が終了した可能性があります。</p>
      <div class="nf-actions"><a class="btn" href="${href.home()}">トップへ戻る</a><a class="btn ghost" href="${href.animalsAnchor()}">動物から探す</a></div></div>`);
  }
  const crumb = items => `<div class="crumb">${items.map((it, i) => i === items.length - 1 || !it.href ? esc(it.name) : `<a href="${it.href}">${esc(it.name)}</a>`).join(' / ')}</div>`;
  /* 都道府県のリンクの列（件数つき）。a.chip は CSS でボタンのチップと同じ見た目 */
  function prefLinks(counts, toHref, label) {
    if (!counts.length) return '';
    return `<nav class="pref-links" aria-label="${esc(label || '都道府県から選ぶ')}">${counts.map(x => `<a class="chip" href="${toHref(x.pref)}">${esc(x.pref)}<small>${x.n}</small></a>`).join('')}</nav>`;
  }

  /* ---- トップ ---- */
  function factLine() {
    const n = CAFES.length; if (!n) return '';
    const prefs = new Set(CAFES.map(c => c.prefecture).filter(Boolean)).size;
    const kinds = ANIMALS.filter(a => CAFES.some(c => (c.animals || []).includes(a.id))).length;
    return `<p class="fact">いま <b>${n}</b> 店を掲載（${prefs}都道府県・${kinds}種の動物）</p>`;
  }
  function hero() {
    const wins = ANIMALS.map(a => `<span class="win" style="--c:${esc(a.color)}">${pix(a.id)}</span>`).join('');
    const tiles = ANIMALS.map(a => {
      const n = byAnimal(a.id).length;
      return `<a class="tile${n ? '' : ' zero'}" href="${href.animal(a.id)}" style="--c:${esc(a.color)}"><span class="tpx">${pix(a.id)}</span><span class="nm">${esc(a.short)}</span><span class="ct">${n ? n + ' 店' : '準備中'}</span></a>`;
    }).join('');
    return band('b-hero', `<div class="hero"><div class="hero-txt"><div class="eyebrow">Animal Cafe Guide</div><h1>${esc(SITE_NAME)}</h1>
      ${SITE.tagline ? `<p class="tagline">${esc(SITE.tagline)}</p>` : ''}${SITE.description ? `<p class="desc">${esc(SITE.description)}</p>` : ''}${factLine()}
      <a class="btn hero-cta" href="#animals">動物から探す<i class="go">↓</i></a></div>
      <div class="collage" aria-hidden="true">${wins}</div></div>`)
      + band('b-mint tiles-sec" id="animals', `${sechead('動物から探す', 'Find by animal')}<div class="tiles">${tiles}</div>`)
      + prefBand();
  }
  function prefBand() {
    const counts = prefCounts(CAFES); if (!counts.length) return '';
    return band('b-cream pref-sec', `${sechead('都道府県から探す', 'Find by area')}${prefLinks(counts, href.pref, '都道府県から探す')}`);
  }

  /* ---- 動物別・都道府県別の見出し ---- */
  function animalHead(a, pref) {
    const list = pref ? byAnimalPref(a.id, pref) : byAnimal(a.id);
    const n = list.length;
    const items = [{ name: 'TOP', href: href.home() }, { name: a.name, href: href.animal(a.id) }];
    if (pref) items.push({ name: pref });
    const links = pref ? '' : prefLinks(prefCounts(list), p => href.animalPref(a.id, p), a.name + 'を都道府県から選ぶ');
    const back = pref ? `<p class="pref-back"><a href="${href.animal(a.id)}">全国の${esc(a.name)}一覧へ →</a></p>` : '';
    return band('b-mint b-top', crumb(items) +
      `<div class="animal-head${pref || a.name.length > 7 ? ' long' : ''}" style="--c:${esc(a.color)}"><span class="apx" aria-hidden="true">${pix(a.id)}</span><div><div class="eyebrow">${pref ? 'Area' : 'Animal'}</div><h1>${pref ? esc(pref) + 'の' : ''}${esc(a.name)}<span class="cnt">${n ? n + ' 店' : '準備中'}</span></h1>${a.description ? `<p>${esc(a.description)}</p>` : ''}${links}${back}</div></div>`);
  }
  function prefHead(pref) {
    const list = byPref(pref), n = list.length, kinds = animalCounts(list);
    const top = kinds.slice().sort((x, y) => y.n - x.n)[0];
    const links = kinds.length ? `<nav class="pref-links" aria-label="${esc(pref)}の動物から選ぶ">${kinds.map(x => `<a class="chip" href="${href.animalPref(x.a.id, pref)}">${esc(x.a.short)}<small>${x.n}</small></a>`).join('')}</nav>` : '';
    return band('b-mint b-top', crumb([{ name: 'TOP', href: href.home() }, { name: pref }]) +
      `<div class="animal-head long" style="--c:${esc(top ? top.a.color : '#eee')}"><span class="apx" aria-hidden="true">${pix(top ? top.a.id : 'cat')}</span><div><div class="eyebrow">Area</div><h1>${esc(pref)}の動物カフェ<span class="cnt">${n ? n + ' 店' : '準備中'}</span></h1>
      <p>${esc(pref)}で、料金を払って動物とふれあえるカフェや屋内施設をまとめたページ。動物の種類ごとに料金の目安・営業時間・アクセス・予約の要否を、公式サイトで確認した情報からまとめている。</p>${links}</div></div>`);
  }
  /* JS が動かない環境・検索エンジン向けの一覧（JS が動けば app.js が検索つきの一覧に置き換える） */
  function listStatic(list, title) {
    return band('b-cream b-list', `${sechead(title || 'お店を探す', 'Search')}
      <div class="count"><span class="num">${list.length}</span><span class="en">Cafes</span></div>
      ${list.length ? grid(list) : `<div class="empty"><span class="empty-px" aria-hidden="true">${pix('cat')}</span><p>準備中です。店舗情報を調査しています。</p></div>`}`);
  }

  /* ---- 楽天アフィリエイト（SITE.rakuten.link が設定されているときだけ出す） ---- */
  const rakuten = (() => {
    const r = SITE.rakuten || {}, m = String(r.link || '').match(/hb\.afl\.rakuten\.co\.jp\/hgc\/([0-9a-f.]+)\//i);
    if (!m) return null;
    const ut = (String(r.link).match(/[?&]ut=([^&#]+)/) || [])[1];
    const wrap = url => 'https://hb.afl.rakuten.co.jp/hgc/' + m[1] + '/?pc=' + enc(url) + '&m=' + enc(url) + '&link_type=hybrid_url' + (ut ? '&ut=' + ut : '');
    return { goods: r.goods || {}, wrap };
  })();
  function prBand(c, a) {
    if (!rakuten) return '';
    const words = rakuten.goods[a.id] || [];
    const goodsLinks = words.map(w => `<a class="pr-link" href="${esc(rakuten.wrap('https://search.rakuten.co.jp/search/mall/' + enc(w) + '/'))}" target="_blank" rel="noopener sponsored">${esc(w)} ↗</a>`).join('');
    const slug = PREF_SLUG[c.prefecture];
    const travel = slug ? `<a class="pr-link" href="${esc(rakuten.wrap('https://travel.rakuten.co.jp/yado/' + slug + '/'))}" target="_blank" rel="noopener sponsored">${esc(c.prefecture)}の宿を探す ↗</a>` : '';
    if (!goodsLinks && !travel) return '';
    const kind = (a.short || a.name || '動物').replace(/カフェ$/, '');
    return band('b-cream pr-band', `<div class="pr-head"><span class="pr-label">広告（楽天アフィリエイト）</span><h2>あわせてチェック</h2></div><div class="pr-grid">
      ${goodsLinks ? `<div class="pr-card"><h3>${esc(kind)}のグッズを楽天市場で探す</h3><p>家でも${esc(kind)}と過ごしたい人に。検索結果ページが開きます。</p><div class="pr-links">${goodsLinks}</div></div>` : ''}
      ${travel ? `<div class="pr-card"><h3>遠出するなら楽天トラベル</h3><p>${esc(c.prefecture)}の宿の一覧ページが開きます。泊まりがけで動物カフェめぐりをする人に。</p><div class="pr-links">${travel}</div></div>` : ''}
    </div>`);
  }

  /* ---- 店の詳細 ---- */
  function similar(c) {
    const sims = CAFES.filter(x => x.id !== c.id && (x.animals || []).some(t => (c.animals || []).includes(t))).slice(0, 6);
    const used = new Set(sims.map(x => x.id).concat(c.id));
    const prefs = has(c.prefecture) ? CAFES.filter(x => !used.has(x.id) && x.prefecture === c.prefecture).slice(0, 6) : [];
    return { sims, prefs };
  }
  function detailMain(c) {
    const a = primary(c), fav = isFav(c.id), url = safeUrl(c.url);
    const mapUrl = has(c.address) ? 'https://www.google.com/maps/search/?api=1&query=' + enc(c.address) : '';
    const addrCell = has(c.address) ? esc(c.address) + `<a class="maplink" href="${esc(mapUrl)}" target="_blank" rel="noopener">地図で見る ↗</a>` : '—';
    const rows = [['住所', addrCell, true], ['アクセス', c.access], ['料金', c.price], ['営業時間', c.hours], ['定休日', c.closed], ['予約', c.reservation]]
      .map(r => `<tr><th>${r[0]}</th><td>${r[2] ? r[1] : val(r[1])}</td></tr>`).join('');
    const { sims, prefs } = similar(c);
    const items = [{ name: 'TOP', href: href.home() }];
    if (a.name) items.push({ name: a.name, href: href.animal(a.id) });
    if (has(c.prefecture) && a.name) items.push({ name: c.prefecture, href: href.animalPref(a.id, c.prefecture) });
    items.push({ name: c.name });
    return band('b-cream b-top', crumb(items) +
      `<section class="detail" style="--c:${esc(a.color)}">${thumb(c)}<div><div class="eyebrow">Cafe</div><h1>${esc(c.name)}</h1>${badgesOf(c)}
      <div class="actions">${url ? `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener">公式サイトを見る ↗</a>` : ''}
      <button class="favbig" type="button" data-fav="${esc(c.id)}" aria-pressed="${fav}">${HEART}<span>${fav ? 'お気に入り済み' : 'お気に入りに追加'}</span></button>
      <button class="copybtn" type="button" id="copybtn">URLをコピー</button></div>
      <div class="meta">確認日：${val(c.checked)}</div>${tagsOf(c)}
      ${has(c.description) ? `<p class="lead">${esc(c.description)}</p>` : ''}
      <table class="info">${rows}</table></div></section>`)
      + prBand(c, a)
      + band('b-mint', `${sechead('同じ動物の店', 'Similar')}<div class="grid">${sims.length ? sims.map(card).join('') : '<div class="empty">まだ登録がありません。</div>'}</div>`)
      + (prefs.length ? band('b-cream', `${sechead('同じ都道府県の店', 'Nearby', `<span class="sub">${esc(c.prefecture)}</span>`)}<div class="grid">${prefs.map(card).join('')}</div>`) : '');
  }

  /* ---- このサイトについて ---- */
  function aboutMain() {
    return band('b-cream b-top', `<article class="about-page"><div class="eyebrow">About</div><h1>このサイトについて</h1>
      ${SITE.about ? `<p>${esc(SITE.about)}</p>` : ''}
      <h2>掲載の方針</h2>
      <ul><li>掲載する情報は、各店の公式サイトや公式SNSで確認した内容をもとに、自分たちの言葉でまとめています。</li>
      <li>掲載は無料です。店からお金をもらって順位や紹介文を変えることはしていません。</li>
      <li>写真は使っていません。画面の動物の絵は、このサイトのためにAI（Codexの画像生成）で作ったドット絵です。</li>
      <li>各店の「確認日」は、公式情報を見た日です。その後に変わっていることがあります。</li></ul>
      <h2>掲載内容の修正依頼</h2>
      <p>店名・料金・営業時間などの間違いや、閉店・休業のお知らせがあれば、修正をお願いできます。</p>
      <div class="box"><p>修正依頼は GitHub の Issues で受け付けています（GitHub のアカウントが必要です）。店名と、どこがどう違うかを書いてください。</p><p><a class="btn" href="https://github.com/pon524/animal-cafe-portal/issues/new?title=%E6%8E%B2%E8%BC%89%E5%86%85%E5%AE%B9%E3%81%AE%E4%BF%AE%E6%AD%A3%E4%BE%9D%E9%A0%BC&amp;body=%E5%BA%97%E5%90%8D%EF%BC%9A%0A%E7%9B%B4%E3%81%97%E3%81%A6%E3%81%BB%E3%81%97%E3%81%84%E3%81%A8%E3%81%93%E3%82%8D%EF%BC%9A%0A%E6%AD%A3%E3%81%97%E3%81%84%E6%83%85%E5%A0%B1%E3%81%8C%E5%88%86%E3%81%8B%E3%82%8B%E5%85%AC%E5%BC%8F%E3%83%9A%E3%83%BC%E3%82%B8%EF%BC%9A%0A" target="_blank" rel="noopener">修正を依頼する</a></p><p class="note">店の運営者の方も、同じ窓口から掲載の取り下げや追加をお知らせください。</p></div>
      <h2>広告について</h2>
      <p>このサイトは Google AdSense の広告を表示しています。Google などの第三者配信事業者は Cookie を使い、過去の閲覧内容にもとづいた広告を出すことがあります。パーソナライズ広告は <a href="https://www.google.com/settings/ads" target="_blank" rel="noopener">Google の広告設定</a> で無効にできます。広告の仕組みは <a href="https://policies.google.com/technologies/ads?hl=ja" target="_blank" rel="noopener">Google のポリシーと規約</a> をご覧ください。</p>
      ${rakuten ? '<p>また、楽天アフィリエイトに参加しています。店のページにある「あわせてチェック」の枠は広告で、リンク先で買い物や宿の予約があると、このサイトに紹介料が入ることがあります。各店とは無関係で、店の紹介内容には影響しません。</p>' : ''}
      <p>このサイト自身は、お気に入りの保存にブラウザの localStorage を使うだけで、個人を特定する情報は集めていません。</p>
      <h2>免責</h2>
      ${SITE.disclaimer ? `<p>${esc(SITE.disclaimer)}</p>` : ''}
      <p>このサイトの情報を使って生じた損害について、運営は責任を負えません。最終的な判断は、各店の公式の案内をもとにしてください。</p></article>`);
  }

  /* ---- title / description / canonical（ページの種類ごと） ---- */
  const cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const names = (list, n) => list.slice(0, n).map(c => c.name).join('、');
  const meta = {
    index: () => ({ title: SITE_NAME + (SITE.tagline ? ' | ' + SITE.tagline : ''), desc: SITE.description, path: href.home() || 'index.html' }),
    favs: () => ({ title: 'お気に入り | ' + SITE_NAME, desc: SITE.description }),
    about: () => ({ title: 'このサイトについて | ' + SITE_NAME, desc: '掲載の方針、掲載内容の修正依頼のご案内、免責事項をまとめたページです。', path: href.about() }),
    animal: a => {
      const list = byAnimal(a.id), pc = prefCounts(list);
      const where = pc.length ? `${pc.length}都道府県（${pc.slice(0, 4).map(x => x.pref).join('・')}など）` : '全国';
      return { title: `${a.name}一覧 全国${list.length}店 | ${SITE_NAME}`, desc: cut(`${a.description || ''} 全国の${a.name}を${list.length}店、${where}から探せる。料金の目安・営業時間・アクセス・予約の要否を公式サイトで確認した情報からまとめている。`, 150), path: href.animal(a.id) };
    },
    animalPref: (a, pref) => {
      const list = byAnimalPref(a.id, pref);
      return { title: `${pref}の${a.name} ${list.length}店 | ${SITE_NAME}`, desc: cut(`${pref}で${(a.short || '').replace(/カフェ$/, '')}とふれあえる${a.name}を${list.length}店掲載。${names(list, 4)}など。料金の目安・営業時間・アクセス・予約の要否を公式サイトで確認した情報からまとめている。`, 150), path: href.animalPref(a.id, pref) };
    },
    pref: pref => {
      const list = byPref(pref), kinds = animalCounts(list).slice().sort((x, y) => y.n - x.n);
      const k = kinds.slice(0, 3).map(x => (x.a.short || '').replace(/カフェ$/, '')).join('・');
      return { title: `${pref}の動物カフェ ${list.length}店（${k}）| ${SITE_NAME}`, desc: cut(`${pref}で動物とふれあえるカフェ・屋内施設を${list.length}店掲載。${kinds.map(x => x.a.name + x.n + '店').join('、')}。料金の目安・営業時間・アクセス・予約の要否を公式サイトで確認した情報からまとめている。`, 150), path: href.pref(pref) };
    },
    cafe: c => {
      const a = primary(c), where = [c.prefecture, c.area].filter(has).join(' ');
      let d = `${where ? where + 'の' : ''}${a.name || '動物カフェ'}「${c.name}」。${has(c.description) ? c.description : ''}`;
      if (d.length < 110 && has(c.price)) d += ` 料金は${c.price}。`;
      return { title: `${c.name}｜${where ? where + 'の' : ''}${a.name || '動物カフェ'} | ${SITE_NAME}`, desc: cut(d, 150), type: 'article', path: href.cafe(c.id) };
    }
  };

  /* ---- 構造化データ（JSON-LD）。オブジェクトを返す ---- */
  function ldBreadcrumb(items) {
    return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => Object.assign({ '@type': 'ListItem', position: i + 1, name: it.name }, it.href ? { item: abs(it.href) } : {})) };
  }
  function ldCafe(c) {
    const o = { '@context': 'https://schema.org', '@type': 'CafeOrCoffeeShop', name: c.name };
    const url = safeUrl(c.url); if (url) o.url = url;
    if (has(c.description)) o.description = c.description;
    if (has(c.address) || has(c.prefecture)) {
      o.address = { '@type': 'PostalAddress', addressCountry: 'JP' };
      if (has(c.prefecture)) o.address.addressRegion = c.prefecture;
      if (has(c.address)) o.address.streetAddress = c.address;
    }
    const m = String(c.hours || '').match(/^(\d{1,2}):(\d{2})\s*[〜~\-–ー]\s*(\d{1,2}):(\d{2})$/);
    if (m && c.closed === '無休') o.openingHours = `Mo-Su ${m[1].padStart(2, '0')}:${m[2]}-${m[3].padStart(2, '0')}:${m[4]}`;
    const lv = Number(c.price_level); if (lv >= 1 && lv <= 4) o.priceRange = '¥'.repeat(lv);
    const a = primary(c), items = [{ name: 'TOP', href: href.home() }];
    if (a.name) items.push({ name: a.name, href: href.animal(a.id) });
    if (has(c.prefecture) && a.name) items.push({ name: c.prefecture, href: href.animalPref(a.id, c.prefecture) });
    items.push({ name: c.name, href: href.cafe(c.id) });
    return [o, ldBreadcrumb(items)];
  }
  function ldList(list, name, crumbs, limit) {
    const items = list.slice(0, limit || 100).map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, url: abs(href.cafe(c.id)) }));
    return [{ '@context': 'https://schema.org', '@type': 'ItemList', name, numberOfItems: list.length, itemListElement: items }, ldBreadcrumb(crumbs)];
  }
  function ldSite() {
    const o = { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, url: abs(href.home() || 'index.html') };
    if (SITE.description) o.description = SITE.description;
    if (BASE) o.potentialAction = { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: abs(href.home() || 'index.html') + '?q={search_term_string}' }, 'query-input': 'required name=search_term_string' };
    return [o];
  }
  const ldJson = arr => JSON.stringify(arr.length === 1 ? arr[0] : arr).replace(/</g, '\\u003c');

  return {
    STATIC, ROOT, BASE, CLEAN, SITE_NAME, AMAP, PRICE, HEART, SEARCH, PREF_SLUG, SLUG_PREF, PREFS,
    esc, has, val, safeUrl, enc, cleanPath, abs, asset, href,
    byAnimal, byPref, byAnimalPref, prefCounts, animalCounts,
    pix, band, sechead, primary, thumb, badgesOf, tagsOf, card, grid, header, footer, frame, notFound, crumb, prefLinks,
    hero, prefBand, animalHead, prefHead, listStatic, prBand, detailMain, aboutMain, similar,
    meta, ldBreadcrumb, ldCafe, ldList, ldSite, ldJson
  };
});
