#!/usr/bin/env node
/* prerender.js — build.py から呼ばれる。site/data.js と site/js/render.js を読み、
   検索エンジンが読める静的ページと sitemap.xml を書き出す。
     site/cafe/<店id>/index.html            店ごと
     site/animal/<動物id>/index.html         動物ごと
     site/animal/<動物id>/<都道府県>/index.html  動物×都道府県（1店以上）
     site/pref/<都道府県>/index.html          都道府県ごと
     site/index.html・site/about.html        <!--app--> … <!--/app--> の間に中身を入れる
   環境変数：PRERENDER_BASE（公開URL。空なら canonical 等は作らず sitemap も作らない）、PRERENDER_CLEAN=1（拡張子なしURLの置き場）。
   Node 14 以上。古い Node でも動くように ?. と ?? は使わない。 */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT_DIR = path.resolve(__dirname, '..'), SITE_DIR = path.join(ROOT_DIR, 'site');
const base = String(process.env.PRERENDER_BASE || '').replace(/\/+$/, '');
const clean = process.env.PRERENDER_CLEAN === '1';
const root = base ? base.replace(/^https?:\/\/[^/]+/, '').replace(/\/+$/, '') + '/' : '/';

global.window = {};
require(path.join(SITE_DIR, 'data.js'));
const SITE = window.SITE || {}, ANIMALS = window.ANIMALS || [], CAFES = window.CAFES || [];
const R = require(path.join(SITE_DIR, 'js/render.js'))(SITE, ANIMALS, CAFES, { staticPages: true, root, base, cleanUrls: clean });
const { esc, href } = R;

