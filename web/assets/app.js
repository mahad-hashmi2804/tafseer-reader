/* Comparative Tafseer: loads data/catalog.json, then one surah (data/NNN/meta.json)
   and one tafsir at a time (data/NNN/KEY.json). Routes: #/ (all surahs),
   #/18 and #/18/45 (surah 18, ayah 45). */
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad3 = n => String(n).padStart(3, '0');

let CAT = null;                 // catalog: site, tafsirs, external, surahs
const META = {}, TAF = {};      // caches: META[n], TAF[`${n}/${key}`]
let M = null;                   // current surah meta
const S = {v: 2, theme: 'auto', surah: null, ayah: 1, wv: 'tap', wl: 'en', roots: false, tr: null, study: 'about', topic: null, mode: 'read', style: 'close', show: 'both', fs: 1,
           layout: 'desk', rail: true, lecDock: true, fview: 'ayah', cmpView: 'phrase', taf: 'ibnkathir', cmp: ['ibnkathir', 'qurtubi', 'kashshaf', 'ibnashur'], last: {}};
try {
  const old = localStorage.getItem('kahf-reader');
  Object.assign(S, JSON.parse(localStorage.getItem('tafsir-reader') || old || '{}'));
} catch (e) {}
if (!(S.v >= 2)) { S.v = 2; S.tr = null; S.wv = 'tap'; }   // older saves showed everything at once: start from the quiet defaults
delete S.wbw; delete S.relOpen; delete S.trOpen; delete S.qf; S.studyOpen = false; S.lecOpen = false; S.flash = null;
const save = () => { try { const {studyOpen, lecOpen, flash, ...keep} = S; localStorage.setItem('tafsir-reader', JSON.stringify(keep)); } catch (e) {} };  // storage key kept so readers keep their place

/* ---------- data loading ---------- */
async function getJSON(url) { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }
async function loadMeta(n) { return META[n] ||= await getJSON(`data/${pad3(n)}/meta.json`); }
const pending = {};
function taf(n, key) {               // returns sections or null (and starts loading)
  const id = `${n}/${key}`;
  if (TAF[id]) return TAF[id];
  if (!pending[id]) pending[id] = getJSON(`data/${pad3(n)}/${key}.json`).then(d => { TAF[id] = d.secs; render(); })
    .catch(() => { TAF[id] = []; render(); });
  return null;
}
const REG = k => CAT.tafsirs.find(t => t.key === k);
const here = () => CAT.tafsirs.filter(t => M.index[t.key]);   // tafaseer that exist for this surah
const aEn = a => a.en || (a.tr || {}).sahih || Object.values(a.tr || {})[0] || '';   // the site's own English, or a published one where it has none
const noTafsir = () => `<div class="empty notaf"><p><b>No commentaries have been added for ${esc(surahInfo(M.n).name)} yet.</b></p><p>The ayah, translations, word by word (tap a word for its meaning and grammar) and the Study panel all work as usual, and you can collect ayat into a lecture.</p></div>`;
const surahInfo = n => CAT.surahs.find(s => s.n === n);

/* ---------- Arabic/English rendering helpers ---------- */
const marks = '[\\u064B-\\u065F\\u0670\\u0640\\u06D6-\\u06ED]*';
const norm = c => ({'ا':'[اأإآٱ]','أ':'[اأإآٱ]','إ':'[اأإآٱ]','آ':'[اأإآٱ]','ٱ':'[اأإآٱ]','ى':'[ىي]','ي':'[ىي]','ة':'[ةه]','ه':'[ةه]'}[c] || c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
function glossRe(g) {
  const terms = [];
  g.forEach((t, i) => t[0].split(/\s*[\/=]\s*/).forEach(w => { const bare = w.replace(/[ً-ٰٟـ]/g, '').trim(); if (bare.length >= 2 && !/[a-z]/i.test(bare)) terms.push([bare, i]); }));
  terms.sort((a, b) => b[0].length - a[0].length);
  return terms.map(([w, i]) => [new RegExp('(^|[^\\u0621-\\u064A])((?:[وفبلك]' + marks + ')?(?:[اٱ]ل' + marks + ')?' + [...w].map(c => c === ' ' ? '\\s+' : norm(c) + marks).join('') + ')(?=$|[^\\u0621-\\u064A])', 'g'), i]);
}
function arHTML(s, res) {
  let h = esc(s);
  if (res) {
    for (const [re, i] of res) h = h.replace(re, (m, p, w) => p + '\u0001' + i + '\u0002' + w + '\u0003');
    h = h.replace(/\u0001(\d+)\u0002([^\u0003]*)\u0003/g, (m, i, w) => `<button class="gl" data-g="${i}">${w.replace(/[\u0001-\u0003]\d*/g, '')}</button>`);
  }
  return h.replace(/\{([^}]*)\}/g, '<span class="q">﴿$1﴾</span>');
}
const enHTML = s => esc(s).replace(/\{([^}]*)\}/g, '<span class="q">$1</span>');
const secFor = (secs, a) => secs && secs.find(s => s.ayat.includes(a));
const hasSec = (key, a) => M.index[key] && M.index[key].secs.find(x => x.includes(a));
const range = s => s.ayat.length > 1 ? `ayat ${s.ayat[0]}–${s.ayat[s.ayat.length - 1]}` : `ayah ${s.ayat[0]}`;
const showCls = () => S.show === 'ar' ? 'only-ar' : S.show === 'en' ? 'only-en' : '';
const fill = (tpl, a) => {
  const R = M.ruku || [], i = R.findIndex(r => a <= r);
  const v = {s: M.n, s3: pad3(M.n), a, r: i + 1, rFrom: i > 0 ? R[i - 1] + 1 : 1, rTo: R[i]};
  return tpl.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
};
const loading = what => `<p class="loading">Loading ${esc(what)}…</p>`;

/* ---------- corrections ---------- */
function fixURL(t, s, segIdx) {
  const c = CAT.site.corrections || {};
  if (!c.type || c.type === 'none') return null;
  const file = `content/surahs/${pad3(M.n)}/${t.kind === 'notes' ? 'notes' : 'tafsir'}/${t.key}.txt`;
  const segs = s.paras.flatMap(p => p.segs), x = segIdx != null ? segs[segIdx] : null;
  const title = `Correction: ${t.name}, ${surahInfo(M.n).name} ${M.n}:${S.ayah}`;
  const body = [`Tafsir: ${t.name}`, `Ayah: ${M.n}:${S.ayah}`, `File: ${file}`, `Section: ### ${s.ayat.join(',')}`,
    x ? `Segment: ${segIdx}` : '', x && x[0] ? `\nArabic:\n${x[0]}` : '', x ? `\nCurrent English:\n${x[1]}` : '', '\nWhat should it say?\n'].filter(Boolean).join('\n');
  if (c.type === 'github' && c.githubRepo) return `https://github.com/${c.githubRepo}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  if (c.type === 'email' && c.email) return `mailto:${c.email}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  return null;
}

/* ---------- tafsir body ---------- */
function body(t, s, compact) {
  if (s.notes) return `<div class="pend notes-ban">${esc(t.notice || 'Study notes in our own words.')} ${t.book ? `For the full argument, see <i>${esc(t.book)}</i>${s.pages ? `, p. ${esc(s.pages)}` : ''}.` : ''}</div><ul class="notes">${s.paras[0].segs.map((x, i) => `<li class="row" data-k="${i}">${enHTML(x[1])}</li>`).join('')}</ul>` + (compact ? '' : ownBlock(t));
  const res = glossRe(s.gloss);
  if (s.pending) return `<div class="pend">English for this passage is in progress. Here is the full Arabic text from the source.</div>` + s.paras.map(p => `<div class="para"><div class="row ar-only"><p class="ar">${p.segs.map(x => arHTML(x[0])).join(' ')}</p></div></div>`).join('');
  let k = 0;
  return s.paras.map(p => {
    const start = k; k += p.segs.length;
    if (S.style === 'natural') return `<div class="para"><div class="row" data-k="${start}"><p class="en">${enHTML(p.nat)}</p><p class="ar">${p.segs.map(x => arHTML(x[0], res)).join(' ')}</p></div></div>`;
    return `<div class="para">${p.segs.map((x, i) => `<div class="row" data-k="${start + i}"><p class="en">${enHTML(x[1])}</p><p class="ar">${arHTML(x[0], res)}</p></div>`).join('')}</div>`;
  }).join('');
}
const trLabel = t => { const L = CAT.site.translationLabels || {}, st = t.translationStatus || 'unverified';
  return `<span class="trl" title="${st === 'reviewed' && t.reviewedBy ? esc('Reviewed by ' + t.reviewedBy) : 'Machine-assisted English. Check it against the Arabic.'}">${esc(L[st] || L.unverified || '')}</span>`; };
function about(t, open) {
  const a = t.about; if (!a) return '';
  const row = (k, v) => v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '';
  return `<details class="about"${open ? ' open' : ''}><summary>About this tafsir${a.caution ? ' <span class="cflag">Read the context note</span>' : ''}</summary><dl>
    ${row('Work', a.title)}${row('Author', a.author)}${row('Period', a.period)}${row('School', a.affiliation)}${row('Method', a.method)}</dl>
    ${a.caution ? `<p class="caution"><b>Context:</b> ${esc(a.caution)}</p>` : ''}<p class="srcnote"><b>Source:</b> ${esc(a.source || t.source || '')}</p></details>`;
}
function meta(t, s) {
  const note = s && s.ayat.length > 1 && s.ayat[0] !== S.ayah ? `<span>Continues the comment that starts at ayah ${s.ayat[0]}</span>` : '';
  const src = t.kind === 'notes' ? `<span>${esc(t.book || '')}${s && s.pages ? `, p. ${esc(s.pages)}` : ''}</span>` : `<a href="${esc(fill(t.url, S.ayah))}" target="_blank" rel="noopener">Arabic source ↗</a>`;
  const fx = s && fixURL(t, s) ? `<button class="fix" data-fix="${t.key}" title="Select a sentence first to include it">Suggest a correction</button>` : '';
  return `<div class="meta">${s ? `<span class="chip">Covers ${range(s)}</span>` : ''}<span>${esc(t.author)} · d. ${esc(t.died)}</span>${note}${src}${fx}</div>${S.show !== 'ar' ? `<div class="meta trrow">${trLabel(t)}</div>` : ''}`;
}

