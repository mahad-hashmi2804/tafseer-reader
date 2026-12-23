/* Comparative Tafseer — Quran Foundation relay (Cloudflare Worker)
 *
 * Why this exists: the Quran Foundation API needs a secret and cannot be called from a
 * browser, and its Developer Terms do not allow saving its content into a static site.
 * This tiny relay holds the secret, asks the API on a reader's behalf, and keeps each
 * answer in Cloudflare's cache for at most 7 days (the Terms' limit).
 *
 * Settings (Cloudflare dashboard → your Worker → Settings → Variables and Secrets):
 *   QF_CLIENT_ID      (Secret)  production client ID from the Quran Foundation console
 *   QF_CLIENT_SECRET  (Secret)  production client secret
 *   ALLOWED_ORIGINS   (Text)    where your site lives, comma-separated,
 *                               e.g. https://yourname.github.io,http://localhost:8765
 *
 * Routes (GET only):
 *   /hadith?key=18:10&page=1     hadith linked to an ayah (Sunnah.com, via Quran Foundation)
 *   /related?key=18:10           curated related-verse groups
 *   /verses?keys=2:201,3:8       Arabic + Saheeh International for up to 12 ayat
 *   /reflect?key=18:10&page=1    QuranReflect lessons and reflections (reviewed, verified authors)
 */
const API = 'https://apis.quran.foundation';
const AUTH = 'https://oauth2.quran.foundation/oauth2/token';
const SCOPES = 'content.quran.read content.hadith.read content.translations.read post.read';
const WEEK = 7 * 24 * 3600;
const KEY = /^\d{1,3}:\d{1,3}$/;

let token = null, tokenExp = 0;
async function getToken(env) {
  if (token && Date.now() < tokenExp - 60000) return token;
  const r = await fetch(AUTH, {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded',
              'Authorization': 'Basic ' + btoa(env.QF_CLIENT_ID + ':' + env.QF_CLIENT_SECRET)},
    body: 'grant_type=client_credentials&scope=' + encodeURIComponent(SCOPES),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('auth failed: ' + (j.error || r.status));
  token = j.access_token; tokenExp = Date.now() + (j.expires_in || 3600) * 1000;
  return token;
}
async function qf(env, path) {
  const r = await fetch(API + path, {headers: {'x-auth-token': await getToken(env), 'x-client-id': env.QF_CLIENT_ID}});
  if (!r.ok) throw new Error(`upstream ${r.status} for ${path}`);
  return r.json();
}
const strip = h => String(h || '').replace(/<sup[^>]*>.*?<\/sup>/g, '').replace(/<[^>]+>/g, '').trim();

async function hadith(env, key, page) {
  const d = await qf(env, `/content/api/v4/hadith_references/by_ayah/${key}/hadiths?language=en&page=${page}`);
  return {page: d.page, more: !!d.has_more, items: (d.hadiths || []).map(h => {
    const en = (h.hadith || []).find(x => x.lang === 'en') || {}, ar = (h.hadith || []).find(x => x.lang === 'ar') || {};
    return {collection: h.name || h.collection, slug: h.collection, number: h.hadithNumber, chapter: en.chapterTitle || '',
            en: strip(en.body), ar: strip(ar.body), grade: ((en.grades || [])[0] || {}).grade || ((ar.grades || [])[0] || {}).grade || '',
            url: `https://sunnah.com/${h.collection}:${String(h.hadithNumber).replace(/\s+/g, '')}`};
  })};
}
async function related(env, key) {
  const d = await qf(env, `/content/api/v4/related_verses/by_key/${key}/grouped?language=en`);
  return {groups: (d.relations || []).flatMap(r => (r.sub_relations && r.sub_relations.length ? r.sub_relations : [r]).map(s => ({
    name: s.name === r.name ? r.name : `${r.name} — ${s.name}`, count: s.verses_count || (s.verses || []).length,
    ranges: (s.verses || []).map(v => [v.verse_key_from, v.verse_key_to]).filter(([a]) => a !== key).slice(0, 40)})))};
}
async function verses(env, keys) {
  const out = {};
  await Promise.all(keys.slice(0, 12).map(async k => {
    const d = await qf(env, `/content/api/v4/verses/by_key/${k}?translations=20&fields=text_uthmani`);
    out[k] = [d.verse.text_uthmani || '', strip(((d.verse.translations || [])[0] || {}).text)];
  }));
  return out;
}
async function reflect(env, key, page) {
  const [s, a] = key.split(':');
  const q = new URLSearchParams({tab: 'qdc', languages: '2,5', page, limit: '5', 'filter[references][0][chapterId]': s,
    'filter[references][0][from]': a, 'filter[references][0][to]': a, 'filter[postTypeIds]': '1,2', 'filter[verifiedOnly]': 'true'});
  const d = await qf(env, `/quran-reflect/v1/posts/feed?${q}`);
  return {total: d.total, page: d.currentPage, pages: d.pages, items: (d.data || []).filter(p => !p.removed && !p.hidden).map(p => ({
    id: p.id, type: p.postTypeName || (p.postTypeId === 2 ? 'Lesson' : 'Reflection'), body: strip(p.body), lang: p.languageName,
    author: (p.author && (p.author.displayName || [p.author.firstName, p.author.lastName].filter(Boolean).join(' '))) || '',
    verified: !!(p.author && p.author.verified), date: (p.publishedAt || p.createdAt || '').slice(0, 10),
    url: `https://quranreflect.com/posts/${p.id}`}))};
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const cors = {'Access-Control-Allow-Origin': allowed.includes('*') ? '*' : (allowed.includes(origin) ? origin : allowed[0] || ''),
                  'Access-Control-Allow-Methods': 'GET', 'Vary': 'Origin'};
    if (req.method === 'OPTIONS') return new Response(null, {headers: cors});
    if (req.method !== 'GET') return new Response('GET only', {status: 405, headers: cors});
    if (origin && !allowed.includes('*') && !allowed.includes(origin)) return new Response('origin not allowed', {status: 403, headers: cors});

    const cache = caches.default, ck = new Request(url.toString());
    const hit = await cache.match(ck);
    if (hit) { const r = new Response(hit.body, hit); Object.entries(cors).forEach(([k, v]) => r.headers.set(k, v)); return r; }

    const p = url.searchParams, key = p.get('key') || '', page = String(Math.max(1, Math.min(50, +p.get('page') || 1)));
    let data;
    try {
      if (url.pathname === '/hadith' && KEY.test(key)) data = await hadith(env, key, page);
      else if (url.pathname === '/related' && KEY.test(key)) data = await related(env, key);
      else if (url.pathname === '/reflect' && KEY.test(key)) data = await reflect(env, key, page);
      else if (url.pathname === '/verses') { const ks = (p.get('keys') || '').split(',').filter(k => KEY.test(k)); if (!ks.length) throw new Error('bad keys'); data = await verses(env, ks); }
      else return new Response('not found', {status: 404, headers: cors});
    } catch (e) {
      return new Response(JSON.stringify({error: String(e.message || e)}), {status: 502, headers: {...cors, 'Content-Type': 'application/json'}});
    }
    const res = new Response(JSON.stringify(data), {headers: {...cors, 'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${WEEK}`}});
    ctx.waitUntil(cache.put(ck, res.clone()));
    return res;
  },
};