/* 共通の head。AdSense のタグは index.html に書いてあるものをそのまま使う（二重管理を避ける） */
const indexSrc = fs.readFileSync(path.join(SITE_DIR, 'index.html'), 'utf8');
const adsense = (indexSrc.match(/<script[^>]*adsbygoogle[^>]*><\/script>/) || [''])[0];
const ogImage = R.abs(root + 'img/ogp.png');
function page(o) {
  /* o: {title, desc, path, type, ld, bodyPage, pre, ctx, main} */
  const canonical = base ? `<link rel="canonical" href="${esc(R.abs(o.path))}">\n<meta property="og:url" content="${esc(R.abs(o.path))}">\n` : '';
  const ld = o.ld && o.ld.length ? `<script type="application/ld+json">${R.ldJson(o.ld)}</script>\n` : '';
  const ctx = o.ctx ? `<script>window.PAGE_CTX = ${JSON.stringify(o.ctx).replace(/</g, '\\u003c')};</script>\n` : '';
  const desc = String(o.desc || SITE.description || '').replace(/\s+/g, ' ').trim();
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="${o.type || 'website'}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:locale" content="ja_JP">
<meta property="og:site_name" content="${esc(R.SITE_NAME)}">
<meta name="twitter:card" content="summary_large_image">
${canonical}<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@400;500;700;900&family=Zen+Old+Mincho:wght@500;700&display=swap" rel="stylesheet">
<link rel="icon" href="${root}img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${root}css/style.css">
${ld}${adsense ? '<!-- Google AdSense -->\n' + adsense + '\n' : ''}</head>
<body data-page="${o.bodyPage}">
<div id="app" data-prerendered="${o.pre}">${R.frame(o.main)}</div>
${ctx}<script src="${root}data.js"></script>
<script src="${root}js/render.js"></script>
<script src="${root}js/app.js"></script>
</body>
</html>
`;
}

function rmrf(p) { if (fs.existsSync(p)) fs.rmSync ? fs.rmSync(p, { recursive: true, force: true }) : fs.rmdirSync(p, { recursive: true }); }
function write(rel, html) {
  const p = path.join(SITE_DIR, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, html, 'utf8');
}
const urls = []; // sitemap 用 [path, lastmod]
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const updated = isDate(SITE.updated) ? SITE.updated : '';
const TOP = { name: 'TOP', href: href.home() };

/* 古い生成物を消してから作る（店が減ったときに残らないように） */
['cafe', 'animal', 'pref'].forEach(d => rmrf(path.join(SITE_DIR, d)));

/* 店ごと */
let nCafe = 0;
CAFES.forEach(c => {
  const m = R.meta.cafe(c);
  write(`cafe/${c.id}/index.html`, page({ title: m.title, desc: m.desc, path: m.path, type: 'article', ld: R.ldCafe(c), bodyPage: 'cafe', pre: 'cafe',
    ctx: { cafe: c.id, path: href.cafe(c.id) }, main: R.detailMain(c) }));
  urls.push([m.path, isDate(c.checked) ? c.checked : updated]); nCafe++;
});

/* 動物ごと・動物×都道府県 */
let nAnimal = 0, nAnimalPref = 0;
ANIMALS.forEach(a => {
  const list = R.byAnimal(a.id); if (!list.length) return;
  const m = R.meta.animal(a);
  write(`animal/${a.id}/index.html`, page({ title: m.title, desc: m.desc, path: m.path, ld: R.ldList(list, m.title, [TOP, { name: a.name, href: href.animal(a.id) }]), bodyPage: 'animal', pre: 'animal',
    ctx: { animal: a.id, path: href.animal(a.id) }, main: R.animalHead(a) + R.listStatic(list, a.name + 'の一覧') }));
  urls.push([m.path, updated]); nAnimal++;
  R.prefCounts(list).forEach(x => {
    const sub = R.byAnimalPref(a.id, x.pref), mm = R.meta.animalPref(a, x.pref), slug = R.PREF_SLUG[x.pref];
    write(`animal/${a.id}/${slug}/index.html`, page({ title: mm.title, desc: mm.desc, path: mm.path, ld: R.ldList(sub, mm.title, [TOP, { name: a.name, href: href.animal(a.id) }, { name: x.pref, href: mm.path }]), bodyPage: 'animal', pre: 'animal',
      ctx: { animal: a.id, pref: x.pref, path: mm.path, listPath: href.animal(a.id) }, main: R.animalHead(a, x.pref) + R.listStatic(sub, x.pref + 'の' + a.name) }));
    urls.push([mm.path, updated]); nAnimalPref++;
  });
});

/* 都道府県ごと */
let nPref = 0;
R.prefCounts(CAFES).forEach(x => {
  const list = R.byPref(x.pref), m = R.meta.pref(x.pref), slug = R.PREF_SLUG[x.pref];
  write(`pref/${slug}/index.html`, page({ title: m.title, desc: m.desc, path: m.path, ld: R.ldList(list, m.title, [TOP, { name: x.pref, href: m.path }]), bodyPage: 'index', pre: 'pref',
    ctx: { pref: x.pref, path: m.path, listPath: href.home() }, main: R.prefHead(x.pref) + R.listStatic(list, x.pref + 'の動物カフェ') }));
  urls.push([m.path, updated]); nPref++;
});

/* トップと about：<!--app--> … <!--/app--> の間を差し替え、<!--ld--> … <!--/ld--> に構造化データを入れる */
function patchFlat(name, pre, main, ld) {
  const p = path.join(SITE_DIR, name);
  let s = fs.readFileSync(p, 'utf8'), t = s;
  t = t.replace(/<!--app-->[\s\S]*?<!--\/app-->/, `<!--app--><div id="app" data-prerendered="${pre}">${R.frame(main)}</div><!--/app-->`);
  t = t.replace(/<!--ld-->[\s\S]*?<!--\/ld-->/, `<!--ld--><script type="application/ld+json">${R.ldJson(ld)}</script><!--/ld-->`);
  if (t !== s) fs.writeFileSync(p, t, 'utf8');
  return t !== s;
}
patchFlat('index.html', 'index', R.hero(), R.ldSite());
patchFlat('about.html', 'about', R.aboutMain(), R.ldBreadcrumb([TOP, { name: 'このサイトについて', href: href.about() }]));
urls.unshift([href.home(), updated], [href.about(), updated]);

/* sitemap.xml（公開URLがあるときだけ） */
const sm = path.join(SITE_DIR, 'sitemap.xml');
if (base) {
  const x = s => String(s).replace(/&/g, '&amp;');
  const body = urls.map(([p, lm]) => `<url><loc>${x(R.abs(p))}</loc>${lm ? `<lastmod>${lm}</lastmod>` : ''}</url>`).join('\n');
  fs.writeFileSync(sm, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`, 'utf8');
} else if (fs.existsSync(sm)) fs.unlinkSync(sm);

console.log(`prerender: cafe ${nCafe}, animal ${nAnimal}, animal×pref ${nAnimalPref}, pref ${nPref}, index/about patched${base ? `, sitemap ${urls.length} urls` : ' (no BASE: sitemap skipped)'}`);