/* ---------- views ---------- */
function strip() {
  const ts = M.topics.filter(t => t.ayat.includes(S.ayah)); if (!ts.length) return '';
  return `<div class="tstrip"><b>Discussed in this ayah:</b>${ts.map(t => `<button data-topic="${M.topics.indexOf(t)}">${esc(t.title)}</button>`).join('')}</div>`;
}
function extLinks(full) {
  const L = CAT.external.filter(e => e.needs !== 'ruku' || (M.ruku && M.ruku.length));
  if (!L.length) return '';
  return full ? `<h3>External</h3><div class="ext">${L.map(e => `<a href="${esc(fill(e.url, S.ayah))}" target="_blank" rel="noopener">${esc(e.name)} ↗<span>${esc(e.by || '')}</span></a>`).join('')}</div>`
    : `<div class="ext-row"><b>External:</b>${L.map(e => `<a href="${esc(fill(e.url, S.ayah))}" target="_blank" rel="noopener">${esc(e.name)} ↗</a>`).join('')}</div>`;
}
function readView() {
  const list = here();
  if (!list.length) return noTafsir();
  const cur = list.find(t => t.key === S.taf) || list[0];
  let lastGroup = null;
  const items = list.map(t => {
    const ix = M.index[t.key], has = hasSec(t.key, S.ayah), pend = has && ix.pending.includes(has[0]);
    const g = t.group && t.group !== lastGroup ? `<h4>${esc(t.group)}</h4>` : ''; lastGroup = t.group;
    return g + `<button data-t="${t.key}" aria-current="${t.key === cur.key}" class="${has ? '' : 'na'}"><b>${esc(t.name)}</b><small>${!has ? 'no comment on this ayah' : pend ? '<span class="prog">Arabic · English in progress</span>' : t.kind === 'notes' ? 'English study notes' : esc(t.author)}</small><i>${esc(t.ar)}</i></button>`;
  }).join('');
  const secs = taf(M.n, cur.key);
  let main;
  if (!secs) main = loading(cur.name);
  else {
    const s = secFor(secs, S.ayah);
    main = s ? `<div class="${showCls()}">${body(cur, s)}</div>
      ${s.gloss.length ? `<section class="gloss"><h3>Vocabulary in this passage</h3><p>Underlined Arabic words are in this list. Tap one in the text to see its meaning.</p><div class="gtab">${s.gloss.map(g => `<div><span class="w">${esc(g[0])}</span><span class="t">${esc(g[1])}</span><span class="m">${esc(g[2])}</span></div>`).join('')}</div></section>` : ''}`
      : `<div class="empty">This tafsir has no separate comment on ayah ${S.ayah} at the source.</div>`;
    main = `${meta(cur, s)}${main}`;
  }
  return strip() + `<div class="read"><nav class="tlist" aria-label="Tafsir">${items}${extLinks(true)}</nav><article data-sec="${cur.key}">
    <div class="shead"><h2>${esc(cur.name)}</h2><span class="arname">${esc(cur.ar)}</span></div>${about(cur)}${main}${S.layout !== 'classic' && S.layout !== 'folio' ? extLinks(false) : ''}</article>${margins(cur)}</div>`;
}
function cmpView() {
  const list = here(); if (!list.length) return noTafsir();
  const pick = list.map(t => `<button data-c="${t.key}" aria-pressed="${S.cmp.includes(t.key)}">${esc(t.name)}</button>`).join('');
  const chosen = S.cmp.map(REG).filter(t => t && M.index[t.key]);
  const pv = S.cmpView !== 'cols';
  const cols = pv ? '' : chosen.map(t => {
    const secs = taf(M.n, t.key), s = secFor(secs, S.ayah);
    return `<section class="col" data-sec="${t.key}"><h3>${esc(t.name)}</h3><div class="arname">${esc(t.ar)}</div>${about(t)}${secs ? meta(t, s) : ''}
      <div class="${showCls()}">${!secs ? loading(t.name) : s ? body(t, s, true) : '<div class="empty">No separate comment on this ayah at the source.</div>'}</div></section>`;
  }).join('');
  return strip() + `<div class="cmphead"><div class="opts">${opt('cmpView', 'phrase', 'Phrase by phrase', pv ? 'phrase' : 'cols')}${opt('cmpView', 'cols', 'Ayah by ayah', pv ? 'phrase' : 'cols')}</div>${pv && chosen.length > 1 ? `<label class="chk2"><input type="checkbox" id="phMerge"${S.phMerge !== false ? ' checked' : ''}> Join phrases only one work comments on</label>` : ''}<span class="sub">${pv ? 'Rows follow the phrases of the ayah.' : 'Each work’s whole comment on the ayah, in columns.'}</span></div><div class="cmp-pick">${pick}<span>Pick the tafaseer to compare.</span></div>
    <p class="cmpnote">Side by side for comparison only. These works differ in period, method, school and scholarly standing, and placing them together does not imply they carry equal authority. Open “About this tafsir” on each column for its background.</p>
    ${!chosen.length ? '<div class="empty">Pick at least one tafsir above.</div>' : pv ? phraseView(chosen) : `<div class="cols">${cols}</div>`}${extLinks(false)}`;
}
const held = p => [...new Set(p.refs.filter(r => r[0] === 'h').map(r => r[1]))];
const reported = p => [...new Set(p.refs.map(r => r[1]))].filter(k => !held(p).includes(k));
const lvl = n => n >= 4 ? ['g', 'Broad agreement'] : n >= 2 ? ['a', 'Shared by some'] : n === 1 ? ['r', 'Single voice'] : ['n', 'Reported, not adopted'];
function topicView() {
  const ts = M.topics.filter(t => t.ayat.includes(S.ayah));
  if (!here().length) return noTafsir();
  if (!ts.length) return '<div class="empty">No topics have been mapped for this ayah yet.</div>';
  let ti = ts.includes(M.topics[S.topic]) ? S.topic : M.topics.indexOf(ts[0]); S.topic = ti;
  const t = M.topics[ti];
  const counted = here().filter(x => x.countsInTopics);
  const need = [...new Set(t.pos.flatMap(p => p.refs.map(r => r[1])))];
  const missing = need.filter(k => !taf(M.n, k));
  const list = ts.map(x => { const i = M.topics.indexOf(x); return `<button data-topic="${i}" aria-current="${i === ti}">${esc(x.title)}<small>${x.pos.length} position${x.pos.length > 1 ? 's' : ''}</small><span class="dots">${x.pos.map(p => `<i style="background:var(--${lvl(held(p).filter(k => REG(k) && REG(k).countsInTopics).length)[0]})"></i>`).join('')}</span></button>`; }).join('');
  const pos = missing.length ? loading('the passages') : t.pos.map((p, pi) => {
    const h = held(p), r = reported(p), hc = h.filter(k => REG(k) && REG(k).countsInTopics); const [c, lab] = lvl(hc.length);
    const byT = {}; p.refs.forEach(([role, key, sec, a, b]) => { (byT[key] ||= {role: 'r', parts: []}).parts.push([sec, a, b]); if (role === 'h') byT[key].role = 'h'; });
    const order = CAT.tafsirs.map(x => x.key).filter(k => byT[k]);
    const bodyHTML = order.map(k => {
      const tf = REG(k), secs = TAF[`${M.n}/${k}`];
      const rows = byT[k].parts.flatMap(([sec, a, b]) => { const s = secs.find(x => x.ayat[0] === sec); return s ? s.paras.flatMap(pp => pp.segs).slice(a, b + 1).map(x => [x, s]) : []; })
        .map(([x, s]) => `<div class="row" data-gs="${k}@${s.ayat[0]}">${x[1] ? `<p class="en">${enHTML(x[1])}</p>` : ''}${x[0] ? `<p class="ar">${arHTML(x[0], glossRe(s.gloss))}</p>` : ''}</div>`).join('');
      return `<div class="src"><h5>${esc(tf.name)} <em>${byT[k].role === 'h' ? 'holds this view' : 'reports it'}</em></h5><div class="${showCls()}">${rows}</div></div>`;
    }).join('');
    return `<details class="pos" style="--c:var(--${c});--cb:var(--${c}b)" ${pi === 0 ? 'open' : ''}><summary><h4>${esc(p.label)}</h4><span class="badge">${lab} · ${hc.length}/${counted.length}</span>${p.note ? `<span class="pn">${esc(p.note)}</span>` : ''}
      <span class="bar8">${counted.map(x => `<i class="${h.includes(x.key) ? 'on' : ''}" title="${esc(x.name)}"></i>`).join('')}</span>
      <span class="who">${h.map(k => `<span class="h">${esc(REG(k).name)}</span>`).join('')}${r.map(k => `<span class="r">${esc(REG(k).name)} (reports)</span>`).join('')}</span></summary><div class="body">${bodyHTML}</div></details>`;
  }).join('');
  return `<div class="topics"><nav class="tl" aria-label="Topics">${list}</nav><article><div class="shead"><h2>${esc(t.title)}</h2></div><p class="tq">${esc(t.q)}</p>
    <div class="legend"><span><i style="background:var(--g)"></i>Broad agreement (4+ hold it)</span><span><i style="background:var(--a)"></i>Shared by 2–3</span><span><i style="background:var(--r)"></i>Single voice</span><span><i style="background:var(--n)"></i>Only reported, nobody adopts it</span></div>
    ${pos}<p class="pend" style="background:var(--paper);color:var(--mute);font-weight:500">Counts are of the ${counted.length} Arabic tafaseer for this surah. "Holds" means the mufassir states or prefers the view; "reports" means he cites it from others without adopting it. The colours count voices, not correctness: a view held by many is not thereby proven, and a single voice is not thereby wrong. The works differ in method and authority; see each one's information panel.</p></article></div>`;
}
function homeView() {
  const av = CAT.surahs.filter(s => s.available && s.tafsirs.length);
  const cards = av.map(s => `<a class="card" href="#/${s.n}"><div class="h"><b>${s.n}. ${esc(s.name)}</b><span class="sar">${esc(s.ar)}</span></div>
    <p>${s.ayat} ayat · ${s.tafsirs.length} tafaseer${s.topics ? ` · ${s.topics} topics` : ''}</p><span class="done ${s.complete ? '' : 'part'}">${s.complete ? 'Complete' : 'In progress'}</span></a>`).join('');
  const I = CAT.site.intro || {};
  const intro = I.heading ? `<section class="intro"><h2>${esc(I.heading)}</h2>${(I.paragraphs || []).map(p => `<p>${esc(p)}</p>`).join('')}${I.closing ? `<p class="motto">${esc(I.closing)}</p>` : ''}
    ${(I.howTo || []).length ? `<h3>How to use it</h3><ol>${I.howTo.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}<p><button class="lnk" data-notice="1">Read the notes on scope and limitations</button></p></section>` : '';
  const works = CAT.tafsirs.filter(t => t.about).map(t => `<details class="about"><summary><b>${esc(t.name)}</b> <span class="arname">${esc(t.ar)}</span> <small>${esc(t.about.period)}</small>${t.about.caution ? ' <span class="cflag">Context note</span>' : ''}</summary><dl>
    <div><dt>Work</dt><dd>${esc(t.about.title)}</dd></div><div><dt>Author</dt><dd>${esc(t.about.author)}</dd></div><div><dt>School</dt><dd>${esc(t.about.affiliation)}</dd></div><div><dt>Method</dt><dd>${esc(t.about.method)}</dd></div></dl>
    ${t.about.caution ? `<p class="caution"><b>Context:</b> ${esc(t.about.caution)}</p>` : ''}<p class="srcnote"><b>Source:</b> ${esc(t.about.source)}</p><p class="srcnote">${trLabel(t)}</p></details>`).join('');
  return `<div class="home">${intro}<h3>With commentaries</h3><div class="cards">${cards || '<div class="empty">No surahs yet.</div>'}</div>
    <h3>All surahs</h3><p class="sub">Every surah has the Arabic, translations, word by word and the Study panel. Those marked <span class="tfmark" aria-hidden="true"></span> also have the commentaries.</p><p><input class="search" id="sfind" type="search" placeholder="Find a surah by name or number" aria-label="Find a surah"></p>
    <div class="allgrid" id="allgrid">${allGrid('')}</div>
    ${works ? `<h3>The tafaseer</h3><p class="sub">The works below differ in period, method, school and scholarly standing. They are listed for comparison, not ranked or presented as equivalent.</p><div class="works">${works}</div>` : ''}</div>`;
}
function allGrid(q) {
  const f = q.trim().toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  return CAT.surahs.filter(s => !f || String(s.n) === f || s.name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').includes(f) || s.ar.includes(q.trim()))
    .map(s => s.available ? `<a href="#/${s.n}" class="${s.tafsirs.length ? 'tf' : ''}"${s.tafsirs.length ? ` title="${s.tafsirs.length} commentaries"` : ''}><i>${s.n}</i>${esc(s.name)}<em>${esc(s.ar)}</em>${s.tafsirs.length ? '<span class="tfmark" aria-label="has commentaries"></span>' : ''}</a>` : `<span title="Not added yet"><i>${s.n}</i>${esc(s.name)}<em>${esc(s.ar)}</em></span>`).join('');
}

/* ---------- own copy (e.g. Tadabbur) ---------- */
function ownBlock(t) {
  if (!t.ownCopy || !(M.ownCopy || {})[t.key]) return '';
  const own = OwnCopy.load(t.key, M.n), info = M.ownCopy[t.key];
  if (!own) return `<section class="own"><h3>${esc(t.author)}'s full text from your copy</h3><p>Load your copy of ${esc(t.book || t.name)}${info.volume ? `, ${esc(info.volume)}` : ''} (the PDF or a .txt of it). It is read and stored only in this browser, so the published page never contains it.</p><label class="btn">Load my copy<input type="file" id="ownFile" data-k="${t.key}" accept=".pdf,.txt" hidden></label><span id="ownMsg"></span></section>`;
  let n = S.ayah; while (n > 0 && !own[n]) n--; const r = own[n];
  const head = !r ? 'No passage found for this ayah in your copy.' : r.shared ? `Comments on ayat ${r.shared} together.` : n !== S.ayah ? `Comments on this ayah together with ayah ${n}.` : '';
  return `<section class="own"><h3>Full text from your copy${r && r.pg ? ` · p. ${r.pg}` : ''}</h3>${head ? `<p class="sub">${esc(head)}</p>` : ''}${r ? r.p.map(x => `<p>${OwnCopy.text(x)}</p>`).join('') : ''}<p class="sub">Stored only in this browser. <button class="lnk" id="ownClear" data-k="${t.key}">Remove it</button></p></section>`;
}

/* ---------- layouts ---------- */
const gist = s => { const p = s.paras.find(p => p.nat || p.segs.some(x => x[1])); if (!p) return ''; const t = (p.nat || p.segs.map(x => x[1]).filter(Boolean).join(' ')).replace(/[{}]/g, ''); return t.length > 320 ? t.slice(0, t.lastIndexOf(' ', 320)) + '…' : t; };
function margins(cur) {
  if (S.layout !== 'folio' || S.margin === false) return '';
  const ks = [...new Set([...S.cmp, 'jalalayn', 'ibnkathir', 'tabari'])].filter(k => k !== cur.key && REG(k) && REG(k).kind !== 'notes' && hasSec(k, S.ayah)).slice(0, 3);
  if (!ks.length) return '';
  return `<aside class="margin" aria-label="In the margins"><button class="pcol pcol-r" data-o="margin" data-v="" title="Hide the margin" aria-label="Hide the margin">›</button>${ks.map(k => { const t = REG(k), secs = taf(M.n, k), s = secs && secFor(secs, S.ayah), g = s ? gist(s) : '';
    return `<div><h4>${esc(t.name)}</h4><p>${!secs ? 'Loading…' : g ? esc(g) : '<i>English for this passage is in progress.</i>'}</p><button class="lnk" data-t="${k}">Read in full</button></div>`; }).join('')}<p class="sub">Opening lines from other tafaseer. The list follows your Compare picks.</p></aside>`;
}
function dock() {
  const d = $('#dock'), on = S.layout === 'focus' && S.surah != null && M && M.n === S.surah;
  d.hidden = !on; document.body.classList.toggle('fa', on && S.fview === 'ayah'); if (!on) return;
  const fv = S.fview === 'ayah', b = (attr, v, label, pressed) => `<button data-${attr}="${v}" aria-pressed="${pressed}">${label}</button>`;
  const ic = (v, label, svg, cls = '') => `<button class="ic ${cls}" data-dk="${v}" aria-label="${label}" title="${label}">${svg}</button>`;
  d.innerHTML = b('fv', 'ayah', 'Ayah', fv) + b('fm', 'read', 'Tafsir', !fv && S.mode === 'read') + b('fm', 'compare', 'Compare', !fv && S.mode === 'compare') + b('fm', 'topics', 'Topics', !fv && S.mode === 'topics') +
    `<button data-dk="study" aria-pressed="${!!S.studyOpen}">Study</button><span class="sep"></span>` +
    ic('next', 'Next ayah', '←') + ic('prev', 'Previous ayah', '→') +
    ic('lec', 'Lecture', '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>', 'lk');
}
/* phrase-by-phrase compare: rows follow the words of the ayah each commentary quotes in {braces} */
const qn = w => w.replace(/[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g, '').replace(/[اأإآٱءؤئ]/g, '').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\u0621-\u064A\s]/g, ' ').replace(/\s+/g, ' ').trim();
const IXC = {};
function ayIx(n) {
  const k = M.n + ':' + n; if (IXC[k]) return IXC[k];
  const orig = [], norm = []; for (const w of M.ayat[n - 1].ar.split(/\s+/)) { const x = qn(w); if (x) { orig.push(w); norm.push(x); } }
  return IXC[k] = {orig, norm};
}
const qeq = (a, b) => a === b || a === 'و' + b || a === 'ف' + b || b === 'و' + a || b === 'ف' + a;
function qFind(ix, q) {
  const ws = qn(q).split(' ').filter(Boolean); if (!ws.length) return -1;
  for (const n of [3, 2, 1]) {
    if (n > ws.length) continue; if (n === 1 && (ws.length > 1 && ws[0].length < 4 || ws[0].length < 3)) continue;
    for (let i = 0; i + n <= ix.norm.length; i++) if (ws.slice(0, n).every((w, j) => qeq(ix.norm[i + j], w))) return i;
  }
  return -1;
}
function anchored(sec) {
  const cur = ayIx(S.ayah), others = sec.ayat.filter(n => n !== S.ayah && n <= M.ayat.length).map(ayIx), out = [];
  let at = 'gen', k = 0;
  for (const p of sec.paras) for (const x of p.segs) {
    for (const m of (x[0] || '').matchAll(/\{([^}]*)\}/g)) { const qw = qn(m[1]).split(' ').filter(Boolean).length; if (cur.norm.length > 3 && qw >= Math.max(4, cur.norm.length * .6)) continue; const i = qFind(cur, m[1]); if (i >= 0) { at = i; break; } if (others.some(ix => qFind(ix, m[1]) >= 0)) { at = 'other'; break; } }
    if (at !== 'other') out.push([at, x, k]);
    k++;
  }
  return out;
}
function phraseView(list) {
  const ix = ayIx(S.ayah), cols = list.map(t => { const secs = taf(M.n, t.key), s = secs && secFor(secs, S.ayah); return {t, secs, s, a: s ? anchored(s) : []}; });
  let anchors = [...new Set(cols.flatMap(c => c.a.map(x => x[0])).filter(x => x !== 'gen'))].sort((a, b) => a - b);
  if (cols.length > 1 && S.phMerge !== false) {   // a phrase only one work comments on joins the phrase before it, so rows are not mostly empty
    const keep = [], to = {};
    for (const r of anchors) { const n = cols.filter(c => c.a.some(x => x[0] === r)).length; if (n >= 2 || !keep.length) keep.push(r); to[r] = n >= 2 || keep[keep.length - 1] === r ? r : keep[keep.length - 1]; }
    if (keep.length > 1 && cols.filter(c => c.a.some(x => x[0] === keep[0])).length < 2) { const f = keep.shift(); for (const r in to) if (to[r] === f) to[r] = keep[0]; }
    cols.forEach(c => c.a = c.a.map(x => x[0] === 'gen' ? x : [to[x[0]], x[1], x[2]]).sort((a, b) => a[2] - b[2]));
    anchors = keep;
  }
  const rows = (cols.some(c => c.a.some(x => x[0] === 'gen')) || cols.some(c => c.secs && !c.s) ? ['gen'] : []).concat(anchors);
  const segHTML = (key, x, k) => `<div class="row" data-k="${k}">${x[1] ? `<p class="en">${enHTML(x[1])}</p>` : ''}${x[0] ? `<p class="ar">${arHTML(x[0])}</p>` : ''}</div>`;
  const cell = (c, r) => {
    if (!c.secs) return `<td><span class="none">Loading…</span></td>`;
    if (!c.s) return `<td>${r === 'gen' ? '<span class="none">No separate comment on this ayah.</span>' : ''}</td>`;
    const xs = c.a.filter(x => x[0] === r); if (!xs.length) return `<td><span class="none" aria-label="Nothing on this phrase">—</span></td>`;
    const vis = xs.slice(0, 4).map(x => segHTML(c.t.key, x[1], x[2])).join(''), more = xs.slice(4);
    return `<td data-sec="${c.t.key}">${vis}${more.length ? `<details><summary>${more.length} more</summary>${more.map(x => segHTML(c.t.key, x[1], x[2])).join('')}</details>` : ''}</td>`;
  };
  const label = (r, i) => r === 'gen' ? `<span class="pg2">General remarks</span>` : `<span class="pa2">${esc(ix.orig.slice(r, rows[i + 1] ?? ix.orig.length).join(' '))}</span>`;
  const silent = cols.filter(c => c.s && c.a.length && c.a.every(x => x[0] === 'gen')).map(c => c.t.name);
  return `<div class="ptwrap ${showCls()}"><table class="ptab" style="--nc:${cols.length}"><colgroup><col class="ph">${cols.map(() => '<col>').join('')}</colgroup>
    <thead><tr><th scope="col">Phrase</th>${cols.map(c => `<th scope="col">${esc(c.t.name)}<small>${esc(c.t.author)} · d. ${esc(c.t.died)}</small></th>`).join('')}</tr></thead>
    <tbody>${rows.map((r, i) => `<tr><th scope="row">${label(r, i)}</th>${cols.map(c => cell(c, r)).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="ptnote">Rows follow the words of the ayah that each commentary quotes, matched automatically, so a passage can land a row early or late.${S.phMerge !== false && cols.length > 1 ? ' A phrase only one work comments on is joined to the phrase before it.' : ''} “General remarks” holds what comes before a commentary's first quotation.${silent.length ? ` ${esc(silent.join(' and '))} ${silent.length > 1 ? "don't" : "doesn't"} quote the ayah word by word, so ${silent.length > 1 ? 'they sit' : 'it sits'} there whole.` : ''} Comment on neighbouring ayat in the same passage is left out.</p>`;
}
const railOn = () => S.layout === 'desk' && S.rail && S.surah != null && innerWidth >= 1024;
const dockOn = () => S.layout === 'desk' && S.lecDock && S.surah != null && innerWidth >= 1280;
const lecMarked = (n, a) => !!(NOTES[`${n}:${a}`] || '').trim() || lec().clips.some(c => c.s === n && c.a === a);
function edgeTabs() {
  const wide = S.surah != null && M && M.n === S.surah;
  const mk = (id, o, side, label, show) => { let t = document.getElementById(id); if (!t) { t = document.createElement('button'); t.id = id; t.className = 'etab etab-' + side; t.dataset.o = o; t.dataset.v = '1'; t.title = t.ariaLabel = label; t.innerHTML = side === 'l' ? '›' : '‹'; document.body.appendChild(t); } t.hidden = !show; };
  mk('railTab', 'rail', 'l', 'Show the ayah list', wide && S.layout === 'desk' && !S.rail && innerWidth >= 1024);
  mk('dockTab', 'lecDock', 'r', 'Show the lecture panel', wide && S.layout === 'desk' && !S.lecDock && !S.lecOpen && !S.studyOpen && innerWidth >= 1280);
  mk('margTab', 'margin', 'r', 'Show the margin notes', wide && S.layout === 'folio' && S.margin === false && S.mode === 'read' && innerWidth > 1100);
}
function rail() {
  edgeTabs();
  const r = $('#rail'), on = railOn() && M && M.n === S.surah;
  r.hidden = !on; document.body.classList.toggle('has-rail', on); if (!on) return;
  if (r.dataset.s !== String(M.n)) {
    const info = surahInfo(M.n);
    r.innerHTML = `<button class="pcol pcol-l" data-o="rail" data-v="" title="Hide the ayah list" aria-label="Hide the ayah list">‹</button><div class="rhead"><b>${esc(info.name)}</b><span class="sar">${esc(info.ar)}</span><small>${M.ayat.length} ayat</small></div><input class="rfind" id="rfind" type="search" placeholder="Filter by number or words" aria-label="Filter ayat"><ol class="alist">${M.ayat.map(a => `<li><a href="#/${M.n}/${a.n}" data-ra="${a.n}"><span class="rn">${a.n}</span><span class="rt">${esc(aEn(a))}</span><i aria-hidden="true"></i></a></li>`).join('')}</ol>`;
    r.dataset.s = M.n;
  }
  r.querySelectorAll('a[data-ra]').forEach(x => { const n = +x.dataset.ra; if (n === S.ayah) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); x.classList.toggle('mk', lecMarked(M.n, n)); x.title = lecMarked(M.n, n) ? 'You have notes or clips here' : ''; });
  const cur = r.querySelector('[aria-current=page]'), box = r.querySelector('.alist');
  if (cur && box) { const a = cur.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.top < b.top || a.bottom > b.bottom) box.scrollTop += a.top - b.top - b.height / 2 + a.height / 2; }
}

/* ---------- render ---------- */
function header() {
  const home = S.surah == null, nc = lec().clips.length;
  $('#lecCnt').hidden = !nc; $('#lecCnt').textContent = nc;
  $('#homeHead').hidden = !home; $('#surahHead').hidden = home; $('#bar').hidden = home;
  const sel = $('#surahSel'), av = CAT.surahs.filter(s => s.available);
  sel.hidden = !av.length;
  sel.innerHTML = `<option value="">All surahs</option>` + av.map(s => `<option value="${s.n}">${s.n}. ${esc(s.name)}</option>`).join('');
  sel.value = home ? '' : String(S.surah);
  document.title = home ? CAT.site.title : `${surahInfo(S.surah).name} ${S.surah}:${S.ayah} · ${CAT.site.title}`;
  if (home || !M || M.n !== S.surah) { document.body.classList.remove('has-dock'); if (home) { $('#lect').hidden = !S.lecOpen; document.body.classList.toggle('sd', !!S.lecOpen); if (S.lecOpen && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('#lect textarea,#lect input'))) $('#lect').innerHTML = lecPanel(); } return; }
  const info = surahInfo(M.n), A = M.ayat[S.ayah - 1];
  $('#stitle').innerHTML = `Sūrat ${esc(info.name)} <span class="sar">${esc(info.ar)}</span> <small>${M.n} · ${info.ayat} ayat</small>`;
  const asel = $('#ayahSel');
  if (asel.dataset.s !== String(M.n)) {
    const R = M.ruku && M.ruku.length ? M.ruku : Array.from({length: Math.ceil(M.ayat.length / 10)}, (_, i) => Math.min((i + 1) * 10, M.ayat.length));
    const lab = M.ruku && M.ruku.length ? 'Rukuʿ ' : 'Ayat ';
    asel.innerHTML = R.map((end, i) => { const st = i ? R[i - 1] + 1 : 1; return `<optgroup label="${lab}${M.ruku && M.ruku.length ? (i + 1) + ' · ayat ' : ''}${st}–${end}">${M.ayat.filter(a => a.n >= st && a.n <= end).map(a => `<option value="${a.n}">${a.n} · ${esc(aEn(a).replace(/\s+/g, ' ').slice(0, 70))}${aEn(a).length > 70 ? '…' : ''}</option>`).join('')}</optgroup>`; }).join('');
    asel.dataset.s = M.n; $('#gotoIn').max = M.ayat.length; $('#gotoIn').placeholder = `1–${M.ayat.length}`;
  }
  asel.value = S.ayah;
  $('#ayahAr').innerHTML = ayahArabic(A);
  $('#ayahAr').classList.toggle('grid', S.wv === 'grid' && !!A.w);
  $('#ayahTr').innerHTML = trBlock(A);
  $('#ayahRef').textContent = `${info.name} ${M.n}:${A.n}`;
  const tabs = studyTabs(A);
  $('#studyBtn').hidden = !tabs.length;
  $('#studyBtn').setAttribute('aria-expanded', !!S.studyOpen && !!tabs.length);
  const sOpen = !!S.studyOpen && !!tabs.length, dk = dockOn(), lOpen = !!S.lecOpen || dk; $('#study').hidden = !sOpen; document.body.classList.toggle('sd', !dk && (sOpen || !!S.lecOpen)); document.body.classList.toggle('has-dock', dk);
  $('#studyBtn').classList.toggle('dot', !!(NOTES[noteKey()] || '').trim());
  $('#lect').hidden = !lOpen; if (lOpen && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('#lect textarea,#lect input'))) { const lb = $('#lect .sbody'), top = lb ? lb.scrollTop : 0; $('#lect').innerHTML = lecPanel(); if ($('#lect .sbody')) $('#lect .sbody').scrollTop = top; }
  if (sOpen && !(document.activeElement && document.activeElement.id === 'noteBox' && $('#noteBox').dataset.nk === noteKey())) { const sb = $('#study .sbody'), top = sb ? sb.scrollTop : 0, same = $('#study').dataset.k === M.n + ':' + A.n + S.study; $('#study').innerHTML = studyPanel(A, tabs); $('#study').dataset.k = M.n + ':' + A.n + S.study; if (same && $('#study .sbody')) $('#study .sbody').scrollTop = top; }
  if ($('#setDlg').open) $('#setDlg').innerHTML = settingsPanel();
  $('#prev').disabled = S.ayah <= 1; $('#next').disabled = S.ayah >= M.ayat.length;
  for (const [id, k] of [['#mode', 'mode'], ['#style', 'style'], ['#show', 'show']])
    document.querySelectorAll(id + ' button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S[k]));
}
function render() {
  if (!CAT) return;
  document.documentElement.style.setProperty('--fs', S.fs); document.documentElement.dataset.layout = S.layout;
  if (S.theme === 'light' || S.theme === 'dark') document.documentElement.dataset.theme = S.theme; else delete document.documentElement.dataset.theme;
  document.body.classList.toggle('lecpage', LECPAGE);
  if (LECPAGE) {
    header(); rail(); dock(); document.body.classList.remove('has-dock', 'sd', 'has-rail'); $('#lect').hidden = true; $('#lect').innerHTML = ''; $('#study').hidden = true;
    $('#view').dataset.mode = 'lecture'; document.title = `${lec().title} · Lecture planner · ${CAT.site.title}`;
    const ae = document.activeElement; if (!(ae && ae.closest && ae.closest('#view textarea,#view input'))) $('#view').innerHTML = lecPanel(true);
    save(); return;
  }
  if (S.surah != null && (!M || M.n !== S.surah)) { header(); rail(); dock(); $('#view').innerHTML = loading('the surah'); return; }
  header(); rail(); dock();
  $('#view').dataset.mode = S.surah == null ? 'home' : S.mode;
  $('#view').innerHTML = S.surah == null ? homeView() : S.mode === 'read' ? readView() : S.mode === 'compare' ? cmpView() : topicView();
  save(); flash();
}


/* ---------- published translations, related ayaat ---------- */
const TRC = () => (CAT.translations && CAT.translations.translations) || [];
function trSel() { if (!Array.isArray(S.tr)) S.tr = TRC().filter(t => t.default).map(t => t.key); return S.tr; }
function trBlock(A) {
  const sel = trSel(), out = [];
  for (const t of TRC()) {
    if (!sel.includes(t.key)) continue;
    const tx = t.builtin ? A.en : A.tr && A.tr[t.key]; if (!tx) continue;
    const ur = t.lang === 'ur';
    out.push(`<div class="tr"><p class="ayah-en${ur ? ' ur' : ''}"${ur ? ' lang="ur" dir="rtl"' : ''}>${esc(tx)}</p><p class="ayah-tl">${esc(t.short || t.name)}${t.builtin ? ' · unverified' : ''}</p></div>`);
  }
  if (!out.length && (A.tr || {}).sahih) out.push(`<div class="tr"><p class="ayah-en">${esc(A.tr.sahih)}</p><p class="ayah-tl">Saheeh Intl. · shown because your chosen translation isn’t available for this surah yet</p></div>`);
  return out.join('');
}
/* Arabic of the ayah: one line. Words can be tapped for their meaning, or laid out with meanings under each (never both). */
function ayahArabic(A) {
  const end = `<span class="aend">﴿${A.n.toLocaleString('ar-EG')}﴾</span>`;
  if (!A.w || S.wv === 'off') return esc(A.ar) + ' ' + end;
  if (S.wv === 'grid') return A.w.map((x, i) => `<button class="wcell" data-w="${i}"><span class="wa">${esc(x[0])}</span>${wMeaning(x, true)}${S.roots && x[5] ? `<span class="wr">${esc([...x[5]].join(' '))}</span>` : ''}</button>`).join('') + end;
  return A.w.map((x, i) => `<button class="aw" data-w="${i}">${esc(x[0])}</button>`).join(' ') + ' ' + end;
}
function wMeaning(x, short) {
  const en = S.wl === 'own' ? (x[6] || x[2]) : x[2], o = [];
  if (S.wl !== 'ur' && en) o.push(`<span class="we">${esc(en)}</span>`);
  if ((S.wl === 'ur' || S.wl === 'both') && x[3]) o.push(`<span class="wu" lang="ur" dir="rtl">${esc(x[3])}</span>`);
  if (S.wl === 'ur' && !x[3] && en) o.push(`<span class="we">${esc(en)}</span>`);
  return o.join('');
}
function wordPop(x) {
  const bits = [x[4] && `lemma <span lang="ar">${esc(x[4])}</span>`, x[5] && `root <span lang="ar">${esc([...x[5]].join(' '))}</span>`].filter(Boolean).join(' · ');
  return `<span class="w">${esc(x[0])}</span><i>${esc(x[1])}</i><div class="pm">${wMeaning(x)}</div>${x[7] ? `<div class="pg">${esc(x[7])}</div>` : ''}${bits ? `<div class="pr">${bits}</div>` : ''}`;
}
const opt = (grp, v, label, cur) => `<button data-o="${grp}" data-v="${v}" aria-pressed="${cur === v}">${label}</button>`;
function settingsPanel() {
  const sel = trSel(), pill = t => `<button class="pill" data-trk="${esc(t.key)}" aria-pressed="${sel.includes(t.key)}" title="${esc(t.licence || '')}">${esc(t.short || t.name)}</button>`;
  const row = (label, inner, note) => `<div class="srow"><div class="slab">${label}${note ? `<small>${note}</small>` : ''}</div><div class="sctl">${inner}</div></div>`;
  const yn = (k, a, b) => `<div class="opts">${opt(k, '1', a, S[k] ? '1' : '')}${opt(k, '', b, S[k] ? '1' : '')}</div>`;
  return `<div class="sethead"><h2>Settings</h2><form method="dialog"><button class="sx" aria-label="Close">✕</button></form></div>
  <section><h3>Layout</h3>
    ${row('Layout', `<div class="opts">${opt('layout', 'desk', 'Desk', S.layout)}${opt('layout', 'focus', 'Focus', S.layout)}${opt('layout', 'folio', 'Folio', S.layout)}${opt('layout', 'classic', 'Classic', S.layout)}</div>`, {desk: 'Ayah list, reading and lecture side by side.', focus: 'One thing at a time. Switch with the bar at the bottom.', folio: 'A manuscript page, with other tafaseer in the margin.', classic: 'The original design.'}[S.layout] || '')}
    ${row('Theme', `<div class="opts">${opt('theme', 'auto', 'Match device', S.theme)}${opt('theme', 'light', 'Light', S.theme)}${opt('theme', 'dark', 'Dark', S.theme)}</div>`)}
    ${S.layout === 'desk' ? row('Ayah list', yn('rail', 'Show', 'Hide'), 'Down the left side, on wide screens.') + row('Lecture panel', yn('lecDock', 'Keep open', 'Only when I ask'), 'Docked on the right, on wide screens.') : ''}
  </section>
  <section><h3>Ayah</h3>
    ${row('Translations', `<div class="pills">${TRC().filter(t => t.lang === 'en').map(pill).join('')}</div><div class="pills ur">${TRC().filter(t => t.lang === 'ur').map(pill).join('')}</div>`, 'Shown under the Arabic. Pick any.')}
    ${row('Word by word', `<div class="opts">${opt('wv', 'off', 'Off', S.wv)}${opt('wv', 'tap', 'Tap a word', S.wv)}${opt('wv', 'grid', 'Under each word', S.wv)}</div>`)}
    ${S.wv !== 'off' ? row('Word meanings', `<div class="opts">${opt('wl', 'en', 'English', S.wl)}${opt('wl', 'ur', 'اردو', S.wl)}${opt('wl', 'both', 'Both', S.wl)}${opt('wl', 'own', 'Our AI glosses', S.wl)}</div>`) : ''}
    ${S.wv === 'grid' ? row('Roots', `<div class="opts">${opt('roots', '', 'Hide', S.roots ? '1' : '')}${opt('roots', '1', 'Show', S.roots ? '1' : '')}</div>`) : ''}
  </section>
  <section><h3>Tafsir</h3>
    ${row('English style', `<div class="opts">${opt('style', 'close', 'Close', S.style)}${opt('style', 'natural', 'Natural', S.style)}</div>`, 'Close: sentence by sentence. Natural: smoother paragraphs.')}
    ${row('Show', `<div class="opts">${opt('show', 'both', 'Both', S.show)}${opt('show', 'ar', 'Arabic', S.show)}${opt('show', 'en', 'English', S.show)}</div>`)}
  </section>
  <section><h3>Appearance</h3>
    ${row('Text size', `<div class="opts"><button data-fs="-1" aria-label="Smaller text">A−</button><span class="fsv">${Math.round(S.fs * 100)}%</span><button data-fs="1" aria-label="Larger text">A+</button></div>`)}
  </section>
  <section><h3>Your notes and lectures</h3>${row('Backup', `<div class="lacts"><button class="tool2 q" id="expBtn">Export to a file</button><label class="tool2 q">Import a file<input type="file" id="impFile" accept=".json,application/json" hidden></label></div>`, SYNC.user ? 'They also sync to your account.' : 'Kept in this browser. Export a copy now and then, or to move them to another device.')}</section>
  <p class="sfoot">Settings are saved in this browser. <button class="lnk" id="srcBtn">Sources and licences</button></p>`;
}
function trPicker() { return ''; }
/* Study drawer: extra material, one tab at a time */
function studyTabs(A) {
  const t = [['notes', 'My notes']], relay = CAT.site.qfRelay, si = M.info || {};
  if (si.en || si.ur) t.push(['about', 'About the surah']);
  if ((M.asbab || []).length) t.push(['asbab', 'Occasion']);
  if (A.rel || relay) t.push(['related', 'Related ayaat']);
  if (relay) t.push(['hadith', 'Ahadith'], ['reflect', 'Reflections']);
  return t;
}
function studyPanel(A, tabs) {
  const cur = tabs.find(t => t[0] === S.study) ? S.study : tabs[0][0], key = M.n + ':' + A.n;
  let body = '';
  if (cur === 'about') {
    const si = M.info || {}, sl = si[S.si] ? S.si : (si.en ? 'en' : 'ur'), SI = (CAT.translations.surahInfo || {})[sl];
    body = (si.en && si.ur ? `<div class="opts sm">${opt('si', 'en', 'English', sl)}${opt('si', 'ur', 'اردو', sl)}</div>` : '') +
      `<div class="sinfo-body"${sl === 'ur' ? ' lang="ur" dir="rtl"' : ''}>${si[sl] || ''}</div>` + (SI ? `<p class="srcnote">${esc(SI.name)} · ${esc(SI.licence)}</p>` : '');
  }
  if (cur === 'notes') body = notesBlock();
  if (cur === 'asbab') body = asbabBlock(A);
  if (cur === 'related') body = relBlock(A);
  if (cur === 'hadith') body = hadBlock(key);
  if (cur === 'reflect') body = refBlock(key);
  return `<div class="stop"><div class="sttl">Study <span>${esc(surahInfo(M.n).name)} ${key}</span></div><button class="sclose" id="studyClose" aria-label="Close">✕</button></div><div class="stabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-st="${k}" aria-selected="${k === cur}">${l}</button>`).join('')}</div><div class="sbody">${body}</div>`;
}
/* items in the Study drawer that can go into a lecture */
let STUDY = {}, STUDYN = 0;
const sAdd = c => { const id = 'q' + (++STUDYN); STUDY[id] = {kind: 'study', s: M.n, a: S.ayah, ...c}; return `<button class="sadd" data-sadd="${id}" title="Add to lecture">+ Lecture</button>`; };
let REFS = null, refsP = null;
function refs() { if (REFS) return REFS; refsP ||= getJSON('data/refs.json').then(d => { REFS = d; render(); }).catch(() => { REFS = {}; render(); }); return null; }
function refLink(k) {
  const [s, a] = k.split(':').map(Number), on = CAT.surahs.find(x => x.n === s && x.available);
  const href = on ? `#/${s}/${a}` : `https://quran.com/${s}/${a}`;
  return `<a href="${href}"${on ? '' : ' target="_blank" rel="noopener"'}>${esc(k)}</a>`;
}
function refItem(k) {
  const R = refs(), r = R && R[k];
  return `<li>${refLink(k)}${r ? ` <span class="rar" lang="ar" dir="rtl">${esc(r[0])}</span> <span class="ren">${esc(r[1])}</span> ${sAdd({label: 'Related ayah', src: `Qur'an ${k}`, ar: r[0], en: r[1]})}` : ''}</li>`;
}
function relBlock(A) {
  const R = A.rel || {}, parts = [], C = CAT.translations.related || {};
  if (CAT.site.qfRelay) parts.push(qfRelated(M.n + ':' + A.n));
  if (A.rel && !refs()) parts.push('<p class="loading">Loading related ayaat…</p>');
  if (R.sim) parts.push(`<h4>${esc((C.similar || {}).name || 'Similar wording')}</h4><ul class="rlist">${R.sim.map(x => refItem(x[0])).join('')}</ul>`);
  if (R.phr) parts.push(`<h4>${esc((C.phrases || {}).name || 'Repeated phrases')}</h4>` + R.phr.map(p => `<details class="rph"><summary><span lang="ar" dir="rtl">${esc(p[0])}</span> <small>also in ${p[2]} other ayat</small></summary><ul class="rlist">${p[1].map(refItem).join('')}</ul>${p[2] > p[1].length ? `<p class="srcnote">Showing ${p[1].length} of ${p[2]}.</p>` : ''}</details>`).join(''));
  if (R.top) parts.push(`<h4>${esc((C.topics || {}).name || 'Topics')}</h4>` + R.top.map(t => `<details class="rph"><summary>${esc(t[0])} <small>${t[2]} other ayat</small></summary><ul class="rlist">${t[1].map(refItem).join('')}</ul>${t[2] > t[1].length ? `<p class="srcnote">Showing ${t[1].length} of ${t[2]}.</p>` : ''}</details>`).join(''));
  if (!parts.some(Boolean)) parts.push('<p>No related ayaat are listed for this ayah.</p>');
  parts.push(`<p class="srcnote">Matches are computed from the Arabic wording and a topic index (QUL, CC BY 4.0). Related wording is not the same as related meaning. English of other ayat: ${esc((TRC().find(t => t.key === C.refTranslation) || {}).name || '')}.</p>`);
  return parts.join('');
}
function sources() {
  const C = CAT.translations || {}, li = (n, l, u) => `<li>${esc(n)} — ${esc(l || '')}${u ? ` · <a href="${esc(u)}" target="_blank" rel="noopener">source</a>` : ''}</li>`;
  const r = C.related || {}, m = C.morphology, w = (C.wordByWord || {}).ur;
  return `<h3>Sources and licences</h3><h4>Ayah translations</h4><ul>${(C.translations || []).map(t => li(t.name, t.licence, t.source)).join('')}</ul>` +
    `<h4>Word by word</h4><ul>${(C.wordByWord || {}).en ? li(C.wordByWord.en.name, C.wordByWord.en.licence, C.wordByWord.en.source) : ''}<li>Alternative English: the site’s own AI-assisted glosses (unverified)</li>${w ? li(w.name, w.licence, w.source) : ''}${m ? li('Lemmas and roots: ' + m.credit, m.licence, m.source) : ''}<li>Word grammar: Quranic Arabic Corpus v0.4 (Kais Dukes, University of Leeds), GNU GPL — <a href="https://corpus.quran.com" target="_blank" rel="noopener">corpus.quran.com</a>, corrected edition from <a href="https://github.com/mustafa0x/quran-morphology" target="_blank" rel="noopener">github.com/mustafa0x/quran-morphology</a></li></ul>` +
    (C.asbab ? `<h4>Occasions of revelation</h4><ul>${li(C.asbab.name, C.asbab.licence, C.asbab.source)}<li>${esc(C.asbab.en)}</li></ul>` : '') +
    (C.surahInfo ? `<h4>Surah introductions</h4><ul>${Object.values(C.surahInfo).map(x => li(x.name, x.licence, x.source)).join('')}</ul>` : '') + `<h4>Related ayaat</h4><ul>${['similar', 'phrases', 'topics', 'script'].filter(k => r[k]).map(k => li(r[k].name || 'Quran text (Uthmani)', r[k].licence, r[k].source)).join('')}</ul>` +
    (CAT.site.qfRelay ? `<h4>Loaded live (not stored in the site)</h4><ul><li>Ahadith linked to ayat: Sunnah.com, via the Quran Foundation API</li><li>Lessons &amp; reflections: QuranReflect (reviewed feed), via the Quran Foundation API</li><li>Curated related verses: Quran.com, via the Quran Foundation API</li></ul>` : '') +
    `<p>Data downloaded from the Quranic Universal Library (qul.tarteel.ai). Tafsir texts: see each tafsir’s “About” panel.</p>`;
}


/* ---------- live Quran Foundation content (through the site's relay; never saved into the site) ---------- */
const QF = {}, qfP = {};
function qf(path) {
  if (path in QF) return QF[path];
  if (!qfP[path]) qfP[path] = fetch(CAT.site.qfRelay.replace(/\/$/, '') + path).then(r => r.ok ? r.json() : Promise.reject(r.status))
    .then(d => { QF[path] = d; render(); }).catch(() => { QF[path] = {error: true}; render(); });
  return null;
}
const qfFail = what => `<p class="srcnote">Couldn’t load ${what} right now. This needs an internet connection and the site’s Quran Foundation relay; it doesn’t work in the offline preview.</p>`;
function hadBlock(key) {
  const out = [], first = qf(`/hadith?key=${key}&page=1`);
  if (!first) return '<p class="loading">Loading ahadith…</p>';
  if (first.error) return qfFail('ahadith');
  const pages = [first]; for (let p = 2; p <= (S.hadPages || 1); p++) { const d = qf(`/hadith?key=${key}&page=${p}`); if (!d) { out.push('<p class="loading">Loading…</p>'); break; } if (!d.error) pages.push(d); }
  const items = pages.flatMap(d => d.items || []);
  out.unshift((items.length ? items.map(h => `<div class="hd"><p class="hd-h"><a href="${esc(h.url)}" target="_blank" rel="noopener">${esc(h.collection)} ${esc(h.number)}</a>${h.grade ? ` <span class="grade">${esc(h.grade)}</span>` : ''}${h.chapter ? ` · <span class="hd-c">${esc(h.chapter)}</span>` : ''} ${sAdd({label: 'Hadith', src: `${h.collection} ${h.number}${h.grade ? ' (' + h.grade + ')' : ''}, via Sunnah.com`, en: h.en, ar: h.ar || '', url: h.url})}</p><p class="hd-en">${esc(h.en)}</p>${h.ar ? `<details class="hd-ard"><summary>Arabic</summary><p class="hd-ar" lang="ar" dir="rtl">${esc(h.ar)}</p></details>` : ''}</div>`).join('') : '<p>No ahadith are linked to this ayah yet.</p>'));
  const last = pages[pages.length - 1];
  if (last.more) out.push(`<button class="tool" id="hadMore">Show more</button>`);
  out.push(`<p class="srcnote">Hadith texts and grades from Sunnah.com, matched to ayat by Quran.com (Quran Foundation API), loaded live. Grades are as Sunnah.com gives them; a link to an ayah is not a claim about its tafsir.</p>`);
  return out.join('');
}
function refBlock(key) {
  const p = S.refPage || 1, d = qf(`/reflect?key=${key}&page=${p}`);
  if (!d) return '<p class="loading">Loading lessons and reflections…</p>';
  if (d.error) return qfFail('lessons and reflections');
  const items = d.items || [];
  return (items.length ? items.map(x => `<div class="hd"><p class="hd-h"><span class="grade">${esc(x.type)}</span> ${esc(x.author)}${x.verified ? ' <span title="Verified author">✓</span>' : ''} · ${esc(x.date)} · <a href="${esc(x.url)}" target="_blank" rel="noopener">open</a> ${sAdd({label: 'Reflection', src: `${x.author}, QuranReflect (${x.date})`, en: x.body, url: x.url})}</p><p class="hd-en"${x.lang === 'Urdu' ? ' lang="ur" dir="rtl"' : ''}>${esc(x.body.length > 900 ? x.body.slice(0, 900) + '…' : x.body)}</p></div>`).join('') : '<p>No reviewed posts on this ayah yet.</p>') +
    `<p class="refnav">${p > 1 ? '<button class="tool" data-rp="-1">Newer</button> ' : ''}${d.pages > p ? '<button class="tool" data-rp="1">More</button>' : ''} <small>${d.total || 0} posts</small></p>` +
    `<p class="srcnote">Posts by QuranReflect users, chosen from Quran.com’s reviewed (“QDC”) feed and loaded live. They are personal reflections, not tafsir or rulings.</p>`;
}
function qfRelated(key) {
  const d = qf(`/related?key=${key}`);
  if (!d) return '<p class="loading">Loading Quran.com related verses…</p>';
  if (d.error || !(d.groups || []).length) return '';
  return `<h4>Related verses (Quran.com, curated)</h4>` + d.groups.map((g, i) => {
    const open = S.qfg === key + '#' + i, ks = g.ranges.map(r => r[0]);
    let body = '';
    if (open) { const v = qf(`/verses?keys=${ks.slice(0, 12).join(',')}`) || {}; body = `<ul class="rlist">${g.ranges.map(([a, b], j) => `<li>${refLink(a)}${b !== a ? '–' + esc(b.split(':')[1]) : ''}${v[a] ? ` <span class="rar" lang="ar" dir="rtl">${esc(v[a][0])}</span> <span class="ren">${esc(v[a][1])}</span>` : ''}</li>`).join('')}</ul>`; }
    return `<details class="rph"${open ? ' open' : ''} data-qfg="${esc(key + '#' + i)}"><summary>${esc(g.name)} <small>${g.count} verses</small></summary>${body}</details>`;
  }).join('');
}

function flash() {
  if (!S.flash || S.mode !== 'read') return;
  const art = document.querySelector(`article[data-sec="${S.flash.t}"]`); if (!art || !art.querySelector('.row')) return;
  const rows = [...art.querySelectorAll('.row[data-k]')], r = rows.filter(x => +x.dataset.k <= S.flash.k).pop() || rows[0]; S.flash = null;
  if (r) { r.classList.add('flash'); setTimeout(() => r.scrollIntoView({block: 'center', behavior: 'smooth'}), 60); setTimeout(() => r.classList.remove('flash'), 2600); }
}
/* ---------- small helpers: storage, toast, clipboard ---------- */
const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2200); }
async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); return true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) {} ta.remove(); return ok;
  }
}
const siteURL = (s, a, t) => location.href.split('#')[0] + `#/${s}/${a}${t ? '/' + t : ''}`;
const sName = n => (surahInfo(n) || {}).name || 'Surah ' + n;

/* ---------- personal notes on each ayah ---------- */
let NOTES = store('ct-notes') || {}, NOTE_TS = store('ct-notes-ts') || {};
const noteKey = () => M ? `${M.n}:${S.ayah}` : '';
const asbParas = t => t.split(/(?<=[".”]\s?"?)\s+(?=[A-Z‘'][^.]{0,140}?(?:informed us|reported that|related that|related to us|reported from|narrated|informed me))/).filter(Boolean);
function asbabBlock(A) {
  const C = (CAT.translations || {}).asbab || {}, E = (M.asbab || []).filter(e => A.n >= e[0] && A.n <= e[1]);
  const ref = e => `${M.n}:${e[0]}${e[1] > e[0] ? '–' + e[1] : ''}`;
  const others = (M.asbab || []).filter(e => !E.includes(e)).map(e => `<a href="#/${M.n}/${e[0]}">${ref(e)}</a>`).join(', ');
  const body = E.length ? E.map(e => `<div class="hd"><p class="hd-h">On ${ref(e)} ${sAdd({label: 'Occasion of revelation', src: `al-Wāḥidī, Asbāb al-Nuzūl, on ${ref(e)}${e[2] ? ' (English: Guezzou)' : ''}`, en: e[2] || '', ar: e[3] || ''})}</p>${e[2] ? asbParas(e[2]).map(x => `<p class="hd-en ap">${esc(x)}</p>`).join('') : '<p class="hd-en"><i>No English for this entry.</i></p>'}${e[3] ? `<details class="hd-ard"${e[2] ? '' : ' open'}><summary>al-Wāḥidī’s Arabic</summary><p class="hd-ar" lang="ar" dir="rtl">${esc(e[3])}</p></details>` : ''}</div>`).join('')
    : `<p>al-Wāḥidī records no occasion of revelation for this ayah.</p>`;
  return `<h4>${esc(C.name || 'Asbāb al-Nuzūl')}</h4>` + body + (others ? `<p class="srcnote">Also in this surah: ${others}.</p>` : '') +
    `<p class="srcnote">Reports as al-Wāḥidī gives them, with their chains. He collects reports; their authenticity varies and he does not grade them. ${esc(C.en || '')}.</p>`;
}
function notesBlock() {
  const k = noteKey();
  return `<textarea class="note" id="noteBox" data-nk="${k}" placeholder="Your notes on ${esc(sName(M.n))} ${k}. Points for your lecture, questions, cross-references…" rows="10">${esc(NOTES[k] || '')}</textarea>
    <p class="srcnote" id="noteStat">${noteStat()}</p>`;
}
function noteStat(saved) {
  const n = Object.keys(NOTES).filter(x => NOTES[x] && NOTES[x].trim()).length;
  return `${saved ? 'Saved.' : 'Saved in this browser as you type.'} You have notes on ${n} ayah${n === 1 ? '' : 's'}.${n ? ' <button class="lnk" id="notesCopy">Copy all notes</button>' : ''}`;
}
function allNotesText() {
  return Object.keys(NOTES).filter(k => NOTES[k] && NOTES[k].trim()).sort((a, b) => { const [x1, y1] = a.split(':').map(Number), [x2, y2] = b.split(':').map(Number); return x1 - x2 || y1 - y2; })
    .map(k => `## ${sName(+k.split(':')[0])} ${k}\n\n${NOTES[k].trim()}\n`).join('\n');
}

/* ---------- clips: copy with citation, add to a lecture ---------- */
function rowClip(row, selText) {
  const box = row.closest('[data-sec],[data-gs]'); if (!box || !M) return null;
  const key = box.dataset.sec || (row.dataset.gs || box.dataset.gs || '').split('@')[0], t = REG(key); if (!t) return null;
  const en = row.querySelector('.en'), ar = row.querySelector('.ar'), A = M.ayat[S.ayah - 1];
  let clip = {s: M.n, a: S.ayah, t: key, en: en ? en.innerText.trim() : '', ar: ar ? ar.innerText.trim() : ''};
  if (selText) { const inAr = /[\u0600-\u06FF]/.test(selText) && !/[a-z]{3}/i.test(selText); clip = {...clip, en: inAr ? '' : selText, ar: inAr ? selText : ''}; }
  if (S.show === 'ar' && !selText) clip.en = ''; if (S.show === 'en' && !selText) clip.ar = '';
  clip.ayar = A.ar; clip.aytr = ayahTrText(A);
  return clip;
}
function ayahTrText(A) { const k = trSel()[0], t = TRC().find(x => x.key === k); if (!t) return aEn(A); return (t.builtin ? A.en : (A.tr || {})[k]) || aEn(A); }
const cAr = c => c.show === 'en' ? '' : (c.kind === 'ayah' ? c.ayar : c.ar) || '';
const cEn = c => c.show === 'ar' ? '' : (c.kind === 'ayah' ? c.aytr : c.en) || '';
function citeLine(c) {
  if (c.kind === 'study') return c.src || c.label || '';
  const t = REG(c.t);
  if (!t) return `${sName(c.s)} ${c.s}:${c.a}`;
  const tl = t.about && t.about.title ? `, ${t.about.title}` : '';
  return `${t.author || t.name}${tl}, on ${sName(c.s)} ${c.s}:${c.a}` + (c.en && t.kind !== 'notes' ? '. English: Comparative Tafseer (AI-assisted, unverified)' : '');
}
function clipText(c, md) {
  const q = md ? '> ' : '', ar = cAr(c), en = cEn(c);
  if (c.kind === 'text') return [c.title && (md ? '### ' : '') + c.title, c.body].filter(Boolean).join('\n');
  if (c.kind === 'space') return md ? '\n\n\n' : '';
  if (c.kind === 'ayah') return [ar && q + ar, en && q + en, `— ${sName(c.s)} ${c.s}:${c.a}`].filter(Boolean).join('\n');
  return [ar && q + ar, en && `${q}“${en}”`, `— ${citeLine(c)}${md || c.kind === 'study' ? (c.kind === 'study' && !md && c.url ? '\n' + c.url : '') : '\n' + siteURL(c.s, c.a, c.t)}`].filter(Boolean).join('\n');
}
function clipBar(clip, rect) {
  const b = $('#clipbar'); CLIP = clip; if (!clip) { b.hidden = true; return; }
  b.innerHTML = `<button data-ca="copy">Copy with citation</button><button data-ca="add">Add to lecture</button>`; b.hidden = false;
  const top = rect.top - b.offsetHeight - 8 < 60 ? rect.bottom + 8 : rect.top - b.offsetHeight - 8;
  b.style.top = top + 'px'; b.style.left = Math.max(8, Math.min(innerWidth - b.offsetWidth - 8, rect.left + rect.width / 2 - b.offsetWidth / 2)) + 'px';
}
let CLIP = null, LECPAGE = false;

/* ---------- lectures ---------- */
let LEC = store('ct-lectures') || {cur: 0, list: [{title: 'My lecture', clips: []}]};
const lec = () => LEC.list[LEC.cur] || (LEC.cur = 0, LEC.list[0] ||= {id: newId(), ts: 0, title: 'My lecture', clips: []});
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
LEC.list.forEach(l => { l.id ||= newId(); l.ts ||= 0; }); LEC.gone ||= {};
const saveLecRaw = () => store('ct-lectures', LEC);
const saveLec = () => { const l = lec(); l.ts = Date.now(); SYNC.mark('l', l.id); saveLecRaw(); };   // the current lecture changed
const lopt = () => { const L = lec(); return L.opt = {cite: true, heads: true, nums: false, foot: true, size: 'm', margin: 0, ...(L.opt || {})}; };
function addClip(c) { lec().clips.push({...c, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), note: ''}); saveLec(); render(); toast(`Added to “${lec().title}” (${lec().clips.length})`); }
function lecPanel(page) {
  const L = lec(), cs = L.clips;
  const pick = LEC.list.length > 1 ? `<select id="lecSel" aria-label="Choose lecture">${LEC.list.map((l, i) => `<option value="${i}"${i === LEC.cur ? ' selected' : ''}>${esc(l.title)} (${l.clips.length})</option>`).join('')}</select>` : '';
  const SP = [[0, 'No space'], [3, '3 lines'], [6, '6 lines'], [10, '10 lines'], [20, 'Half page']];
  const items = cs.map((c, i) => {
    const t = REG(c.t), ed = S.lecEdit === c.id, mv = `<span><button data-cm="${i}:-1" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button data-cm="${i}:1" aria-label="Move down"${i < cs.length - 1 ? '' : ' disabled'}>↓</button><button data-cm="${i}:x" aria-label="Remove">✕</button></span>`;
    const spSel = `<label class="csp">Writing space after <select data-csp="${i}">${SP.map(([v, l]) => `<option value="${v}"${(c.sp || 0) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
    if (c.kind === 'space') return `<li class="clip sp"><div class="ch"><b>Writing space</b>${mv}</div><label class="csp">Lines <select data-cl="${i}">${[3, 6, 10, 15, 20, 30].map(v => `<option${(c.lines || 6) === v ? ' selected' : ''}>${v}</option>`).join('')}</select></label> <label class="csp"><input type="checkbox" data-cru="${i}"${c.ruled === false ? '' : ' checked'}> ruled</label></li>`;
    if (c.kind === 'text') return `<li class="clip tx"><div class="ch"><b>Your text</b>${mv}</div><input class="ctitle" data-ct="${i}" value="${esc(c.title || '')}" placeholder="Heading (optional)"><textarea class="cnote" data-cb="${i}" rows="3" placeholder="Your words: an introduction, a point, a question for the audience…">${esc(c.body || '')}</textarea>${spSel}</li>`;
    const head = c.kind === 'ayah' ? `Ayah · ${esc(sName(c.s))} ${c.s}:${c.a}` : c.kind === 'study' ? `${esc(c.label || 'Study')} · ${esc(sName(c.s))} ${c.s}:${c.a}` : `${esc(t ? t.name : c.t)} · ${esc(sName(c.s))} ${c.s}:${c.a}`;
    const arK = c.kind === 'ayah' ? 'ayar' : 'ar', enK = c.kind === 'ayah' ? 'aytr' : 'en', hasAr = !!c[arK], hasEn = !!c[enK], show = c.show || 'both';
    const seg = hasAr && hasEn ? `<span class="cseg">${[['both', 'Both'], ['ar', 'Arabic'], ['en', 'English']].map(([v, l]) => `<button data-cs="${i}:${v}" aria-pressed="${show === v}">${l}</button>`).join('')}</span>` : '';
    const body = ed ? `${hasAr || c.o ? `<textarea class="cedit" lang="ar" dir="rtl" data-ce="${i}:${arK}" rows="4">${esc(c[arK] || '')}</textarea>` : ''}${hasEn || c.o ? `<textarea class="cedit" data-ce="${i}:${enK}" rows="5">${esc(c[enK] || '')}</textarea>` : ''}<p class="chint">Cut it down to the part you need, or reword it. ${c.o ? '<button class="lnk" data-cr="' + i + '">Reset to the original</button>' : ''}</p>`
      : `${cAr(c) ? `<p class="car${c.kind === 'ayah' ? '' : ' sm'}">${esc(cAr(c))}</p>` : ''}${cEn(c) ? `<p class="cen">${esc(cEn(c))}</p>` : ''}`;
    return `<li class="clip${c.kind === 'ayah' ? ' ay' : ''}${c.kind === 'study' ? ' st' : ''}"><div class="ch"><a href="#/${c.s}/${c.a}${c.t ? '/' + c.t : ''}">${head}</a>${mv}</div>
      ${body}<div class="ctools">${seg}<button class="lnk" data-cedt="${c.id}">${ed ? 'Done' : 'Edit text'}</button>${c.o && !ed ? '<span class="cedited">edited</span>' : ''}</div>
      <textarea class="cnote" data-cn="${i}" rows="2" placeholder="Your point here (optional)">${esc(c.note || '')}</textarea>${spSel}</li>`;
  }).join('');
  const o = lopt(), hck = (k, l, id) => `<label class="hock"><input type="checkbox" ${id ? `id="${id}"` : `data-lo="${k}"`}${(id ? LEC.withNotes : o[k]) ? ' checked' : ''}><span>${l}</span></label>`;
  const hsel = (k, l, opts) => `<label class="hosel"><span>${l}</span><select data-lo="${k}">${opts.map(([v, t]) => `<option value="${v}"${String(o[k]) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  const hopts = `<details class="hopts"${page ? ' open' : ''}><summary>Handout options</summary><div class="hogrid">
    <div class="hogroup"><div class="hoh">Show on the handout</div>${hck('cite', 'Where each quote comes from')}${hck('heads', 'Source headings (tafsir · surah:ayah)')}${hck('nums', 'Numbers on the items')}${hck('foot', 'Footer note about the English')}${Object.values(NOTES).some(x => x && x.trim()) ? hck('', 'My ayah notes', 'lecNotes') : ''}</div>
    <div class="hogroup"><div class="hoh">Page</div>${hsel('size', 'Text size', [['s', 'Small'], ['m', 'Normal'], ['l', 'Large']])}${hsel('margin', 'Margin for handwriting', [['0', 'None'], ['1', 'Narrow (right)'], ['2', 'Wide (right)']])}</div></div></details>`;
  const empty = `<div class="lempty"><p><b>Nothing collected yet.</b></p><p>In any tafsir, tap a sentence or select some words, then choose <b>Add to lecture</b>. Use <b>+ This ayah</b> to add the ayah itself as a heading slide. Items in the Study drawer (ahadith, reflections, occasions, related ayat) have a <b>+ Lecture</b> button, and you can select any part of them too. <b>+ Text</b> adds your own words; <b>+ Writing space</b> leaves room to write by hand.</p><p>When you're ready, print a handout or present it full screen.</p></div>`;
  const acts = `<button class="tool2" id="lecPresent">Present</button><button class="tool2" id="lecPrint"${cs.length ? '' : ' disabled'}>Print handout</button><button class="tool2" id="lecCopy"${cs.length ? '' : ' disabled'}>Copy as text</button>
    ${S.surah != null ? '<button class="tool2 q" id="lecAyah">+ This ayah</button>' : ''}<button class="tool2 q" id="lecText">+ Text</button><button class="tool2 q" id="lecSpace">+ Writing space</button>`;
  if (page) {
    const outl = cs.map((c, i) => { const lab = c.kind === 'space' ? 'Writing space' : c.kind === 'text' ? (c.title || (c.body || '').slice(0, 40) || 'Your text') : c.kind === 'ayah' ? `Ayah ${c.s}:${c.a}` : `${c.kind === 'study' ? (c.label || 'Study') : (REG(c.t) ? REG(c.t).name : c.t)} · ${c.s}:${c.a}`; return `<li class="${c.kind === 'ayah' ? 'oy' : ''}"><button class="lnk" data-lgo="${i}">${esc(lab)}</button></li>`; }).join('');
    return `<div class="lpage"><div class="lptop"><button class="tool2 q" id="lecBack">← Back to reading</button><h1>Lecture planner</h1></div>
    <div class="lpgrid"><aside class="lpside">
      <section><h3>Your lectures</h3><ul class="lplist">${LEC.list.map((l, i) => `<li><button data-lsel="${i}" aria-current="${i === LEC.cur}"><span>${esc(l.title)}</span><small>${l.clips.length} item${l.clips.length === 1 ? '' : 's'}</small></button></li>`).join('')}</ul>
        <div class="lacts"><button class="tool2 q" id="lecNew">+ New lecture</button>${LEC.list.length > 1 || cs.length ? `<button class="tool2 q" id="lecDel">Delete this one</button>` : ''}</div></section>
      ${cs.length ? `<section><h3>Outline</h3><ol class="lpout">${outl}</ol></section>` : ''}
      <section>${hopts}</section></aside>
    <section class="lpmain"><input id="lecTitle" class="lptitle" value="${esc(L.title)}" aria-label="Lecture title"><div class="lacts">${acts}</div>
      ${cs.length ? `<ol class="clips">${items}</ol>` : empty}</section></div></div>`;
  }
  return `<div class="stop"><div class="sttl">Lecture</div><button class="sclose" id="lecFull" aria-label="Open the lecture planner as a full page" title="Open as a full page">⤢</button>${dockOn() ? `<button class="sclose" id="lecClose" aria-label="Collapse the lecture panel" title="Collapse the lecture panel">›</button>` : `<button class="sclose" id="lecClose" aria-label="Close">✕</button>`}</div>
  <div class="lbar">${pick}<input id="lecTitle" value="${esc(L.title)}" aria-label="Lecture title"><div class="lacts">
    ${acts}<button class="tool2 q" id="lecNew">New lecture</button>${LEC.list.length > 1 || cs.length ? `<button class="tool2 q" id="lecDel">Delete</button>` : ''}</div>
    ${page ? '' : hopts}</div>
  <div class="sbody">${cs.length ? `<ol class="clips">${items}</ol>` : empty}</div>`;
}
function lecMarkdown() {
  const L = lec(), out = [`# ${L.title}`, ''], seen = new Set();
  for (const c of L.clips) {
    if (c.kind === 'space') { out.push('_(space for notes)_', ''); continue; }
    out.push(c.kind === 'ayah' ? `## ${sName(c.s)} ${c.s}:${c.a}\n\n${clipText(c, true)}` : clipText(c, true));
    if (c.note) out.push(`\n${c.note}`);
    const k = `${c.s}:${c.a}`;
    if (LEC.withNotes && !seen.has(k) && NOTES[k] && NOTES[k].trim()) { seen.add(k); out.push(`\n**My notes on ${k}:** ${NOTES[k].trim()}`); }
    out.push('');
  }
  return out.join('\n');
}
function printLecture() {
  const L = lec(), seen = new Set();
  const o = lopt(), lines = (n, ruled = true) => n ? `<div class="pspace${ruled ? ' ruled' : ''}">${'<div class="pl"></div>'.repeat(n)}</div>` : '';
  let num = 0;
  $('#printArea').className = `sz-${o.size} mg-${o.margin}`;
  $('#printArea').innerHTML = `<h1>${esc(L.title)}</h1>` + L.clips.map(c => {
    if (c.kind === 'space') return `<section class="pgap">${lines(c.lines || 6, c.ruled !== false)}</section>`;
    const n = o.nums && c.kind !== 'text' ? `<span class="pnum">${++num}.</span> ` : '';
    if (c.kind === 'text') return `<section class="ptext">${c.title ? `<h3>${esc(c.title)}</h3>` : ''}${c.body ? c.body.split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('') : ''}${lines(c.sp)}</section>`;
    const k = `${c.s}:${c.a}`, nt = LEC.withNotes && !seen.has(k) && NOTES[k] && NOTES[k].trim() ? (seen.add(k), `<div class="pnote"><b>My notes on ${k}:</b> ${esc(NOTES[k].trim())}</div>`) : '';
    const ar = cAr(c), en = cEn(c);
    if (c.kind === 'ayah') return `<section class="pay"><h2>${n}${esc(sName(c.s))} ${k}</h2>${ar ? `<p class="par">${esc(ar)}</p>` : ''}${en ? `<p class="pen">${esc(en)}</p>` : ''}${c.note ? `<p class="pmy">${esc(c.note)}</p>` : ''}${nt}${lines(c.sp)}</section>`;
    const t = REG(c.t), hd = o.heads ? `<p class="phd">${n}${esc(c.kind === 'study' ? (c.label || '') : (t ? t.name : ''))} · ${esc(sName(c.s))} ${k}</p>` : (n ? `<p class="phd">${n}</p>` : '');
    return `<section class="pclip">${hd}${ar ? `<p class="par sm">${esc(ar)}</p>` : ''}${en ? `<p class="pen">“${esc(en)}”</p>` : ''}${o.cite ? `<p class="pcite">— ${esc(citeLine(c))}</p>` : ''}${c.note ? `<p class="pmy">${esc(c.note)}</p>` : ''}${nt}${lines(c.sp)}</section>`;
  }).join('') + (o.foot ? `<p class="pfoot">Prepared with Comparative Tafseer. Tafsir English is AI-assisted and unverified; check it against the Arabic.</p>` : '');
  // Print from a separate, plain white page (an iframe) so the layout, theme and side panels of the reader can't leak into
  // the handout. Some browsers (e.g. app-embedded ones) run print asynchronously, so toggling classes on this page was unreliable.
  const fonts = document.querySelector('link[href*="fonts.googleapis"]'), css = [...document.styleSheets].map(sh => { try { return [...sh.cssRules].filter(r => r.media && /print/.test(r.media.mediaText)).map(r => [...r.cssRules].filter(x => x.selectorText && x.selectorText.includes('#printArea')).map(x => x.cssText).join('\n')).join('\n'); } catch (e) { return ''; } }).join('\n');
  const old = document.getElementById('printFrame'); if (old) old.remove();
  const f = document.createElement('iframe'); f.id = 'printFrame'; f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  f.srcdoc = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(L.title)}</title>${fonts ? fonts.outerHTML : ''}<style>html,body{background:#fff;color:#000;margin:0}@page{margin:16mm}#printArea{display:block}${css}</style></head><body><div id="printArea" class="${$('#printArea').className}">${$('#printArea').innerHTML}</div></body></html>`;
  f.onload = () => { const w = f.contentWindow; const go = () => { try { w.focus(); w.print(); } catch (e) { fallbackPrint(); } }; (w.document.fonts && w.document.fonts.ready ? w.document.fonts.ready : Promise.resolve()).then(() => setTimeout(go, 60)); };
  document.body.appendChild(f);

}

function fallbackPrint() {
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); removeEventListener('afterprint', done); };
  addEventListener('afterprint', done); setTimeout(() => window.print(), 50);
}

/* ---------- presentation mode ---------- */
let PRES = null;
function present() {
  const L = lec(), A = M && M.ayat[S.ayah - 1];
  const slides = L.clips.length ? [{kind: 'title', title: L.title}, ...L.clips.filter(c => c.kind !== 'space')] : A ? [{kind: 'ayah', s: M.n, a: A.n, ayar: A.ar, aytr: ayahTrText(A)}] : [];
  if (!slides.length) return;
  PRES = {slides, i: 0}; $('#present').hidden = false; drawSlide();
  try { $('#present').requestFullscreen && $('#present').requestFullscreen().catch(() => {}); } catch (e) {}
}
function drawSlide() {
  const {slides, i} = PRES, c = slides[i];
  let h;
  if (c.kind === 'title') h = `<div class="pt">${esc(c.title)}</div>`;
  else if (c.kind === 'text') h = `${c.title ? `<div class="pt sm">${esc(c.title)}</div>` : ''}${c.body ? `<div class="pe">${esc(c.body)}</div>` : ''}`;
  else if (c.kind === 'ayah') h = `<div class="pref">${esc(sName(c.s))} ${c.s}:${c.a}</div>${cAr(c) ? `<div class="pa">${esc(cAr(c))}</div>` : ''}${cEn(c) ? `<div class="pe">${esc(cEn(c))}</div>` : ''}`;
  else { const t = REG(c.t), ar = cAr(c), en = cEn(c), big = en.length < 260 && ar.length < 260;
    h = `<div class="pref">${esc(c.kind === 'study' ? c.label || '' : t ? t.name : '')} · ${esc(sName(c.s))} ${c.s}:${c.a}</div>${ar ? `<div class="pa sm${big ? '' : ' xs'}">${esc(ar)}</div>` : ''}${en ? `<div class="pe${big ? '' : ' xs'}">“${esc(en)}”</div>` : ''}<div class="pc">— ${esc(c.kind === 'study' ? c.src || '' : t ? (t.author || t.name) : '')}</div>`; }
  if (c.note) h += `<div class="pn">${esc(c.note)}</div>`;
  $('#present').innerHTML = `<div class="slide">${h}</div><div class="pctl"><button data-pv="-1" aria-label="Previous"${i ? '' : ' disabled'}>←</button><span>${i + 1} / ${slides.length}</span><button data-pv="1" aria-label="Next"${i < slides.length - 1 ? '' : ' disabled'}>→</button><button id="presX">Exit</button></div>`;
}
function endPresent() { PRES = null; $('#present').hidden = true; try { document.fullscreenElement && document.exitFullscreen(); } catch (e) {} }

/* ---------- search across the tafaseer ---------- */
const arNorm = s => s.replace(/[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
const enNorm = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[ʿʾ‘’'`]/g, '').toLowerCase();
let FIND = {q: '', scope: 'surah', taf: '', res: null, busy: false, done: 0, total: 0};
function findPanel() {
  const opts = CAT.tafsirs.map(t => `<option value="${t.key}"${FIND.taf === t.key ? ' selected' : ''}>${esc(t.name)}</option>`).join('');
  let res = '';
  const total = FIND.ids ? FIND.ids.length : FIND.res ? FIND.res.length : 0;
  if (FIND.busy && !(FIND.res && FIND.res.length)) res = `<p class="loading">Searching…${FIND.total ? ` ${FIND.done} of ${FIND.total} texts` : ''}</p>`;
  else if (FIND.res) res = FIND.res.length || FIND.busy ? `<p class="fcount">${FIND.ids ? `${total} result${total === 1 ? '' : 's'}${total > FIND.res.length ? `, showing ${FIND.res.length}` : ''}` : `${FIND.res.length >= 300 ? 'First 300' : FIND.res.length} result${FIND.res.length === 1 ? '' : 's'}`}</p>${FIND.note ? `<p class="srcnote">${esc(FIND.note)}</p>` : ''}<ol class="fres">${FIND.res.map((r, i) => `<li><button data-fr="${i}"><span class="fh">${esc(REG(r.t).name)} · ${esc(sName(r.s))} ${r.s}:${r.ayat[0]}${r.ayat.length > 1 ? '–' + r.ayat[r.ayat.length - 1] : ''}</span><span class="fx${r.ar ? ' ar' : ''}"${r.ar ? ' dir="rtl" lang="ar"' : ''}>${r.snip == null ? '<i class="ld">Loading the passage…</i>' : r.snip}</span></button></li>`).join('')}</ol>${FIND.busy ? '' : FIND.ids && FIND.res.length < FIND.ids.length ? '<p><button class="tool2" id="fMore">Show more</button></p>' : ''}` : `<p class="fcount">No matches.</p>${FIND.note ? `<p class="srcnote">${esc(FIND.note)}</p>` : ''}`;
  return `<div class="sethead"><h2>Search the tafaseer</h2><form method="dialog"><button class="sx" aria-label="Close">✕</button></form></div>
  <form class="fform" id="findForm"><input id="findQ" type="search" value="${esc(FIND.q)}" placeholder="English or Arabic, e.g. rashad, Dajjal, الرقيم" aria-label="Search text" autocomplete="off">
  <div class="frow"><div class="opts">${opt('fscope', 'surah', M ? 'This surah' : 'This surah', FIND.scope)}${opt('fscope', 'all', 'All surahs', FIND.scope)}</div><select id="findT" aria-label="Which tafsir"><option value="">All tafaseer</option>${opts}</select><button class="tool2" type="submit">Search</button></div></form>
  <div class="fbody">${res}<p class="srcnote">Finds passages that contain all your words, in any order. Arabic ignores vowel marks, hamza forms and the prefixes و ف ال; English ignores accents and case. A word also matches longer words that start with it.</p></div>`;
}
function snippet(text, idx, len, isAr) {
  const a = Math.max(0, idx - 90), b = Math.min(text.length, idx + len + 110);
  return (a ? '…' : '') + esc(text.slice(a, idx)) + '<mark>' + esc(text.slice(idx, idx + len)) + '</mark>' + esc(text.slice(idx + len, b)) + (b < text.length ? '…' : '');
}
function findIn(text, q, isAr) {   // returns [index, length] in the original text, or null
  if (!text) return null;
  const strip = isAr ? /[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/ : /[ʿʾ‘’'`]/, map = [], out = [];
  for (let i = 0; i < text.length; i++) { if (strip.test(text[i])) continue; const n = isAr ? arNorm(text[i]) : enNorm(text[i]); if (!n) continue; for (const ch of n) { out.push(ch); map.push(i); } }
  const j = out.join('').indexOf(q); if (j < 0) return null;
  const st = map[j]; let e2 = map[j + q.length - 1] + 1; while (e2 < text.length && (strip.test(text[e2]) || /[\u0300-\u036f]/.test(text[e2]))) e2++;
  return [st, e2 - st];
}
/* fast search: the build writes a word index (data/sidx/), so a search fetches a few small files */
let SIDX = null; const SHARD = {};
const arStem = t => { if (t.length > 3 && 'وف'.includes(t[0])) t = t.slice(1); if (t.startsWith('الله') || t.startsWith('لله')) return t; for (const p of ['بال', 'كال', 'فال', 'وال', 'لل', 'ال']) if (t.startsWith(p) && t.length - p.length >= 2) return t.slice(p.length); return t; };
const shardName = t => String([...t.slice(0, 2)].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 1000003, 0) % 128);   // same as tools/search_index.py
function qWords(raw) {
  const ar = (arNorm(raw).match(/[\u0621-\u064A]+/g) || []).map(arStem).filter(t => t.length >= 2);
  const en = (enNorm(raw).match(/[a-z0-9]+/g) || []).filter(t => t.length >= 2);
  return [...new Set([...ar, ...en])];
}
function locate(id) {
  const F = SIDX.files; let lo = 0, hi = F.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (F[m][2] <= id) lo = m; else hi = m - 1; }
  const [n, key, base, counts] = F[lo]; let k = id - base, si = 0;
  while (si < counts.length && k >= counts[si]) { k -= counts[si]; si++; }
  return {n, key, si, k, a: F[lo][4][si], fi: lo};
}
async function idxSearch(raw) {
  if (!SIDX) { try { SIDX = await getJSON('data/sidx/files.json'); } catch (e) { return null; } }
  const all = qWords(raw), common = all.filter(w => SIDX.common.includes(w)), words = all.filter(w => !SIDX.common.includes(w));
  FIND.note = common.length ? `Very common words are left out of the search: ${common.join(', ')}.` : '';
  if (!words.length) return null;
  let hit = null;
  for (const w of words) {
    const name = shardName(w), sh = await (SHARD[name] ||= getJSON(`data/sidx/s/${name}.json`).catch(() => ({})));
    const ids = new Set();
    for (const t in sh) if (t === w || (w.length >= 3 && t.startsWith(w))) { let v = 0; for (const d of sh[t]) { v += d; ids.add(v); } }
    hit = hit ? new Set([...hit].filter(i => ids.has(i))) : ids;
    if (!hit.size) break;
  }
  const inSurah = FIND.scope === 'all' || !M ? null : M.n;
  const ord = CAT.tafsirs.map(t => t.key), L = [...hit].map(id => [id, locate(id)]).filter(([, l]) => (inSurah == null || l.n === inSurah) && (!FIND.taf || l.key === FIND.taf));
  L.sort((x, y) => x[1].n - y[1].n || x[1].a - y[1].a || ord.indexOf(x[1].key) - ord.indexOf(y[1].key) || x[0] - y[0]);   // by surah, then ayah, then tafsir
  return L.map(x => x[0]);
}
function fillSnip(r, words, isAr) {
  const s = (TAF[`${r.s}/${r.t}`] || [])[r.si]; if (!s) { r.snip = ''; return; }
  const x = s.paras.flatMap(p => p.segs)[r.k]; if (!x) { r.snip = ''; return; }
  for (const [txt, a] of isAr ? [[x[0], true], [x[1], false]] : [[x[1], false], [x[0], true]])
    for (const w of words) { const f = findIn(txt, w, a); if (f) { r.snip = snippet(txt, f[0], f[1]); r.ar = a; return; } }
  const txt = (isAr ? x[0] : x[1]) || x[0] || x[1] || ''; r.snip = esc(txt.slice(0, 200)) + (txt.length > 200 ? '…' : ''); r.ar = isAr ? !!x[0] : !x[1];
}
async function showMore() {
  const isAr = /[\u0600-\u06FF]/.test(FIND.q), words = qWords(FIND.q).filter(w => !(SIDX && SIDX.common.includes(w))).sort((a, b) => b.length - a.length), gen = FIND.gen;
  const add = FIND.ids.slice(FIND.res.length, FIND.res.length + 50).map(locate).map(l => ({s: l.n, t: l.key, si: l.si, ayat: (l.a ? [l.a] : []), k: l.k, ar: isAr, snip: null}));
  FIND.res.push(...add); FIND.busy = true; drawFind();          // references show at once; snippets fill in as each tafsir arrives
  const byFile = {}; add.forEach(r => (byFile[`${r.s}/${r.t}`] ||= []).push(r));
  await Promise.all(Object.entries(byFile).map(async ([id, rs]) => {
    if (!TAF[id]) { const [n, k] = id.split('/'); try { TAF[id] = (await getJSON(`data/${pad3(+n)}/${k}.json`)).secs; } catch (e) { TAF[id] = []; } }
    if (FIND.gen !== gen) return;
    rs.forEach(r => { const s = TAF[id][r.si]; if (s) r.ayat = s.ayat; fillSnip(r, words, isAr); }); drawFind();
  }));
  if (FIND.gen === gen) { FIND.busy = false; drawFind(); }
}
async function runFind() {
  const raw = FIND.q.trim(); if (raw.length < 2) return;
  FIND = {...FIND, busy: true, done: 0, total: 0, res: null, ids: null, note: '', gen: (FIND.gen || 0) + 1}; drawFind();
  const ids = await idxSearch(raw).catch(() => null);
  if (ids === null) return runScan();
  FIND.ids = ids; FIND.res = [];
  if (!ids.length) { FIND.busy = false; return drawFind(); }
  return showMore();
}
async function runScan() {
  const raw = FIND.q.trim(); if (raw.length < 2) return;
  const isAr = /[\u0600-\u06FF]/.test(raw), q = isAr ? arNorm(raw) : enNorm(raw);
  const surahs = FIND.scope === 'all' || !M ? CAT.surahs.filter(s => s.available).map(s => s.n) : [M.n];
  const jobs = [];
  for (const n of surahs) { const m = META[n] || await loadMeta(n).catch(() => null); if (!m) continue; for (const t of CAT.tafsirs) if (m.index[t.key] && (!FIND.taf || FIND.taf === t.key)) jobs.push([n, t.key]); }
  FIND = {...FIND, busy: true, done: 0, total: jobs.length, res: null}; drawFind();
  const res = [];
  for (let i = 0; i < jobs.length; i += 6) {
    await Promise.all(jobs.slice(i, i + 6).map(async ([n, k]) => {
      const id = `${n}/${k}`; if (!TAF[id]) { try { TAF[id] = (await getJSON(`data/${pad3(n)}/${k}.json`)).secs; } catch (e) { TAF[id] = []; } }
      for (const s of TAF[id]) { let kk = 0; for (const p of s.paras) { for (const x of p.segs) {
        if (res.length < 300) { const f = findIn(isAr ? x[0] : x[1], q, isAr); if (f) res.push({s: n, t: k, ayat: s.ayat, k: kk, ar: isAr, snip: snippet(isAr ? x[0] : x[1], f[0], f[1])}); }
        kk++; } } }
      FIND.done++;
    }));
    drawFind();
  }
  const ord = CAT.tafsirs.map(t => t.key); res.sort((a, b) => a.s - b.s || a.ayat[0] - b.ayat[0] || ord.indexOf(a.t) - ord.indexOf(b.t) || a.k - b.k);
  FIND.busy = false; FIND.res = res; drawFind();
}
function drawFind() { const d = $('#findDlg'); if (!d.open) return; const sc = d.querySelector('.fbody') ? d.querySelector('.fbody').scrollTop : 0, f = document.activeElement && document.activeElement.id === 'findQ';
  d.innerHTML = findPanel(); if (f) { const i = $('#findQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } if (d.querySelector('.fbody')) d.querySelector('.fbody').scrollTop = sc; }

/* ---------- sync: notes and lectures across devices (only where the site has a backend) ----------
   The browser copy stays the working copy. Each note (per ayah) and each lecture carries the time it
   was last changed; the newer copy wins, item by item. Deletions are kept as markers so they spread too.
   Sites without a backend (GitHub Pages, the preview) never load any of this beyond one failed request. */
const SYNC = {
  auth: {},
  sb: null, user: null, state: 'off', last: store('ct-sync-last') || null, err: '', timer: null, busy: false,
  dirty: (() => { const d = store('ct-dirty') || {}; return {n: new Set(d.n || []), l: new Set(d.l || [])}; })(),
  since: store('ct-sync-since') || {},
  saveDirty() { store('ct-dirty', {n: [...this.dirty.n], l: [...this.dirty.l]}); },
  mark(kind, key) { this.dirty[kind].add(key); this.saveDirty(); if (this.user) { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 1500); } this.badge(); },
  badge() { const b = $('#acctBtn'); if (!b) return; b.dataset.st = !this.user ? 'out' : this.err ? 'err' : (this.dirty.n.size || this.dirty.l.size || this.busy) ? 'pending' : 'ok'; },
  async start() {
    let cfg; try { const r = await fetch('api/config', {cache: 'no-store'}); if (!r.ok) return; cfg = await r.json(); } catch (e) { return; }
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) return;
    this.auth = cfg.auth || {};   // {google, email}: extra sign-in options the site owner has switched on
    if (!window.supabase) await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'assets/vendor/supabase.js'; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); }).catch(() => null);
    if (!window.supabase) return;
    this.sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {auth: {flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true}});
    $('#acctBtn').hidden = false; this.state = 'on';
    this.sb.auth.onAuthStateChange((ev, session) => {
      const was = this.user && this.user.id; this.user = session ? session.user : null;
      if (/[?&](code|error)=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);   // tidy the address after a sign-in link
      if (ev === 'PASSWORD_RECOVERY') { ACCT.view = 'newpw'; openAcct(); }
      if (this.user && this.user.id !== was) { this.adopt(); setTimeout(() => this.run(), 0); }
      this.badge(); drawAcct();
    });
    const {data} = await this.sb.auth.getSession(); this.user = data.session ? data.session.user : null;
    if (this.user) { this.adopt(); this.run(); }
    this.badge();
    setInterval(() => { if (this.user && document.visibilityState === 'visible') this.run(); }, 45000);
    addEventListener('visibilitychange', () => { if (this.user && document.visibilityState === 'visible') this.run(); });
    addEventListener('online', () => this.user && this.run());
  },
  adopt() {   // first sign-in on this browser (or a different account): send everything here, untouched items as oldest
    if (store('ct-sync-user') === this.user.id) return;
    store('ct-sync-user', this.user.id); this.since = {}; store('ct-sync-since', {});
    for (const k of Object.keys(NOTES)) { NOTE_TS[k] ||= 1; this.dirty.n.add(k); }
    for (const l of LEC.list) if (l.clips.length || l.ts || l.title !== 'My lecture') { l.ts ||= 1; this.dirty.l.add(l.id); }
    store('ct-notes-ts', NOTE_TS); saveLecRaw(); this.saveDirty();
  },
  async run() {
    if (!this.sb || !this.user || this.busy) return; this.busy = true; this.badge();
    try { await this.push(); await this.pull(); this.err = ''; this.last = Date.now(); store('ct-sync-last', this.last); }
    catch (e) { this.err = navigator.onLine === false ? 'You’re offline. Changes will sync when you’re back.' : (e && e.message) || 'Sync failed.'; }
    this.busy = false; this.badge(); drawAcct();
    if (this.dirty.n.size || this.dirty.l.size) { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 1500); }
  },
  async push() {
    const nk = [...this.dirty.n].slice(0, 400), lk = [...this.dirty.l].slice(0, 80);
    if (!nk.length && !lk.length) return;
    const notes = nk.map(k => ({k, body: NOTES[k] || '', deleted: !(NOTES[k] || '').trim(), ts: NOTE_TS[k] || Date.now()}));
    const lectures = lk.map(id => { const l = LEC.list.find(x => x.id === id); return l ? {id, title: l.title, clips: l.clips, deleted: false, ts: l.ts || Date.now()} : {id, title: '', clips: [], deleted: true, ts: LEC.gone[id] || Date.now()}; });
    const {error} = await this.sb.rpc('sync_push', {p_notes: notes, p_lectures: lectures});
    if (error) throw new Error(error.message);
    notes.forEach(x => { if ((NOTE_TS[x.k] || 0) <= x.ts) this.dirty.n.delete(x.k); });       // unless it changed again meanwhile
    lectures.forEach(x => { const l = LEC.list.find(y => y.id === x.id); if (!l || l.ts <= x.ts) this.dirty.l.delete(x.id); });
    this.saveDirty();
  },
  async pull() {
    let changed = false;
    for (const t of ['notes', 'lectures']) {
      const since = this.since[t] || '1970-01-01T00:00:00Z';
      const {data, error} = await this.sb.from(t).select('*').gt('updated_at', since).order('updated_at', {ascending: true}).limit(1000);
      if (error) throw new Error(error.message);
      for (const r of data || []) {
        if (t === 'notes') changed = this.takeNote(r.k, r.deleted ? '' : r.body, +r.ts) || changed;
        else changed = this.takeLecture(r.id, r.deleted ? null : {title: r.title, clips: r.clips}, +r.ts) || changed;
        if (!this.since[t] || r.updated_at > this.since[t]) this.since[t] = r.updated_at;
      }
    }
    store('ct-sync-since', this.since);
    if (changed) { store('ct-notes', NOTES); store('ct-notes-ts', NOTE_TS); saveLecRaw(); render(); }
  },
  takeNote(k, body, ts) {
    if ((NOTE_TS[k] || 0) >= ts) { if ((NOTE_TS[k] || 0) > ts) this.dirty.n.add(k); return false; }
    if (document.activeElement && document.activeElement.id === 'noteBox' && document.activeElement.dataset.nk === k) return false;   // you're typing here
    if ((body || '').trim()) NOTES[k] = body; else delete NOTES[k]; NOTE_TS[k] = ts; this.dirty.n.delete(k); return true;
  },
  takeLecture(id, v, ts) {
    const i = LEC.list.findIndex(x => x.id === id), l = LEC.list[i];
    const mine = l ? l.ts : LEC.gone[id] || 0;
    if (mine >= ts) { if (mine > ts) this.dirty.l.add(id); return false; }
    if (!v) { if (l) { LEC.list.splice(i, 1); if (LEC.cur >= LEC.list.length) LEC.cur = 0; } LEC.gone[id] = ts; }
    else if (l) Object.assign(l, v, {ts});
    else {
      const e = LEC.list.findIndex(x => !x.clips.length && !x.ts && x.title === 'My lecture');   // drop this browser's empty starter lecture
      if (e >= 0 && LEC.list.length === 1) LEC.list.splice(e, 1);
      LEC.list.push({id, ...v, ts}); delete LEC.gone[id];
    }
    if (!LEC.list.length) LEC.list.push({id: newId(), ts: 0, title: 'My lecture', clips: []});
    if (LEC.cur >= LEC.list.length) LEC.cur = 0;
    this.dirty.l.delete(id); return true;
  },
};

/* account dialog */
const ACCT = {view: 'main', msg: '', err: '', busy: false};
function openAcct() { const d = $('#acctDlg'); drawAcct(true); if (!d.open) d.showModal(); }
function drawAcct(force) {
  const d = $('#acctDlg'); if (!d || (!d.open && !force)) return;
  const U = SYNC.user, f = document.activeElement && d.contains(document.activeElement) ? document.activeElement.id : null;
  const vals = {}; d.querySelectorAll('input').forEach(i => vals[i.id] = i.value);
  const msg = (ACCT.err ? `<p class="aerr" role="alert">${esc(ACCT.err)}</p>` : '') + (ACCT.msg ? `<p class="amsg" role="status">${esc(ACCT.msg)}</p>` : '');
  let body;
  if (ACCT.view === 'newpw') body = `<p>Choose a new password.</p><form class="aform" id="aNewPw"><label>New password<input id="aPw2" type="password" autocomplete="new-password" minlength="8" required></label><button class="tool2" ${ACCT.busy ? 'disabled' : ''}>Save password</button></form>`;
  else if (U) {
    const pend = SYNC.dirty.n.size + SYNC.dirty.l.size;
    body = `<p>Signed in as <b>${esc(U.email || 'your account')}</b>.</p>
      <p class="sub">${SYNC.err ? esc(SYNC.err) : SYNC.busy ? 'Syncing…' : pend ? `${pend} change${pend > 1 ? 's' : ''} waiting to sync.` : SYNC.last ? `Your notes and lectures are in sync (last checked ${new Date(SYNC.last).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}).` : 'Ready.'}</p>
      <div class="lacts"><button class="tool2" id="aSync">Sync now</button><button class="tool2 q" id="aOut">Sign out</button></div>
      <details class="adel"><summary>Change password</summary><form class="aform" id="aChPw"><label>New password<input id="aPw3" type="password" autocomplete="new-password" minlength="8" required></label><button class="tool2" ${ACCT.busy ? 'disabled' : ''}>Save new password</button></form></details>
      <label class="chk2"><input type="checkbox" id="aWipe"> When I sign out, also remove my notes and lectures from this browser</label>
      <details class="adel"><summary>Delete my account</summary><p class="sub">This deletes your account and every note and lecture stored with it, on all devices' synced copies. The copy in this browser stays unless you remove it. This can't be undone.</p><button class="tool2 danger" id="aDel" ${ACCT.busy ? 'disabled' : ''}>Delete my account</button></details>`;
  } else if (ACCT.view === 'reset') body = `<p>We'll email you a link to choose a new password.</p><form class="aform" id="aReset"><label>Email<input id="aEmail" type="email" autocomplete="email" required></label><button class="tool2" ${ACCT.busy ? 'disabled' : ''}>Send reset link</button></form><p><button class="lnk" data-av="main">Back</button></p>`;
  else body = `<p>Sign in to keep your notes and lectures in step across your devices. Reading needs no account.</p>
      ${SYNC.auth.google ? `<button class="tool2 gbtn" id="aGoogle" ${ACCT.busy ? 'disabled' : ''}>Continue with Google</button>
      <div class="aor"><span>or with email</span></div>` : ''}
      <form class="aform" id="aPwForm"><label>Email<input id="aEmail" type="email" autocomplete="email" required></label><label>Password<input id="aPw" type="password" autocomplete="current-password" minlength="8"></label>
      <div class="lacts"><button class="tool2" data-am="in" ${ACCT.busy ? 'disabled' : ''}>Sign in</button><button class="tool2 q" data-am="up" ${ACCT.busy ? 'disabled' : ''}>Create account</button></div></form>
      ${SYNC.auth.email ? '<p class="sub"><button class="lnk" id="aLink">Email me a sign-in link instead</button> · <button class="lnk" data-av="reset">Forgot password?</button></p>' : '<p class="sub">New here? Type an email and a password, then <b>Create account</b>. There is no password reset by email yet, so keep your password somewhere safe, and export a backup of your notes now and then (Settings).</p>'}
      <p class="srcnote">Your notes are stored with Supabase and only you can read them. Passwords need at least 8 characters.</p>`;
  d.innerHTML = `<div class="sethead"><h2>${U ? 'Your account' : 'Sign in'}</h2><form method="dialog"><button class="sx" aria-label="Close">✕</button></form></div><section class="abody">${msg}${body}</section>`;
  d.querySelectorAll('input').forEach(i => { if (vals[i.id] != null && i.type !== 'checkbox') i.value = vals[i.id]; });
  if (f && $('#' + f)) $('#' + f).focus();
}
const redirectTo = () => location.origin + location.pathname;
async function acct(fn, ok) { ACCT.busy = true; ACCT.err = ''; ACCT.msg = ''; drawAcct(); try { const r = await fn(); if (r && r.error) throw r.error; if (ok) ACCT.msg = ok; } catch (e) { ACCT.err = (e && e.message) || 'Something went wrong.'; } ACCT.busy = false; drawAcct(); }
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const em = () => ($('#aEmail') || {}).value || '', pw = () => ($('#aPw') || {}).value || '';
  if (b.id === 'acctBtn') { ACCT.view = 'main'; ACCT.err = ACCT.msg = ''; return openAcct(); }
  if (b.dataset.av) { e.preventDefault(); ACCT.view = b.dataset.av; ACCT.err = ACCT.msg = ''; return drawAcct(); }
  if (b.id === 'aGoogle') return acct(() => SYNC.sb.auth.signInWithOAuth({provider: 'google', options: {redirectTo: redirectTo()}}));
  if (b.dataset.am) { e.preventDefault(); const form = $('#aPwForm'); if (!form.reportValidity()) return; if (pw().length < 8) { ACCT.err = 'Passwords need at least 8 characters.'; return drawAcct(); }
    if (b.dataset.am === 'in') return acct(() => SYNC.sb.auth.signInWithPassword({email: em(), password: pw()}));
    return acct(async () => { const r = await SYNC.sb.auth.signUp({email: em(), password: pw(), options: {emailRedirectTo: redirectTo()}}); if (!r.error && !r.data.session) ACCT.msg = 'Check your email to confirm your account, then come back here.'; return r; }); }
  if (b.id === 'aLink') { e.preventDefault(); const i = $('#aEmail'); if (!i.reportValidity()) return; return acct(() => SYNC.sb.auth.signInWithOtp({email: em(), options: {emailRedirectTo: redirectTo()}}), 'Check your email for a sign-in link. Open it on this device.'); }
  if (b.id === 'aSync') return SYNC.run();
  if (b.id === 'aOut') { const wipe = $('#aWipe') && $('#aWipe').checked; return acct(async () => { await SYNC.run(); const r = await SYNC.sb.auth.signOut(); if (wipe) { NOTES = {}; NOTE_TS = {}; LEC = {cur: 0, list: [{id: newId(), ts: 0, title: 'My lecture', clips: []}], gone: {}}; store('ct-notes', NOTES); store('ct-notes-ts', NOTE_TS); saveLecRaw(); } store('ct-sync-user', null); SYNC.dirty = {n: new Set(), l: new Set()}; SYNC.saveDirty(); render(); return r; }, wipe ? 'Signed out and removed from this browser.' : 'Signed out. Your notes stay in this browser.'); }
  if (b.id === 'aDel') { if (!confirm('Delete your account and all synced notes and lectures? This can’t be undone.')) return;
    return acct(async () => { const {data} = await SYNC.sb.auth.getSession(); const r = await fetch('api/delete-account', {method: 'POST', headers: {Authorization: 'Bearer ' + data.session.access_token}}); if (!r.ok) throw new Error('The account could not be deleted. Try again later.'); await SYNC.sb.auth.signOut(); store('ct-sync-user', null); }, 'Your account has been deleted.'); }
});
document.addEventListener('submit', e => {
  if (e.target.id === 'aPwForm') { e.preventDefault(); $('#aPwForm [data-am=in]').click(); }
  if (e.target.id === 'aReset') { e.preventDefault(); return acct(() => SYNC.sb.auth.resetPasswordForEmail(($('#aEmail') || {}).value, {redirectTo: redirectTo()}), 'If that email has an account, a reset link is on its way.'); }
  if (e.target.id === 'aChPw') { e.preventDefault(); const v = $('#aPw3').value; return acct(async () => { const r = await SYNC.sb.auth.updateUser({password: v}); if (!r.error) $('#aPw3').value = ''; return r; }, 'Password changed.'); }
  if (e.target.id === 'aNewPw') { e.preventDefault(); return acct(async () => { const r = await SYNC.sb.auth.updateUser({password: $('#aPw2').value}); if (!r.error) ACCT.view = 'main'; return r; }, 'Password changed.'); }
});

/* export / import: a backup file of notes and lectures, merged by the same newest-wins rule */
function exportData() {
  const blob = new Blob([JSON.stringify({app: 'comparative-tafseer', v: 1, exported: new Date().toISOString(), notes: NOTES, noteTimes: NOTE_TS, lectures: LEC.list, deletedLectures: LEC.gone}, null, 1)], {type: 'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `comparative-tafseer-notes-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function importData(file) {
  let d; try { d = JSON.parse(await file.text()); } catch (e) { return toast('That file isn’t a notes backup.'); }
  if (!d || d.app !== 'comparative-tafseer') return toast('That file isn’t a notes backup from this site.');
  let n = 0, l = 0;
  for (const [k, body] of Object.entries(d.notes || {})) if (/^\d{1,3}:\d{1,3}$/.test(k) && SYNC.takeNote(k, String(body), +(d.noteTimes || {})[k] || 1)) { n++; SYNC.dirty.n.add(k); }
  for (const x of d.lectures || []) if (x && x.id && Array.isArray(x.clips) && SYNC.takeLecture(String(x.id), {title: String(x.title || 'Lecture'), clips: x.clips}, +x.ts || 1)) { l++; SYNC.dirty.l.add(String(x.id)); }
  store('ct-notes', NOTES); store('ct-notes-ts', NOTE_TS); saveLecRaw(); SYNC.saveDirty(); if (SYNC.user) SYNC.run(); render();
  toast(n || l ? `Imported ${n} note${n === 1 ? '' : 's'} and ${l} lecture${l === 1 ? '' : 's'}.` : 'Nothing new in that file.');
}
document.addEventListener('click', e => { if (e.target.closest('#expBtn')) exportData(); });
document.addEventListener('change', e => { if (e.target.id === 'impFile' && e.target.files[0]) { importData(e.target.files[0]); e.target.value = ''; } });

/* ---------- routing ---------- */
function parseHash() {
  const h = location.hash;
  if (/^#\/lecture\b/.test(h)) return {lecture: true};
  let m = h.match(/^#ayah-(\d+)$/);                       // links from the single-surah version
  if (m) return {surah: 18, ayah: +m[1]};
  m = h.match(/^#\/(\d{1,3})(?:[\/:](\d{1,3}))?(?:\/([a-z_0-9]+))?/);
  if (m) return {surah: +m[1], ayah: m[2] ? +m[2] : null, taf: m[3] || null};
  return {surah: null};
}
async function route() {
  const r = parseHash();
  LECPAGE = !!r.lecture; if (LECPAGE) { S.lecOpen = false; S.studyOpen = false; return render(); }
  if (r.surah == null) { S.surah = null; M = null; return render(); }
  const info = surahInfo(r.surah);
  if (!info || !info.available) { location.replace('#/'); return; }
  S.surah = r.surah;
  if (r.taf && REG(r.taf)) { S.taf = r.taf; S.mode = 'read'; S.fview = 'read'; }
  S.ayah = Math.max(1, Math.min(r.ayah || S.last[r.surah] || 1, info.ayat));
  if (!M || M.n !== r.surah) {
    render();
    try { M = await loadMeta(r.surah); } catch (e) { $('#view').innerHTML = '<p class="loading">This surah could not be loaded. Reload the page to try again.</p>'; return; }
    if (S.surah !== r.surah) return;
    S.ayah = Math.min(S.ayah, M.ayat.length);
  }
  S.last[S.surah] = S.ayah;
  render();
}
const go = n => { if (!M || n < 1 || n > M.ayat.length) return; S.hadPages = 1; S.refPage = 1; $('#pop').hidden = true; location.hash = `#/${M.n}/${n}`; };

/* ---------- events ---------- */
document.addEventListener('click', e => {
  if (S.studyOpen && e.target === document.body && innerWidth < 1180) { S.studyOpen = false; return render(); }
  if (!e.target.closest('#clipbar')) $('#clipbar').hidden = true;
  const b = e.target.closest('button,.row'); if (!b) { $('#pop').hidden = true; return; }
  if (b.dataset.ca) { const c = CLIP; $('#clipbar').hidden = true; window.getSelection().removeAllRanges(); if (!c) return;
    if (b.dataset.ca === 'copy') { copyText(clipText(c)).then(ok => toast(ok ? 'Copied with citation' : 'Copy failed: your browser blocked it')); return; }
    return addClip(c); }
  if (b.dataset.fv) { S.fview = 'ayah'; render(); window.scrollTo({top: 0}); return; }
  if (b.dataset.fm) { const was = S.fview; S.fview = 'read'; S.mode = b.dataset.fm; render(); window.scrollTo({top: was === 'ayah' ? $('main').offsetTop - 20 : Math.min(scrollY, $('main').offsetTop - 20), behavior: 'smooth'}); return; }
  if (b.dataset.dk === 'study') { S.studyOpen = !S.studyOpen; if (S.studyOpen) S.lecOpen = false; return render(); }
  if (b.dataset.dk === 'prev') return go(S.ayah - 1);
  if (b.dataset.dk === 'next') return go(S.ayah + 1);
  if (b.dataset.dk === 'lec') { S.lecOpen = !S.lecOpen; if (S.lecOpen) S.studyOpen = false; return render(); }
  if (b.id === 'lecBtn' && LECPAGE) return;
  if (b.id === 'lecBtn') { if (S.layout === 'desk' && S.surah != null && innerWidth >= 1280) { S.lecDock = !(dockOn()); S.lecOpen = false; S.studyOpen = false; } else { S.lecOpen = !S.lecOpen; if (S.lecOpen) S.studyOpen = false; } return render(); }
  if (b.id === 'lecFull') { S.lecBack = /^#\/lecture/.test(location.hash) ? S.lecBack : (location.hash || '#/'); S.lecOpen = false; if (document.activeElement) document.activeElement.blur(); location.hash = '#/lecture'; return; }
  if (b.id === 'lecBack') { location.hash = S.lecBack && !/^#\/lecture/.test(S.lecBack) ? S.lecBack : (S.surah != null ? `#/${S.surah}/${S.ayah}` : '#/'); return; }
  if (b.dataset.lsel) { if (document.activeElement) document.activeElement.blur(); LEC.cur = +b.dataset.lsel; saveLecRaw(); return render(); }
  if (b.dataset.lgo) { const el = document.querySelectorAll('.lpmain .clips > .clip')[+b.dataset.lgo]; if (el) { el.scrollIntoView({behavior: 'smooth', block: 'start'}); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1400); } return; }
  if (b.id === 'lecClose') { if (dockOn()) S.lecDock = false; S.lecOpen = false; return render(); }
  if (b.id === 'lecAyah' && M) { const A = M.ayat[S.ayah - 1]; return addClip({kind: 'ayah', s: M.n, a: A.n, ayar: A.ar, aytr: ayahTrText(A)}); }
  if (b.id === 'lecNew') { LEC.list.push({id: newId(), ts: 0, title: 'Lecture ' + (LEC.list.length + 1), clips: []}); LEC.cur = LEC.list.length - 1; saveLec(); render(); const t = $('#lecTitle'); if (t) { t.focus(); t.select(); } return; }
  if (b.id === 'lecDel') { if (!confirm(`Delete “${lec().title}” and its ${lec().clips.length} item(s)? This can't be undone.`)) return; const gone = LEC.list.splice(LEC.cur, 1)[0]; LEC.gone[gone.id] = Date.now(); SYNC.mark('l', gone.id); LEC.cur = 0; if (!LEC.list.length) LEC.list.push({id: newId(), ts: 0, title: 'My lecture', clips: []}); saveLecRaw(); return render(); }
  if ((b.dataset.cs || b.dataset.cedt || b.dataset.cr || b.dataset.cm || b.id === 'lecText' || b.id === 'lecSpace') && document.activeElement && document.activeElement.blur) document.activeElement.blur();
  if (b.dataset.sadd) { const c = STUDY[b.dataset.sadd]; if (c) addClip({...c}); return; }
  if (b.id === 'lecText') { addClip({kind: 'text', s: M ? M.n : 1, a: S.ayah, title: '', body: ''}); return; }
  if (b.id === 'lecSpace') { addClip({kind: 'space', s: M ? M.n : 1, a: S.ayah, lines: 6}); return; }
  if (b.dataset.cs) { const [i, v] = b.dataset.cs.split(':'); lec().clips[+i].show = v; saveLec(); return render(); }
  if (b.dataset.cedt) { S.lecEdit = S.lecEdit === b.dataset.cedt ? null : b.dataset.cedt; return render(); }
  if (b.dataset.cr) { const c = lec().clips[+b.dataset.cr]; if (c.o) { Object.assign(c, c.o); delete c.o; } saveLec(); return render(); }
  if (b.dataset.cm) { const [i, d] = b.dataset.cm.split(':'), cs = lec().clips; if (d === 'x') cs.splice(+i, 1); else { const j = +i + +d; [cs[i], cs[j]] = [cs[j], cs[i]]; } saveLec(); return render(); }
  if (b.id === 'lecCopy') { copyText(lecMarkdown()).then(ok => toast(ok ? 'Lecture copied as text' : 'Copy failed: your browser blocked it')); return; }
  if (b.id === 'lecPrint') return printLecture();
  if (b.id === 'lecPresent') return present();
  if (b.dataset.pv) { PRES.i = Math.max(0, Math.min(PRES.slides.length - 1, PRES.i + +b.dataset.pv)); return drawSlide(); }
  if (b.id === 'presX') return endPresent();
  if (b.id === 'notesCopy') { copyText(allNotesText()).then(ok => toast(ok ? 'All notes copied' : 'Copy failed: your browser blocked it')); return; }
  if (b.id === 'findBtn') { const d = $('#findDlg'); d.innerHTML = findPanel(); d.showModal(); $('#findQ').focus(); return; }
  if (b.id === 'fMore') { showMore(); return; }
  if (b.dataset.o === 'fscope') { FIND.scope = b.dataset.v; return drawFind(); }
  if (b.dataset.fr) { const r = FIND.res[+b.dataset.fr]; $('#findDlg').close(); S.mode = 'read'; S.fview = 'read'; S.taf = r.t; S.flash = {t: r.t, k: r.k}; const h = `#/${r.s}/${r.ayat[0]}`; if (location.hash === h) render(); else location.hash = h; return; }
  if (b.id === 'setBtn') { const d = $('#setDlg'); d.innerHTML = settingsPanel(); d.showModal(); return; }
  if (b.dataset.fs) { S.fs = Math.min(1.5, Math.max(.8, +(S.fs + (+b.dataset.fs) * .1).toFixed(2))); return render(); }
  if (b.id === 'studyBtn') { S.studyOpen = !S.studyOpen; return render(); }
  if (b.id === 'studyClose') { S.studyOpen = false; return render(); }
  if (b.dataset.st) { S.study = b.dataset.st; S.hadPages = 1; S.refPage = 1; return render(); }
  if (b.dataset.o) { S[b.dataset.o] = ['roots', 'rail', 'lecDock', 'margin'].includes(b.dataset.o) ? !!b.dataset.v : b.dataset.v; if (b.dataset.o === 'layout') $('#rail').dataset.s = ''; return render(); }
  if (b.dataset.trk) { const k = b.dataset.trk, sel = trSel(); S.tr = TRC().map(t => t.key).filter(x => x === k ? !sel.includes(k) : sel.includes(x)); return render(); }
  if (b.dataset.w !== undefined && M) {
    const x = M.ayat[S.ayah - 1].w[+b.dataset.w]; if (!x) return;
    if (S.wv === 'grid' && !(x[4] || x[5])) return;
    const p = $('#pop'); p.innerHTML = wordPop(x); p.hidden = false; p.classList.add('wpop');
    const r = b.getBoundingClientRect(); p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, r.left + r.width / 2 - p.offsetWidth / 2)) + 'px';
    p.style.top = (r.bottom + 8 + p.offsetHeight > innerHeight ? r.top - p.offsetHeight - 8 : r.bottom + 8) + 'px';
    e.stopPropagation(); return;
  }
  if (b.id === 'hadMore') { S.hadPages = (S.hadPages || 1) + 1; return render(); }
  if (b.dataset.rp) { S.refPage = Math.max(1, (S.refPage || 1) + +b.dataset.rp); return render(); }
  if (b.id === 'srcBtn') { if ($('#setDlg').open) $('#setDlg').close(); const d = $('#srcDlg'); d.querySelector('.body').innerHTML = sources(); d.showModal(); return; }
  if (b.dataset.topic !== undefined) { S.topic = +b.dataset.topic; S.mode = 'topics'; S.fview = 'read'; render(); window.scrollTo({top: $('main').offsetTop - 60}); return; }
  if (b.id === 'prev') return go(S.ayah - 1);
  if (b.id === 'next') return go(S.ayah + 1);
  const seg = b.closest('.seg');
  if (seg && b.dataset.v) { if (seg.id === 'size') S.fs = Math.min(1.5, Math.max(.8, +(S.fs + (+b.dataset.v) * .1).toFixed(2))); else S[seg.id] = b.dataset.v; return render(); }
  if (b.dataset.t) { S.taf = b.dataset.t; render(); window.scrollTo({top: $('main').offsetTop - 60}); return; }
  if (b.dataset.c) { const k = b.dataset.c; S.cmp = S.cmp.includes(k) ? S.cmp.filter(x => x !== k) : [...S.cmp, k]; return render(); }
  if (b.dataset.fix) {
    const t = REG(b.dataset.fix), s = secFor(TAF[`${M.n}/${t.key}`], S.ayah);
    const art = b.closest('article,.col'), on = art && art.querySelector('.row.on');
    const url = fixURL(t, s, on && S.style !== 'natural' ? +on.dataset.k : null);
    if (url) window.open(url, '_blank', 'noopener');
    return;
  }
  if (b.id === 'ownClear') { OwnCopy.store(b.dataset.k, M.n, null); return render(); }
  if (b.classList.contains('gl')) {
    const sec = b.closest('[data-sec],[data-gs]'); if (!sec) return;
    const key = sec.dataset.sec || sec.dataset.gs.split('@')[0], secs = TAF[`${M.n}/${key}`];
    const s = sec.dataset.gs ? secs.find(x => x.ayat[0] === +sec.dataset.gs.split('@')[1]) : secFor(secs, S.ayah); const g = s.gloss[+b.dataset.g];
    const p = $('#pop'); p.classList.remove('wpop'); p.innerHTML = `<span class="w">${esc(g[0])}</span><i>${esc(g[1])}</i><br>${esc(g[2])}`; p.hidden = false;
    const r = b.getBoundingClientRect(); p.style.left = Math.max(8, Math.min(innerWidth - 310, r.left)) + 'px'; p.style.top = (r.bottom + 8 + p.offsetHeight > innerHeight ? r.top - p.offsetHeight - 8 : r.bottom + 8) + 'px';
    e.stopPropagation(); return;
  }
  if (b.classList.contains('row')) {
    $('#pop').hidden = true; const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim() && b.contains(sel.anchorNode)) return;   // a selection: handled by selectionchange
    const was = b.classList.contains('on'); document.querySelectorAll('.row.on').forEach(r => r.classList.remove('on'));
    if (!was) { b.classList.add('on'); const c = rowClip(b); if (c) clipBar(c, b.getBoundingClientRect()); } else $('#clipbar').hidden = true;
  }
});
document.addEventListener('keydown', e => {
  if (PRES) { if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); PRES.i = Math.min(PRES.slides.length - 1, PRES.i + 1); drawSlide(); } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); PRES.i = Math.max(0, PRES.i - 1); drawSlide(); } else if (e.key === 'Escape') endPresent(); return; }
  if (e.target.closest('input,textarea,select') || S.surah == null) return; if (e.key === 'ArrowLeft') go(S.ayah + 1); if (e.key === 'ArrowRight') go(S.ayah - 1); if (e.key === 'Escape') { if (!$('#pop').hidden) $('#pop').hidden = true; else if (S.studyOpen || S.lecOpen) { S.studyOpen = S.lecOpen = false; render(); } } });
document.addEventListener('input', e => { if (e.target.id === 'rfind') { const q = enNorm(e.target.value.trim()); $('#rail').querySelectorAll('li').forEach(li => { const a = li.firstElementChild; li.hidden = !!q && a.dataset.ra !== q && !enNorm(a.textContent).includes(q); }); return; } if (e.target.id === 'sfind') $('#allgrid').innerHTML = allGrid(e.target.value); });
document.addEventListener('change', async e => {
  if (e.target.id === 'ayahSel') return go(+e.target.value);
  if (e.target.id === 'surahSel') { location.hash = e.target.value ? `#/${e.target.value}` : '#/'; return; }
  if (e.target.id === 'ownFile') {
    const f = e.target.files[0], k = e.target.dataset.k; if (!f) return; const msg = t => { const m = $('#ownMsg'); if (m) m.textContent = t; };
    msg('Reading your file…');
    try { const info = surahInfo(M.n); OwnCopy.store(k, M.n, OwnCopy.parse(await OwnCopy.fileLines(f, msg), {n: M.n, name: info.name, ayat: info.ayat})); render(); }
    catch (err) { msg(err.message || 'Could not read that file.'); }
  }
});
$('#setDlg').addEventListener('click', e => { if (e.target.id === 'setDlg') e.target.close(); });
$('#goto').addEventListener('submit', e => { e.preventDefault(); const n = +$('#gotoIn').value; if (M && n >= 1 && n <= M.ayat.length) { $('#gotoIn').value = ''; go(n); } });
addEventListener('hashchange', route);
let rzT = null; addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { if (CAT) render(); }, 200); });
addEventListener('scroll', () => { $('#pop').hidden = true; $('#clipbar').hidden = true; }, {passive: true});
let selT = null;
document.addEventListener('selectionchange', () => { clearTimeout(selT); selT = setTimeout(() => {
  const sel = window.getSelection(); if (!sel || sel.isCollapsed) return; const txt = sel.toString().trim(); if (txt.length < 3) return;
  const n = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement), row = n && n.closest('.row');
  const sb = n && n.closest('#study .sbody');
  if (sb && sb.contains(sel.focusNode) && M && !n.closest('textarea,input')) {
    const hd = n.closest('.hd, li, .sinfo-body'), head = hd && hd.querySelector('.hd-h'), lab = {about: 'About the surah', asbab: 'Occasion of revelation', hadith: 'Hadith', reflect: 'Reflection', related: 'Related ayah', notes: 'My notes'}[S.study] || 'Study';
    const t = txt.replace(/\s+/g, ' '), inAr = /[\u0600-\u06FF]/.test(t) && !/[a-z]{3}/i.test(t);
    const src = head ? head.innerText.replace(/\+ Lecture/g, '').replace(/\s*·\s*open\s*$/, '').trim() : lab + ` on ${sName(M.n)} ${M.n}:${S.ayah}`;
    return clipBar({kind: 'study', s: M.n, a: S.ayah, label: lab, src, ar: inAr ? t : '', en: inAr ? '' : t}, sel.getRangeAt(0).getBoundingClientRect());
  }
  if (!row || !row.closest('#view') || !row.contains(sel.focusNode)) return;
  const c = rowClip(row, txt.replace(/\s+/g, ' ')); if (c) clipBar(c, sel.getRangeAt(0).getBoundingClientRect());
}, 350); });
document.addEventListener('input', e => {
  if (e.target.id === 'noteBox') { const k = e.target.dataset.nk; NOTES[k] = e.target.value; if (!NOTES[k].trim()) delete NOTES[k]; NOTE_TS[k] = Date.now(); store('ct-notes', NOTES); store('ct-notes-ts', NOTE_TS); SYNC.mark('n', k); const sv = $('#noteStat'); if (sv) sv.innerHTML = noteStat(true); $('#studyBtn').classList.toggle('dot', !!(NOTES[noteKey()] || '').trim()); }
  if (e.target.dataset.cn !== undefined) { lec().clips[+e.target.dataset.cn].note = e.target.value; saveLec(); }
  if (e.target.dataset.ce) { const [i, k] = e.target.dataset.ce.split(':'), c = lec().clips[+i]; if (!c.o) c.o = {[c.kind === 'ayah' ? 'ayar' : 'ar']: c[c.kind === 'ayah' ? 'ayar' : 'ar'] || '', [c.kind === 'ayah' ? 'aytr' : 'en']: c[c.kind === 'ayah' ? 'aytr' : 'en'] || ''}; c[k] = e.target.value; saveLec(); }
  if (e.target.dataset.ct !== undefined) { lec().clips[+e.target.dataset.ct].title = e.target.value; saveLec(); }
  if (e.target.dataset.cb !== undefined) { lec().clips[+e.target.dataset.cb].body = e.target.value; saveLec(); }
  if (e.target.id === 'lecTitle') { lec().title = e.target.value || 'Untitled lecture'; saveLec(); }
  if (e.target.id === 'findQ') FIND.q = e.target.value;
});
document.addEventListener('change', e => {
  if (e.target.id === 'lecSel') { LEC.cur = +e.target.value; saveLecRaw(); render(); }
  if (e.target.id === 'phMerge') { S.phMerge = e.target.checked; return render(); }
  if (e.target.id === 'lecNotes') { LEC.withNotes = e.target.checked; saveLecRaw(); }
  if (e.target.dataset.csp !== undefined) { lec().clips[+e.target.dataset.csp].sp = +e.target.value; saveLec(); }
  if (e.target.dataset.cl !== undefined) { lec().clips[+e.target.dataset.cl].lines = +e.target.value; saveLec(); }
  if (e.target.dataset.cru !== undefined) { lec().clips[+e.target.dataset.cru].ruled = e.target.checked; saveLec(); }
  if (e.target.dataset.lo) { const o = lopt(), k = e.target.dataset.lo; o[k] = e.target.type === 'checkbox' ? e.target.checked : (k === 'margin' ? +e.target.value : e.target.value); saveLec(); }
  if (e.target.id === 'findT') FIND.taf = e.target.value;
});
document.addEventListener('submit', e => { if (e.target.id === 'findForm') { e.preventDefault(); FIND.q = $('#findQ').value; runFind(); } });
$('#findDlg').addEventListener('click', e => { if (e.target.id === 'findDlg') e.target.close(); });
addEventListener('storage', e => { if (e.key === 'ct-lectures') { LEC = store('ct-lectures') || LEC; LEC.gone ||= {}; render(); } if (e.key === 'ct-notes') { NOTES = store('ct-notes') || {}; NOTE_TS = store('ct-notes-ts') || {}; render(); } });

function notice(force) {
  const F = CAT.site.firstVisit; if (!F) return;
  const k = 'ct-notice', v = String(F.version || 1);
  try { if (!force && localStorage.getItem(k) === v) return; } catch (e) {}
  const d = document.createElement('dialog'); d.className = 'firstv'; d.setAttribute('aria-labelledby', 'fvT');
  d.innerHTML = `<h2 id="fvT">${esc(F.title)}</h2><p>${esc(F.lead)}</p><ul>${F.items.map(([b, t]) => `<li><b>${esc(b)}</b> ${esc(t)}</li>`).join('')}</ul><p class="ack">${esc(F.ack)}</p><form method="dialog"><button class="btn">${esc(F.button)}</button></form>`;
  d.addEventListener('close', () => { try { localStorage.setItem(k, v); } catch (e) {} d.remove(); });
  d.addEventListener('cancel', e => { if (!force) e.preventDefault(); });
  document.body.appendChild(d); d.showModal();
}
document.addEventListener('click', e => { if (e.target.closest("[data-notice]")) notice(true); });
document.addEventListener('toggle', e => {
  const d = e.target.closest && e.target.closest('[data-qfg]'); if (!d) return;
  if (d.open && S.qfg !== d.dataset.qfg) { S.qfg = d.dataset.qfg; render(); } else if (!d.open && S.qfg === d.dataset.qfg) { S.qfg = null; }
}, true);
document.addEventListener('change', e => {
  
});
getJSON('data/catalog.json').then(c => {
  CAT = c;
  $('#foot').innerHTML = (c.site.notice ? `<p class="fnotice">${esc(c.site.notice)}</p>` : '') + (c.site.footer || []).map(p => `<p>${esc(p)}</p>`).join('') + `<p><button class="lnk" data-notice="1">Scope and limitations</button> · <button class="lnk" id="srcBtn">Sources and licences</button></p>`;
  $('#strip').innerHTML = `<span>Academic research aid · Tafsir English is AI-assisted and unverified · Not a source of religious rulings</span><button class="lnk" data-notice="1">Details</button>`;
  notice(); SYNC.start();
  if (!location.hash) {                          // open straight into the only surah, or the last one read
    const av = c.surahs.filter(s => s.available);
    const n = S.surah && av.find(s => s.n === S.surah) ? S.surah : av.length === 1 ? av[0].n : null;
    if (n) { history.replaceState(null, '', `#/${n}/${S.last[n] || 1}`); }
  }
  route();
}).catch(() => { $('#view').innerHTML = '<p class="loading">The site data could not be loaded. Reload the page to try again.</p>'; });
}
