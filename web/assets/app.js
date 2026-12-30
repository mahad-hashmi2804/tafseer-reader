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
const S = {v: 2, theme: 'auto', surah: null, ayah: 1, wv: 'tap', wl: 'en', roots: false, tr: null, study: 'notes', topic: null, mode: 'read', style: 'close', show: 'both', fs: 1,
           layout: 'desk', rail: null, lecDock: null, fview: 'ayah', cmpView: 'phrase', taf: 'ibnkathir', cmp: ['ibnkathir', 'qurtubi', 'kashshaf', 'ibnashur'], last: {}};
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
  if (!pending[id]) pending[id] = getJSON(`data/${pad3(n)}/${key}.json`).then(d => { TAF[id] = d.secs; if (d.rv) TAFRV[id] = d.rv; render(); })
    .catch(() => { TAF[id] = []; render(); });
  return null;
}
const REG = k => CAT.tafsirs.find(t => t.key === k);
const here = () => CAT.tafsirs.filter(t => M.index[t.key]);   // tafaseer that exist for this surah
const aEn = a => a.en || (a.tr || {}).sahih || Object.values(a.tr || {})[0] || '';   // the site's own English, or a published one where it has none
const noTafsir = () => `<div class="empty notaf"><p><b>No tafsirs have been added for ${esc(surahInfo(M.n).name)} yet.</b></p><p>The ayah, translations, word by word (tap a word for its meaning and grammar) and the Study panel all work as usual, and you can save ayat into a lecture.</p></div>`;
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
  let k = 0; const lo = t.kind === 'notes' ? '' : secStatus(M.n, t.key, s), tag = i => lo && TAFRV[`${M.n}/${t.key}`] ? rowTag(t.key, s, i, lo) : '';
  return s.paras.map(p => {
    const start = k, seen = new Set(), pe = x => pplHTML(enHTML(x), seen); k += p.segs.length;
    if (S.style === 'natural') return `<div class="para"><div class="row" data-k="${start}"><p class="en">${pe(p.nat)}</p><p class="ar">${p.segs.map(x => arHTML(x[0], res)).join(' ')}</p>${t.kind === 'notes' ? '' : rowExtras(t.key, s, start)}</div></div>`;
    return `<div class="para">${p.segs.map((x, i) => `<div class="row" data-k="${start + i}"><p class="en">${pe(x[1])}${tag(start + i)}</p><p class="ar">${arHTML(x[0], res)}</p>${xrefRow(t.key, s, start + i)}${rowExtras(t.key, s, start + i)}</div>`).join('')}</div>`;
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
  return `<div class="meta">${s ? `<span class="chip">Covers ${range(s)}</span>` : ''}<span>${esc(t.author)} · d. ${esc(t.died)}</span>${note}${src}${fx}</div>${S.show !== 'ar' && s ? `<div class="meta trrow">${stLabel(t, s)}</div>` : ''}`;
}

/* ---------- views ---------- */
function strip() {
  if (PH()) return '';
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
      : noComment(cur);
    main = `${meta(cur, s)}${s ? coverNote(cur, s) : ''}${main}`;
  }
  return strip() + `<div class="read"><nav class="tlist" aria-label="Tafsir">${items}${extLinks(true)}</nav><article data-sec="${cur.key}">
    <div class="shead"><h2>${esc(cur.name)}</h2><span class="arname">${esc(cur.ar)}</span></div>${about(cur)}${main}${S.layout !== 'classic' && S.layout !== 'folio' ? extLinks(false) : ''}</article>${margins(cur)}</div>`;
}
/* a comment on several ayat (F03): find where each ayah's part starts (the first sentence that quotes its words in {braces},
   matched as Compare's phrase rows are), open at the current ayah's part, and offer jump links */
const SECAN = {};
let ANCHOR_LAST = '', SYREST = 0;
function secAnchors(key, sec) {   // {ayah: segment index}
  const id = `${M.n}/${key}/${sec.ayat[0]}`; if (SECAN[id]) return SECAN[id];
  const ix = sec.ayat.filter(n => n <= M.ayat.length).map(n => [n, ayIx(n)]), first = {};
  let k = 0, last = sec.ayat[0];
  for (const p of sec.paras) for (const x of p.segs) {
    for (const m of (x[0] || '').matchAll(/\{([^}]*)\}/g)) {
      const hits = ix.filter(([, i]) => qFind(i, m[1]) >= 0).map(([n]) => n); if (!hits.length) continue;
      const n = hits.find(h => h >= last) ?? hits[0]; if (n < last) continue;   // a look back at an earlier ayah
      if (first[n] == null) first[n] = k; last = n; break;
    }
    k++;
  }
  return SECAN[id] = first;
}
function noComment(t) {   // F37: no section for this ayah: say why, and link to the comment that covers it (or the nearest one)
  const ix = M.index[t.key] || {secs: []}, cov = ix.secs.find(x => x.includes(S.ayah)), rng = x => x.length > 1 ? `ayat ${x[0]}–${x[x.length - 1]}` : `ayah ${x[0]}`;
  const link = x => `<a href="${hrefOf(ayP(M.n, x[0]) + '/' + wSlug(t.key))}">See its comment on ${rng(x)} →</a>`;
  if (cov) return `<div class="empty"><p>${navigator.onLine === false ? `You are offline, and ${esc(t.name)} on ${esc(sName(M.n))} isn’t saved on this device.` : `${esc(t.name)}’s comment on ${rng(cov)} could not be loaded.`}</p><p><button class="tool2" data-tafretry="${t.key}">Try again</button> ${offlineBtn()}</p></div>`;
  const near = ix.secs.filter(x => x[0] <= S.ayah).pop() || ix.secs[0];
  return `<div class="empty">This tafsir has no separate comment on ayah ${S.ayah} at the source.${near ? ` ${link(near)}` : ''}</div>`;
}
const offlineBtn = () => `<a class="tool2 q" href="${hrefOf('settings')}" data-offhint="1">Save surahs for offline</a>`;
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-tafretry]'); if (!b) return;
  e.stopImmediatePropagation(); const id = `${M.n}/${b.dataset.tafretry}`; delete TAF[id]; delete pending[id]; render();
}, true);
function coverNote(t, s) {
  if (s.ayat.length < 2 || s.notes || s.pending || S.ayah === s.ayat[0]) return '';
  const an = secAnchors(t.key, s), mine = an[S.ayah], others = s.ayat.filter(n => n !== S.ayah && an[n] != null);
  const jl = n => `<button class="lnk" data-jk="${an[n]}" data-ja="${n}">${n}</button>`;
  if (mine != null && (S.wsel || (PH() && ptab() === 'comm')) && !S.flash && !TOUR && ANCHOR_LAST !== `${M.n}:${S.ayah}:${t.key}` && Date.now() - SYREST > 3000) { ANCHOR_LAST = `${M.n}:${S.ayah}:${t.key}`; setTimeout(() => jumpSeg(t.key, mine, true), 120); }
  return `<p class="covnote">This comment covers ${range(s)}. ${mine != null ? `<button class="lnk" data-jk="${mine}" data-ja="${S.ayah}">Jump to ayah ${S.ayah} ↓</button>` : `It doesn't mark where ayah ${S.ayah} starts.`}${others.length ? ` <span class="covjl">Where it quotes ayah ${others.map(jl).join(' · ')}</span>` : ''}</p>`;
}
function jumpSeg(key, k, now) {   // scroll to the sentence (or paragraph) that holds segment k, and highlight it briefly
  const art = document.querySelector(`article[data-sec="${key}"]`); if (!art) return;
  const rows = [...art.querySelectorAll('.row[data-k]')], r = rows.filter(x => +x.dataset.k <= k).pop(); if (!r) return;
  r.classList.add('flash'); window.scrollTo({top: Math.max(0, r.getBoundingClientRect().top + scrollY - (PH() ? 130 : 110)), behavior: now || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); setTimeout(() => r.classList.remove('flash'), 2600);
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-jk]'); if (!b) return;
  e.preventDefault(); e.stopImmediatePropagation(); const art = b.closest('article[data-sec]'); if (art) jumpSeg(art.dataset.sec, +b.dataset.jk);
}, true);
/* F05: cap tall General remarks cells with Show more; say when the Compare table scrolls sideways */
new MutationObserver(() => {
  for (const c of document.querySelectorAll('#view .pcap:not([data-chk])')) { c.dataset.chk = '1'; if (c.scrollHeight > parseFloat(getComputedStyle(c).fontSize) * 16 * 1.25) { c.classList.add('capped'); c.insertAdjacentHTML('afterend', '<button class="lnk pcapb" aria-expanded="false">Show more</button>'); } }
  for (const w of document.querySelectorAll('#view .ptwrap:not([data-chk])')) { w.dataset.chk = '1'; if (w.scrollWidth > w.clientWidth + 4) { w.classList.add('ovf'); w.insertAdjacentHTML('beforebegin', '<p class="povf">Scroll the table sideways to see every tafsir →</p>'); } }
}).observe(document.getElementById('view'), {childList: true, subtree: true});
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('.pcapb'); if (!b) return; e.stopImmediatePropagation();
  const c = b.previousElementSibling, open = c.classList.toggle('open'); b.textContent = open ? 'Show less' : 'Show more'; b.setAttribute('aria-expanded', open);
}, true);
document.addEventListener('click', e => {   // F07: switching Read one / Compare / Topics / Words starts at the top of the reading area
  if (!(e.target.closest && e.target.closest('#mode [data-v]'))) return;
  setTimeout(() => { const m = $('main'); if (m && !PH()) window.scrollTo({top: Math.min(scrollY, Math.max(0, m.offsetTop - 20))}); }, 0);
});
function cmpView() {
  const list = here(); if (!list.length) return noTafsir();
  const pick = list.map(t => `<button data-c="${t.key}" aria-pressed="${S.cmp.includes(t.key)}">${esc(t.name)}</button>`).join('');
  const chosen = S.cmp.map(REG).filter(t => t && M.index[t.key]);
  if (PH()) return cmpPhone(list, chosen, pick);
  const pv = S.cmpView !== 'cols';
  const cols = pv ? '' : chosen.map(t => {
    const secs = taf(M.n, t.key), s = secFor(secs, S.ayah);
    return `<section class="col" data-sec="${t.key}"><h3>${esc(t.name)}</h3><div class="arname">${esc(t.ar)}</div>${about(t)}${secs ? meta(t, s) : ''}
      <div class="${showCls()}">${!secs ? loading(t.name) : s ? body(t, s, true) : '<div class="empty">No separate comment on this ayah at the source.</div>'}</div></section>`;
  }).join('');
  return strip() + `<div class="cmphead"><div class="opts">${opt('cmpView', 'phrase', 'Phrase by phrase', pv ? 'phrase' : 'cols')}${opt('cmpView', 'cols', 'Ayah by ayah', pv ? 'phrase' : 'cols')}</div>${pv && chosen.length > 1 ? `<label class="chk2"><input type="checkbox" id="phMerge"${S.phMerge !== false ? ' checked' : ''}> Join phrases only one tafsir comments on</label>` : ''}<span class="sub">${pv ? 'Rows follow the phrases of the ayah.' : 'Each tafsir’s whole comment on the ayah, in columns.'}</span>${hq('commentaries#compare', 'Compare')}</div><div class="cmp-pick">${pick}<span>Pick the tafsirs to compare.</span></div>
    <p class="cmpnote">Side by side for comparison only. These tafsirs differ in period, method, school and scholarly standing, and placing them together does not imply they carry equal authority. Open “About this tafsir” on each column for its background.</p>
    ${!chosen.length ? '<div class="empty">Pick at least one tafsir above.</div>' : pv ? phraseView(chosen) : `<div class="cols">${cols}</div>`}${extLinks(false)}`;
}
/* compare on a phone: one work at a time (chips or a swipe to switch), or the phrases of the ayah as an accordion */
function cmpPhone(list, chosen, pick) {
  const one = chosen.find(t => t.key === S.cmpOne) || chosen[0], ph = S.pcmp === 'phrase';
  const head = `<div class="pcmph"><div class="opts sm">${opt('pcmp', 'one', 'One at a time', ph ? 'phrase' : 'one')}${opt('pcmp', 'phrase', 'Phrase by phrase', ph ? 'phrase' : 'one')}</div>
    <details class="pcpick"><summary>Choose tafsirs <small>${chosen.length} of ${list.length}</small></summary><div class="cmp-pick">${pick}</div></details>${hq('commentaries#compare', 'Compare')}</div>`;
  if (!chosen.length) return head + '<div class="empty">Pick at least one tafsir in “Choose tafsirs”.</div>';
  if (ph) {
    const {ix, cols, rows} = phraseData(chosen), seg = (x, k) => `<div class="row" data-k="${k}">${x[1] ? `<p class="en">${enHTML(x[1])}</p>` : ''}${x[0] ? `<p class="ar">${arHTML(x[0])}</p>` : ''}</div>`;
    const lab = (r, i) => r === 'gen' ? 'General remarks' : ix.orig.slice(r, rows[i + 1] ?? ix.orig.length).join(' ');
    return head + `<div class="pacc ${showCls()}">${rows.map((r, i) => { const has = cols.filter(c => c.s && c.a.some(x => x[0] === r));
      return `<details class="pacd"${i === 0 ? ' open' : ''}><summary><span class="${r === 'gen' ? 'pg2' : 'pa2'}"${r === 'gen' ? '' : ' lang="ar" dir="rtl"'}>${esc(lab(r, i))}</span><small>${has.length} of ${cols.length}</small></summary>${has.map(c => `<div class="pacw" data-sec="${c.t.key}"><h4>${esc(c.t.name)}</h4>${c.a.filter(x => x[0] === r).map(x => seg(x[1], x[2])).join('')}</div>`).join('') || '<p class="sub">No tafsir comments on this phrase.</p>'}</details>`; }).join('')}</div>
      <p class="ptnote">Rows follow the words of the ayah each tafsir quotes, matched automatically, so a passage can land a row early or late.</p>`;
  }
  const secs = taf(M.n, one.key), s = secs && secFor(secs, S.ayah), i = chosen.indexOf(one);
  return head + `<div class="pcone" role="tablist" aria-label="Tafsirs being compared">${chosen.map(t => `<button role="tab" data-cone="${t.key}" aria-selected="${t === one}">${esc(t.name)}</button>`).join('')}</div>
    <article class="pcwork" data-sec="${one.key}" data-swipe="cmp"><div class="shead"><h2>${esc(one.name)}</h2><span class="arname">${esc(one.ar)}</span><small class="pcn">${i + 1} / ${chosen.length}</small></div>${about(one)}${secs ? meta(one, s) : ''}
    <div class="${showCls()}">${!secs ? loading(one.name) : s ? body(one, s) : '<div class="empty">No separate comment on this ayah at the source.</div>'}</div></article>
    <p class="cmpnote">Swipe sideways to move between the tafsirs. They differ in period, method and standing; placing them together does not make them equal.</p>`;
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
      const rows = byT[k].parts.flatMap(([sec, a, b]) => { const s = secs.find(x => x.ayat[0] === sec); return s ? s.paras.flatMap(pp => pp.segs).slice(a, b + 1).map((x, j) => [x, s, a + j]) : []; })
        .map(([x, s, kk]) => `<div class="row" data-gs="${k}@${s.ayat[0]}" data-k="${kk}">${x[1] ? `<p class="en">${enHTML(x[1])}</p>` : ''}${x[0] ? `<p class="ar">${arHTML(x[0], glossRe(s.gloss))}</p>` : ''}</div>`).join('');
      return `<div class="src"><h5>${esc(tf.name)} <em>${byT[k].role === 'h' ? 'holds this view' : 'reports it'}</em></h5><div class="${showCls()}">${rows}</div></div>`;
    }).join('');
    return `<details class="pos" style="--c:var(--${c});--cb:var(--${c}b)" ${pi === 0 ? 'open' : ''}><summary><h4>${esc(p.label)}</h4><span class="badge">${lab} · ${hc.length}/${counted.length}</span>${p.note ? `<span class="pn">${esc(p.note)}</span>` : ''}
      <span class="bar8">${counted.map(x => `<i class="${h.includes(x.key) ? 'on' : ''}" title="${esc(x.name)}"></i>`).join('')}</span>
      <span class="who">${h.map(k => `<span class="h">${esc(REG(k).name)}</span>`).join('')}${r.map(k => `<span class="r">${esc(REG(k).name)} (reports)</span>`).join('')}</span></summary><div class="body">${bodyHTML}</div></details>`;
  }).join('');
  return `<div class="tcq"><div class="topics"><nav class="tl" aria-label="Topics">${list}</nav><article><div class="shead"><h2>${esc(t.title)}</h2></div><p class="tq">${esc(t.q)}</p>
    <div class="legend"><span><i style="background:var(--g)"></i>Broad agreement (4+ hold it)</span><span><i style="background:var(--a)"></i>Shared by 2–3</span><span><i style="background:var(--r)"></i>Single voice</span><span><i style="background:var(--n)"></i>Only reported, nobody adopts it</span></div>
    ${pos}<p class="pend" style="background:var(--paper);color:var(--mute);font-weight:500">Counts are of the ${counted.length} Arabic tafsirs for this surah. "Holds" means the mufassir states or prefers the view; "reports" means he cites it from others without adopting it. The colours count voices, not correctness: a view held by many is not thereby proven, and a single voice is not thereby wrong. The tafsirs differ in method and authority; see each one's information panel.</p></article></div></div>`;
}
function homeView() {
  const av = CAT.surahs.filter(s => s.available && s.tafsirs.length);
  const cards = av.map(s => `<a class="card" href="${hrefOf(surP(s.n))}"><div class="h"><b>${s.n}. ${esc(s.name)}</b><span class="sar">${esc(s.ar)}</span></div>
    <p>${s.ayat} ayat · ${s.tafsirs.length} tafsir${s.tafsirs.length === 1 ? '' : 's'}${s.topics ? ` · ${s.topics} topics` : ''}</p><span class="done ${s.complete ? '' : 'part'}">${s.complete ? 'Complete' : 'In progress'}</span></a>`).join('');
  const I = CAT.site.intro || {};
  const intro = I.heading ? `<section class="intro"><h2>${esc(I.heading)}</h2>${(I.paragraphs || []).map(p => `<p>${esc(p)}</p>`).join('')}${I.closing ? `<p class="motto">${esc(I.closing)}</p>` : ''}
    ${(I.howTo || []).length ? `<h3>How to use it</h3><ol>${I.howTo.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}<p><button class="lnk" data-notice="1">Read the notes on scope and limitations</button></p></section>` : '';
  const works = CAT.tafsirs.filter(t => t.about).map(t => `<details class="about"><summary><b>${esc(t.name)}</b> <span class="arname">${esc(t.ar)}</span> <small>${esc(t.about.period)}</small>${t.about.caution ? ' <span class="cflag">Context note</span>' : ''}</summary><dl>
    <div><dt>Work</dt><dd>${esc(t.about.title)}</dd></div><div><dt>Author</dt><dd>${esc(t.about.author)}</dd></div><div><dt>School</dt><dd>${esc(t.about.affiliation)}</dd></div><div><dt>Method</dt><dd>${esc(t.about.method)}</dd></div></dl>
    ${t.about.caution ? `<p class="caution"><b>Context:</b> ${esc(t.about.caution)}</p>` : ''}<p class="srcnote"><b>Source:</b> ${esc(t.about.source)}</p><p class="srcnote">${trLabel(t)}</p></details>`).join('');
  const start = av.find(x => x.n === 18) || av[0];
  return `<div class="home">${homeGo(start)}<h3>With tafsirs</h3><p class="sub hlegend"><span class="done">Complete</span> every ayah has its tafsirs · <span class="done part">In progress</span> tafsirs are still being added</p><div class="cards">${cards || '<div class="empty">No surahs yet.</div>'}</div>
    <h3>All surahs</h3><p class="sub">Every surah has the Arabic, translations, word by word and the Study panel. Those marked <span class="tfmark" aria-hidden="true"></span> also have the tafsirs.</p><p><input class="search" id="sfind" type="search" placeholder="Find a surah by name or number" aria-label="Find a surah"></p>
    <div class="allgrid" id="allgrid">${allGrid('')}</div>
    ${intro ? `<h3 class="habout" id="about">About this project</h3>${intro}` : ''}
    ${works ? `<h3>The tafsirs</h3><p class="sub">The tafsirs below differ in period, method, school and scholarly standing. They are listed for comparison, not ranked or presented as equivalent.</p><div class="works">${works}</div>` : ''}</div>`;
}
function homeGo(start) {   // F26: a Go to… box at the top of the home page (a surah name, a number, or 18:10)
  return `<form class="hgo" id="homeGo" role="search"><label for="homeGoQ">Go to…</label><div class="hgorow"><input id="homeGoQ" type="search" autocomplete="off" placeholder="al-Kahf, 18 or 18:10" aria-label="Go to a surah or ayah: a name, a number, or surah:ayah such as 18:10" aria-describedby="homeGoMsg"><button class="tool2" type="submit">Go</button></div>
    <p class="sub" id="homeGoMsg">${start ? `New here? Start with <a href="${hrefOf(ayP(start.n, start.n === 18 ? 10 : 1))}">${esc(start.name)} ${start.n}:${start.n === 18 ? 10 : 1}</a>.` : ''}</p></form>`;
}
document.addEventListener('submit', e => {
  if (e.target.id !== 'homeGo') return; e.preventDefault();
  const q = $('#homeGoQ').value.trim(), m = q.match(/^(.+?)(?:[\s:.]+(\d{1,3}))?$/), n = m && surahN(m[1].trim().replace(/\s+/g, '-'));
  const info = n && surahInfo(n), msg = $('#homeGoMsg');
  if (!info || !info.available) { if (msg) msg.textContent = q ? `No surah found for “${q}”. Try a name like al-Kahf, a number like 18, or 18:10.` : 'Type a surah name or number, or 18:10.'; return; }
  const a = m[2] ? Math.min(Math.max(1, +m[2]), info.ayat) : null; if (m[2] && +m[2] > info.ayat) toast(`${sName(n)} has ${info.ayat} ayat, so this is ayah ${info.ayat}.`);
  nav(a ? ayP(n, a) : surP(n));
});
function allGrid(q) {
  const f = q.trim().toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  return CAT.surahs.filter(s => !f || String(s.n) === f || s.name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').includes(f) || s.ar.includes(q.trim()))
    .map(s => s.available ? `<a href="${hrefOf(surP(s.n))}" class="${s.tafsirs.length ? 'tf' : ''}"${s.tafsirs.length ? ` title="${s.tafsirs.length} tafsirs"` : ''}><i>${s.n}</i>${esc(s.name)}<em>${esc(s.ar)}</em>${s.tafsirs.length ? '<span class="tfmark" aria-label="has tafsirs"></span>' : ''}</a>` : `<span title="Not added yet"><i>${s.n}</i>${esc(s.name)}<em>${esc(s.ar)}</em></span>`).join('');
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
  if (S.layout !== 'folio' || S.margin === false || PH()) return '';
  const ks = [...new Set([...S.cmp, 'jalalayn', 'ibnkathir', 'tabari'])].filter(k => k !== cur.key && REG(k) && REG(k).kind !== 'notes' && hasSec(k, S.ayah)).slice(0, 3);
  if (!ks.length) return '';
  return `<aside class="margin" aria-label="In the margins"><button class="pcol pcol-r" data-o="margin" data-v="" title="Hide the margin" aria-label="Hide the margin">›</button>${ks.map(k => { const t = REG(k), secs = taf(M.n, k), s = secs && secFor(secs, S.ayah), g = s ? gist(s) : '';
    return `<div><h4>${esc(t.name)}</h4><p>${!secs ? 'Loading…' : g ? esc(g) : '<i>English for this passage is in progress.</i>'}</p><button class="lnk" data-t="${k}">Read in full</button></div>`; }).join('')}<p class="sub">Opening lines from other tafsirs. The list follows your Compare picks.</p></aside>`;
}
function dock() {
  const d = $('#dock'), on = !PH() && S.layout === 'focus' && S.surah != null && M && M.n === S.surah;
  d.hidden = !on; document.body.classList.toggle('fa', on && S.fview === 'ayah'); if (!on) return;
  const fv = S.fview === 'ayah', b = (attr, v, label, pressed) => `<button data-${attr}="${v}" aria-pressed="${pressed}">${label}</button>`;
  const ic = (v, label, svg, cls = '') => `<button class="ic ${cls}" data-dk="${v}" aria-label="${label}" title="${label}">${svg}</button>`;
  d.innerHTML = b('fv', 'ayah', 'Ayah', fv) + b('fm', 'read', 'Tafsir', !fv && S.mode === 'read') + b('fm', 'compare', 'Compare', !fv && S.mode === 'compare') + b('fm', 'topics', 'Topics', !fv && S.mode === 'topics') + b('fm', 'words', 'Words', !fv && S.mode === 'words') +
    `<button data-dk="study" aria-pressed="${!!S.studyOpen}">Study</button><span class="sep"></span>` +
    ic('next', 'Next ayah (← key)', '‹') + ic('prev', 'Previous ayah (→ key)', '›') +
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
function phraseData(list) {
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
  return {ix, cols, rows};
}
function phraseView(list) {
  const {ix, cols, rows} = phraseData(list);
  const segHTML = (key, x, k) => `<div class="row" data-k="${k}">${x[1] ? `<p class="en">${enHTML(x[1])}</p>` : ''}${x[0] ? `<p class="ar">${arHTML(x[0])}</p>` : ''}</div>`;
  const cell = (c, r) => {
    if (!c.secs) return `<td><span class="none">Loading…</span></td>`;
    if (!c.s) return `<td>${r === 'gen' ? '<span class="none">No separate comment on this ayah.</span>' : ''}</td>`;
    const xs = c.a.filter(x => x[0] === r); if (!xs.length) return `<td><span class="none" aria-label="Nothing on this phrase">—</span></td>`;
    const vis = xs.slice(0, 4).map(x => segHTML(c.t.key, x[1], x[2])).join(''), more = xs.slice(4);
    const inner = `${vis}${more.length ? `<details><summary>${more.length} more</summary>${more.map(x => segHTML(c.t.key, x[1], x[2])).join('')}</details>` : ''}`;
    return `<td data-sec="${c.t.key}">${r === 'gen' ? `<div class="pcap">${inner}</div>` : inner}</td>`;   // F05: a long General remarks cell is capped
  };
  const label = (r, i) => r === 'gen' ? `<span class="pg2">General remarks</span>` : `<span class="pa2">${esc(ix.orig.slice(r, rows[i + 1] ?? ix.orig.length).join(' '))}</span>`;
  const silent = cols.filter(c => c.s && c.a.length && c.a.every(x => x[0] === 'gen')).map(c => c.t.name);
  return `<div class="ptwrap ${showCls()}"><table class="ptab" style="--nc:${cols.length}"><colgroup><col class="ph">${cols.map(() => '<col>').join('')}</colgroup>
    <thead><tr><th scope="col">Phrase</th>${cols.map(c => `<th scope="col">${esc(c.t.name)}<small>${esc(c.t.author)} · d. ${esc(c.t.died)}</small></th>`).join('')}</tr></thead>
    <tbody>${rows.map((r, i) => `<tr><th scope="row">${label(r, i)}</th>${cols.map(c => cell(c, r)).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="ptnote">Rows follow the words of the ayah that each tafsir quotes, matched automatically, so a passage can land a row early or late.${S.phMerge !== false && cols.length > 1 ? ' A phrase only one tafsir comments on is joined to the phrase before it.' : ''} “General remarks” holds what comes before a tafsir's first quotation.${silent.length ? ` ${esc(silent.join(' and '))} ${silent.length > 1 ? "don't" : "doesn't"} quote the ayah word by word, so ${silent.length > 1 ? 'they sit' : 'it sits'} there whole.` : ''} Comment on neighbouring ayat in the same passage is left out.</p>`;
}
/* F21, F05: Desk defaults (ayah list from 1366 px, lecture panel once the lecture has an item); Compare gets the whole width */
const cmpWide = () => S.layout === 'desk' && !PAGE && S.mode === 'compare' && S.surah != null && !PH();
const railWant = () => cmpWide() ? !!S.cmpRail : (S.rail ?? innerWidth >= 1366);
const dockWant = () => cmpWide() ? !!S.cmpDock : (S.lecDock ?? nItems(lec()) > 0);
const railOn = () => S.layout === 'desk' && railWant() && S.surah != null && innerWidth >= 1024;
const dockOn = () => S.layout === 'desk' && dockWant() && S.surah != null && innerWidth >= 1280;
const lecMarked = (n, a) => !!(NOTES[`${n}:${a}`] || '').trim() || phNotes(n, a).length > 0 || lec().clips.some(c => c.s === n && c.a === a);
function edgeTabs() {
  const wide = S.surah != null && M && M.n === S.surah;
  const mk = (id, o, side, label, show) => { let t = document.getElementById(id); if (!t) { t = document.createElement('button'); t.id = id; t.className = 'etab etab-' + side; t.dataset.o = o; t.dataset.v = '1'; t.title = t.ariaLabel = label; t.innerHTML = side === 'l' ? '›' : '‹'; document.body.appendChild(t); } t.hidden = !show; };
  mk('railTab', 'rail', 'l', 'Show the ayah list', wide && S.layout === 'desk' && !railWant() && innerWidth >= 1024);
  mk('dockTab', 'lecDock', 'r', 'Show the lecture panel', wide && S.layout === 'desk' && !dockWant() && !S.lecOpen && !S.studyOpen && innerWidth >= 1280);
  $('#railTab').dataset.o = cmpWide() ? 'cmpRail' : 'rail'; $('#dockTab').dataset.o = cmpWide() ? 'cmpDock' : 'lecDock';
  mk('margTab', 'margin', 'r', 'Show the margin notes', wide && S.layout === 'folio' && S.margin === false && S.mode === 'read' && innerWidth > 1100);
}
function rail() {
  edgeTabs();
  const r = $('#rail'), on = railOn() && M && M.n === S.surah;
  r.hidden = !on; document.body.classList.toggle('has-rail', on); if (!on) return;
  if (r.dataset.s !== String(M.n)) {
    const info = surahInfo(M.n);
    r.innerHTML = `<button class="pcol pcol-l" data-o="rail" data-v="" title="Hide the ayah list" aria-label="Hide the ayah list">‹</button><div class="rhead"><b>${esc(info.name)}</b><span class="sar">${esc(info.ar)}</span><small>${M.ayat.length} ayat</small></div><input class="rfind" id="rfind" type="search" placeholder="Filter by number or words" aria-label="Filter ayat"><ol class="alist">${M.ayat.map(a => `<li><a href="${hrefOf(ayP(M.n, a.n))}" data-ra="${a.n}"><span class="rn">${a.n}</span><span class="rt">${esc(aEn(a))}</span><i aria-hidden="true"></i></a></li>`).join('')}</ol>`;
    r.dataset.s = M.n;
  }
  const pc = r.querySelector('.pcol'); if (pc) pc.dataset.o = cmpWide() ? 'cmpRail' : 'rail';
  r.querySelectorAll('a[data-ra]').forEach(x => { const n = +x.dataset.ra; x.tabIndex = n === S.ayah ? 0 : -1; if (n === S.ayah) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); x.classList.toggle('mk', lecMarked(M.n, n)); x.title = lecMarked(M.n, n) ? 'You have notes or clips here' : ''; });
  const cur = r.querySelector('[aria-current=page]'), box = r.querySelector('.alist');
  if (cur && box) { const a = cur.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.top < b.top || a.bottom > b.bottom) box.scrollTop += a.top - b.top - b.height / 2 + a.height / 2; }
}

/* ---------- provenance and translation status ---------- */
const STORD = ['ai', 'checked', 'sampled', 'reviewed', 'revised'];
const STLAB = {ai: 'AI translation · not yet reviewed', checked: 'AI translation · structurally checked', sampled: 'AI translation · spot-checked by a person', reviewed: 'Reviewed by a person', revised: 'Revised after review'};
const STSHORT = {ai: 'not yet reviewed', checked: 'checked', sampled: 'spot-checked', reviewed: 'reviewed', revised: 'revised'};
const TAFRV = {};
const segStatus = (n, key, sec, k) => ((TAFRV[`${n}/${key}`] || {})[`${sec}:${k}`] || {}).status || 'checked';
function secStatus(n, key, s) { const rv = TAFRV[`${n}/${key}`]; if (!rv) return 'checked'; let lo = 4, k = 0; for (const p of s.paras) for (const x of p.segs) { lo = Math.min(lo, STORD.indexOf(segStatus(n, key, s.ayat[0], k++))); } return STORD[lo]; }
const stLabel = (t, s) => t.kind === 'notes' ? `<span class="trl">${esc((CAT.site.translationLabels || {}).notes || 'English study notes')}</span>` : `<span class="trl st-${secStatus(M.n, t.key, s)}" title="How far this English has been checked. See Sources for what each level means.">${esc(STLAB[secStatus(M.n, t.key, s)])}</span> <a class="lnk sml" href="${hrefOf('sources')}">what this means</a>`;
const rowTag = (key, s, k, lo) => { const st = segStatus(M.n, key, s.ayat[0], k); return st !== lo ? `<span class="rtag st-${st}">${esc(STSHORT[st])}</span>` : ''; };
let SRC = null, srcP = null;
function sources2() { if (SRC) return SRC; srcP ||= getJSON('data/sources.json').then(d => { SRC = d; render(); }).catch(() => { SRC = {works: {}}; render(); }); return null; }
const unk = v => v == null || v === '' ? '<span class="unk">unknown</span>' : esc(v);
function workRecord(k, full) {
  const t = REG(k), w = ((SRC || {}).works || {})[k]; if (!t) return '';
  if (!w) return `<p>${esc(t.name)}</p>`;
  const pr = w.print || {}, row = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`, tot = Object.values(w.status || {}).reduce((a, b) => a + b, 0);
  return `<dl class="srec">${row('Title', `<span lang="ar" dir="rtl">${esc(w.title_ar)}</span> · <i>${esc(w.title_tr)}</i>`)}${row('Author', `${esc(w.author)} (d. ${unk(w.died_ah)} AH / ${unk(w.died_ce)} CE)`)}
    ${row('Print edition', [pr.edition, pr.editor && 'ed. ' + pr.editor, pr.publisher, pr.year, pr.volumes && pr.volumes + ' vols.'].filter(Boolean).map(esc).join(', ') || '<span class="unk">unknown</span>')}
    ${row('Digital text used', `${esc(w.digital.name || '')}${w.digital.url ? ` · <a href="${esc(w.digital.url)}" target="_blank" rel="noopener">${esc(w.digital.url.replace(/^https?:\/\//, ''))} ↗</a>` : ''}${full && w.digital.note ? `<br><small>${esc(w.digital.note)}</small>` : ''}`)}
    ${row('Volume and page numbers', w.pageNumbers ? 'Yes' : 'No. ' + esc(w.pageNote || ''))}${row('Permission', esc(w.permission || 'unknown'))}${row('English', esc(w.translation || ''))}
    ${tot ? row('Review status', STORD.filter(s => (w.status || {})[s]).map(s => `${esc(STLAB[s])}: ${(w.status[s]).toLocaleString()} sentence${w.status[s] === 1 ? '' : 's'}`).join('<br>')) : ''}</dl>`;
}
function sourcesPage() {
  if (!sources2()) return loading('the sources');
  const legend = `<section class="slegend"><h3>What the labels on the English mean</h3><dl>${STORD.map(s => `<div><dt><span class="trl st-${s}">${esc(STLAB[s])}</span></dt><dd>${esc({ai: 'Machine translation that has not been checked at all.', checked: 'Machine translation that passed automatic structural checks: every Arabic sentence has an English line, numbers, names and quoted ayat line up. Its meaning has not been checked by a person.', sampled: 'A person has checked a sample of passages from this tafsir against the Arabic.', reviewed: 'A qualified person has checked this passage against the Arabic.', revised: 'A person has checked this passage and corrected the English.'}[s])}</dd></div>`).join('')}</dl><p class="sub">All current English is at “structurally checked” unless a passage says otherwise. A reviewer's record (content/surahs/NNN/review.json) raises the level passage by passage.</p></section>`;
  if (SRCW && LEXSRC.includes(SRCW)) return lexSourcePage(SRCW);
  if (SRCW) {
    const t = REG(SRCW); if (!t) return `<div class="xpage"><p><a href="${hrefOf('sources')}">← All sources</a></p><div class="empty">No tafsir by that name. </div></div>`;
    const w = (SRC.works || {})[t.key] || {}, cov = (w.coverage || []).map(n => `<a href="${hrefOf(surP(n) + '/1/' + wSlug(t.key))}">${n}. ${esc(sName(n))}</a>`).join('');
    return `<div class="xpage"><p><a href="${hrefOf('sources')}">← All sources</a></p><h1>${esc(t.name)} <span class="arname">${esc(t.ar)}</span></h1>${workRecord(t.key, true)}${about(t, true)}
      <h3>Coverage</h3><p class="sub">${(w.coverage || []).length} surah${(w.coverage || []).length === 1 ? '' : 's'} on this site.</p><div class="covg">${cov}</div>${legend}</div>`;
  }
  return `<div class="xpage"><h1>Sources</h1><p class="sub">Where each text comes from, what edition it follows when that is known, and how far its English has been checked. Unknown fields are marked “unknown” rather than guessed.</p>
    <div class="slist">${CAT.tafsirs.map(t => `<section class="scard"><h2><a href="${hrefOf('sources/' + wSlug(t.key))}">${esc(t.name)}</a> <span class="arname">${esc(t.ar)}</span></h2>${workRecord(t.key)}</section>`).join('')}</div>${legend}
    ${lexSourcesList()}
    <p><button class="lnk" id="srcBtn">Licences of the other data (translations, word by word, morphology)</button></p></div>`;
}
/* the classical lexicons on the Sources page */
function lexRecord(key, full) {
  const m = lexM(key), I = LX.idx || {}, o = I.openiti || {}, row = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`, n = key === 'lane' ? 0 : m.n;
  return `<dl class="srec">${row('Title', `<span lang="ar" dir="rtl">${esc(m.title_ar)}</span> · <i>${esc(m.title_tr)}</i> (${esc(m.title_en)})`)}${row('Author', `${esc(m.author)} (${esc(m.died)})`)}
    ${row('Best for', esc((m.tags || []).join(' · ')))}${row('Print edition', esc(m.edition || ''))}
    ${row('Digital text used', key === 'lane' ? `${esc(m.digital || '')} · <a href="${esc(m.digital_url || '')}" target="_blank" rel="noopener">${esc((m.digital_url || '').replace(/^https?:\/\//, ''))} ↗</a>` : `OpenITI (KITAB project)${m.source ? ` · <a href="${esc(m.source)}" target="_blank" rel="noopener">the file used ↗</a>` : ''}`)}
    ${row('Licence', key === 'lane' ? esc(m.licence || '') : `<a href="${esc(o.licence_url || '')}" target="_blank" rel="noopener">${esc(o.licence || '')}</a>: attribution, no commercial use, share-alike`)}
    ${row('Volume and page numbers', key === 'lane' ? 'Page numbers only; the part number is not in the digital text.' : 'Yes, from the page markers of the digital text, for every entry.')}
    ${n ? row('Coverage', `${n.toLocaleString()} of the Qurʾan’s roots have an entry (Quranic roots only are included)`) : ''}
    ${row('English', key === 'lane' ? 'Written in English' : (I.en || {})[key] ? `${(I.en[key] || []).length} root${(I.en[key] || []).length === 1 ? '' : 's'} so far (AI translation, labelled on each entry)` : 'Not yet: the Arabic is shown with a note')}</dl>`;
}
function lexSourcesList() {
  if (!lexIdx()) return '';
  return `<h2 class="lxsrch">Classical lexicons <small>on root pages</small></h2><p class="sub">${esc((LX.idx.openiti || {}).note || '')} Translations of these texts on this site are shared under the same licence, CC BY-NC-SA 4.0.</p>
    <div class="slist">${LEXSRC.map(k => `<section class="scard"><h2><a href="${hrefOf('sources/' + k)}">${esc(lexM(k).title_tr)}</a> <span class="arname">${esc(lexM(k).title_ar)}</span></h2><p class="lxtip">${esc(lexM(k).tip)}</p>${lexRecord(k)}</section>`).join('')}</div>`;
}
function lexSourcePage(key) {
  if (!lexIdx()) return loading('the sources');
  const m = lexM(key), o = LX.idx.openiti || {};
  return `<div class="xpage"><p><a href="${hrefOf('sources')}">← All sources</a></p><h1>${esc(m.title_tr)} <span class="arname">${esc(m.title_ar)}</span></h1>
    <p class="lxtags">${(m.tags || []).map((t, i) => `<span class="lxtag${i === 0 ? ' t0' : ''}">${esc(t)}</span>`).join('')}</p>
    ${(m.about || []).map(p => `<p class="lxabout">${esc(p)}</p>`).join('')}${lexRecord(key, true)}
    ${key === 'lane' ? '' : `<h3>How to cite</h3><p class="sub">Each entry gives its volume and page in the printed edition named above, for example:</p><p class="lcite">${esc((m.citation || '').replace('{vol}', '1').replace('{pages}', 'p. 100'))}</p>
    <h3>Licence</h3><p>${esc(o.note || '')} Cite the OpenITI release (${esc(o.cite || '')}) as well as the printed edition. Translations of these texts on this site are shared under the same licence, <a href="${esc(o.licence_url || '')}" target="_blank" rel="noopener">${esc(o.licence || '')}</a>.</p>`}
    <h3>Where it helps</h3><p>${esc(m.tip)} <a href="${hrefOf('help/roots-and-lexicon')}">Choosing a lexicon</a></p></div>`;
}
/* ---------- other pages: topics index, word study, passages, not found ---------- */
function topicsPage() {
  const av = CAT.surahs.filter(s => s.available && s.topics);
  return `<div class="xpage"><h1>Topics</h1><p class="sub">Questions on which the commentators take positions, mapped ayah by ayah. Open a surah to see its topics.</p>
    ${av.map(s => { const m = META[s.n]; return `<details class="tpd" data-tps="${s.n}"${m ? ' open' : ''}><summary><b>${s.n}. ${esc(s.name)}</b> <small>${s.topics} topic${s.topics === 1 ? '' : 's'}</small></summary>${m ? `<ul>${m.topics.map((t, i) => `<li><a href="${hrefOf(ayP(s.n, t.ayat[0]) + '/topics')}" data-topicgo="${i}">${esc(t.title)}</a> <small>ayat ${t.ayat[0]}${t.ayat.length > 1 ? '–' + t.ayat[t.ayat.length - 1] : ''}</small></li>`).join('')}</ul>` : '<p class="loading">Loading…</p>'}</details>`; }).join('') || '<div class="empty">No topics have been mapped yet.</div>'}</div>`;
}
function wordsView() {
  const A = M.ayat[S.ayah - 1]; if (!A.w) return '<div class="empty">Word-by-word data isn’t available for this ayah.</div>';
  return `<div class="words"><table class="wtab"><thead><tr><th>#</th><th>Word</th><th>Meaning</th><th>Lemma</th><th>Root</th><th>Grammar</th></tr></thead><tbody>${A.w.map((x, i) => `<tr><td>${i + 1}</td><td><span class="wa" lang="ar" dir="rtl">${esc(x[0])}</span><small>${esc(x[1])}</small></td><td>${wMeaning(x)}</td><td lang="ar" dir="rtl">${esc(x[4] || '')}</td><td>${x[5] ? `<a href="${hrefOf('root/' + encodeURIComponent(x[5]))}" lang="ar" dir="rtl">${esc([...x[5]].join(' '))}</a>` : ''}</td><td class="wg">${esc(x[7] || '')}</td></tr>`).join('')}</tbody></table>
    <p class="srcnote">Meanings: word-by-word glosses (see Sources and licences). Lemmas and roots: Quranic Arabic Corpus / QUL. Tap a root for every place it occurs and what the classical lexicons say.</p></div>`;
}
function rangeBox() {
  if (!S.range || !M) return ''; const [a, b] = S.range;
  return `<section class="rangebox"><h3>${esc(sName(M.n))} ${M.n}:${a}–${b}</h3><ol>${M.ayat.slice(a - 1, b).map(A => `<li${A.n === S.ayah ? ' class="on"' : ''}><button class="rgo" data-rgo="${A.n}"><span class="rar" lang="ar" dir="rtl">${esc(A.ar)} ﴿${A.n.toLocaleString('ar-EG')}﴾</span><span class="ren">${esc(ayahTrText(A))}</span></button></li>`).join('')}</ol><p class="sub">The tafsir below is on ayah ${S.ayah}. Tap an ayah in the passage to read its tafsir.</p></section>`;
}
function pageView() {
  if (PAGE === 'collections') return collectionsPage();
  if (PAGE === 'sources') return sourcesPage();
  if (PAGE === 'topics') return topicsPage();
  if (PAGE === 'root') return rootPage();
  if (PAGE === 'shared') return sharedPage();
  if (PAGE === 'help') return helpPage();
  return `<div class="xpage"><h1>Page not found</h1><p>Nothing on this site matches <code>/${esc(LASTP || '')}</code>.</p><p>Addresses look like <code>/al-kahf/10</code>, <code>/al-kahf/10-16</code>, <code>/al-kahf/10/ibn-kathir</code>, <code>/al-kahf/10/compare</code> or <code>/root/k-h-f</code>.</p><p><a href="${hrefOf('')}">All surahs</a> · <a href="${hrefOf('sources')}">Sources</a></p></div>`;
}

/* ---------- report a problem with a passage ----------
   Each report carries the passage reference and a hash of its text as it is now, so a reviewer can find it later.
   With accounts (Vercel + Supabase) it goes to the reports table; everywhere a copy stays in this browser. */
let REPORTS = store('ct-reports') || [];
const RKINDS = [['meaning', 'Wrong meaning'], ['missing', 'Missing part'], ['unclear', 'Unclear'], ['typo', 'Typo'], ['other', 'Other']];
function reportForm(c) {
  const s = srcOf(c) || c.snapshot || {}, t = REG(c.t);
  REPDRAFT = {c, s};
  let d = $('#repDlg'); if (!d) { d = document.createElement('dialog'); d.id = 'repDlg'; d.className = 'setdlg repdlg'; d.setAttribute('aria-label', 'Report a problem'); document.body.appendChild(d); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  d.innerHTML = `<div class="sethead"><h2>Report a problem</h2><form method="dialog"><button class="sx" aria-label="Close">✕</button></form></div><form class="aform repf" id="repForm"><p class="sub">${esc(t ? t.name : '')} · ${esc(sName(c.s))} ${c.s}:${c.a}</p>
    <blockquote class="repq">${s.ar ? `<p lang="ar" dir="rtl">${esc(s.ar.slice(0, 300))}</p>` : ''}${s.en ? `<p>${esc(s.en.slice(0, 400))}</p>` : ''}</blockquote>
    <fieldset class="repk"><legend>What is wrong?</legend>${RKINDS.map(([v, l], i) => `<label><input type="radio" name="rk" value="${v}"${i ? '' : ' checked'}> ${l}</label>`).join('')}</fieldset>
    <label>Note (optional)<textarea id="repNote" rows="3" maxlength="2000" placeholder="What should it say? A page reference helps."></textarea></label>
    <div class="lacts"><button class="tool2" type="submit">${SYNC.sb ? 'Send report' : 'Save report'}</button></div><p class="srcnote">${SYNC.sb ? 'Sent to the site’s review list. A copy stays in this browser (Settings › My reports).' : 'Kept in this browser (Settings › My reports). You can then email it or copy the details.'}</p></form>`;
  if (!d.open) d.showModal();
}
let REPDRAFT = null;
const repText = r => [`Problem report (${(RKINDS.find(k => k[0] === r.kind) || [, r.kind])[1]})`, `Tafsir: ${(REG(r.tafsir) || {}).name || r.tafsir}`, `Passage: ${sName(r.surah)} ${r.surah}:${r.ayah}, section ${r.seg}`, `Link: ${r.url}`, `Text hash: ${r.hash}`, r.en ? `English: ${r.en}` : '', r.ar ? `Arabic: ${r.ar}` : '', r.note ? `\nNote: ${r.note}` : ''].filter(Boolean).join('\n');
async function sendReport(kind, note) {
  const {c, s} = REPDRAFT, r = {id: newId(), ts: Date.now(), tafsir: c.t, surah: c.s, ayah: c.a, seg: c.ref && c.ref.sec != null ? `${c.ref.sec}:${c.ref.seg}` : '', kind, note: note.slice(0, 2000), hash: tHash(s), url: absURL(clipPath(c)), en: (s.en || '').slice(0, 600), ar: (s.ar || '').slice(0, 600), sent: false};
  if (SYNC.sb) { try { const {error} = await SYNC.sb.rpc('report_problem', {p_tafsir: r.tafsir, p_surah: r.surah, p_ayah: r.ayah, p_seg: r.seg, p_kind: r.kind, p_note: r.note, p_hash: r.hash}); r.sent = !error; if (error) r.err = error.message; } catch (e) { r.err = 'offline'; } }
  REPORTS.unshift(r); store('ct-reports', REPORTS);
  const em = CAT.site.reportEmail, d = $('#repDlg');
  d.innerHTML = `<div class="sethead"><h2>${r.sent ? 'Thank you' : 'Report saved'}</h2><form method="dialog"><button class="sx" aria-label="Close">✕</button></form></div><section class="abody">
    <p>${r.sent ? 'Your report has been sent to the review list.' : SYNC.sb ? 'It could not be sent just now (' + esc(r.err || 'error') + '), so it is kept in this browser.' : 'It is kept in this browser.'}</p>
    <div class="lacts">${!r.sent && em ? `<a class="tool2" href="mailto:${esc(em)}?subject=${encodeURIComponent('Comparative Tafseer: problem report ' + r.surah + ':' + r.ayah)}&body=${encodeURIComponent(repText(r))}">Send by email</a>` : ''}<button class="tool2 q" data-repcopy="${r.id}">Copy details</button></div></section>`;
}
function myReports() {
  if (!REPORTS.length) return '<p class="sub">No reports yet. Use <b>Report a problem</b> on any tafsir sentence.</p>';
  return `<ul class="myrep">${REPORTS.slice(0, 30).map(r => `<li><a href="${esc(r.url)}">${esc((REG(r.tafsir) || {}).name || r.tafsir)} · ${r.surah}:${r.ayah}</a> <small>${esc((RKINDS.find(k => k[0] === r.kind) || [, r.kind])[1])} · ${new Date(r.ts).toLocaleDateString()}${r.sent ? ' · sent' : ''}</small></li>`).join('')}</ul><div class="lacts"><button class="tool2 q" id="repExp">Export reports</button><button class="tool2 q" id="repClr">Clear the list</button></div>`;
}
document.addEventListener('submit', e => { if (e.target.id !== 'repForm') return; e.preventDefault(); const k = (e.target.querySelector('input[name=rk]:checked') || {}).value || 'other'; sendReport(k, $('#repNote').value.trim()); });
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.repcopy) { const r = REPORTS.find(x => x.id === b.dataset.repcopy); if (r) copyText(repText(r)).then(ok => toast(ok ? 'Details copied' : 'Copy failed')); }
  if (b.id === 'repExp') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(REPORTS, null, 1)], {type: 'application/json'})); a.download = 'comparative-tafseer-reports.json'; document.body.appendChild(a); a.click(); a.remove(); }
  if (b.id === 'repClr' && confirm('Clear your list of reports? Reports already sent stay with the site.')) { REPORTS = []; store('ct-reports', REPORTS); render(); }
});

/* ---------- citations ---------- */
const CSTY = [['plain', 'Plain'], ['chicago', 'Chicago'], ['apa', 'APA'], ['mla', 'MLA'], ['bibtex', 'BibTeX']];
function citeOf(c, sty, date = new Date()) {
  const t = REG(c.t); if (!t) return clipText(c);
  sources2(); const w = ((SRC || {}).works || {})[t.key] || {}, pr = w.print || {}, url = absURL(clipPath(c));
  const au = w.author || t.author, ti = w.title_tr || (t.about || {}).title || t.name, d = w.died_ah ? `d. ${w.died_ah} AH${w.died_ce ? '/' + w.died_ce + ' CE' : ''}` : '';
  const ed = [pr.editor && `ed. ${pr.editor}`, pr.edition, pr.publisher, pr.year].filter(Boolean).join(', ');
  const loc = `Q. ${c.s}:${c.a}`, pg = w.pageNumbers ? '' : 'page not available in digital text';
  const dig = (w.digital || {}).name || t.source || '', acc = date.toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'}), accUS = date.toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric'});
  const eng = t.kind === 'notes' ? 'English study notes, Comparative Tafseer' : 'English: Comparative Tafseer (AI-assisted translation)', site = CAT.site.title;
  if (sty === 'chicago') return `${au}${d ? ` (${d})` : ''}. ${ti}${ed ? ', ' + ed : ''}, on ${loc}${pg ? ' (' + pg + ')' : ''}. Arabic text: ${dig}. ${eng}. ${url} (accessed ${accUS}).`;
  if (sty === 'apa') return `${au}. (n.d.). ${ti} [${loc}${pg ? '; ' + pg : ''}]${ed ? ' (' + ed + ')' : ''}. ${eng}. ${site}. Retrieved ${accUS}, from ${url}`;
  if (sty === 'mla') return `${au}. ${ti}${ed ? ', ' + ed : ''}, commentary on ${loc}${pg ? ', ' + pg : ''}. ${site}, ${url}. Accessed ${acc}.`;
  if (sty === 'bibtex') { const key = (t.key + c.s + '_' + c.a).replace(/\W/g, ''); return `@misc{${key},\n  author = {${au}},\n  title = {${ti}, on ${loc}},\n  note = {${[ed, 'Arabic text: ' + dig, eng, pg].filter(Boolean).join('. ')}},\n  howpublished = {\\url{${url}}},\n  urldate = {${date.toISOString().slice(0, 10)}}\n}`; }
  return citeLine(c) + (pg ? ` (${pg})` : '') + '\n' + url;
}
function citeMenu(c, rect) {
  const p = $('#pop'); CITEC = c; p.classList.remove('wpop');
  p.innerHTML = `<div class="secm"><b>Copy citation</b>${CSTY.map(([k, l]) => `<button data-cstyle="${k}">${l}</button>`).join('')}</div>`; p.hidden = false;
  p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, rect.left)) + 'px'; p.style.top = Math.min(innerHeight - p.offsetHeight - 8, rect.bottom + 6) + 'px';
}
let CITEC = null;
function bibliography(sty) {
  const L = lec(), seen = new Map();
  for (const c of L.clips) if (c.t && REG(c.t) && (!c.kind || c.kind === 'tafsir')) { if (!seen.has(c.t)) seen.set(c.t, []); seen.get(c.t).push(`${c.s}:${c.a}`); }
  return [...seen].map(([k, refs]) => { const x = citeOf({t: k, s: +refs[0].split(':')[0], a: +refs[0].split(':')[1]}, sty); return refs.length > 1 ? x + (sty === 'bibtex' ? '' : `\n  Passages used: ${[...new Set(refs)].join(', ')}`) : x; }).join('\n\n');
}
async function bibDialog() {
  if (!sources2()) await srcP.catch(() => {}); let d = $('#bibDlg'); if (!d) { d = document.createElement('dialog'); d.id = 'bibDlg'; d.className = 'setdlg'; d.setAttribute('aria-label', 'Bibliography'); document.body.appendChild(d); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  const sty = S.bibSty || 'chicago', txt = bibliography(sty);
  d.innerHTML = `<div class="sethead"><h2>Bibliography</h2><form method="dialog"><button class="sx" aria-label="Close">✕</button></form></div><section class="abody"><div class="opts sm">${CSTY.map(([k, l]) => `<button data-bibsty="${k}" aria-pressed="${k === sty}">${l}</button>`).join('')}</div>
    ${txt ? `<pre class="bib">${esc(txt)}</pre><div class="lacts"><button class="tool2" id="bibCopy">Copy</button></div>` : '<p class="sub">This lecture doesn’t quote any tafsir yet.</p>'}<p class="srcnote">Every tafsir quoted in “${esc(lec().title)}”. Volume and page are given only where the digital text has them.</p></section>`;
  if (!d.open) d.showModal();
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cstyle && CITEC) { const c = CITEC, st = b.dataset.cstyle; $('#pop').hidden = true; (sources2() ? Promise.resolve() : srcP).then(() => copyText(citeOf(c, st))).then(ok => toast(ok ? 'Citation copied' : 'Copy failed')); }
  if (b.id === 'lecBib') bibDialog();
  if (b.dataset.bibsty) { S.bibSty = b.dataset.bibsty; bibDialog(); }
  if (b.id === 'bibCopy') copyText(bibliography(S.bibSty || 'chicago')).then(ok => toast(ok ? 'Bibliography copied' : 'Copy failed'));
});


/* drag on the planner page: from Collected into the lecture, or to reorder */
let DRAG = null;
document.addEventListener('dragstart', e => { const el = e.target.closest && e.target.closest('[data-drag]'); if (!el || e.target.closest('textarea,input,select')) return; const [w, i] = el.dataset.drag.split(':'); DRAG = {w, i: +i}; el.classList.add('dragging'); try { e.dataTransfer.setData('text/plain', el.dataset.drag); e.dataTransfer.effectAllowed = 'move'; } catch (x) {} });
document.addEventListener('dragend', () => { DRAG = null; document.querySelectorAll('.dragging,.dropb,.dropa,.dropz').forEach(x => x.classList.remove('dragging', 'dropb', 'dropa', 'dropz')); });
const dropAt = e => { const z = e.target.closest && e.target.closest('.lpmain [data-drop]'); if (!z) return null; const li = e.target.closest('.lpmain .clips > .clip'); if (!li) return {z, at: lec().clips.length}; const r = li.getBoundingClientRect(), i = [...li.parentNode.children].indexOf(li); return {z, li, at: e.clientY > r.top + r.height / 2 ? i + 1 : i, after: e.clientY > r.top + r.height / 2}; };
document.addEventListener('dragover', e => { if (!DRAG) return; const d = dropAt(e); if (!d) return; e.preventDefault(); document.querySelectorAll('.dropb,.dropa,.dropz').forEach(x => x.classList.remove('dropb', 'dropa', 'dropz')); if (d.li) d.li.classList.add(d.after ? 'dropa' : 'dropb'); else d.z.classList.add('dropz'); });
document.addEventListener('drop', e => { if (!DRAG) return; const d = dropAt(e); if (!d) return; e.preventDefault(); const L = lec(), w = DRAG; DRAG = null;
  if (w.w === 'in') moveClip(sideCol(), w.i, L, d.at); else { moveClip(L, w.i, L, d.at > w.i ? d.at - 1 : d.at); } });

/* ---------- installable app, offline reading ----------
   The service worker (sw.js) keeps the app shell. Tafsir data is kept offline only for surahs the reader saves here;
   pages already visited sit in a small capped cache. In the claude.ai preview or on file:// none of this runs. */
const OFF = {ok: false, reg: null, prompt: null, saved: store('ct-offline') || {}, busy: null, est: null, run: null};
const iOS = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream, standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function swStart() {
  try {
    if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) return;
    navigator.serviceWorker.register('sw.js').then(reg => {
      OFF.ok = true; OFF.reg = reg; drawSettings();
      const waiting = () => { if (reg.waiting && navigator.serviceWorker.controller) updToast(reg.waiting); };
      waiting(); reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') waiting(); }); });
    }).catch(() => {});
    let reloaded = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (OFF.upd && !reloaded) { reloaded = true; location.reload(); } });
  } catch (e) {}
}
function updToast(w) {
  if (document.getElementById('updT')) return; const t = document.createElement('div'); t.id = 'updT'; t.className = 'toast updt'; t.setAttribute('role', 'status');
  t.innerHTML = 'Update ready <button class="lnk" id="updGo">Reload</button><button class="lnk" id="updX" aria-label="Later">✕</button>'; document.body.appendChild(t);
  t.querySelector('#updGo').onclick = () => { OFF.upd = true; w.postMessage('skipWaiting'); setTimeout(() => location.reload(), 1500); };
  t.querySelector('#updX').onclick = () => t.remove();
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); OFF.prompt = e; drawSettings(); });
addEventListener('appinstalled', () => { OFF.prompt = null; drawSettings(); toast('Installed. Open it from your home screen or apps.'); });
addEventListener('online', () => render()); addEventListener('offline', () => render());
function offBadge() { const b = $('#offB'); if (b) b.hidden = navigator.onLine !== false; }
const drawSettings = () => { const d = $('#setDlg'); if (d && d.open) { const sc = d.scrollTop; d.innerHTML = settingsPanel(); d.scrollTop = sc; } };
async function offStats() {
  try { OFF.est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null; } catch (e) {}
  try { const c = await caches.open('ct-run'); let n = 0; for (const k of await c.keys()) { const r = await c.match(k); n += +(r.headers.get('x-ct-size') || 0); } OFF.run = n; } catch (e) { OFF.run = null; }
  drawSettings();
}
const mb = n => n == null ? '—' : n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : n >= 1073741824 ? `${(n / 1073741824).toFixed(n < 10737418240 ? 1 : 0)} GB` : `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;
async function saveOffline(n, keys) {
  const m = META[n] || await loadMeta(n), urls = [`data/${pad3(n)}/meta.json`, ...keys.filter(k => m.index[k]).map(k => `data/${pad3(n)}/${k}.json`)];
  OFF.busy = {n, done: 0, total: urls.length}; drawSettings(); let bytes = 0;
  try {
    const c = await caches.open('ct-saved');
    for (const u of urls) { const r = await fetch(u, {cache: 'no-cache'}); if (!r.ok) throw new Error(u); const b = await r.clone().blob(); bytes += b.size; await c.put(new URL(u, document.baseURI).href, r); OFF.busy.done++; drawSettings(); }
    OFF.saved[n] = {works: keys.filter(k => m.index[k]), bytes, ts: Date.now()}; store('ct-offline', OFF.saved); toast(`${sName(n)} saved for offline reading`);
  } catch (e) { toast('Saving stopped: check your connection and try again.'); }
  OFF.busy = null; offStats();
}
async function removeOffline(n) {
  const x = OFF.saved[n]; if (!x) return; const c = await caches.open('ct-saved');
  for (const u of [`data/${pad3(n)}/meta.json`, ...x.works.map(k => `data/${pad3(n)}/${k}.json`)]) await c.delete(new URL(u, document.baseURI).href);
  delete OFF.saved[n]; store('ct-offline', OFF.saved); offStats();
}
function offlineSection(row) {
  if (!OFF.ok) return row('Offline', `<p class="sub">Not available here. Offline reading works on the published site (https), not in previews.</p>`);
  const n = S.surah, m = n != null && META[n], sv = OFF.saved, busy = OFF.busy, picked = S.offKeys || (m ? Object.keys(m.index) : []);
  const install = OFF.prompt ? '<button class="tool2" id="appInstall">Install app</button>' : iOS && !standalone() ? '<p class="sub">To install on iPhone or iPad: tap <b>Share</b>, then <b>Add to Home Screen</b>.</p>' : standalone() ? '<p class="sub">Running as an installed app.</p>' : '';
  const save = m ? `<div class="offsave"><p><b>${esc(sName(n))}</b>${sv[n] ? ` · saved ${new Date(sv[n].ts).toLocaleDateString()} (${mb(sv[n].bytes)})` : ''}</p>
    <details><summary>Choose tafsirs (${picked.length} of ${Object.keys(m.index).length})</summary><div class="offks">${here().map(t => `<label><input type="checkbox" data-offk="${t.key}"${picked.includes(t.key) ? ' checked' : ''}> ${esc(t.name)}</label>`).join('')}</div></details>
    ${busy && busy.n === n ? `<p class="sub" role="status">Saving… ${busy.done} of ${busy.total} files <progress max="${busy.total}" value="${busy.done}"></progress></p>` : `<button class="tool2" id="offSave"${busy || !picked.length ? ' disabled' : ''}>${sv[n] ? 'Save again (update)' : 'Save this surah for offline'}</button>`}</div>`
    : '<p class="sub">Open a surah to save it for offline reading.</p>';
  const list = Object.keys(sv).length ? `<ul class="offl">${Object.entries(sv).map(([k, x]) => `<li><span>${esc(sName(+k))} <small>${x.works.length} tafsir${x.works.length === 1 ? '' : 's'} · ${mb(x.bytes)}</small></span><button class="lnk" data-offrm="${k}">Remove</button></li>`).join('')}</ul>` : '<p class="sub">No surahs saved yet.</p>';
  const est = OFF.est ? `Using ${mb(OFF.est.usage)} of about ${mb(OFF.est.quota)} available to this site.` : '';
  return row('Offline', `<p class="sub"><span class="okdot"></span>Ready: the app opens without a connection. Tafsirs you save below are kept on this device.</p>${install}`, '') +
    row('Save offline', save) + row('Saved surahs', list + `<p class="sub">${est} Recently opened pages: ${mb(OFF.run)} (kept up to 30 MB). <button class="lnk" id="offClr">Clear them</button></p>`);
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'appInstall' && OFF.prompt) { OFF.prompt.prompt(); OFF.prompt.userChoice.finally(() => { OFF.prompt = null; drawSettings(); }); }
  if (b.id === 'offSave' && S.surah != null && META[S.surah]) saveOffline(S.surah, S.offKeys || Object.keys(META[S.surah].index));
  if (b.dataset.offrm) removeOffline(+b.dataset.offrm);
  if (b.id === 'offClr') caches.delete('ct-run').then(offStats);
});
document.addEventListener('change', e => { if (e.target.dataset.offk) { const all = [...document.querySelectorAll('[data-offk]')]; S.offKeys = all.filter(x => x.checked).map(x => x.dataset.offk); drawSettings(); } });

/* ---------- read-only share links (sites with accounts only) ---------- */
const SHARED = {};
const rid = () => { const a = new Uint8Array(22), c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'; crypto.getRandomValues(a); return [...a].map(x => c[x & 63]).join(''); };
async function shareLecture() {
  const L = lec(); if (!SYNC.sb || !SYNC.user) { ACCT.view = 'main'; ACCT.msg = 'Sign in to make a share link.'; return openAcct(); }
  const clips = L.clips.map(c => { const x = {...c}; if (x.kind !== 'text' && x.kind !== 'space' && x.kind !== 'study') { const v = cview(c); x.snapshot = v.src || c.snapshot || {ar: v.ar, en: v.en}; } delete x.mig; return x; });
  const id = rid(), {error} = await SYNC.sb.rpc('share_lecture', {p_id: id, p_title: L.title, p_data: {v: 2, title: L.title, clips, slides: L.slides || null}});
  if (error) return toast('Couldn’t make the link: ' + error.message);
  const url = absURL('shared/' + id); copyText(url).then(ok => toast(ok ? 'Read-only link copied' : 'Link: ' + url));
  (L.shares ||= []).push({id, ts: Date.now()}); saveLecRaw(); render();
}
function loadShared(id) {
  if (SHARED[id]) return SHARED[id];
  SHARED[id] = {loading: true};
  (SYNC.ready || Promise.resolve()).then(async () => {
    if (!SYNC.sb) { SHARED[id] = {err: 'Shared lectures need the site’s account service, which this copy of the site doesn’t have. Open the link on the main site.'}; return render(); }
    const {data, error} = await SYNC.sb.from('shared_lectures').select('id,title,data,created_at,revoked').eq('id', id).maybeSingle();
    SHARED[id] = error ? {err: error.message} : !data || data.revoked ? {err: 'This link has been withdrawn or doesn’t exist.'} : {row: data}; render();
  });
  return SHARED[id];
}
function sharedPage() {
  const x = loadShared(SHAREDID); if (x.loading) return loading('the shared lecture'); if (x.err) return `<div class="xpage"><h1>Shared lecture</h1><div class="empty">${esc(x.err)}</div></div>`;
  const d = x.row.data || {}, cs = (d.clips || []).filter(c => c.kind !== 'space');
  const item = c => { if (c.kind === 'text') return `<li class="clip tx${c.sec ? ' tsec' : ''}">${c.title ? `<h3>${esc(c.title)}</h3>` : ''}${c.body ? `<p>${esc(c.body).replace(/\n/g, '<br>')}</p>` : ''}</li>`;
    const t = REG(c.t), head = c.kind === 'lex' ? esc(lexLab(c)) : c.kind === 'ayah' ? `${esc(sName(c.s))} ${c.s}:${c.a}` : `${esc(c.kind === 'study' ? c.label || '' : t ? t.name : '')} · ${esc(sName(c.s))} ${c.s}:${c.a}`;
    return `<li class="clip${c.kind === 'ayah' ? ' ay' : ''}"><div class="ch">${clipPath(c) ? `<a href="${esc(hrefOf(clipPath(c)))}">${head}</a>` : head}</div>${cAr(c) ? `<p class="car${c.kind === 'ayah' ? '' : ' sm'}">${esc(cAr(c))}</p>` : ''}${cEn(c) ? `<p class="cen">${esc(cEn(c))}</p>` : ''}${c.note ? `<p class="pmy2">${esc(c.note)}</p>` : ''}</li>`; };
  return `<div class="xpage shared"><p class="sub">Shared lecture · read-only · ${new Date(x.row.created_at).toLocaleDateString()}</p><h1>${esc(d.title || x.row.title)}</h1>
    <div class="lacts"><button class="tool2" id="shCopy">Copy to my lectures</button></div><ol class="clips ro">${cs.map(item).join('')}</ol><p class="srcnote">Tafsir English on this site is AI-assisted. Passages link to the full text.</p></div>`;
}
async function myShares() {
  if (!SYNC.sb || !SYNC.user) return; const {data} = await SYNC.sb.from('shared_lectures').select('id,title,created_at,revoked').eq('owner', SYNC.user.id).eq('revoked', false).order('created_at', {ascending: false}).limit(50);
  ACCT.shares = data || []; drawAcct();
}
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'lecShare') return shareLecture();
  if (b.id === 'shCopy') { const x = SHARED[SHAREDID]; if (!x || !x.row) return; const d = x.row.data; LEC.list.push({id: newId(), ts: Date.now(), title: d.title || 'Shared lecture', clips: (d.clips || []).map(c => ({...c, id: newId()})), slides: d.slides || undefined}); LEC.cur = LEC.list.length - 1; saveLec(); toast('Copied to your lectures'); return nav('lecture/' + lslug(lec())); }
  if (b.id === 'aShares') return myShares();
  if (b.dataset.unshare) { const {error} = await SYNC.sb.rpc('revoke_share', {p_id: b.dataset.unshare}); toast(error ? 'Couldn’t withdraw it: ' + error.message : 'Link withdrawn'); return myShares(); }
});

/* ---------- who's who: names in the tafsir English ---------- */
let PPL = null, pplP = null, PPLRE = null, PPLMAP = {};
function people() {
  if (PPL || S.ppl === false) return PPL; pplP ||= getJSON('data/people.json').then(d => {
    PPL = d.people || []; const al = [];
    for (const p of PPL) for (const a of p.aliases) { PPLMAP[a] = p; al.push(a); if (a.startsWith('al-')) { const A = 'A' + a.slice(1); PPLMAP[A] = p; al.push(A); } }
    al.sort((a, b) => b.length - a.length);
    PPLRE = new RegExp(`(^|[^\\p{L}\\p{M}ʿʾ'’-])(${al.map(a => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{M}ʿʾ’-])`, 'gu'); render();
  }).catch(() => { PPL = []; }); return null;
}
function pplHTML(h, seen) {   // the first mention of each known name in a paragraph gets a quiet underline
  if (S.ppl === false || !people() || !PPLRE) return h;
  return h.replace(PPLRE, (m, pre, name, off, all) => { const p = PPLMAP[name]; if (!p || seen.has(p.id) || /(?:Abū|Abu|Abī|Abā|Ibn|ibn|bint|Umm|b\.)\s$/.test(all.slice(Math.max(0, off - 6), off + pre.length))) return m; if (!/ibn|b\./.test(name) && /^\s(?:ibn|b\.|bin)\s/.test(all.slice(off + m.length, off + m.length + 6))) return m; seen.add(p.id); return `${pre}<button class="wname" data-pp="${p.id}">${name}</button>`; });
}
function pplCard(id) {
  const p = (PPL || []).find(x => x.id === id); if (!p) return '';
  const d = p.died_ah || p.died_ce ? `d. ${p.died_ah ? p.died_ah + ' AH' : ''}${p.died_ah && p.died_ce ? ' / ' : ''}${p.died_ce ? p.died_ce + ' CE' : ''}` : '';
  return `<div class="ppc"><b>${esc(p.name)}</b>${d ? `<span class="ppd">${esc(d)}</span>` : ''}<p>${esc(p.role)}</p><span class="ppg">${esc(p.gen)}</span>${p.note ? `<p class="ppn">${esc(p.note)}</p>` : ''}<small>Brief notes, to be checked. <button class="lnk" data-o="ppl" data-v="">Turn names off</button></small></div>`;
}
function showPpl(b) {
  const p = $('#pop'); p.classList.remove('wpop'); p.innerHTML = pplCard(b.dataset.pp); p.hidden = false;
  const r = b.getBoundingClientRect(); p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, r.left)) + 'px'; p.style.top = (r.bottom + 8 + p.offsetHeight > innerHeight ? r.top - p.offsetHeight - 8 : r.bottom + 8) + 'px';
}
let ppT = null;
document.addEventListener('mouseover', e => { const b = e.target.closest && e.target.closest('.wname'); clearTimeout(ppT); if (b) ppT = setTimeout(() => showPpl(b), 350); });

/* ---------- Qurʾan quotations found in the tafsir Arabic (automatically detected) ---------- */
const XREF = {};
function xref(n) { const s = surahInfo(n); if (!s || !s.xref) return {q: {}, cited: {}}; if (XREF[n] !== undefined) return XREF[n]; const m = META[n]; if (m) return XREF[n] = m.xref || {q: {}, cited: {}}; XREF[n] = null; loadMeta(n).then(d => { XREF[n] = d.xref || {q: {}, cited: {}}; render(); }).catch(() => { XREF[n] = {q: {}, cited: {}}; }); return null; }
function xrefRow(key, s, k) {
  const X = xref(M.n), h = X && ((X.q || {})[key] || {})[`${s.ayat[0]}:${k}`]; if (!h) return '';
  return `<span class="xrl" title="Qurʾan quotations matched automatically">Quotes ${h.map(([a, b]) => `<a href="${hrefOf(ayP(a, b))}">${a}:${b}</a>`).join(', ')}</span>`;
}
function citedBlock(A) {
  const X = xref(M.n); if (!X) return '<p class="loading">Loading…</p>';
  const c = (X.cited || {})[A.n] || []; if (!c.length) return '<p>No other passage on this site quotes this ayah (as far as the automatic matching can tell).</p>';
  const by = {}; c.forEach(([s, sec, t, k]) => (by[t] ||= []).push([s, sec, k]));
  return `<p class="sub">Passages in the tafsirs, on other ayat, that quote ${esc(sName(M.n))} ${M.n}:${A.n}.</p>` + Object.entries(by).map(([t, xs]) => `<h4>${esc((REG(t) || {}).name || t)}</h4><ul class="rlist">${xs.map(([s, sec, k]) => `<li><button class="lnk" data-xgo="${s}:${sec}:${t}:${k}">on ${esc(sName(s))} ${s}:${sec}</button></li>`).join('')}</ul>`).join('') +
    `<p class="srcnote">Automatically detected: quotations of three or more words that match one ayah only. Some quotations are missed, and a match is not a claim about meaning.</p>`;
}

/* ---------- simple reading mode ---------- */
function simpleView() {
  const k = ['jalalayn', 'ibnkathir'].find(x => M.index[x] && hasSec(x, S.ayah)), t = k && REG(k);
  if (!t) return `<div class="simple-c"><p class="sub">No short tafsir on this ayah yet.</p><p><button class="lnk" id="simpleOff">Read the tafsirs in full mode</button></p></div>`;
  const secs = taf(M.n, k); if (!secs) return loading(t.name);
  const s = secFor(secs, S.ayah); let txt = '';
  if (s && !s.pending) { const p = k === 'jalalayn' ? s.paras : s.paras.slice(0, 1); txt = p.map(pp => pp.nat || pp.segs.map(x => x[1]).join(' ')).join('\n\n'); }
  return `<div class="simple-c"><h3>${k === 'jalalayn' ? 'Short tafsir' : 'Tafsir'} <small>${esc(t.name)}${k === 'ibnkathir' ? ', first paragraph' : ''}</small></h3>${txt ? txt.split('\n\n').map(x => `<p>${enHTML(x)}</p>`).join('') : '<p class="sub">English for this passage is in progress.</p>'}
    <p class="srcnote">AI translation of ${esc(t.about ? t.about.title : t.name)}. <button class="lnk" id="simpleOff">Read more tafsirs</button></p></div>`;
}

/* ---------- roots: every use in the Qurʾan, and the classical lexicons ---------- */
const RL = {ء: "'", ا: 'a', ب: 'b', ت: 't', ث: 'th', ج: 'j', ح: 'H', خ: 'kh', د: 'd', ذ: 'dh', ر: 'r', ز: 'z', س: 's', ش: 'sh', ص: 'S', ض: 'D', ط: 'T', ظ: 'Z', ع: 'E', غ: 'gh', ف: 'f', ق: 'q', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', و: 'w', ي: 'y'};
const LR = Object.fromEntries(Object.entries(RL).map(([a, l]) => [l, a])); Object.assign(LR, {"'": 'ء', a: 'ء', ʾ: 'ء', ʿ: 'ع', e: 'ع', ḥ: 'ح', ṣ: 'ص', ḍ: 'ض', ṭ: 'ط', ẓ: 'ظ', x: 'خ', g: 'غ', c: 'ح'});
const rnorm = r => r.replace(/[\u064B-\u065F\u0670\u0640\s]/g, '').replace(/[اأإآٱءؤئ]/g, 'ء').replace(/ى/g, 'ي');
function rshardExact(k, n) { let h = 0, p = 1; for (const c of k) { h = (h + c.codePointAt(0) * p) % n; p = p * 31 % n; } return h; }
const rootSlug = r => [...rnorm(r)].map(c => RL[c] || c).join('-');
function rootFrom(q) {
  q = decodeURIComponent(q || '').trim(); if (/[\u0600-\u06FF]/.test(q)) return rnorm(q);
  const parts = q.includes('-') ? q.split('-') : q.match(/sh|th|dh|kh|gh|./g) || [];
  return parts.map(p => LR[p] || LR[p.toLowerCase()] || '').join('');
}
const RT = {idx: null, sh: {}}, LN = {idx: null, sh: {}};
/* finding a root: type Arabic or Latin letters, suggestions from the Qurʾan's 1,651 roots */
function rootMatches(q, n = 12) {
  const I = rootsIdx(); if (!I || !q.trim()) return [];
  const ar = /[\u0600-\u06FF]/.test(q), qa = ar ? rnorm(q.replace(/\s+/g, '')) : '', ql = q.toLowerCase().replace(/[^a-z'ʿʾ.]/g, '');
  const out = [];
  for (const [k, v] of Object.entries(I.roots)) {
    const sl = rootSlug(k), flat = sl.replace(/-/g, '').toLowerCase(), hy = sl.toLowerCase();
    const sc = ar ? (k === qa ? 0 : k.startsWith(qa) ? 1 : -1) : (flat === ql || hy === q.toLowerCase().trim() ? 0 : flat.startsWith(ql) ? 1 : -1);
    if (sc >= 0) out.push([sc, -v[0], k, v]);
  }
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, n).map(x => ({k: x[2], n: x[3][0], disp: x[3][1]}));
}
function rootFinder(big) {
  return `<form class="rootf${big ? ' big' : ''}" id="rootForm" role="search"><div class="rfwrap"><input id="rootQ" placeholder="Find a root: كتب or k-t-b" aria-label="Find a root, in Arabic or Latin letters" aria-autocomplete="list" aria-controls="rootSug" autocomplete="off" dir="auto"><ul class="rsug" id="rootSug" role="listbox" hidden></ul></div><button class="tool2">Look up</button></form>`;
}
function rootBrowse(I) {
  if (!I) return loading('the list of roots');
  const by = {}; Object.entries(I.roots).forEach(([k, v]) => (by[k[0]] ||= []).push([k, v]));
  const ord = 'ءابتثجحخدذرزسشصضطظعغفقكلمنهوي', letters = Object.keys(by).sort((a, b) => ord.indexOf(a) - ord.indexOf(b));
  return `<nav class="rjump" aria-label="Jump to a letter">${letters.map(l => `<a href="#rl-${l}" data-rjump="${l}" lang="ar">${l}</a>`).join('')}</nav>
    ${letters.map(l => `<section class="rlet" id="rl-${l}"><h2><span lang="ar">${l}</span> <small>${by[l].length} roots</small></h2><div class="rlist">${by[l].sort((a, b) => a[0].localeCompare(b[0], 'ar')).map(([k, v]) => `<a href="${hrefOf('root/' + rootSlug(k))}"><b lang="ar" dir="rtl">${esc(v[1])}</b> <span>${esc(rootSlug(k))}</span> <small>${v[0]}</small></a>`).join('')}</div></section>`).join('')}`;
}
function rootSugDraw() {
  const i = $('#rootQ'), ul = $('#rootSug'); if (!i || !ul) return; const m = rootMatches(i.value);
  ul.hidden = !m.length; ul.innerHTML = m.map((r, j) => `<li role="option" id="rs-${j}"${j === 0 ? ' aria-selected="true"' : ''}><a href="${hrefOf('root/' + rootSlug(r.k))}" data-rsug="${rootSlug(r.k)}"><b lang="ar" dir="rtl">${esc(r.disp)}</b> <span>${esc(rootSlug(r.k))}</span> <small>${r.n} words</small></a></li>`).join('');
}
document.addEventListener('input', e => { if (e.target.id === 'rootQ') rootSugDraw(); });
document.addEventListener('keydown', e => {
  if (e.target.id !== 'rootQ' || !['ArrowDown', 'ArrowUp', 'Escape'].includes(e.key)) return; const ul = $('#rootSug'); if (!ul || ul.hidden) return;
  if (e.key === 'Escape') { ul.hidden = true; return; } e.preventDefault();
  const li = [...ul.children], c = li.findIndex(x => x.getAttribute('aria-selected') === 'true'), n = (c + (e.key === 'ArrowDown' ? 1 : -1) + li.length) % li.length;
  li.forEach((x, j) => x.setAttribute('aria-selected', j === n ? 'true' : 'false')); e.target.setAttribute('aria-activedescendant', 'rs-' + n);
});
document.addEventListener('focusout', e => { if (e.target.id === 'rootQ') setTimeout(() => { const ul = $('#rootSug'); if (ul && !ul.contains(document.activeElement)) ul.hidden = true; }, 200); });
function rootsIdx() { if (RT.idx) return RT.idx; RT.p ||= getJSON('data/roots/index.json').then(d => { RT.idx = d; render(); drawFind(); }).catch(() => { RT.idx = {roots: {}, shards: 64}; }); return null; }
function laneIdx() { if (LN.idx) return LN.idx; LN.p ||= getJSON('data/lane/index.json').then(d => { LN.idx = d; render(); lexPopFix(); }).catch(() => { LN.idx = {roots: {}}; render(); }); return null; }
function shard(T, url, h) { if (T.sh[h] !== undefined) return T.sh[h]; T.sh[h] = null; getJSON(url).then(d => { T.sh[h] = d; render(); }).catch(() => { T.sh[h] = {}; render(); }); return null; }
const LATER = ['ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'];
function laneBlock(k) {
  const I = laneIdx(); if (!I) return loading('the lexicon');
  const e = (I.roots || {})[k]; if (!e) return `<p>No entry for this root was found in Lane's Lexicon (spellings of roots with hamza or weak letters sometimes differ).</p>`;
  const d = shard(LN, `data/lane/s/${e[0]}.json`, e[0]); if (!d) return loading('the entry');
  const recs = d[k] || [], ab = I.abbr || {}, all = S.laneAll === k;
  const fix = h => h.replace(/\((?:\s*\*?\s*(?:<abbr>[^<]+<\/abbr>|[A-Z][A-Za-z]{0,4}|&(?:amp;)?c\.)\s*[,;:.]?)+\s*\)\s*[,;:.]?/g, m => m.replace(/<[^>]+>|&(?:amp;)?c\.|[\s()*,;:.]/g, ' ').trim().split(/\s+/).every(t => ab[t]) || m.includes('<abbr>') ? `<span class="lsrc">${m}</span>` : m).replace(/<abbr>([^<]+)<\/abbr>/g, (m, a) => `<abbr title="${esc(ab[a] || '')}">${a}</abbr>`).replace(/<ar>/g, '<span class="la" lang="ar" dir="rtl">').replace(/<\/ar>/g, '</span>');
  const pages = [...new Set(recs.flatMap(r => r.pages))].sort((a, b) => a - b);
  const thin = LATER.includes(k[0]) ? `<p class="sub">Lane died before reaching this part of the alphabet. The entries from ك onward were completed from his notes by Stanley Lane-Poole and are much briefer; many roots only say “See Supplement”.</p>` : '';
  const jump = laneJump(recs);
  const lsel = (ri, j) => LXSEL && LXSEL.id === `lane:${k}:${ri}` && j >= LXSEL.a && j <= LXSEL.b ? ' on' : '';
  const body = recs.map((r, ri) => r.e.length ? `<div class="lroot"><p class="lrh"><span lang="ar" dir="rtl">${esc(r.r)}</span></p>${(all ? r.e : r.e.slice(0, 5)).map((x, j) => `<div class="lent${lsel(ri, j)}" id="ln-${ri}-${j}" data-lxp="lane:${k}:${ri}:${j}">${x.k ? `<span class="lk" lang="ar" dir="rtl">${esc(x.k)}</span> ` : ''}${fix(x.h)}${x.p ? `<span class="lpg">p. ${esc(x.p)}</span>` : ''}</div>`).join('')}${!all && r.e.length > 5 ? `<button class="lnk" data-laneall="${esc(k)}">Show all ${r.e.length} entries</button>` : ''}${PAGE === 'root' ? laneAct(k, ri, r) : ''}</div>` : `<p>Lane: <i>${esc(r.see || 'no entry')}</i></p>`).join('');
  return `${thin}${jump}${body}<p class="lcite">Lane, <i>An Arabic-English Lexicon</i> (London: Williams and Norgate, 1863–93)${pages.length ? `, ${pages.length > 1 ? 'pp. ' + pages[0] + '–' + pages[pages.length - 1] : 'p. ' + pages[0]}` : ''}. The part number is not given in the digital text. ${esc(I.credit || '')}</p>`;
}
function rootPage() {
  const k = rootFrom(ROOTQ), I = rootsIdx(), ix = I && (I.roots || {})[k], disp = ix ? ix[1] : [...k].join('');
  const look = rootFinder(!k);
  if (!k) return `<div class="xpage"><h1>Root explorer</h1><p>Look up any root: type it in Arabic letters (كهف or ك ه ف) or Latin letters (k-h-f or khf), and pick from the list. Or browse every root of the Qurʾan below, by its first letter. You can also tap any word of an ayah and follow its root link.</p>${look}${rootBrowse(I)}</div>`;
  let occ = loading('the occurrences');
  if (I && !ix) occ = '<p>This root does not occur in the Qurʾan according to the Quranic Arabic Corpus.</p>';
  else if (ix) { const h = rshardExact(k, I.shards || 64), d = shard(RT, `data/roots/s/${h}.json`, h), r = d && d[k];
    if (d && !r) occ = '<p>Not found.</p>';
    else if (r) {
      const lc = r.lem.map((l, i) => [l, r.occ.filter(o => o[3] === i).length]).sort((a, b) => b[1] - a[1]);
      const bys = {}; r.occ.forEach(o => (bys[o[0]] ||= []).push(o)); const auto = r.occ.length <= 30;
      occ = `<div class="lemc">${lc.map(([l, n]) => `<span><b lang="ar" dir="rtl">${esc(l)}</b> ${n}</span>`).join('')}</div>
        ${Object.entries(bys).map(([s, os]) => { const open = auto || (S.rootOpen || []).includes(+s), m = open && meta2(+s);
          return `<details class="rsur" data-rs="${s}"${open ? ' open' : ''}><summary><b>${s}. ${esc(sName(+s))}</b> <small>${os.length}</small></summary>${!open ? '' : !m ? loading('the ayat') : `<ol class="rocc">${os.map(o => { const A = m.ayat[o[1] - 1]; if (!A) return '';
            const ws = A.w ? A.w.map((x, i) => i === o[2] - 1 ? `<mark>${esc(x[0])}</mark>` : esc(x[0])).join(' ') : esc(A.ar);
            return `<li><div class="roa" lang="ar" dir="rtl">${ws} <span class="aend">﴿${o[1].toLocaleString('ar-EG')}﴾</span></div><div class="roe">${esc((A.tr || {}).sahih || aEn(A))}</div><div class="rob"><a href="${hrefOf(ayP(+s, o[1]))}">${s}:${o[1]}</a> · <span lang="ar" dir="rtl">${esc(r.lem[o[3]])}</span> <button class="sadd" data-rcol="${s}:${o[1]}">+ Collect</button></div></li>`; }).join('')}</ol>`}</details>`; }).join('')}`;
    } }
  const ctx = (ROOTFROM || '').match(/^(\d+):(\d+)$/), cm = ctx && meta2(+ctx[1]);
  const lang = ctx && cm ? ['kashshaf', 'ibnashur', 'darwish'].filter(t => REG(t) && cm.index[t] && cm.index[t].secs.some(x => x.includes(+ctx[2]))) : [];
  const tab = ROOTTAB === 'lexicon' ? 'lexicon' : 'occurrences', lnames = lexNames(k, 6), lh = lexHave(k);
  const head = `<div class="rthead"><h1><span class="rtl0">Root</span> <span lang="ar" dir="rtl" class="rta">${esc([...disp].join(' '))}</span> <small>${esc(rootSlug(k))}</small></h1>
    <p class="rmeta">${ix ? `<b>${ix[0]}</b> word${ix[0] === 1 ? '' : 's'} in the Qurʾan` : I ? 'Not in the Qurʾan' : 'Counting…'} · Lexicons: ${!lh ? 'checking…' : lh.length ? `${esc(lnames)} <small>(${lh.length} of 6)</small>` : 'no entry under this spelling'}</p></div>`;
  const tabs = rootTabsBar(tab, tab === 'lexicon' ? lexSwitch(k) : '');   // the lexicon switcher rides in the sticky tab bar
  const occP = `<section class="rsec" id="rootOcc" role="tabpanel" aria-labelledby="rtab-occ" tabindex="-1"><h2>Where it occurs in the Qurʾan${ix ? ` <small>${ix[0]} words</small>` : ''}</h2>${occ}<p class="srcnote">Occurrences from the Quranic Arabic Corpus (morphology, GNU GPL). Translation: Saheeh International. This is data, not interpretation.</p></section>`;
  const lexP = `<section class="rsec" id="rootLex" role="tabpanel" aria-labelledby="rtab-lex" tabindex="-1"><h2>Meaning in the classical lexicons</h2><p class="sub">Only what the lexicographers wrote, with their references. Nothing here is generated.</p>
      ${lexPanel(k)}</section>`;
  rootRemember(ROOTQ, tab);
  return `<div class="xpage rootp"><div class="rptop">${look}<a class="lnk" href="${hrefOf('root/')}">Browse all roots</a></div>${head}
    ${lang.length ? `<p class="rctx">The language of ${esc(sName(+ctx[1]))} ${ctx[1]}:${ctx[2]} is discussed in ${lang.map(t => `<a href="${hrefOf(ayP(+ctx[1], +ctx[2]) + '/' + wSlug(t))}">${esc(REG(t).name)}</a>`).join(', ')}.</p>` : ''}
    ${tabs}${tab === 'lexicon' ? lexP : occP}</div>`;
}
const rootHref = (slug, from) => hrefOf('root/' + slug + ((S.rootTab || {})[slug] === 'lexicon' ? '/lexicon' : '') + (from ? '?from=' + from : ''));   // a root you have read before opens on the tab you used
let ROOTTAB = '';
/* root page tabs: Occurrences | Meaning & lexicons, each with its own address (/root/k-h-f/occurrences, /root/k-h-f/lexicon) */
const RTABS = [['occ', 'occurrences', 'Occurrences in the Qurʾan'], ['lex', 'lexicon', 'Meaning & lexicons']];
const rootTabsBar = (tab, extra = '') => `<div class="rtabs${extra ? ' wlx' : ''}" id="rootTabs"><div class="seg" role="tablist" aria-label="Root views">${RTABS.map(([id, t, l]) => `<button type="button" role="tab" class="rtab" id="rtab-${id}" data-rtab="${id}" aria-controls="${id === 'lex' ? 'rootLex' : 'rootOcc'}" aria-selected="${t === tab}" tabindex="${t === tab ? 0 : -1}">${l.replace(' in the Qurʾan', '<span class="rtlong"> in the Qurʾan</span>')}</button>`).join('')}</div>${extra}</div>`;
function rootRemember(slug, tab) {   // only the lexicon choice is kept, per root, in the saved settings (localStorage)
  if (!slug) return; const o = S.rootTab && typeof S.rootTab === 'object' ? S.rootTab : (S.rootTab = {}), was = o[slug];
  if (tab === 'lexicon') { delete o[slug]; o[slug] = 'lexicon'; const ks = Object.keys(o); ks.slice(0, Math.max(0, ks.length - 200)).forEach(x => delete o[x]); } else delete o[slug];
  if (was !== o[slug]) save();
}
function rootTabGo(id, focus) {
  const t = (RTABS.find(x => x[0] === id) || [])[1]; if (!t || PAGE !== 'root' || (ROOTTAB || 'occurrences') === t) return;
  const bar = $('#rootTabs'), stuck = bar && bar.getBoundingClientRect().top <= parseFloat(getComputedStyle(bar).top) + 1;
  const q = ROOTFROM ? '?from=' + ROOTFROM : '';
  if (!ROOTTAB) { ROOTTAB = 'occurrences'; try { history.replaceState(null, '', hrefOf(LASTP = canon())); } catch (e) {} }   // so Back comes here, not to the remembered tab
  nav('root/' + ROOTQ + '/' + t + q);
  const nb = $('#rootTabs'), pv = nb && nb.previousElementSibling; if (stuck && pv) window.scrollTo(0, pv.getBoundingClientRect().bottom + scrollY - parseFloat(getComputedStyle(nb).top));   // a new tab starts at its top, just under the bar
  if (focus) { const b = $(`#rtab-${id}`); if (b) b.focus(); }
}
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
function laneJump(recs) {   // a "Jump to" list for long entries: Lane's verb forms (I, II …) and the headwords of his main senses
  const len = recs.reduce((n, r) => n + r.e.reduce((m, x) => m + x.h.length, 0), 0), forms = [], words = [];
  recs.forEach((r, ri) => r.e.forEach((x, j) => { const f = x.f || (/<b class="lf">(\d+)<\/b>/.exec(x.h.slice(0, 40)) || [])[1];
    if (f) forms.push(`<button class="lnk" data-lnj="${ri}-${j}" title="Form ${esc(f)}">${ROMAN[+f] || esc(f)}${x.k && x.k !== f ? ` <span lang="ar" dir="rtl">${esc(x.k)}</span>` : ''}</button>`);
    else if (x.k) words.push(`<button class="lnk" data-lnj="${ri}-${j}"><span lang="ar" dir="rtl">${esc(x.k)}</span></button>`); }));
  if (!(len > 1500 || forms.length >= 3) || forms.length + words.length < 2) return '';
  return `<nav class="ljump" aria-label="Jump to a verb form or word in Lane">${forms.length ? `<div><b>Verb forms</b>${forms.join('')}</div>` : ''}${words.length ? `<div><b>Words</b>${words.join('')}</div>` : ''}</nav>`;
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('#rootTabs [data-rtab]'); if (b) { e.preventDefault(); rootTabGo(b.dataset.rtab); } });
document.addEventListener('keydown', e => { const b = e.target.closest && e.target.closest('#rootTabs [data-rtab]'); if (!b || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault(); const i = RTABS.findIndex(x => x[0] === b.dataset.rtab), n = e.key === 'Home' ? 0 : e.key === 'End' ? RTABS.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + RTABS.length) % RTABS.length; rootTabGo(RTABS[n][0], true); });
let ROOTFROM = '', ROOTLX = '';
document.addEventListener('toggle', e => { const d = e.target.closest && e.target.closest('[data-rs]'); if (!d) return; const n = +d.dataset.rs, o = S.rootOpen ||= []; if (d.open && !o.includes(n)) { o.push(n); render(); } else if (!d.open && o.includes(n)) o.splice(o.indexOf(n), 1); }, true);
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.pp) { e.stopPropagation(); clearTimeout(ppT); return showPpl(b); }
  if (b.hasAttribute('data-lanesrc')) { S.laneSrc = !S.laneSrc; save(); return render(); }
  if (b.dataset.laneall) { S.laneAll = b.dataset.laneall; return render(); }
  if (b.dataset.lnj) { const k = rootFrom(ROOTQ), id = 'ln-' + b.dataset.lnj, go2 = () => { const el = document.getElementById(id); if (el) { el.scrollIntoView({block: 'start', behavior: 'smooth'}); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1600); } }; if (!document.getElementById(id)) { S.laneAll = k; render(); setTimeout(go2, 60); } else go2(); return; }
  if (b.dataset.rcol) { const [s, a] = b.dataset.rcol.split(':').map(Number); if (META[s]) addClip(ayahClip(s, a), lastCol()); return; }
  if (b.dataset.xgo) { const [s, sec, t, k] = b.dataset.xgo.split(':'); S.flash = {t, k: +k}; return nav(ayP(+s, +sec) + '/' + wSlug(t)); }
  if (b.id === 'simpleOff') { S.simple = false; toast('Full reading mode. Turn Simple back on in Settings.'); return render(); }
}, true);

/* ---------- the classical Arabic lexicons beside Lane: Maqāyīs, al-Mufradāt, ʿUmdat al-Ḥuffāẓ, Lisān al-ʿArab, Tāj al-ʿArūs ----------
   data/lex/index.json says which lexicon has which root (word counts; negative = only text borrowed from another root) and
   describes each lexicon; data/lex/<key>/<hex>.json holds one root's entries as paragraphs of simple HTML (built by
   tools/lexicon_build.py), with volume/page, a jump list for long entries and, when there is one, a parallel English text.
   A saved or collected passage is a reference {kind: 'lex', ref: {lx, r, e, p0, p1}}, read from these files like any other. */
const LX = {idx: null, p: null, sh: {}}, LXOPEN = new Set();
let LXSEL = null, LXGO = null;   // chosen paragraphs {id, a, b, anchor}; the lexicon last jumped to {key, t}
const LXK = ['maqayis', 'mufradat', 'umda', 'lisan', 'taj'];
const lxHex = r => [...r].map(c => c.codePointAt(0).toString(16).padStart(3, '0')).join('');
function lexIdx() {
  if (LX.idx) return LX.idx;
  LX.p ||= getJSON('data/lex/index.json').then(d => { LX.idx = d; render(); lexPopFix(); }).catch(() => { LX.idx = {roots: {}, lex: {}, keys: [], order: [], guide: []}; render(); });
  return null;
}
function lexShard(key, r) { const id = key + ':' + r; if (LX.sh[id] !== undefined) return LX.sh[id]; LX.sh[id] = null; getJSON(`data/lex/${key}/${lxHex(r)}.json`).then(d => { LX.sh[id] = d; render(); }).catch(() => { LX.sh[id] = false; render(); }); return null; }
const lexW = (I, key, r) => { const row = (I.roots || {})[r], i = (I.keys || LXK).indexOf(key); return row && i >= 0 ? row[i] : 0; };
const lexM = key => (((LX.idx || lexIdx()) || {}).lex || {})[key] || {short: key, title_tr: key, tags: [], citation: ''};
function lexHave(k) {   // the lexicons with an entry for root k, in card order; null while the indexes load
  const I = lexIdx(), le = laneIdx(); if (!I || !le) return null;
  return (I.order || ['lane', ...LXK]).filter(x => x === 'lane' ? !!(le.roots || {})[k] : lexW(I, x, k) !== 0);
}
function lexNames(k, max = 3) { const h = lexHave(k); if (!h || !h.length) return ''; const n = h.map(x => x === 'lane' ? 'Lane' : lexM(x).short); return n.slice(0, max).join(', ') + (n.length > max ? ` +${n.length - max}` : ''); }
function lexPopFix() {   // the word pop-up was drawn before the index arrived: add the lexicon names to its root link
  const a = document.querySelector('#pop:not([hidden]) .prl[data-root]'); if (!a || a.querySelector('.prlx')) return;
  const n = lexNames(a.dataset.root); if (n) a.insertAdjacentHTML('beforeend', `<span class="prlx">${esc(n)}</span>`);
}
const lxPages = e => e.p === e.pe && e.v === e.ve ? `p. ${e.p}` : e.v === e.ve ? `pp. ${e.p}–${e.pe}` : `p. ${e.p} – vol. ${e.ve}, p. ${e.pe}`;
const lxCite = (key, e) => (lexM(key).citation || '').replace('{vol}', e.v).replace('{pages}', lxPages(e));
const lxVolPage = (key, e) => (lexM(key).single_volume ? '' : `vol. ${e.v}, `) + lxPages(e);
const lxPlain = h => h.replace(/<\/span><span class="hm">/g, ' … ').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
const lxTime = w => { w = Math.abs(w); const m = Math.round(w / 100); return `≈ ${w.toLocaleString()} word${w === 1 ? '' : 's'} · ${m < 1 ? 'under a minute' : `about ${m} min`} to read`; };
const rootDisp = r => [...r].join(' ');
const LXPREV = 1400;   // characters shown before “Show the whole entry”
function lxPrevN(e) { let n = 0, c = 0; for (const [, h] of e.P) { n++; c += h.length; if (c >= LXPREV) break; } return n; }
const lxLong = e => e.P.reduce((c, [, h]) => c + h.length, 0) > LXPREV * 1.25;
function lxRange(key, r, ei, e) {   // what Copy, Save and Add take: the chosen paragraphs, else a short entry whole, else its opening
  const id = `${key}:${r}:${ei}`;
  if (LXSEL && LXSEL.id === id) return [LXSEL.a, LXSEL.b];
  if (e.n <= 3000) return [0, e.P.length - 1];
  return [0, lxPrevN(e) - 1];
}
/* Lane as a lexicon passage: entry = one of Lane's root records, paragraphs = his entries (headword + text) */
function laneRecs(k) { const le = laneIdx(); if (!le) return null; const e = (le.roots || {})[k]; if (!e) return false; const d = shard(LN, `data/lane/s/${e[0]}.json`, e[0]); return d === null ? null : (d && d[k]) || false; }
const laneTxt = x => { const h = x.h.replace(/<[^>]+>/g, ''); return ((x.k && !h.slice(0, 60).includes(x.k) ? x.k + ' ' : '') + h).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); };
function laneCite(rec, a, b) {
  const ps = [...new Set(rec.e.slice(a, b + 1).map(x => +x.p).filter(Boolean))].sort((x, y) => x - y);
  return `Lane, An Arabic-English Lexicon (London: Williams and Norgate, 1863–93)${ps.length ? `, ${ps.length > 1 ? `pp. ${ps[0]}–${ps[ps.length - 1]}` : `p. ${ps[0]}`}` : ''}.`;
}
function laneClip(k, ri) {
  const recs = laneRecs(k), rec = recs && recs[ri]; if (!rec || !rec.e.length) return null;
  const id = `lane:${k}:${ri}`, n = rec.e.length, size = rec.e.reduce((t, x) => t + x.h.length, 0);
  const [p0, p1] = LXSEL && LXSEL.id === id ? [LXSEL.a, LXSEL.b] : size <= 3000 || S.laneAll === k ? [0, n - 1] : [0, Math.min(n, 5) - 1];
  const c = {kind: 'lex', lx: 'lane', r: k, lab: 'Lane', cite: laneCite(rec, p0, p1), ref: {lx: 'lane', r: k, e: ri, p0, p1}};
  return newRefClip(c, srcOf(c) || {ar: '', en: ''});
}
function laneAct(k, ri, rec) {
  const id = `lane:${k}:${ri}`, sel = LXSEL && LXSEL.id === id ? LXSEL : null, n = rec.e.length, size = rec.e.reduce((t, x) => t + x.h.length, 0), part = !(size <= 3000 || S.laneAll === k) && n > 5;
  const used = usedIn(`lex:lane:${k}:${ri}`);
  return `<div class="lxact"><button class="tool2 q sm" data-lxa="copy" data-lxid="${id}">Copy with citation</button><span class="cbgrp"><button class="tool2 q sm" data-lxa="save" data-lxid="${id}">Save</button><button class="tool2 q sm" data-lxa="colpick" data-lxid="${id}" aria-label="Choose a collection" title="Choose a collection">▾</button></span><button class="tool2 q sm" data-lxa="add" data-lxid="${id}">Add to lecture</button>
    <span class="lxselnote">${sel ? `${sel.b - sel.a + 1} entr${sel.b > sel.a ? 'ies' : 'y'} chosen. <button class="lnk" data-lxa="clear" data-lxid="${id}">Use the whole entry</button>` : part ? 'These take the first entries shown. Tap entries to choose others.' : n > 1 ? 'Tap an entry to take only part.' : ''}</span>${used.length ? `<span class="usedin">Used in ${blLinks(used)}</span>` : ''}</div>`;
}
function lexClip(key, r, ei) {
  if (key === 'lane') return laneClip(r, ei);
  const d = LX.sh[key + ':' + r], e = d && d.e[ei]; if (!e) return null;
  const [p0, p1] = lxRange(key, r, ei, e), c = {kind: 'lex', lx: key, r, lab: lexM(key).short, cite: lxCite(key, e), ref: {lx: key, r, e: ei, p0, p1}};   // lab and cite: for when the index is not loaded yet
  return newRefClip(c, srcOf(c) || {ar: '', en: ''});
}
function lexSrc(r) {   // srcOf for a lexicon passage
  if (r.lx === 'lane') { const recs = laneRecs(r.r); if (recs === null) return null; const rec = recs && recs[r.e]; if (!rec) return false; const xs = rec.e.slice(r.p0 || 0, (r.p1 == null ? rec.e.length - 1 : r.p1) + 1); return xs.length ? {ar: '', en: xs.map(laneTxt).join('\n')} : false; }
  const d = lexShard(r.lx, r.r); if (d === null) return null; const e = d && d.e[r.e]; if (!e) return false;
  const a = r.p0 || 0, b = r.p1 == null ? e.P.length - 1 : r.p1, ps = e.P.slice(a, b + 1); if (!ps.length) return false;
  return {ar: ps.map(([, h]) => lxPlain(h)).join('\n'), en: e.en ? e.en.slice(a, b + 1).filter(Boolean).join('\n') : ''};
}
const lexLab = c => { const m = lexM(c.lx); return `${m.short && m.short !== c.lx ? m.short : c.lab || c.lx} · root ${rootDisp(c.r || '')}`; };
const lexPartLab = c => { const r = c.ref || {}, L = r.lx === 'lane', recs = L && laneRecs(r.r), d = !L && LX.sh[r.lx + ':' + r.r], n = L ? recs && recs[r.e] && recs[r.e].e.length : d && d.e[r.e] && d.e[r.e].P.length, w = L ? 'entr' : 'paragraph';
  return n && (r.p0 > 0 || r.p1 < n - 1) ? (r.p0 === r.p1 ? `${w}${L ? 'y' : ''} ${r.p0 + 1}` : `${w}${L ? 'ies' : 's'} ${r.p0 + 1}–${r.p1 + 1}`) + ` of ${n}` : ''; };
function lexCiteLine(c) {
  const r = c.ref || {};
  if (r.lx === 'lane') { const recs = laneRecs(r.r), rec = recs && recs[r.e]; return rec ? laneCite(rec, r.p0 || 0, r.p1 == null ? rec.e.length - 1 : r.p1) : c.cite || 'Lane, An Arabic-English Lexicon.'; }
  const d = LX.sh[r.lx + ':' + r.r], e = d && d.e[r.e];
  const base = e ? lxCite(r.lx, e) : c.cite || `${lexM(r.lx).title_tr || r.lx}, root ${rootDisp(r.r || '')}.`;
  return base.replace(/\.$/, '') + (e && e.h && rnorm(e.h) !== r.r ? `, s.v. ${e.h}` : '') + '. Arabic text: OpenITI, CC BY-NC-SA 4.0' + (cEn(c) ? '. English: Comparative Tafseer (AI translation, not yet reviewed)' : '');
}
const lexPath = c => 'root/' + rootSlug(c.r || (c.ref || {}).r || '') + '/lexicon?lx=' + (c.lx || (c.ref || {}).lx);

/* the "Meaning & lexicons" tab */
function lexGuide(I) {
  const g = I.guide || [], li = g.map(([t, x]) => `<li><b>${esc(t)}.</b> ${esc(x)}</li>`).join('');
  if (S.lexGuideOff) return `<p class="lxgshow"><button class="lnk" data-lxguide="1">How to use these lexicons</button></p>`;
  if (PH()) return `<div class="lxtipbox" role="note"><b>How to use these lexicons</b><ol>${li}</ol><button class="tool2 q sm" data-lxguide="0">Got it</button></div>`;
  return `<details class="lxguide" open data-lxgd><summary>How to use these lexicons</summary><ol>${li}</ol><p class="sub">Tags on each card say what it is good for. <button class="lnk" data-lxguide="0">Hide this guide</button></p></details>`;
}
function lexGap(key, k) {   // why a lexicon has no entry, when that is known
  const m = lexM(key), g = (m.gaps || {})[k];
  if (g && m.gapText && m.gapText[g]) return m.gapText[g];
  if (k.length === 4 && m.quadGap) return m.quadGap;
  return '';
}
function lexSwitch(k) {   // a row of chips under the tabs, for the lexicons that have this root, with the length of each entry
  const I = lexIdx(), have = lexHave(k); if (!I || !have || !have.length) return '';
  const chip = x => `<button type="button" class="lxchip" data-lxgo="${x}"><b>${esc(x === 'lane' ? 'Lane' : lexM(x).short)}</b><small>${x === 'lane' ? 'English' : `${Math.abs(lexW(I, x, k)).toLocaleString()} w`}</small></button>`;
  return `<nav class="lxsw" id="lxSw" aria-label="Jump to a lexicon"><span class="lxswl">Jump to</span>${have.map(chip).join('')}</nav>`;
}
function lexNot(k, have, I) {   // the lexicons without this root, quietly, with the reason when it is known
  const le = laneIdx(), lw = ((le && le.roots) || {})[k], not = (I.order || []).filter(x => !have.includes(x));
  return not.length ? `<p class="lxnot">Not in this lexicon: ${not.map(x => { const why = (x === 'lane' ? (lw ? '' : 'Lane may file this root under another spelling, especially with hamza or a weak letter') : lexGap(x, k)).replace(/\.$/, ''); return `<span>${esc(x === 'lane' ? 'Lane' : lexM(x).short)}</span>${why ? ` <small>(${esc(why)})</small>` : ''}`; }).join('; ')}.</p>` : '';
}
function lexHead(key, m, w, en) {
  const tl = key === 'lane' ? 'English' : en ? `<span class="trl st-${esc(en)}">English: ${esc(STLAB[en] || en)}</span>` : '<span class="trl st-none">Arabic only · English not yet available</span>';
  return `<div class="lxh"><h3><span class="lxtr">${esc(m.title_tr)}</span> <span class="lxar" lang="ar" dir="rtl">${esc(m.title_ar)}</span></h3>
    <p class="lxby">${esc(m.title_en)} · ${esc(m.author)} <span class="lxd">(${esc(m.died)})</span></p>
    <p class="lxtags">${(m.tags || []).map((t, i) => `<span class="lxtag${i === 0 ? ' t0' : ''}">${esc(t)}</span>`).join('')}</p>
    <p class="lxtip">${esc(m.tip)}</p>
    <p class="lxmeta">${w ? `<span>${lxTime(w)}</span>` : ''}<span>${tl}</span><a class="lnk" href="${hrefOf('sources/' + key)}">About this lexicon</a></p></div>`;
}
function laneCard(k) {
  const m = lexM('lane'), le = laneIdx(), d = le && (le.roots || {})[k] && LN.sh[(le.roots[k] || [])[0]];
  const w = d && d[k] ? d[k].reduce((n, r) => n + r.e.reduce((x, y) => x + (y.h.replace(/<[^>]+>/g, ' ').match(/\S+/g) || []).length, 0), 0) : 0;
  const lt = w ? `${w.toLocaleString()} words · about ${Math.max(1, Math.round(w / 200))} min to read` : '';
  return `<article class="lxcard" id="lx-lane" data-lx="lane">${lexHead('lane', m, 0, '').replace('<p class="lxmeta">', `<p class="lxmeta">${lt ? `<span>${lt}</span>` : ''}`)}<p class="lnsrc"><button class="tool2 q sm" data-lanesrc aria-pressed="${!S.laneSrc}">${S.laneSrc ? 'Show' : 'Hide'} source codes <small>(S, K, Msb…)</small></button></p><div class="lane${S.laneSrc ? ' nosrc' : ''}">${laneBlock(k)}</div></article>`;
}
function lexCard(key, k, I) {
  const m = lexM(key), d = lexShard(key, k), w = lexW(I, key, k);
  const en = d && (d.e.find(x => x.en) || {}).st;
  const head = lexHead(key, m, w, en);
  if (d === null) return `<article class="lxcard" id="lx-${key}" data-lx="${key}">${head}${loading('the entry')}</article>`;
  if (!d) return `<article class="lxcard" id="lx-${key}" data-lx="${key}">${head}<p class="sub">This entry could not be loaded. <button class="lnk" data-lxretry="${key}">Try again</button></p></article>`;
  const hasEn = d.e.some(x => x.en), lang = hasEn && (S.lexLang || {})[key] === 'ar' ? 'ar' : hasEn ? 'en' : 'ar';
  const tog = hasEn ? `<span class="cseg lxlang" role="group" aria-label="Language">${[['en', 'English'], ['ar', 'Arabic']].map(([x, l]) => `<button data-lxlang="${key}:${x}" aria-pressed="${lang === x}">${l}</button>`).join('')}</span>` : '';
  return `<article class="lxcard" id="lx-${key}" data-lx="${key}">${head}${tog}${d.e.map((e, ei) => lexEntry(key, k, d, e, ei, m, lang)).join('')}</article>`;
}
function lexEntry(key, k, d, e, ei, m, lang) {
  const id = `${key}:${k}:${ei}`, open = LXOPEN.has(id), long = lxLong(e), sel = LXSEL && LXSEL.id === id ? LXSEL : null;
  const n = !long || open ? e.P.length : lxPrevN(e), many = d.e.length > 1;
  const via = e.via ? `<p class="lxvia">This text is printed under <b lang="ar" dir="rtl">${esc(rootDisp(e.via))}</b>: ${esc(m.short)} treats this root in that entry.</p>` : '';
  const hw = many || via || (e.h && rnorm(e.h) !== k) ? `<p class="lxhw">${many ? `Entry ${ei + 1} of ${d.e.length} · ` : ''}headword <b lang="ar" dir="rtl">${esc(e.h)}</b> · ${esc(lxVolPage(key, e))}</p>` : '';
  const jump = e.J && e.n > 5000 ? lexJump(key, k, ei, e) : '';
  const en = lang === 'en' && e.en;
  const para = ([t, h], i) => { const on = sel && i >= sel.a && i <= sel.b, E = en && e.en[i];
    const ar = `<p class="lxp${t === 'v' ? ' lxv' : ''}${E ? ' lxsub' : ''}" lang="ar" dir="rtl">${lxQref(h)}</p>`;
    return `<div class="lxpw${on ? ' on' : ''}" id="lxp-${key}-${ei}-${i}" data-lxp="${id}:${i}">${E ? `<p class="lxen">${esc(E)}</p>` : en ? '<p class="lxen none">No English for this paragraph yet.</p>' : ''}${ar}</div>`; };
  const body = `<div class="lxbody${!open && long ? ' lxclip' : ''}">${e.P.slice(0, n).map(para).join('')}</div>`;
  const more = long ? `<button class="tool2 q lxmore" data-lxopen="${id}" aria-expanded="${open}">${open ? 'Show less' : `Show the whole entry <small>${lxTime(e.w)}</small>`}</button>` : '';
  const [a, b] = lxRange(key, k, ei, e), part = a > 0 || b < e.P.length - 1;
  const used = usedIn(`lex:${key}:${k}:${ei}`);
  const act = `<div class="lxact"><button class="tool2 q sm" data-lxa="copy" data-lxid="${id}">Copy with citation</button><span class="cbgrp"><button class="tool2 q sm" data-lxa="save" data-lxid="${id}" title="Save it in “${esc(lastCol().title)}”">Save</button><button class="tool2 q sm" data-lxa="colpick" data-lxid="${id}" aria-label="Choose a collection" title="Choose a collection">▾</button></span><button class="tool2 q sm" data-lxa="add" data-lxid="${id}" title="Add to “${esc(lec().title)}”">Add to lecture</button>
    <span class="lxselnote">${sel ? `${b - a + 1} paragraph${b > a ? 's' : ''} chosen. <button class="lnk" data-lxa="clear" data-lxid="${id}">Use the whole entry</button>` : part ? 'These take the opening shown. Tap paragraphs to choose others.' : e.P.length > 1 ? 'Tap a paragraph to take only part.' : ''}</span>${used.length ? `<span class="usedin">Used in ${blLinks(used)}</span>` : ''}</div>`;
  return `<section class="lxent" data-lxe="${id}">${via}${hw}${jump}${body}${more}${act}<p class="lcite">${esc(lxCite(key, e))}${e.h && rnorm(e.h) !== k ? ` (s.v. ${esc(e.h)})` : ''}</p></section>`;
}
function lxQref(h) {   // a small link to the ayah after each Qurʾan quotation whose place is known
  return h.replace(/<q class="lq" data-a="(\d+):(\d+)(?:-(\d+))?">([\s\S]*?)<\/q>/g, (x, s, a, b, inner) => surahInfo(+s) ? `<q class="lq" data-a="${s}:${a}" title="Qurʾan ${s}:${a}${b ? '–' + b : ''}">${inner}</q><a class="lqr" href="${hrefOf(ayP(+s, +a))}" dir="ltr">${s}:${a}${b ? '–' + b : ''}</a>` : x);
}
function lexJump(key, k, ei, e) {   // a jump list for very long entries: sub-headwords, figurative senses, additions, Qurʾan, hadith, poetry
  const g = {h: [], m: [], x: [], q: [], d: [], v: []}, seenQ = new Set();
  for (const [i, t, l] of e.J) { if (t === 'q') { if (seenQ.has(l)) continue; seenQ.add(l); } (g[t] || []).push([i, l]); }
  const b = (i, label, ar) => `<button class="lnk" data-lxj="${key}:${k}:${ei}:${i}">${ar ? `<span lang="ar" dir="rtl">${esc(label)}</span>` : esc(label)}</button>`;
  const rows = [['h', 'Words', x => b(x[0], x[1], 1)], ['m', 'Figurative senses', (x, j) => b(x[0], g.m.length > 1 ? `ومن المجاز ${j + 1}` : x[1], 1)], ['x', 'Al-Zabīdī’s additions', x => b(x[0], x[1], 1)],
    ['q', 'Qurʾan', x => b(x[0], x[1])], ['d', 'Hadith', (x, j) => b(x[0], String(j + 1))], ['v', 'Poetry', (x, j) => b(x[0], String(j + 1))]];
  const cap = {h: 30, q: 24, d: 16, v: 20};
  const out = rows.filter(([t]) => g[t].length).map(([t, l, f]) => `<div><b>${l}${g[t].length > (cap[t] || 99) ? ` <small>(first ${cap[t]} of ${g[t].length})</small>` : ''}</b>${g[t].slice(0, cap[t] || 99).map(f).join('')}</div>`);
  return out.length ? `<nav class="ljump lxjump" aria-label="Jump within ${esc(lexM(key).short)}">${out.join('')}</nav>` : '';
}
function lexFoot(I) {
  const o = I.openiti || {}, ed = LXK.map(x => `${lexM(x).short}: ${lexM(x).edition}`).join('; ');
  return `<p class="srcnote lxfoot">Arabic texts from the <a href="${esc(o.url || '')}" target="_blank" rel="noopener">OpenITI corpus</a> (KITAB project), <a href="${esc(o.licence_url || '')}" target="_blank" rel="noopener">${esc(o.licence || '')}</a>. Editions: ${esc(ed)}. Volume and page refer to these printed editions. Lane: Perseus Digital Library. <a href="${hrefOf('sources')}">Sources and licences</a></p>`;
}
function lexPanel(k) {
  const I = lexIdx(), have = lexHave(k); if (!I || !have) return loading('the lexicons');
  const cards = have.map(x => x === 'lane' ? laneCard(k) : lexCard(x, k, I)).join('');
  return `${lexGuide(I)}${have.length ? lexNot(k, have, I) : '<p>None of the lexicons has an entry under this spelling. Roots with hamza or weak letters are sometimes filed under a related spelling.</p>'}<div class="lxcards">${cards}</div>${lexFoot(I)}`;
}
function lexStickTop() { const bar = $('#rootTabs'); if (!bar) return 0; const cs = getComputedStyle(bar); return (parseFloat(cs.top) || 0) + bar.offsetHeight; }
function lexAfter() {   // after a render of the lexicon tab: the switcher sits under the tab bar; keep a card you jumped to in place
  const top = lexStickTop() + 4; document.querySelectorAll('.lxent, .lxpw, .lent').forEach(el => { el.style.scrollMarginTop = top + 'px'; });
  const sw = $('#lxSw'); if (!sw) return; sw.scrollLeft = LXSWX;
  if (LXGO && Date.now() - LXGO.t < 4000) lexAlign(LXGO.key, false);
  if (ROOTLX && !LXGO) { const k = ROOTLX; ROOTLX = ''; LXGO = {key: k, t: Date.now()}; setTimeout(() => lexAlign(k, false), 30); }
  lexSpy();
}
function lexAlign(key, smooth) {
  const c = document.getElementById('lx-' + key); if (!c) return;
  const y = c.getBoundingClientRect().top + scrollY - lexStickTop() - 8;
  if (Math.abs(y - scrollY) > 2) window.scrollTo({top: y, behavior: smooth ? 'smooth' : 'auto'});
}
function lexSpy() {   // mark the chip of the card being read
  const sw = $('#lxSw'); if (!sw) return; const lim = sw.getBoundingClientRect().bottom + 20; let cur = null;
  document.querySelectorAll('.lxcard').forEach(c => { if (c.getBoundingClientRect().top <= lim) cur = c.dataset.lx; });
  if (LXGO && Date.now() - LXGO.t < 4000) cur = LXGO.key;
  sw.querySelectorAll('[data-lxgo]').forEach(b => { const on = b.dataset.lxgo === cur; if (on && b.getAttribute('aria-current') !== 'true' && sw.scrollWidth > sw.clientWidth) { const l = b.offsetLeft - sw.offsetLeft; if (l < sw.scrollLeft || l + b.offsetWidth > sw.scrollLeft + sw.clientWidth) sw.scrollTo({left: l - 16, behavior: 'smooth'}); } b.setAttribute('aria-current', String(on)); });
}
let lxSpyT = 0, LXSWX = 0;
document.addEventListener('scroll', e => { if (e.target && e.target.id === 'lxSw') LXSWX = e.target.scrollLeft; }, true);
addEventListener('scroll', () => { if (PAGE !== 'root') return; clearTimeout(lxSpyT); lxSpyT = setTimeout(lexSpy, 80); }, {passive: true});
['wheel', 'touchstart', 'keydown'].forEach(ev => addEventListener(ev, e => { if (LXGO && !(e.target.closest && e.target.closest('#lxSw'))) LXGO = null; }, {passive: true}));
function lexJumpTo(key, k, ei, i) {
  const id = `${key}:${k}:${ei}`, el0 = `lxp-${key}-${ei}-${i}`, go2 = () => { const el = document.getElementById(el0); if (!el) return; lexAfter(); el.scrollIntoView({block: 'start'}); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1600); };
  if (!document.getElementById(el0)) { LXOPEN.add(id); render(); setTimeout(go2, 40); } else go2();
}
document.addEventListener('toggle', e => { const d = e.target; if (d && d.matches && d.matches('[data-lxgd]') && !d.open) { S.lexGuideOff = true; save(); render(); } }, true);
document.addEventListener('click', e => {
  if (PAGE !== 'root') return;
  if (e.target.closest && e.target.closest('a')) return;
  const b = e.target.closest && e.target.closest('button');
  if (!b) {   // tap a paragraph to choose it (and tap another to choose the run between them)
    const p = e.target.closest && e.target.closest('[data-lxp]'); if (!p || !window.getSelection().isCollapsed) return;
    const parts = p.dataset.lxp.split(':'), i = +parts.pop(), id = parts.join(':');
    const X = LXSEL && LXSEL.id === id ? LXSEL : null;
    if (X && X.a === i && X.b === i) LXSEL = null;   // tapping the one chosen paragraph again lets it go
    else if (X) LXSEL = {id, a: Math.min(X.anchor, i), b: Math.max(X.anchor, i), anchor: X.anchor};
    else LXSEL = {id, a: i, b: i, anchor: i};
    return render();
  }
  if (b.dataset.lxguide) { S.lexGuideOff = b.dataset.lxguide === '0'; save(); return render(); }
  if (b.dataset.lxgo) { LXGO = {key: b.dataset.lxgo, t: Date.now()}; lexAlign(b.dataset.lxgo, true); lexSpy(); const c = document.getElementById('lx-' + b.dataset.lxgo); if (c) { c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1400); } return; }
  if (b.dataset.lxopen) { const id = b.dataset.lxopen, card = b.closest('.lxent'); if (LXOPEN.has(id)) { LXOPEN.delete(id); render(); const c = document.querySelector(`[data-lxe="${CSS.escape(id)}"]`); if (c && c.getBoundingClientRect().top < 0) c.scrollIntoView({block: 'start'}); } else { LXOPEN.add(id); render(); } return; }
  if (b.dataset.lxj) { const [key, k, ei, i] = b.dataset.lxj.split(':'); return lexJumpTo(key, k, +ei, +i); }
  if (b.dataset.lxlang) { const [key, l] = b.dataset.lxlang.split(':'); S.lexLang = {...(S.lexLang || {}), [key]: l}; save(); return render(); }
  if (b.dataset.lxretry) { delete LX.sh[b.dataset.lxretry + ':' + rootFrom(ROOTQ)]; return render(); }
  if (b.dataset.lxa) {
    const [key, k, ei] = (b.dataset.lxid || '').split(':');
    if (b.dataset.lxa === 'clear') { LXSEL = null; return render(); }
    const c = lexClip(key, k, +ei); if (!c) return;
    if (b.dataset.lxa === 'copy') { copyText(clipText(c)).then(ok => toast(ok ? 'Copied with citation' : 'Copy failed: your browser blocked it')); return; }
    if (b.dataset.lxa === 'save') { LXSEL = null; return addClip(c, lastCol()); }
    if (b.dataset.lxa === 'colpick') { e.stopImmediatePropagation(); return colMenu(b.getBoundingClientRect(), c); }
    if (b.dataset.lxa === 'add') { LXSEL = null; const L = lec(); if (sections(L).length) { e.stopImmediatePropagation(); return secMenu(b.getBoundingClientRect(), {clip: c}); } return addClip(c, L); }
  }
});

/* ---------- passage keys, passage notes, backlinks ----------
   A passage is "s:sec:work:seg" (surah, first ayah of its section, work, segment); an ayah item is "s:a".
   Passage notes live in the same store as ayah notes (ct-notes), so sync, export and import carry them. */
const passKey = c => !c || !c.ref ? '' : c.kind === 'lex' ? `lex:${c.ref.lx}:${c.ref.r}:${c.ref.e}` : c.kind === 'phrase' ? phRange2(c.ref.s, c.ref.a, c.ref.w1, c.ref.w2) : c.kind === 'ayah' ? `${c.ref.s}:${c.ref.a}` : c.ref.t && c.ref.seg != null ? `${c.ref.s}:${c.ref.sec}:${c.ref.t}:${c.ref.seg}` : '';
const isAyahKey = k => /^\d{1,3}:\d{1,3}$/.test(k), isPassKey = k => /^\d{1,3}:\d{1,3}:[a-z_0-9]{1,20}:\d{1,4}$/.test(k);
function pnEditor(k) {   // the note on one passage, in the same editor as every other note
  return `<div class="pnedit">${noteEd(k, {rows: 3, on: noteOn(k), label: 'Note on this passage', ph: 'Only you see this. It stays with this passage wherever it appears, and goes with it into lectures.'})}<p class="srcnote">Saved as you type.${NOTES[k] ? ` <button class="lnk" data-pndel="${k}">Delete note</button>` : ''} <button class="lnk" data-pnopen="${k}">Close</button></p></div>`;
}
const tafName = k => (REG(k) || {}).name || k;
const noteOn = k => { const p = phParse(k); if (p) { const A = META[p.s] && META[p.s].ayat[p.a - 1]; return `on these words: <span lang="ar" dir="rtl">${esc(A ? phAr(A, p.w1, p.w2) : phRange(p.w1, p.w2))}</span>`; }
  if (isAyahKey(k)) return `on the ayah ${esc(k)}`; const q = k.split(':'); return `on ${esc(tafName(q[2]))}’s comment, ${esc(q[0])}:${esc(q[1])}`; };
const mdPlain = t => (t || '').replace(/^#{1,3}\s+/gm, '').replace(/\*\*(.+?)\*\*/g, '$1').trim();
function itemNotes(c) {   // every note that belongs with a lecture item: its own, and the notes on the passage, words or ayah it uses
  const out = []; if (c.note && c.note.trim()) out.push({on: 'on this lecture item', t: c.note});
  if (!c.ref) return out; const r = c.ref;
  if (c.kind === 'phrase') phNotes(r.s, r.a).filter(p => p.w1 === r.w1 && p.w2 === r.w2).forEach(p => out.push({on: 'on these words', t: (p.t ? p.t + '\n' : '') + p.b}));
  else if (c.kind === 'ayah') { const k = `${r.s}:${r.a}`; if ((NOTES[k] || '').trim()) out.push({on: 'on the ayah', t: NOTES[k]}); }
  else { const pk = passKey(c); if (pk && (NOTES[pk] || '').trim()) out.push({on: `on ${tafName(r.t)}’s comment`, t: NOTES[pk]}); }
  return out;
}
const itemNoteText = c => itemNotes(c).map((n, i, a) => (a.length > 1 ? `(${n.on.replace(/^on /, '')}) ` : '') + mdPlain(n.t)).join('\n\n');
const rowKey = (key, s, k) => `${M.n}:${s.ayat[0]}:${key}:${k}`;
function rowExtras(key, s, k) {   // note marker, inline editor and "Used in" for one tafsir row
  const pk = rowKey(key, s, k), has = !!(NOTES[pk] || '').trim(), open = S.pnOpen === pk, used = usedIn(pk);
  if (!has && !open && !used.length) return '';
  return `<div class="rx">${has || open ? `<button class="pnm" data-pnopen="${pk}" aria-expanded="${open}" title="${has ? 'Your note on this passage' : 'Close the note'}" aria-label="Note on this passage">✎ Note</button>` : ''}${open ? pnEditor(pk) : ''}${used.length ? `<span class="usedin">Used in ${blLinks(used)}</span>` : ''}</div>`;
}
let BL = null;   // backlinks: passage key -> [{l: list, c: item}], rebuilt only after lectures change
function blIndex() {
  if (BL) return BL; BL = {};
  for (const l of LEC.list) for (const c of l.clips) { const k = passKey(c); if (k) (BL[k] ||= []).push({l, c}); }
  return BL;
}
const usedIn = k => blIndex()[k] || [];
const blLinks = xs => { const seen = new Set(); return xs.filter(x => !seen.has(x.l.id) && seen.add(x.l.id)).map(x => `<button class="lnk bl" data-bl="${esc(x.l.id)}|${esc(x.c.id)}">${esc(x.l.title)}${isColl(x.l) ? ' <small>(collection)</small>' : ''}</button>`).join(', '); };
function alsoIn(c, L) { const xs = usedIn(passKey(c)).filter(x => x.l !== L); return xs.length ? `<p class="usedin">Also in ${blLinks(xs)}</p>` : ''; }
function ayahUses(A) {   // items from this ayah (the ayah itself, or a passage whose section covers it)
  const out = [], ix = blIndex(), covers = (t, sec) => { const x = M.index[t]; return x && x.secs.some(a => a[0] === sec && a.includes(A.n)); };
  for (const k in ix) { const p = k.split(':'); if (+p[0] !== M.n) continue; if (p.length <= 3 ? +p[1] === A.n : covers(p[2], +p[1])) out.push(...ix[k]); }
  return out;
}
function passNotesFor(A) {   // passage notes whose section covers this ayah
  return Object.keys(NOTES).filter(k => isPassKey(k) && (NOTES[k] || '').trim()).map(k => k.split(':')).filter(([s, sec, t]) => +s === M.n && M.index[t] && M.index[t].secs.some(a => a[0] === +sec && a.includes(A.n)));
}
function hlItem() {   // after opening a lecture or collection from a backlink: show the item
  if (!S.hl) return; const el = document.querySelector(`[data-cid="${CSS.escape(S.hl)}"]`); S.hl = null; if (!el) return;
  el.classList.add('flash'); setTimeout(() => el.scrollIntoView({block: 'center', behavior: 'smooth'}), 60); setTimeout(() => el.classList.remove('flash'), 2600);
}
function setNote(k, v) { NOTES[k] = v; if (!(v || '').trim()) delete NOTES[k]; NOTE_TS[k] = Date.now(); store('ct-notes', NOTES); store('ct-notes-ts', NOTE_TS); SYNC.mark('n', k); PHIX = null; }

/* ---------- notes on part of an ayah ("phrase notes") ----------
   Select a run of words in the Arabic of the ayah (click, then shift-click or drag; on a phone, long-press then tap or slide),
   then note it, collect it or add it to a lecture. Any number of notes can sit on any run of words, overlapping or on exactly
   the same words: each note is its own key "s:a:w1-w2:id" (word positions, 1-based, in reading order; id unique per note) in the
   same store as ayah and passage notes, so sync, export and import carry each one separately, and deleting one never touches
   another. Its value is JSON {t: title, b: text, c: created, u: updated, o: order}. A phrase item is a reference
   {kind: 'phrase', ref: {s, a, w1, w2, tr}}: it shows the Arabic words, their word-by-word English and the translation. */
const phKey = (s, a, w1, w2, id) => `${s}:${a}:${w1}-${w2}:${id}`;
const phNewId = () => (Date.now().toString(36).slice(-6) + Math.random().toString(36).slice(2, 5)).replace(/[^a-z0-9]/g, '');
const isPhraseKey = k => /^\d{1,3}:\d{1,3}:\d{1,3}-\d{1,3}:[a-z0-9]{4,12}$/.test(k);
const phParse = k => { const m = /^(\d+):(\d+):(\d+)-(\d+):([a-z0-9]+)$/.exec(k || ''); return m ? {s: +m[1], a: +m[2], w1: +m[3], w2: +m[4], id: m[5]} : null; };
const isNoteKey = k => isAyahKey(k) || isPassKey(k) || isPhraseKey(k);
const phRange2 = (s, a, w1, w2) => `${s}:${a}:${w1}-${w2}`;   // a range, for grouping and backlinks
function phRec(k) { const v = NOTES[k]; if (!v) return {t: '', b: ''}; try { const o = JSON.parse(v); if (o && typeof o === 'object') return {t: '', b: '', ...o}; } catch (e) {} return {t: '', b: String(v)}; }
function phSave(k, patch) {   // title, text or order of one phrase note; a note with neither title nor text is removed
  const r = {...phRec(k), ...patch}, now = Date.now(); r.c ||= now; r.u = now;
  if (!(r.b || '').trim() && !(r.t || '').trim()) { if (NOTES[k]) setNote(k, ''); return; }
  setNote(k, JSON.stringify({t: (r.t || '').slice(0, 200), b: (r.b || '').slice(0, 19000), c: r.c, u: r.u, ...(r.o != null ? {o: r.o} : {})}));
}
const phText = k => isPhraseKey(k) ? phRec(k).b : NOTES[k] || '';
let PHIX = null, markT = null;
function markRefresh() {   // after typing a note on some words: underline them in the ayah without redrawing the page
  if (!reading()) return; const A = M.ayat[S.ayah - 1], el = $('#ayahAr'), h = ayahArabic(A); if (el._h !== h) { el.innerHTML = h; el._h = h; }
  const pw = document.querySelector('#view .pwords'); if (pw) { const t = document.createElement('div'); t.innerHTML = phWords(); const n = t.querySelector('.pwords'); if (n) pw.replaceWith(n); }
  $('#studyBtn').classList.toggle('dot', !!(NOTES[noteKey()] || '').trim() || phNotes(M.n, A.n).length > 0); pselPaint();
}
const phOrd = (x, y) => x.w1 - y.w1 || x.w2 - y.w2 || (x.o ?? x.c ?? 0) - (y.o ?? y.c ?? 0) || (x.c || 0) - (y.c || 0) || x.id.localeCompare(y.id);
function phIndex() {   // "s:a" -> [{k, s, a, w1, w2, id, t, b, c, o}], by start word, end word, then order
  if (PHIX) return PHIX; PHIX = {};
  for (const k of Object.keys(NOTES)) { if (!isPhraseKey(k) || !NOTES[k]) continue; const p = phParse(k), r = phRec(k); if (!(r.b || '').trim() && !(r.t || '').trim()) continue; (PHIX[`${p.s}:${p.a}`] ||= []).push({k, ...p, t: r.t || '', b: r.b || '', c: r.c || 0, o: r.o}); }
  for (const v of Object.values(PHIX)) v.sort(phOrd);
  return PHIX;
}
const phNotes = (s, a) => phIndex()[`${s}:${a}`] || [];
const phWordsOf = (A, w1, w2) => A && A.w ? A.w.slice(w1 - 1, w2) : [];
const phAr = (A, w1, w2) => phWordsOf(A, w1, w2).map(x => x[0]).join(' ');
const phGl = (A, w1, w2) => phWordsOf(A, w1, w2).map(x => x[2]).filter(Boolean).join(' ');
const phRange = (w1, w2) => w1 === w2 ? `word ${w1}` : `words ${w1}–${w2}`;
function phMarks(A) {   // for each word (0-based): the phrase notes that cover it
  const out = []; if (!M || !A) return out;
  for (const p of phNotes(M.n, A.n)) for (let i = p.w1; i <= p.w2; i++) (out[i - 1] ||= []).push(p);
  return out;
}
const phLine = p => (p.t ? p.t + ': ' : '') + snip(p.b, 80);
const snip = (t, n = 110) => { t = (t || '').replace(/^#+\s*/gm, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
function wAttrs(A, i, mk) {   // class and title for word i: noted (underlined), selected
  const ps = mk[i];   // the selection is painted afterwards (pselPaint), so redrawing never disturbs a highlight
  return `${ps ? ' pmk' + (ps.length > 2 ? ' pmk3' : ps.length > 1 ? ' pmk2' : '') : ''}"${ps ? ` data-pmk="${ps.length}" title="${esc((ps.length > 1 ? ps.length + ' notes here\n' : '') + ps.map(p => '• ' + phLine(p)).join('\n'))}"` : ''}`;
}
/* the words currently selected */
let PSEL = null;   // {s, a, anchor, w1, w2, soft}: soft = only an anchor for a later shift-click, not shown
function pselPaint() {
  const on = PSEL && !PSEL.soft && M && PSEL.s === M.n && PSEL.a === S.ayah;
  document.querySelectorAll('#ayahAr [data-w], .pwl [data-w]').forEach(el => { const i = +el.dataset.w + 1; el.classList.toggle('psel', !!on && i >= PSEL.w1 && i <= PSEL.w2); });
}
function pselClear(keepBar) { if (!PSEL) return; PSEL = null; pselPaint(); if (!keepBar && CLIP && CLIP.kind === 'phrase') $('#clipbar').hidden = true; }
function pselSet(anchor, j, bar = true) {
  const w1 = Math.min(anchor, j), w2 = Math.max(anchor, j); PSEL = {s: M.n, a: S.ayah, anchor, w1, w2, soft: false}; pselPaint(); $('#pop').hidden = true;
  if (bar) phraseBar();
}
function pselRect() {
  const els = [...document.querySelectorAll('#ayahAr .psel')]; if (!els.length) return $('#ayahAr').getBoundingClientRect();
  const rs = els.map(e => e.getBoundingClientRect()); return {left: Math.min(...rs.map(r => r.left)), right: Math.max(...rs.map(r => r.right)), top: Math.min(...rs.map(r => r.top)), bottom: Math.max(...rs.map(r => r.bottom)), get width() { return this.right - this.left; }};
}
function phraseClip(s, a, w1, w2) { const c = {kind: 'phrase', s, a, ref: {s, a, w1, w2, tr: trSel()[0] || 'sahih'}}; return newRefClip(c, srcOf(c) || {ar: '', en: ''}); }
function phraseBar(rect) { if (!PSEL || !M) return; const c = phraseClip(PSEL.s, PSEL.a, PSEL.w1, PSEL.w2); clipBar(c, rect || pselRect()); }
function phNew(s, a, w1, w2) { return phKey(s, a, w1, w2, phNewId()); }   // a new, still empty note on these words
function phMoveTo(k, w1, w2) {   // change the words of a note, keeping its text, title and id
  const p = phParse(k); if (!p) return k; const nk = phKey(p.s, p.a, w1, w2, p.id); if (nk === k) return k; const r = phRec(k);
  if (NOTES[k]) { setNote(nk, JSON.stringify({...r, u: Date.now()})); setNote(k, ''); } if (S.phOpen === k) S.phOpen = nk; PHC[nk] = true; return nk;
}
function phNotesPop(list, rect, head) {   // a list of notes to choose from (a marked word, or the words chosen)
  const p = $('#pop'), A = M.ayat[S.ayah - 1]; p.classList.add('wpop');
  p.innerHTML = `${PH() ? '<span class="grab" aria-hidden="true"></span>' : ''}<div class="pphs"><b>${esc(head || (list.length === 1 ? 'Your note here' : list.length + ' notes here'))}</b>${list.map(n => `<button class="pphb" data-phopen="${n.k}"><span lang="ar" dir="rtl">${esc(phAr(A, n.w1, n.w2))}</span> <small class="pphr">${phRange(n.w1, n.w2)}</small>${n.t ? `<em>${esc(n.t)}</em>` : ''}<small>${esc(snip(n.b, 80)) || '<i>No text yet</i>'}</small></button>`).join('')}</div>`;
  p.hidden = false;
  if (!PH()) { p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, rect.left + rect.width / 2 - p.offsetWidth / 2)) + 'px'; p.style.top = (rect.bottom + 8 + p.offsetHeight > innerHeight ? Math.max(8, rect.top - p.offsetHeight - 8) : rect.bottom + 8) + 'px'; }
}
const phOver = (s, a, w1, w2) => phNotes(s, a).filter(p => p.w1 <= w2 && p.w2 >= w1);
const phSame = (s, a, w1, w2) => phNotes(s, a).filter(p => p.w1 === w1 && p.w2 === w2);
/* open the note on these words in Study › Notes */
function openPhraseNote(k, focus = true) {
  const p = phParse(k); if (!p) return; S.studyOpen = true; S.lecOpen = false; S.study = 'notes'; S.phOpen = k; PHC[k] = true;
  if (PAGE || !M || M.n !== p.s || S.ayah !== p.a) { nav(ayP(p.s, p.a)); waitFor(() => reading() && M.n === p.s && S.ayah === p.a).then(ok => ok && openPhraseNote(k, focus)); return; }
  render(); setTimeout(() => { const d = document.querySelector(`#study [data-phk="${k}"]`); if (d) { d.open = true; d.scrollIntoView({block: 'nearest'}); } const ta = document.querySelector(`#study textarea[data-pnk="${k}"]`); if (ta && focus) ta.focus({preventScroll: true}); }, 60);
}
function jumpToWords(k) {   // show the words of a phrase note in the ayah
  const p = phParse(k); if (!p) return;
  if (PH()) { S.studyOpen = false; dropLayer('study'); }
  if (M && M.n === p.s && S.ayah === p.a) { if (PH()) render(); } else { nav(ayP(p.s, p.a)); }
  setTimeout(() => { PSEL = {s: p.s, a: p.a, anchor: p.w1, w1: p.w1, w2: p.w2, soft: false}; pselPaint(); const els = [...document.querySelectorAll('#ayahAr .psel')];
    if (els[0]) { els[0].scrollIntoView({block: 'center', behavior: 'smooth'}); els.forEach(e => { e.classList.add('pflash'); setTimeout(() => e.classList.remove('pflash'), 1800); }); } }, M && M.n === p.s && S.ayah === p.a ? 80 : 800);
}
const PHC = {};   // phrase note open/closed in the outline
/* a light editor for notes: headings, lists and bold, a preview, and Expand for long notes */
function mdHTML(t) {
  const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])_([^_\n]+?)_(?=$|[\s).,;:!?])/g, '$1<i>$2</i>');
  const out = []; let list = null, para = [];
  const flush = () => { if (para.length) { out.push(`<p dir="auto">${para.map(inl).join('<br>')}</p>`); para = []; } if (list) { out.push(`<${list.t}>${list.items.map(x => `<li dir="auto">${inl(x)}</li>`).join('')}</${list.t}>`); list = null; } };
  for (const line of (t || '').split('\n')) {
    let m;
    if ((m = /^(#{1,3})\s+(.*)$/.exec(line))) { flush(); out.push(`<h${m[1].length + 3} dir="auto">${inl(m[2])}</h${m[1].length + 3}>`); continue; }
    if ((m = /^\s*(?:[-*•])\s+(.*)$/.exec(line)) || (m = /^\s*\d+[.)]\s+(.*)$/.exec(line))) { const tp = /^\s*\d/.test(line) ? 'ol' : 'ul'; if (para.length) { const l = list; list = null; flush(); list = l; } if (list && list.t !== tp) flush(); (list ||= {t: tp, items: []}).items.push(m[1]); continue; }
    if (!line.trim()) { flush(); continue; }
    if (list) flush(); para.push(line);
  }
  flush(); return out.join('') || '<p class="sub">Nothing written yet.</p>';
}
const mdHeads = t => (t || '').split('\n').map((l, i) => [l, i]).filter(([l]) => /^#{1,3}\s+\S/.test(l)).map(([l, i]) => ({lv: /^#+/.exec(l)[0].length, t: l.replace(/^#+\s+/, ''), line: i}));
function noteEd(k, o = {}) {   // toolbar, text box (data-pnk) and preview
  const v = o.val != null ? o.val : phText(k), id = o.id || 'ne-' + k.replace(/[^a-z0-9]/gi, '-');
  return `<div class="ned${o.big ? ' big' : ''}" data-nek="${esc(k)}"><div class="ntb" role="toolbar" aria-label="Formatting"><button type="button" data-nmd="h" title="Heading (starts the line with ##)" aria-label="Heading">H</button><button type="button" data-nmd="b" title="Bold (**like this**)" aria-label="Bold"><b>B</b></button><button type="button" data-nmd="ul" title="Bulleted list">• List</button><button type="button" data-nmd="ol" title="Numbered list">1. List</button><span class="spacer"></span><button type="button" data-nprev aria-pressed="false">Preview</button>${o.big || o.noexp ? '' : `<button type="button" data-nexp="${esc(k)}" title="Open a large editor for long notes">Expand</button>`}</div>${o.on ? `<p class="non">Note · <span>${o.on}</span></p>` : ''}
    <textarea${o.boxId ? ` id="${o.boxId}"` : ` id="${id}"`} class="note${o.cls ? ' ' + o.cls : ''}" ${o.attr || (o.nk ? `data-nk="${esc(k)}"` : `data-pnk="${esc(k)}"`)} dir="auto" maxlength="20000" rows="${o.rows || 4}" placeholder="${esc(o.ph || 'Your note. Only you see it.')}" aria-label="${esc(o.label || 'Your note')}">${esc(v)}</textarea><div class="nprev" hidden></div></div>`;
}
function mdAct(ta, act) {   // apply a toolbar action to the selected lines or words
  const v = ta.value, a = ta.selectionStart, b = ta.selectionEnd;
  if (act === 'b') { const sel = v.slice(a, b) || 'bold text'; ta.setRangeText(`**${sel}**`, a, b, 'end'); if (a === b) { ta.selectionStart = a + 2; ta.selectionEnd = a + 2 + sel.length; } }
  else {
    const ls = v.lastIndexOf('\n', a - 1) + 1, le = v.indexOf('\n', b); const end = le < 0 ? v.length : le, lines = v.slice(ls, end).split('\n');
    const pre = act === 'h' ? '## ' : act === 'ul' ? '- ' : null, re = act === 'h' ? /^#{1,3}\s+/ : act === 'ul' ? /^\s*[-*•]\s+/ : /^\s*\d+[.)]\s+/;
    const all = lines.every(l => re.test(l)), nl = lines.map((l, i) => all ? l.replace(re, '') : (pre || `${i + 1}. `) + l.replace(/^#{1,3}\s+|^\s*[-*•]\s+|^\s*\d+[.)]\s+/, ''));
    ta.setRangeText(nl.join('\n'), ls, end, 'select');
  }
  ta.focus(); ta.dispatchEvent(new Event('input', {bubbles: true}));
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-nmd],[data-nprev],[data-nexp],[data-nout]'); if (!b) return;
  const ed = b.closest('.ned') || $('#noteDlg .ned'), ta = ed && ed.querySelector('textarea'); e.stopPropagation();
  if (b.dataset.nmd && ta) { if (ed.classList.contains('pv')) mdPrev(ed, false); return mdAct(ta, b.dataset.nmd); }
  if (b.hasAttribute('data-nprev') && ed) return mdPrev(ed, !ed.classList.contains('pv'));
  if (b.dataset.nexp) return noteExpand(b.dataset.nexp);
  if (b.dataset.nout != null && ta) return taGoLine(ta, +b.dataset.nout);
}, true);
function mdPrev(ed, on) { const ta = ed.querySelector('textarea'), pv = ed.querySelector('.nprev'), b = ed.querySelector('[data-nprev]'); ed.classList.toggle('pv', on); pv.hidden = !on; if (on) pv.innerHTML = mdHTML(ta.value); if (!ed.classList.contains('big') || PH()) ta.hidden = on; if (b) b.setAttribute('aria-pressed', on); }
function taGoLine(ta, line) {   // put the caret on a line of a long note and scroll it into view
  const v = ta.value.split('\n'), pos = v.slice(0, line).reduce((n, l) => n + l.length + 1, 0);
  const m = document.createElement('div'), cs = getComputedStyle(ta);
  for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'paddingLeft', 'paddingRight', 'paddingTop', 'borderLeftWidth', 'borderRightWidth', 'boxSizing', 'direction']) m.style[p] = cs[p];
  Object.assign(m.style, {position: 'absolute', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', width: ta.clientWidth + 'px', top: '0', left: '-9999px'});
  m.textContent = ta.value.slice(0, pos); const mk = document.createElement('span'); mk.textContent = '\u200b'; m.appendChild(mk); document.body.appendChild(m);
  const y = mk.offsetTop; m.remove(); ta.focus({preventScroll: true}); ta.setSelectionRange(pos, pos); ta.scrollTop = Math.max(0, y - 24);
}
/* Expand: a large, focused editor (full screen on a phone) with an outline of the note's headings */
function noteTitle(k) {
  const p = phParse(k), m = p && META[p.s], A = m && m.ayat[p.a - 1];
  if (p) return {h: (phRec(k).t ? phRec(k).t + ' · ' : '') + `Note on ${phRange(p.w1, p.w2)} of ${sName(p.s)} ${p.s}:${p.a}`, ar: A ? phAr(A, p.w1, p.w2) : '', gl: A ? phGl(A, p.w1, p.w2) : ''};
  if (isAyahKey(k)) return {h: `Note on ${sName(+k.split(':')[0])} ${k}`};
  const q = k.split(':'); return {h: `Note on a passage of ${(REG(q[2]) || {}).name || q[2]} · ${sName(+q[0])} ${q[0]}:${q[1]}`};
}
function noteExpand(k) {
  let d = $('#noteDlg'); if (!d) { d = document.createElement('dialog'); d.id = 'noteDlg'; d.className = 'setdlg notedlg'; d.setAttribute('aria-labelledby', 'noteDlgT'); document.body.appendChild(d);
    d.addEventListener('close', () => { NOTEDLG = null; d.innerHTML = ''; render(); }); d.addEventListener('input', () => noteOutline()); }
  const T = noteTitle(k); NOTEDLG = k;
  d.innerHTML = `<div class="sethead"><div><h2 id="noteDlgT">${esc(T.h)}</h2>${T.ar ? `<p class="ndar" lang="ar" dir="rtl">${esc(T.ar)}</p><p class="ndgl">${esc(T.gl)}</p>` : ''}</div><form method="dialog"><button class="sx" aria-label="Close the large editor">✕</button></form></div>
    <div class="ndb"><nav class="nout" aria-label="Headings in this note"></nav>${noteEd(k, {big: true, id: 'noteBig', rows: 18, label: T.h, ph: 'Write as much as you need. Start a line with ## for a heading, - for a list, and wrap words in ** for bold. The headings appear on the left so you can move around a long note.'})}</div>
    <p class="srcnote ndfoot">Saved as you type. Up to 20,000 characters.${isPhraseKey(k) ? ` <button class="lnk" data-phjump="${esc(k)}">Show these words in the ayah</button>` : ''}</p>`;
  if (!d.open) d.showModal(); noteOutline(); setTimeout(() => { const ta = $('#noteBig'); if (ta) ta.focus(); }, 30);
}
let NOTEDLG = null;
function noteOutline() {
  const d = $('#noteDlg'), ta = d && d.querySelector('textarea'), nv = d && d.querySelector('.nout'); if (!ta || !nv) return;
  const hs = mdHeads(ta.value), pv = d.querySelector('.ned.pv .nprev'); if (pv) pv.innerHTML = mdHTML(ta.value);
  nv.innerHTML = hs.length ? `<p class="nouth">Outline</p><ol>${hs.map(h => `<li class="lv${h.lv}"><button class="lnk" data-nout="${h.line}">${esc(h.t)}</button></li>`).join('')}</ol>` : '<p class="nouth">Outline</p><p class="sub">Headings you write (## …) appear here.</p>';
}
/* My notes, as an outline of the ayah: the whole-ayah note, then each phrase note in word order, then passage notes */
function phraseOutline(A) {   // grouped by the words they cover; within a group, in the order you set (or the order you wrote them)
  const list = phNotes(M.n, A.n).slice(), open = phParse(S.phOpen);
  if (open && open.s === M.n && open.a === A.n && !list.some(p => p.k === S.phOpen)) { list.push({k: S.phOpen, ...open, t: '', b: '', c: Date.now() + 1e12}); list.sort(phOrd); }
  const hint = `<p class="srcnote phhint">To note part of the ayah, <b>just highlight the words</b> in the ayah${PH() ? ' (press and hold a word, then drag the handles)' : ' (drag across them)'} and choose <b>Note on these words</b>. Any words can have several notes, and notes can overlap.</p>`;
  const mv = S.phMove && phParse(S.phMove), mvBox = mv && mv.s === M.n && mv.a === A.n ? `<div class="phmove" role="status"><b>Changing the words of a note.</b> Highlight the new words in the ayah, then choose <b>Move the note here</b>. <button class="lnk" data-phmovex="1">Cancel</button></div>` : '';
  if (!list.length) return `<h4 class="nh">On parts of the ayah</h4>${mvBox}${hint}`;
  const groups = []; for (const p of list) { const g = groups[groups.length - 1]; if (g && g.w1 === p.w1 && g.w2 === p.w2) g.ns.push(p); else groups.push({w1: p.w1, w2: p.w2, ns: [p]}); }
  const many = list.length > 4;
  return `<h4 class="nh">On parts of the ayah <small>${list.length}</small></h4>${mvBox}<ol class="phlist">${groups.map(g => `<li class="phg"><div class="phgh"><span class="phar" lang="ar" dir="rtl">${esc(phAr(A, g.w1, g.w2))}</span><span class="phgl">${esc(phGl(A, g.w1, g.w2))}</span><small class="phr">${phRange(g.w1, g.w2)}${g.ns.length > 1 ? ` · ${g.ns.length} notes` : ''}</small></div>
    ${g.ns.map((p, j) => { const op = PHC[p.k] ?? (S.phOpen === p.k || !many), used = usedIn(phRange2(p.s, p.a, p.w1, p.w2));
      return `<details class="phn" data-phk="${p.k}"${op ? ' open' : ''}><summary><span class="phtt">${p.t ? esc(p.t) : '<i>Untitled note</i>'}</span>${!op && p.b ? `<span class="phsn">${esc(snip(p.b))}</span>` : ''}</summary>
      <input class="phti" data-pht="${p.k}" value="${esc(p.t || '')}" placeholder="Title (optional)" aria-label="Title of this note" maxlength="200">
      ${noteEd(p.k, {label: `Your note on ${phRange(p.w1, p.w2)}`, ph: 'Your note on these words. Headings (##), lists (-) and **bold** are kept.'})}
      <p class="phacts"><button class="lnk" data-phjump="${p.k}">Jump to the words</button> · <button class="lnk" data-phre="${p.k}">Change the words</button>${g.ns.length > 1 ? ` · <button class="lnk" data-phup="${p.k}"${j ? '' : ' disabled'} aria-label="Move this note up">↑ Up</button> <button class="lnk" data-phdn="${p.k}"${j < g.ns.length - 1 ? '' : ' disabled'} aria-label="Move this note down">↓ Down</button>` : ''}${NOTES[p.k] ? ` · <button class="lnk" data-phdel="${p.k}">Delete note</button>` : ''}${j === 0 && used.length ? ` · <span class="usedin">Used in ${blLinks(used)}</span>` : ''}</p></details>`; }).join('')}
    <p class="phadd"><button class="lnk" data-phadd="${phRange2(M.n, A.n, g.w1, g.w2)}">+ Another note on these words</button></p></li>`).join('')}</ol>${hint}`;
}
function phReorder(k, d) {   // move a note up or down among the notes on the same words
  const p = phParse(k), g = phSame(p.s, p.a, p.w1, p.w2), i = g.findIndex(x => x.k === k), j = i + d; if (i < 0 || j < 0 || j >= g.length) return;
  [g[i], g[j]] = [g[j], g[i]]; g.forEach((x, n) => { if (phRec(x.k).o !== n) phSave(x.k, {o: n}); });
}
document.addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('details.phn')) PHC[d.dataset.phk] = d.open; }, true);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-phjump],[data-phdel],[data-phn],[data-phopen],[data-phadd],[data-phup],[data-phdn],[data-phre],[data-phmovex]'); if (!b || b.disabled) return; e.stopPropagation();
  if (b.dataset.phjump) { const d = $('#noteDlg'); if (d && d.open) d.close(); return jumpToWords(b.dataset.phjump); }
  if (b.dataset.phdel) { if (!confirm('Delete this note? Other notes on the same words stay.')) return; setNote(b.dataset.phdel, ''); if (S.phOpen === b.dataset.phdel) S.phOpen = null; markRefresh(); return render(); }
  if (b.dataset.phn != null) { $('#pop').hidden = true; const i = +b.dataset.phn + 1; PSEL = {s: M.n, a: S.ayah, anchor: i, w1: i, w2: i, soft: false}; pselPaint(); return openPhraseNote(phNew(M.n, S.ayah, i, i)); }
  if (b.dataset.phopen) { $('#pop').hidden = true; return openPhraseNote(b.dataset.phopen); }
  if (b.dataset.phadd) { const [s1, a1, r] = b.dataset.phadd.split(':'), [w1, w2] = r.split('-').map(Number); return openPhraseNote(phNew(+s1, +a1, w1, w2)); }
  if (b.dataset.phup || b.dataset.phdn) { phReorder(b.dataset.phup || b.dataset.phdn, b.dataset.phup ? -1 : 1); return render(); }
  if (b.dataset.phre) { S.phMove = b.dataset.phre; const p = phParse(S.phMove); if (PH()) { S.studyOpen = false; dropLayer('study'); } render(); PSEL = {s: p.s, a: p.a, anchor: p.w1, w1: p.w1, w2: p.w2, soft: false}; pselPaint(); phraseBar(); toast('Highlight the new words, then choose “Move the note here”'); return; }
  if (b.dataset.phmovex) { S.phMove = null; return render(); }
}, true);
document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.pht) { phSave(e.target.dataset.pht, {t: e.target.value}); clearTimeout(markT); markT = setTimeout(markRefresh, 350); } });
/* choosing words: highlight them like any text (drag with the mouse; on a phone, press and hold, then drag the handles).
   The selection is read from the browser and snapped out to whole words. Shift-click is an extra way in on a desktop.
   A single tap on a word still opens its pop-up and never the phrase bar. */
const WSEL = '#ayahAr, .pwl';
function selWords() {   // {box, w1, w2, rect} for a selection inside the ayah, snapped to whole words; null otherwise
  const sel = window.getSelection(); if (!sel || sel.isCollapsed || !sel.rangeCount || !M || !reading()) return null;
  const r = sel.getRangeAt(0), el = n => n && (n.nodeType === 1 ? n : n.parentElement);
  const a = el(sel.anchorNode), f = el(sel.focusNode), box = a && a.closest(WSEL); if (!box || !f || f.closest(WSEL) !== box) return null;   // both ends in the same ayah
  const ws = [...box.querySelectorAll('[data-w]')].filter(w => { try { return r.intersectsNode(w) && (r.toString().trim() !== '' ); } catch (e) { return false; } });
  const hit = ws.filter(w => { const wa = w.matches('.pwc') ? w.querySelector('.wa') : w; if (!wa) return false; const t = document.createRange(); t.selectNodeContents(wa);   // only words whose Arabic is touched
    return r.compareBoundaryPoints(Range.END_TO_START, t) < 0 && r.compareBoundaryPoints(Range.START_TO_END, t) > 0; });
  if (!hit.length) return null; const ix = hit.map(w => +w.dataset.w + 1);
  return {box, w1: Math.min(...ix), w2: Math.max(...ix), rect: r.getBoundingClientRect()};
}
let wselT = null, WSUP = 0, WSELK = '';
function wselCheck() {
  const x = selWords(); if (!x) return;
  const key = `${M.n}:${S.ayah}:${x.w1}-${x.w2}`; if (key === WSELK && !$('#clipbar').hidden) return; WSELK = key;
  PSEL = {s: M.n, a: S.ayah, anchor: x.w1, w1: x.w1, w2: x.w2, soft: false}; pselPaint(); $('#pop').hidden = true;
  document.querySelectorAll(`${WSEL.split(',').map(q => q + ' .psel').join(',')}`).forEach(e => { e.classList.remove('pflash'); void e.offsetWidth; e.classList.add('pflash'); });
  phraseBar(x.rect.width ? x.rect : pselRect());
}
document.addEventListener('selectionchange', () => { clearTimeout(wselT); const s = window.getSelection(); if (!s || s.isCollapsed) { WSELK = ''; return; } wselT = setTimeout(wselCheck, 250); });
document.addEventListener('mouseup', e => { if (e.target.closest && e.target.closest(WSEL)) { clearTimeout(wselT); wselT = setTimeout(() => { if (selWords()) { WSUP = Date.now(); wselCheck(); } }, 30); } });
document.addEventListener('touchend', e => { if (e.target.closest && e.target.closest(WSEL)) { clearTimeout(wselT); wselT = setTimeout(wselCheck, 350); } }, {passive: true});
document.addEventListener('copy', e => {   // copying highlighted Arabic of the ayah gives the words alone: no glosses, numbers or markers
  const x = selWords(); if (!x || !e.clipboardData) return; const A = M.ayat[S.ayah - 1]; if (!A.w) return;
  e.clipboardData.setData('text/plain', phAr(A, x.w1, x.w2)); e.preventDefault();
});
/* the words are text, so they can be highlighted; the keyboard reaches them through the ayah: arrows move, Enter opens a word */
document.addEventListener('keydown', e => {
  const box = e.target.matches && e.target.matches('#ayahAr, .pwl') ? e.target : null; if (!box) return;
  const ws = [...box.querySelectorAll('[data-w]')]; if (!ws.length) return; let i = ws.findIndex(w => w.classList.contains('kfocus'));
  if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); i = e.key === 'Home' ? 0 : e.key === 'End' ? ws.length - 1 : Math.max(0, Math.min(ws.length - 1, i + (e.key === 'ArrowLeft' ? 1 : -1)));   // right to left
    ws.forEach((w, j) => w.classList.toggle('kfocus', j === i)); box.setAttribute('aria-activedescendant', ''); $('#pop').hidden = true; return; }
  if ((e.key === 'Enter' || e.key === ' ') && i >= 0) { e.preventDefault(); e.stopImmediatePropagation(); ws[i].click(); }
}, true);
document.addEventListener('focusout', e => { if (e.target.matches && e.target.matches('#ayahAr, .pwl')) e.target.querySelectorAll('.kfocus').forEach(w => w.classList.remove('kfocus')); });
{ const a = document.getElementById('ayahAr'); if (a) { a.tabIndex = 0; a.setAttribute('aria-label', 'The ayah in Arabic. Arrow keys move between words; Enter opens a word. Highlight words to note or collect them.'); } }
document.addEventListener('click', e => {
  const w = e.target.closest && e.target.closest('#ayahAr [data-w], .pwl [data-w]');
  if (selWords() && (w || (e.target.closest && e.target.closest(WSEL)))) { e.stopImmediatePropagation(); return; }   // the end of a highlight: the phrase bar, not the word pop-up
  if (!w) { if (PSEL && !e.target.closest('#clipbar,#pop,#study,#noteDlg,#tourL,#psheet,dialog')) pselClear(true); return; }
  if (!M) return; const j = +w.dataset.w + 1, same = PSEL && PSEL.s === M.n && PSEL.a === S.ayah;
  if (e.shiftKey && !PH()) { e.stopImmediatePropagation(); e.preventDefault(); const s0 = window.getSelection(); if (s0) s0.removeAllRanges(); return pselSet(same ? PSEL.anchor : j, j); }
  if (same && !PSEL.soft) pselClear(true);
  PSEL = {s: M.n, a: S.ayah, anchor: j, w1: j, w2: j, soft: true};   // the anchor for a shift-click; the word pop-up opens as before
  if (S.wv === 'off' && !w.closest('.pwl')) {   // no word pop-up in this mode: a word with notes lists them
    e.stopImmediatePropagation(); const ps = phMarks(M.ayat[S.ayah - 1])[j - 1]; if (ps) phNotesPop(ps, w.getBoundingClientRect());
  }
}, true);
/* ---------- named collections ---------- */
function newCollection(title) {
  const t = (title || '').trim(); if (!t) return null;
  const l = {id: 'col-' + newId(), ts: Date.now(), title: t.slice(0, 120), clips: []}; LEC.list.push(l); touchLec(l); saveLecRaw(); return l;
}
function colMenu(rect, clip) {
  const p = $('#pop'); COLPICK = clip; p.classList.remove('wpop');
  p.innerHTML = `<div class="secm"><b>Save to</b>${collections().map(l => `<button data-colto="${esc(l.id)}"${l === lastCol() ? ' aria-current="true"' : ''}>${esc(l.title)} <small>${l.clips.length}</small></button>`).join('')}<button data-colto="+">+ New collection…</button></div>`; p.hidden = false;
  p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, rect.left)) + 'px'; p.style.top = Math.min(innerHeight - p.offsetHeight - 8, rect.bottom + 6) + 'px';
}
let COLPICK = null;
const colLab = c => c.kind === 'lex' ? lexLab(c) : c.kind === 'ayah' ? `Ayah ${c.s}:${c.a}` : c.kind === 'phrase' ? `Words ${c.s}:${c.a} (${phRange(c.ref.w1, c.ref.w2)})` : c.kind === 'text' ? (c.title || 'Your text') : c.kind === 'study' ? `${c.label || 'Study'} · ${c.s}:${c.a}` : `${REG(c.t) ? REG(c.t).name : c.t || ''} · ${c.s}:${c.a}`;
function colItemPh(h) {   // F31: on a phone, a collection item's tools (↑ ↓ ✕, copy, send, open) sit in a ⋯ menu with 44 px targets
  const t = document.createElement('template'); t.innerHTML = h.trim(); const li = t.content.firstElementChild, ch = li && li.querySelector('.ch'); if (!ch) return h;
  const d = document.createElement('details'); d.className = 'cmore'; d.innerHTML = '<summary aria-label="Item tools" title="Item tools">⋯</summary><div class="cmorep"></div>';
  const p = d.querySelector('.cmorep'), mv = ch.querySelector('.cmv'), cx = li.querySelector('.cxa');
  if (mv) { mv.querySelectorAll('[data-cm]').forEach(b => { const x = b.dataset.cm.split(':')[1]; b.textContent = x === 'x' ? 'Remove' : x === '-1' ? '↑ Move up' : '↓ Move down'; }); p.appendChild(mv); }
  if (cx) p.appendChild(cx); ch.appendChild(d); return li.outerHTML;
}
function undoToast(msg, fn) {   // F31: a removed item can come back
  document.querySelectorAll('.toast.act').forEach(x => x.remove());
  const t = document.createElement('div'); t.className = 'toast act'; t.setAttribute('role', 'status'); t.textContent = msg + ' · ';
  const b = document.createElement('button'); b.className = 'tlink tundo'; b.textContent = 'Undo'; b.onclick = e => { e.stopPropagation(); t.remove(); fn(); }; t.appendChild(b);
  document.body.appendChild(t); setTimeout(() => t.remove(), 7000);
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-cm]'); if (!b || !/:x$/.test(b.dataset.cm)) return;
  const L = curList(), i = +b.dataset.cm.split(':')[0], c = L.clips[i]; if (!c) return;
  setTimeout(() => undoToast(isSecHead(c) ? 'Section removed' : 'Item removed', () => { if (L.clips.includes(c)) return; L.clips.splice(Math.min(i, L.clips.length), 0, c); touchLec(L); saveLecRaw(); toast('Restored'); render(); }), 0);
}, true);
function collectionsPage() {
  const cs = collections();
  if (COLCUR) {
    const L = COLCUR, items = L.clips.map((c, i) => PH() ? colItemPh(clipItem(c, i, L.clips, L, true)) : clipItem(c, i, L.clips, L, true)).join('');
    return `<div class="xpage colp"><p><a href="${hrefOf('collections')}">← All collections</a></p><div class="colh">${L.id === 'collected' ? `<h1>${esc(L.title)}</h1>` : `<input id="colTitle" class="lptitle" value="${esc(L.title)}" aria-label="Collection name">`}
      <div class="lacts">${hq('collecting', 'collections')}${L.id !== 'collected' ? '<button class="tool2 q" id="colDel">Delete collection</button>' : ''}${L.clips.length ? '<button class="tool2 q" id="colClear">Remove all items</button>' : ''}</div></div>
      <p class="sub">${L.clips.length} item${L.clips.length === 1 ? '' : 's'}. Items point at their passage; nothing is copied. ${L.id === 'collected' ? 'Saved is where everything you save lands first.' : ''}</p>
      ${L.clips.length ? `<ol class="clips colitems">${items}</ol>` : `<div class="lempty"><p>Nothing here yet. In the reader, tap a sentence, then <b>Save ▾</b> and choose “${esc(L.title)}”.</p></div>`}</div>`;
  }
  return `<div class="xpage colp"><h1>Collections ${hq('collecting', 'collections')}</h1><p class="sub">Gather passages by theme (for example “Friday series” or “Ṣabr”) while you read, then send them into lectures. An item can sit in several collections; each one is a link to its passage, not a copy.</p>
    <form class="colnew" id="colNew"><input id="colNewName" placeholder="New collection name" aria-label="New collection name" maxlength="120"><button class="tool2">Create</button></form>
    <ul class="collist">${cs.map(l => `<li><a href="${hrefOf('collections/' + lslug(l))}"><b>${esc(l.title)}</b><small>${l.clips.length} item${l.clips.length === 1 ? '' : 's'}</small></a><span class="colprev">${esc(l.clips.slice(0, 3).map(colLab).join(' · '))}</span></li>`).join('')}</ul></div>`;
}
document.addEventListener('submit', e => { if (e.target.id !== 'colNew') return; e.preventDefault(); const l = newCollection($('#colNewName').value); if (l) { S.lastCol = l.id; toast(`Created “${l.title}”`); nav('collections/' + lslug(l)); } });
document.addEventListener('click', e => {
  const b = e.target.closest('button,a'); if (!b) return;
  if (b.dataset.colto) { const c = COLPICK; $('#pop').hidden = true; COLPICK = null; if (!c) return; let l = b.dataset.colto === '+' ? newCollection(prompt('Name of the new collection')) : colById(b.dataset.colto); if (!l) return; S.lastCol = l.id; save(); addClip(c, l); return; }
  if (b.dataset.pnopen) { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); S.pnOpen = S.pnOpen === b.dataset.pnopen ? null : b.dataset.pnopen; e.stopPropagation(); render(); if (S.pnOpen) setTimeout(() => { const ta = document.querySelector(`textarea[data-pnk="${S.pnOpen}"]`); if (ta) ta.focus(); }, 30); return; }
  if (b.dataset.pndel) { if (!confirm('Delete this note?')) return; setNote(b.dataset.pndel, ''); S.pnOpen = null; e.stopPropagation(); return render(); }
  if (b.dataset.bl) { e.stopPropagation(); const [lid, cid] = b.dataset.bl.split('|'), l = LEC.list.find(x => x.id === lid); if (!l) return; S.hl = cid;
    if (isColl(l)) return nav('collections/' + lslug(l)); LEC.cur = LEC.list.indexOf(l); saveLecRaw(); return nav('lecture/' + lslug(l)); }
  if (b.dataset.ctx) { const [t, k] = b.dataset.ctx.split(':'); if (t && k !== '') S.flash = {t, k: +k}; return; }   // the link itself navigates
  if (b.id === 'colDel' && COLCUR) { if (!confirm(`Delete the collection “${COLCUR.title}”? Its items are only links, so lectures and your notes are not affected.`)) return; const i = LEC.list.indexOf(COLCUR); LEC.list.splice(i, 1); LEC.gone[COLCUR.id] = Date.now(); SYNC.mark('l', COLCUR.id); if (LEC.cur > i) LEC.cur--; saveLecRaw(); COLCUR = null; return nav('collections'); }
  if (b.id === 'colClear' && COLCUR) { if (!confirm('Remove every item from this collection?')) return; COLCUR.clips = []; touchLec(COLCUR); saveLecRaw(); return render(); }
}, true);
document.addEventListener('input', e => {
  if (e.target.dataset.pnk) { const k = e.target.dataset.pnk; if (isPhraseKey(k)) { phSave(k, {b: e.target.value}); clearTimeout(markT); markT = setTimeout(markRefresh, 350); } else setNote(k, e.target.value); return; }
  if (e.target.id === 'colTitle' && COLCUR) { COLCUR.title = e.target.value.trim() || 'Untitled collection'; touchLec(COLCUR); saveLecRaw(); NAVREP = true; history.replaceState(null, '', hrefOf('collections/' + lslug(COLCUR))); LASTP = curPath(); document.title = pageTitle(); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'sideColSel') { S.sideCol = e.target.value; save(); return render(); }
  if (e.target.dataset.ccp !== undefined && e.target.value) { const L = curList(), c = L.clips[+e.target.dataset.ccp]; let to = e.target.value === '+' ? newCollection(prompt('Name of the new collection')) : colById(e.target.value); e.target.blur();
    if (!to || !c) return render(); to.clips.push({...JSON.parse(JSON.stringify(c)), id: newId()}); touchLec(to); saveLecRaw(); toast(`Copied to “${to.title}”`); return render(); }
  if (e.target.dataset.csend !== undefined && e.target.value) { const L = curList(), c = L.clips[+e.target.dataset.csend], [lid, j] = e.target.value.split('|'), to = LEC.list.find(l => l.id === lid); e.target.blur(); if (!to || !c) return;
    const at = j === '' ? null : sendToSection(to, +j); const item = {...JSON.parse(JSON.stringify(c)), id: newId()}; if (at == null) to.clips.push(item); else to.clips.splice(at, 0, item); touchLec(to); saveLecRaw(); toast(`Sent to “${to.title}”`); return render(); }
});

/* ---------- render ---------- */
function header() {
  const home = S.surah == null, nc = nItems(lec());
  $('#lecCnt').hidden = !nc; $('#lecCnt').textContent = nc;
  $('#homeHead').hidden = !home; $('#surahHead').hidden = home; $('#bar').hidden = home;
  const sel = $('#surahSel'), av = CAT.surahs.filter(s => s.available);
  sel.hidden = !av.length;
  sel.innerHTML = `<option value="">All surahs</option>` + av.map(s => `<option value="${s.n}">${s.n}. ${esc(s.name)}</option>`).join('');
  sel.value = home ? '' : String(S.surah);
  if (home || !M || M.n !== S.surah) { document.body.classList.remove('has-dock'); if (home) { const lo = !!S.lecOpen && !PH(); $('#lect').hidden = !lo; document.body.classList.toggle('sd', lo); if (lo && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('#lect textarea,#lect input'))) $('#lect').innerHTML = lecPanel(); } return; }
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
  { const h = ayahArabic(A), el = $('#ayahAr'); if (el._h !== h) { el.innerHTML = h; el._h = h; } }   // unchanged: keep it, so a highlight in it survives
  pselPaint();
  $('#ayahAr').classList.toggle('grid', S.wv === 'grid' && !!A.w);
  $('#ayahTr').innerHTML = trBlock(A);
  $('#ayahRef').textContent = `${info.name} ${M.n}:${A.n}`;
  const tabs = studyTabs(A);
  $('#studyBtn').hidden = !tabs.length;
  $('#studyBtn').setAttribute('aria-expanded', !!S.studyOpen && !!tabs.length);
  const sOpen = !!S.studyOpen && !!tabs.length, dk = dockOn(), lOpen = (!!S.lecOpen || dk) && !PH(); $('#study').hidden = !sOpen; document.body.classList.toggle('sd', !dk && (sOpen || !!S.lecOpen)); document.body.classList.toggle('has-dock', dk);
  $('#studyBtn').classList.toggle('dot', !!(NOTES[noteKey()] || '').trim() || phNotes(M.n, A.n).length > 0);
  $('#lect').hidden = !lOpen; if (lOpen && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('#lect textarea,#lect input'))) { const lb = $('#lect .sbody'), top = lb ? lb.scrollTop : 0; $('#lect').innerHTML = lecPanel(); if ($('#lect .sbody')) $('#lect .sbody').scrollTop = top; }
  if (sOpen && !(document.activeElement && (document.activeElement.id === 'noteBox' && $('#noteBox').dataset.nk === noteKey() || document.activeElement.dataset.pnk && $('#study').contains(document.activeElement)))) { const sb = $('#study .sbody'), top = sb ? sb.scrollTop : 0, same = $('#study').dataset.k === M.n + ':' + A.n + S.study; $('#study').innerHTML = studyPanel(A, tabs); $('#study').dataset.k = M.n + ':' + A.n + S.study; if (same && $('#study .sbody')) $('#study .sbody').scrollTop = top; }
  if ($('#setDlg').open) $('#setDlg').innerHTML = settingsPanel();
  $('#prev').disabled = S.ayah <= 1; $('#next').disabled = S.ayah >= M.ayat.length;
  for (const [id, k] of [['#mode', 'mode'], ['#style', 'style'], ['#show', 'show']])
    document.querySelectorAll(id + ' button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S[k]));
}
function render() {
  if (!CAT) return;
  if (PSEL && (!M || PSEL.s !== M.n || PSEL.a !== S.ayah || PAGE)) PSEL = null;
  document.documentElement.style.setProperty('--fs', S.fs); document.documentElement.dataset.layout = S.layout;
  if (S.theme === 'light' || S.theme === 'dark') document.documentElement.dataset.theme = S.theme; else delete document.documentElement.dataset.theme;
  document.body.classList.toggle('lecpage', !!PAGE); document.body.classList.toggle('simple', !!S.simple && !PAGE && !(PH() && S.surah != null && ptab() === 'comm'));
  if (AUD) return drawAud();
  linkPending(); offBadge(); drawCrumbs();
  if (PAGE) {
    header(); rail(); dock(); document.body.classList.remove('has-dock', 'sd', 'has-rail'); $('#lect').hidden = true; $('#lect').innerHTML = ''; $('#study').hidden = true;
    $('#view').dataset.mode = PAGE === 'lecture' ? 'lecture' : 'page'; document.title = pageTitle();
    const ae = document.activeElement; if (!(ae && ae.closest && ae.closest('#view textarea,#view input'))) { $('#view').innerHTML = PAGE === 'lecture' ? lecPanel(true) : pageView(); fitSlides($('#view')); hlItem(); if (PAGE === 'help') helpScroll(); if (PAGE === 'root') lexAfter(); }
    phShell(); refreshSheet(); save(); syncURL(); areaAuto(); return;
  }
  if (S.surah != null && (!M || M.n !== S.surah)) { header(); rail(); dock(); phShell(); $('#view').innerHTML = loading('the surah'); return; }
  header(); rail(); dock(); document.title = pageTitle();
  $('#view').dataset.mode = S.surah == null ? 'home' : S.mode;
  const ae = document.activeElement, typing = ae && ae.dataset && ae.dataset.pnk && $('#view').contains(ae);
  if (PH() && ptab() === 'comm') S.pcomm = S.mode;
  if (!typing) $('#view').innerHTML = S.surah == null ? homeView() : PH() ? phoneView() : rangeBox() + (S.simple ? simpleView() : S.mode === 'read' ? readView() : S.mode === 'compare' ? cmpView() : S.mode === 'words' ? wordsView() : topicView());
  phShell(); refreshSheet(); save(); flash(); syncURL(); areaAuto(); pselPaint();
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
  if (PH() && out.length > 1) return out[0] + `<details class="trmore"><summary>${out.length - 1} more translation${out.length > 2 ? 's' : ''}</summary>${out.slice(1).join('')}</details>`;
  if (!out.length && (A.tr || {}).sahih) out.push(`<div class="tr"><p class="ayah-en">${esc(A.tr.sahih)}</p><p class="ayah-tl">Saheeh Intl. · shown because your chosen translation isn’t available for this surah yet</p></div>`);
  return out.join('');
}
/* Arabic of the ayah: one line. Words can be tapped for their meaning, or laid out with meanings under each (never both). */
function ayahArabic(A) {
  const end = `<span class="aend">﴿${A.n.toLocaleString('ar-EG')}﴾</span>`;
  if (!A.w) return esc(A.ar) + ' ' + end;
  const mk = phMarks(A);
  if (S.wv === 'off') return A.w.map((x, i) => `<span class="aw pw${wAttrs(A, i, mk)} data-w="${i}">${esc(x[0])}</span>`).join(' ') + ' ' + end;
  if (S.wv === 'grid') return A.w.map((x, i) => `<span class="wcell${wAttrs(A, i, mk)} data-w="${i}"><span class="wa">${esc(x[0])}</span> <span class="wgl">${wMeaning(x, true)}${S.roots && x[5] ? `<span class="wr">${esc([...x[5]].join(' '))}</span>` : ''}</span></span>`).join('') + end;
  return A.w.map((x, i) => `<span class="aw${wAttrs(A, i, mk)} data-w="${i}">${esc(x[0])}</span>`).join(' ') + ' ' + end;
}
function wMeaning(x, short) {
  const en = S.wl === 'own' ? (x[6] || x[2]) : x[2], o = [];
  if (S.wl !== 'ur' && en) o.push(`<span class="we">${esc(en)}</span>`);
  if ((S.wl === 'ur' || S.wl === 'both') && x[3]) o.push(`<span class="wu" lang="ur" dir="rtl">${esc(x[3])}</span>`);
  if (S.wl === 'ur' && !x[3] && en) o.push(`<span class="we">${esc(en)}</span>`);
  return o.join('');
}
function wordPop(x, i) {
  const ps = i == null || !M ? [] : phMarks(M.ayat[S.ayah - 1])[i] || [], A = M && M.ayat[S.ayah - 1];
  const notes = ps.length ? `<div class="pphs"><b>${ps.length === 1 ? 'Your note here' : ps.length + ' notes on this word'}</b>${ps.map(p => `<button class="pphb" data-phopen="${p.k}"><span lang="ar" dir="rtl">${esc(phAr(A, p.w1, p.w2))}</span> <small class="pphr">${phRange(p.w1, p.w2)}</small>${p.t ? `<em>${esc(p.t)}</em>` : ''}<small>${esc(snip(p.b, 70))}</small></button>`).join('')}</div>` : '';
  const phn = i == null ? '' : `<div class="pphn"><button class="lnk" data-phn="${i}">Note on this word</button><small>${PH() ? 'To choose several words, highlight them' : 'To choose several words, highlight them (or shift-click)'}</small></div>`;
  return wordPop0(x) + notes + phn;
}
function wordPop0(x) {
  const bits = [x[4] && `lemma <span lang="ar">${esc(x[4])}</span>`, x[5] && `root <span lang="ar">${esc([...x[5]].join(' '))}</span>`].filter(Boolean).join(' · ');
  const I = x[5] && rootsIdx(), n = I && ((I.roots || {})[rnorm(x[5])] || [])[0];
  return `<span class="w">${esc(x[0])}</span><i>${esc(x[1])}</i><div class="pm">${wMeaning(x)}</div>${x[7] ? `<div class="pg">${esc(x[7])}</div>` : ''}${bits ? `<div class="pr">${bits}</div>` : ''}${x[5] ? `<a class="prl" data-root="${esc(rnorm(x[5]))}" href="${rootHref(rootSlug(x[5]), M ? `${M.n}:${S.ayah}` : '')}">Root ${esc(rootSlug(x[5]))}${n ? `: ${n} uses` : ''}, lexicon →${lexNames(rnorm(x[5])) ? `<span class="prlx">${esc(lexNames(rnorm(x[5])))}</span>` : ''}</a>` : ''}`;
}
const opt = (grp, v, label, cur) => `<button data-o="${grp}" data-v="${v}" aria-pressed="${cur === v}">${label}</button>`;
function settingsPanel() {   // F33: the five common settings first; everything else under More settings
  const sel = trSel(), pill = t => `<button class="pill" data-trk="${esc(t.key)}" aria-pressed="${sel.includes(t.key)}" title="${esc(t.licence || '')}">${esc(t.short || t.name)}</button>`;
  const row = (label, inner, note) => `<div class="srow"><div class="slab">${label}${note ? `<small>${note}</small>` : ''}</div><div class="sctl">${inner}</div></div>`;
  const yn = (k, a, b) => `<div class="opts">${opt(k, '1', a, S[k] ? '1' : '')}${opt(k, '', b, S[k] ? '1' : '')}</div>`;
  return `<div class="sethead"><h2>Settings</h2><form method="dialog"><button class="sx" aria-label="Close">✕</button></form></div>
  <section><h3>Common</h3>
    ${row('Theme', `<div class="opts">${opt('theme', 'auto', 'Match device', S.theme)}${opt('theme', 'light', 'Light', S.theme)}${opt('theme', 'dark', 'Dark', S.theme)}</div>`)}
    ${row('Text size', `<div class="opts"><button data-fs="-1" aria-label="Smaller text">A−</button><span class="fsv">${Math.round(S.fs * 100)}%</span><button data-fs="1" aria-label="Larger text">A+</button></div>`)}
    ${row('Translations', `<div class="pills">${TRC().filter(t => t.lang === 'en').map(pill).join('')}</div><div class="pills ur">${TRC().filter(t => t.lang === 'ur').map(pill).join('')}</div>`, 'Shown under the Arabic. Pick any.')}
    ${row('Reading mode', `<div class="opts">${opt('simple', '', 'Full', S.simple ? '1' : '')}${opt('simple', '1', 'Simple', S.simple ? '1' : '')}</div>`, 'Simple: the ayah, one translation and one short tafsir. Good on phones, and if your Arabic is limited.')}
    ${row('Tafsir text', `<div class="opts">${opt('show', 'both', 'Both', S.show)}${opt('show', 'ar', 'Arabic', S.show)}${opt('show', 'en', 'English', S.show)}</div>`)}
  </section>
  <details class="smore" id="setMore"${S.setMore ? ' open' : ''}><summary>More settings <small>Layout, word by word, tafsir style, backup, offline, tours</small></summary>
  <section><h3>Layout</h3>
    ${row('Layout', `<div class="opts">${opt('layout', 'desk', 'Desk', S.layout)}${opt('layout', 'focus', 'Focus', S.layout)}${opt('layout', 'folio', 'Folio', S.layout)}${opt('layout', 'classic', 'Classic', S.layout)}</div>`, (PH() ? 'On a phone, layouts change only colours and type. ' : '') + ({desk: 'Ayah list, reading and lecture side by side.', focus: 'One thing at a time. Switch with the bar at the bottom.', folio: 'A manuscript page, with other tafsirs in the margin.', classic: 'The original design.'}[S.layout] || ''))}
    ${S.layout === 'desk' && !PH() ? row('Ayah list', `<div class="opts">${opt('rail', '1', 'Show', (S.rail ?? innerWidth >= 1366) ? '1' : '')}${opt('rail', '', 'Hide', (S.rail ?? innerWidth >= 1366) ? '1' : '')}</div>`, 'Down the left side, on wide screens. Compare hides it to make room.') + row('Lecture panel', `<div class="opts">${opt('lecDock', '1', 'Keep open', (S.lecDock ?? nItems(lec()) > 0) ? '1' : '')}${opt('lecDock', '', 'Only when I ask', (S.lecDock ?? nItems(lec()) > 0) ? '1' : '')}</div>`, 'Docked on the right, on wide screens. Until your lecture has something in it, it waits until you ask.') : ''}
  </section>
  <section><h3>Ayah</h3>
    ${row('Word by word', `<div class="opts">${opt('wv', 'off', 'Off', S.wv)}${opt('wv', 'tap', 'Tap a word', S.wv)}${opt('wv', 'grid', 'Under each word', S.wv)}</div>`)}
    ${S.wv !== 'off' ? row('Word meanings', `<div class="opts">${opt('wl', 'en', 'English', S.wl)}${opt('wl', 'ur', 'اردو', S.wl)}${opt('wl', 'both', 'Both', S.wl)}${opt('wl', 'own', 'Our AI glosses', S.wl)}</div>`) : ''}
    ${S.wv === 'grid' ? row('Roots', `<div class="opts">${opt('roots', '', 'Hide', S.roots ? '1' : '')}${opt('roots', '1', 'Show', S.roots ? '1' : '')}</div>`) : ''}
  </section>
  <section><h3>Tafsir</h3>
    ${row('English style', `<div class="opts">${opt('style', 'close', 'Close', S.style)}${opt('style', 'natural', 'Natural', S.style)}</div>`, 'Close: sentence by sentence. Natural: smoother paragraphs.')}
    ${row('Who’s who', `<div class="opts">${opt('ppl', '1', 'Show names', S.ppl === false ? '' : '1')}${opt('ppl', '', 'Off', S.ppl === false ? '' : '1')}</div>`, 'Names of Companions, Followers and scholars get a dotted underline; tap one for a short note.')}
  </section>
  <section><h3>Your notes and lectures</h3>${row('Backup', `<div class="lacts"><button class="tool2 q" id="expBtn">Export to a file</button><label class="tool2 q">Import a file<input type="file" id="impFile" accept=".json,application/json" hidden></label></div>`, SYNC.user ? 'They also sync to your account.' : 'Kept in this browser. Export a copy now and then, or to move them to another device.')}</section>
  <section id="setOffline"><h3>Offline and app</h3>${offlineSection(row)}</section>
  <section><h3>My reports</h3>${myReports()}</section>
  <section><h3>Help</h3>${helpSettings(row)}</section>
  </details>
  <p class="sfoot">Settings are saved in this browser. <button class="lnk" id="srcBtn">Sources and licences</button></p>`;
}
document.addEventListener('toggle', e => { if (e.target.id === 'setMore') { S.setMore = e.target.open; save(); } }, true);
document.addEventListener('click', e => {   // "Save surahs for offline": open Settings at Offline and app
  if (!(e.target.closest && e.target.closest('[data-offhint]'))) return; S.setMore = true;
  setTimeout(() => { const d = $('#setMore'); if (d) d.open = true; const o = $('#setOffline'); if (o) o.scrollIntoView({block: 'start'}); }, 350);
});
function trPicker() { return ''; }
/* Study drawer: extra material, one tab at a time */
function studyTabs(A) {
  const t = [['notes', 'Notes']], relay = CAT.site.qfRelay, si = M.info || {};
  if (si.en || si.ur) t.push(['about', 'About the surah']);
  if ((M.asbab || []).length) t.push(['asbab', 'Occasion']);
  if (A.rel || relay) t.push(['related', 'Related ayaat']);
  if (relay) t.push(['hadith', 'Ahadith'], ['reflect', 'Reflections']);
  if (surahInfo(M.n).xref && (!M.xref || ((M.xref.cited || {})[A.n] || []).length)) t.push(['cited', 'Cited in']);   // F32: no empty tab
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
  if (cur === 'cited') body = citedBlock(A);
  return `<div class="stop"><div class="sttl">Study <span>${esc(surahInfo(M.n).name)} ${key}</span> ${hq('study-drawer', 'the Study drawer')}</div><button class="sclose" id="studyClose" aria-label="Close">✕</button></div><div class="stabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-st="${k}" aria-selected="${k === cur}">${l}</button>`).join('')}</div><div class="sbody">${body}</div>`;
}
/* items in the Study drawer that can go into a lecture */
let STUDY = {}, STUDYN = 0;
const sAdd = c => { const id = 'q' + (++STUDYN); STUDY[id] = {kind: 'study', s: M.n, a: S.ayah, ...c}; return `<button class="sadd" data-sadd="${id}" title="Add to lecture">+ Lecture</button>`; };
let REFS = null, refsP = null;
function refs() { if (REFS) return REFS; refsP ||= getJSON('data/refs.json').then(d => { REFS = d; render(); }).catch(() => { REFS = {}; render(); }); return null; }
function refLink(k) {
  const [s, a] = k.split(':').map(Number), on = CAT.surahs.find(x => x.n === s && x.available);
  const href = on ? hrefOf(ayP(s, a)) : `https://quran.com/${s}/${a}`;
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
    `<h4>Lexicons</h4><ul><li>Lane, An Arabic-English Lexicon (1863–93). Text provided by Perseus Digital Library, with funding from The U.S. Department of Education and The Max Planck Society; corrections by the Lane's Lexicon project — <a href="https://github.com/laneslexicon/xml" target="_blank" rel="noopener">github.com/laneslexicon/xml</a></li>` +
    `<li>Maqāyīs al-Lugha (Ibn Fāris, ed. Hārūn), al-Mufradāt fī Gharīb al-Qurʾān (al-Rāghib al-Iṣfahānī, ed. al-Dāwūdī), ʿUmdat al-Ḥuffāẓ (al-Samīn al-Ḥalabī, ed. ʿUyūn al-Sūd), Lisān al-ʿArab (Ibn Manẓūr, Dār Ṣādir) and Tāj al-ʿArūs (al-Zabīdī, Kuwait edition) — Arabic texts from the OpenITI corpus (KITAB project), CC BY-NC-SA 4.0 (attribution, non-commercial, share-alike; translations of them on this site are shared under the same licence) — <a href="https://github.com/OpenITI" target="_blank" rel="noopener">github.com/OpenITI</a>, release DOI 10.5281/zenodo.3082463. Editions and files: <a href="${hrefOf('sources')}">Sources</a></li></ul>` +
    `<h4>Software</h4><ul><li>PptxGenJS (MIT) and JSZip (MIT), loaded only for PowerPoint export</li><li>Supabase JS (MIT), only where accounts are available</li></ul>` +
    `<p>Data downloaded from the Quranic Universal Library (qul.tarteel.ai). Tafsir texts: see each tafsir’s “About” panel and the <a href="${hrefOf('sources')}">Sources</a> page.</p>`;
}


/* ---------- live Quran Foundation content (through the site's relay; never saved into the site) ---------- */
const QF = {}, qfP = {};
function qf(path) {
  if (navigator.onLine === false && !(path in QF)) return {error: true, offline: true};
  if (path in QF) return QF[path];
  if (!qfP[path]) qfP[path] = fetch(CAT.site.qfRelay.replace(/\/$/, '') + path).then(r => r.ok ? r.json() : Promise.reject(r.status))
    .then(d => { QF[path] = d; render(); }).catch(() => { QF[path] = {error: true}; render(); });
  return null;
}
const qfFail = what => navigator.onLine === false ? `<p class="srcnote">${esc(what.charAt(0).toUpperCase() + what.slice(1))}: needs internet. You are offline.</p>` : `<p class="srcnote">Couldn’t load ${what} right now. This needs an internet connection and the site’s Quran Foundation relay; it doesn’t work in the offline preview.</p>`;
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
function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
function toast(msg, act) {   // act: [label, path] for a small link, e.g. Saved · View
  document.querySelectorAll('.toast.act').forEach(x => x.remove());
  const t = document.createElement('div'); t.className = 'toast' + (act ? ' act' : ''); t.textContent = msg; t.setAttribute('role', 'status');
  if (act) { t.append(' · '); const a = document.createElement('a'); a.href = hrefOf(act[1]); a.textContent = act[0]; a.className = 'tlink'; t.appendChild(a); }
  document.body.appendChild(t); setTimeout(() => t.remove(), act ? 4000 : 2200); }
async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); return true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) {} ta.remove(); return ok;
  }
}
const sName = n => (surahInfo(n) || {}).name || 'Surah ' + n;

/* ---------- personal notes on each ayah ---------- */
let NOTES = store('ct-notes') || {}, NOTE_TS = store('ct-notes-ts') || {};
const noteKey = () => M ? `${M.n}:${S.ayah}` : '';
const asbParas = t => t.split(/(?<=[".”]\s?"?)\s+(?=[A-Z‘'][^.]{0,140}?(?:informed us|reported that|related that|related to us|reported from|narrated|informed me))/).filter(Boolean);
function asbabBlock(A) {
  const C = (CAT.translations || {}).asbab || {}, E = (M.asbab || []).filter(e => A.n >= e[0] && A.n <= e[1]);
  const ref = e => `${M.n}:${e[0]}${e[1] > e[0] ? '–' + e[1] : ''}`;
  const others = (M.asbab || []).filter(e => !E.includes(e)).map(e => `<a href="${hrefOf(ayP(M.n, e[0]))}">${ref(e)}</a>`).join(', ');
  const body = E.length ? E.map(e => `<div class="hd"><p class="hd-h">On ${ref(e)} ${sAdd({label: 'Occasion of revelation', src: `al-Wāḥidī, Asbāb al-Nuzūl, on ${ref(e)}${e[2] ? ' (English: Guezzou)' : ''}`, en: e[2] || '', ar: e[3] || ''})}</p>${e[2] ? asbParas(e[2]).map(x => `<p class="hd-en ap">${esc(x)}</p>`).join('') : '<p class="hd-en"><i>No English for this entry.</i></p>'}${e[3] ? `<details class="hd-ard"${e[2] ? '' : ' open'}><summary>al-Wāḥidī’s Arabic</summary><p class="hd-ar" lang="ar" dir="rtl">${esc(e[3])}</p></details>` : ''}</div>`).join('')
    : `<p>al-Wāḥidī records no occasion of revelation for this ayah.</p>`;
  return `<h4>${esc(C.name || 'Asbāb al-Nuzūl')}</h4>` + body + (others ? `<p class="srcnote">Also in this surah: ${others}.</p>` : '') +
    `<p class="srcnote">Reports as al-Wāḥidī gives them, with their chains. He collects reports; their authenticity varies and he does not grade them. ${esc(C.en || '')}.</p>`;
}
function notesBlock() {
  const k = noteKey(), A = M.ayat[S.ayah - 1], pn = passNotesFor(A), uses = ayahUses(A);
  return `<h4 class="nh">On the ayah</h4>${noteEd(k, {boxId: 'noteBox', nk: true, rows: 7, label: `Your note on ${sName(M.n)} ${k}`, ph: `Your notes on ${sName(M.n)} ${k}. Points for your lecture, questions, cross-references…`})}
    <p class="srcnote" id="noteStat">${noteStat()}</p>
    ${phraseOutline(A)}
    ${pn.length ? `<h4 class="nh">On passages of the tafsirs <small>${pn.length}</small></h4><ul class="pnlist">${pn.map(([s, sec, t, seg]) => { const pk = `${s}:${sec}:${t}:${seg}`, src = srcOf({ref: {s: +s, sec: +sec, t, seg: +seg}}) || {};
      return `<li><p class="pnh"><b>${esc((REG(t) || {}).name || t)}</b> · ${esc(sName(+s))} ${s}:${sec} <button class="lnk" data-xgo="${s}:${sec}:${t}:${seg}">open</button></p>${src.en ? `<p class="pnq">${esc(src.en.slice(0, 220))}${src.en.length > 220 ? '…' : ''}</p>` : ''}${noteEd(pk, {rows: 3, on: noteOn(pk), label: 'Note on this passage'})}</li>`; }).join('')}</ul>` : ''}
    ${uses.length ? `<h4 class="nh">Used in your lectures and collections <small>${uses.length}</small></h4><p class="usedin">${blLinks(uses)}</p>` : '<p class="srcnote">Nothing from this ayah is in a lecture or collection yet.</p>'}`;
}
function noteStat(saved) {
  const ks = Object.keys(NOTES).filter(x => NOTES[x] && NOTES[x].trim()), n = ks.filter(isAyahKey).length, w = ks.filter(isPhraseKey).length, p = ks.length - n - w;
  return `${saved ? 'Saved.' : 'Saved in this browser as you type.'} You have notes on ${n} ayah${n === 1 ? '' : 's'}${w ? `, ${w} part${w === 1 ? '' : 's'} of ayat` : ''}${p ? ` and ${p} passage${p === 1 ? '' : 's'}` : ''}.${ks.length ? ' <button class="lnk" id="notesCopy">Copy all notes</button>' : ''}`;
}
function allNotesText() {   // ayah note, then the notes on its words in word order (headed by the Arabic), then passage notes
  const ks = Object.keys(NOTES).filter(k => NOTES[k] && NOTES[k].trim() && (!isPhraseKey(k) || (phRec(k).b || phRec(k).t || '').trim())), num = k => k.split(':'), rk = k => { if (isAyahKey(k)) return [0, 0, 0, 0]; if (isPhraseKey(k)) { const p = phParse(k), r = phRec(k); return [1, p.w1, p.w2, r.o ?? r.c ?? 0]; } return [2, 0, 0, 0]; };
  const ord = (a, b) => { const x = num(a), y = num(b), p = rk(a), q = rk(b); return x[0] - y[0] || x[1] - y[1] || p[0] - q[0] || p[1] - q[1] || p[2] - q[2] || p[3] - q[3] || a.localeCompare(b); };
  let lastR = '';
  return ks.sort(ord).map(k => { const p = num(k);
    if (p.length === 2) { lastR = ''; return `## ${sName(+p[0])} ${k}\n\n${NOTES[k].trim()}\n`; }
    if (isPhraseKey(k)) { const r = phParse(k), A = META[r.s] && META[r.s].ayat[r.a - 1], R = phRec(k), g = phRange2(r.s, r.a, r.w1, r.w2), head = g !== lastR ? `### ${A ? phAr(A, r.w1, r.w2) + ' ' : ''}(${sName(r.s)} ${r.s}:${r.a}, ${phRange(r.w1, r.w2)}${A ? ': ' + phGl(A, r.w1, r.w2) : ''})\n\n` : ''; lastR = g;
      return `${head}${R.t ? `#### ${R.t}\n\n` : ''}${(R.b || '').trim()}\n`; }
    lastR = ''; return `### ${(REG(p[2]) || {}).name || p[2]} on ${sName(+p[0])} ${p[0]}:${p[1]} (passage ${+p[3] + 1})\n\n${NOTES[k].trim()}\n`; }).join('\n');
}

/* ---------- lecture items: references to their source, not copies ----------
   A tafsir item stores {ref:{s,a,t,sec,seg,n?,nat?}, excerpt?, edit?, note, srcHash, snapshot}. It is shown by reading
   the passage as the site has it now, then cutting it to the excerpt, then the user's rewording. snapshot (the text when it
   was added) is only a fallback for offline use and for showing what changed. Ayah items point at {s,a,tr}. */
const fnv = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const tHash = x => fnv((x.en || '') + '|' + (x.ar || ''));
const cleanEn = s => (s || '').replace(/[{}]/g, ''), cleanAr = s => (s || '').replace(/\{([^}]*)\}/g, '﴿$1﴾');
const metaP = {};
function meta2(n) { if (META[n]) return META[n]; metaP[n] ||= getJSON(`data/${pad3(n)}/meta.json`).then(d => { META[n] = d; render(); }).catch(() => { META[n] = false; render(); }); return null; }
const isLinked = c => !!c.ref && (c.kind === 'ayah' || c.kind === 'lex' || c.kind === 'phrase' || (!c.kind || c.kind === 'tafsir') && c.ref.seg != null);
function secSegs(sec) { const out = []; sec.paras.forEach(p => p.segs.forEach((x, i) => out.push({x, p, first: i === 0}))); return out; }
function srcOf(c) {   // the passage as the site has it now: {ar, en} · null while it loads · false if it can't be found
  const r = c.ref;
  if (c.kind === 'lex') return lexSrc(r);
  if (c.kind === 'ayah') { const m = meta2(r.s); if (m === null) return null; const A = m && m.ayat[r.a - 1]; if (!A) return false; const t = TRC().find(x => x.key === r.tr);
    return {ar: A.ar, en: (t ? (t.builtin ? A.en : (A.tr || {})[r.tr]) : '') || aEn(A)}; }
  if (c.kind === 'phrase') { const m = meta2(r.s); if (m === null) return null; const A = m && m.ayat[r.a - 1]; if (!A || !A.w || r.w2 > A.w.length || r.w1 < 1) return false; const t = TRC().find(x => x.key === r.tr);
    const gl = phGl(A, r.w1, r.w2), tr = (t ? (t.builtin ? A.en : (A.tr || {})[r.tr]) : '') || aEn(A); return {ar: phAr(A, r.w1, r.w2), en: `${gl}\n${tr}`, gl, tr}; }
  const id = `${r.s}/${r.t}`; if (!TAF[id]) { taf(r.s, r.t); return null; }
  const sec = TAF[id].find(x => x.ayat[0] === r.sec); if (!sec) return false;
  const all = secSegs(sec), xs = all.slice(r.seg, r.seg + (r.n || 1)); if (!xs.length) return false;
  if (r.nat) return {en: cleanEn(xs[0].p.nat || xs.map(y => y.x[1]).join(' ')), ar: cleanAr(xs[0].p.segs.map(y => y[0]).join(' '))};
  return {en: cleanEn(xs.map(y => y.x[1]).filter(Boolean).join(' ')), ar: cleanAr(xs.map(y => y.x[0]).filter(Boolean).join(' '))};
}
const exc = (t, r) => r === false ? '' : Array.isArray(r) ? r.map(([i, j]) => t.slice(i, j).trim()).filter(Boolean).join(' … ') : t;
function cview(c) {   // what an item shows now: {ar, en, orig, st} (st: ok · loading · missing · changed · plain)
  if (c.kind === 'study' || !isLinked(c)) { const s = c.snapshot || {}; const ar = c.ar ?? s.ar ?? '', en = c.en ?? s.en ?? ''; return {ar, en, orig: {ar, en}, st: c.kind === 'study' ? 'study' : 'plain'}; }
  const s = srcOf(c), changed = s && c.srcHash && tHash(s) !== c.srcHash, base = (changed || !s) && c.snapshot ? c.snapshot : s || {ar: '', en: ''}, x = c.excerpt || {};
  const orig = {ar: exc(base.ar || '', x.ar), en: exc(base.en || '', x.en)}, e = c.edit || {};
  return {ar: e.ar != null ? e.ar : orig.ar, en: e.en != null ? e.en : orig.en, orig, src: s, st: s === null ? 'loading' : s === false ? 'missing' : changed ? 'changed' : 'ok'};
}
const cAr = c => c.show === 'en' ? '' : cview(c).ar;
const cEn = c => c.show === 'ar' ? '' : cview(c).en;
function sentSpans(t, ar) {   // [start, end] of each sentence, for trimming
  const out = [], re = ar ? /[^.!?؟۔؛:]+[.!?؟۔؛:]*\s*/g : /[^.!?;:]+(?:[.!?;:]+["”’)]?)?\s*/g; let m;
  while ((m = re.exec(t))) { if (!m[0].trim()) { if (!m[0]) re.lastIndex++; continue; } out.push([m.index, m.index + m[0].length]); }
  return out;
}
/* old lectures held copied text: give each item a reference when its passage can be found; keep the text as snapshot */
function upgradeClip(c) {
  if (c.v >= 2) return false;
  c.v = 2; if (c.kind === 'text' || c.kind === 'space' || c.kind === 'study') return true;
  if (c.kind === 'ayah') { const o = c.o || {}; c.snapshot = {ar: o.ayar ?? c.ayar ?? '', en: o.aytr ?? c.aytr ?? ''}; if (c.o) c.edit = {ar: c.ayar, en: c.aytr}; c.ref = {s: c.s, a: c.a, tr: null}; c.mig = 1; delete c.ayar; delete c.aytr; delete c.o; return true; }
  const o = c.o || {}; c.snapshot = {ar: o.ar ?? c.ar ?? '', en: o.en ?? c.en ?? ''}; if (c.o) c.edit = {ar: c.ar, en: c.en};
  c.ref = {s: c.s, a: c.a, t: c.t}; c.mig = 1; delete c.ar; delete c.en; delete c.o; return true;
}
const sq = s => (s || '').replace(/\s+/g, ' ').trim();
function linkClip(c) {   // finish an upgrade once the source has loaded: true when the item changed
  if (!c.mig) return false; const sn = c.snapshot || {};
  if (c.kind === 'ayah') { const m = meta2(c.ref.s); if (m === null) return false; const A = m && m.ayat[c.ref.a - 1]; delete c.mig; if (!A) return true;
    const en = sq(sn.en); c.ref.tr = (TRC().find(t => sq(t.builtin ? A.en : (A.tr || {})[t.key]) === en) || TRC().find(t => t.default) || {}).key || 'sahih'; c.srcHash = tHash(srcOf(c) || {}); return true; }
  const id = `${c.ref.s}/${c.ref.t}`; if (!TAF[id]) { taf(c.ref.s, c.ref.t); return false; }
  delete c.mig; const sec = secFor(TAF[id], c.ref.a); if (!sec) return true;
  const all = secSegs(sec), en = sq(sn.en), ar = sq(sn.ar), find = (txt, q) => q ? sq(txt).indexOf(q) : -1;
  for (let i = 0; i < all.length; i++) {
    const se = sq(cleanEn(all[i].x[1])), sa = sq(cleanAr(all[i].x[0]));
    if ((en && se === en || !en) && (ar && sa === ar || !ar) && (en || ar)) { c.ref = {...c.ref, sec: sec.ayat[0], seg: i}; break; }
    const ie = find(se, en), ia = find(sa, ar);
    if (en && !ar && ie >= 0) { c.ref = {...c.ref, sec: sec.ayat[0], seg: i}; c.excerpt = {en: [[ie, ie + en.length]], ar: false}; break; }
    if (ar && !en && ia >= 0) { c.ref = {...c.ref, sec: sec.ayat[0], seg: i}; c.excerpt = {ar: [[ia, ia + ar.length]], en: false}; break; }
    if (all[i].first && en && sq(cleanEn(all[i].p.nat)) === en) { c.ref = {...c.ref, sec: sec.ayat[0], seg: i, n: all[i].p.segs.length, nat: 1}; break; }
    if (en && en.startsWith(se) && se) { let acc = se, j = i; while (acc.length < en.length && j + 1 < all.length) { j++; acc = sq(acc + ' ' + cleanEn(all[j].x[1])); } if (acc === en && j > i) { c.ref = {...c.ref, sec: sec.ayat[0], seg: i, n: j - i + 1}; if (!ar) c.show = 'en'; break; } }
  }
  if (c.ref.seg != null) { const s = srcOf(c); if (s) { c.srcHash = tHash(s); if (c.excerpt) c.snapshot = s; } }   // positions in the excerpt refer to the cleaned source text
  return true;
}
function linkPending() { let ch = false; for (const l of LEC.list) for (const c of l.clips) if (c.mig && linkClip(c)) ch = true; if (ch) saveLecRaw(); }
function newRefClip(base, src) { return {...base, id: newId(), v: 2, note: '', srcHash: tHash(src), snapshot: src}; }

/* ---------- clips: copy, collect, add to a lecture ---------- */
function rowClip(row, selText) {   // a reference to the passage under this row (or to the words selected in it)
  const box = row.closest('[data-sec],[data-gs]'); if (!box || !M) return null;
  const gs = row.dataset.gs || box.dataset.gs || '', key = box.dataset.sec || gs.split('@')[0], t = REG(key); if (!t) return null;
  const secs = TAF[`${M.n}/${key}`], sec = gs ? secs && secs.find(x => x.ayat[0] === +gs.split('@')[1]) : secFor(secs, S.ayah);
  const k = row.dataset.k != null ? +row.dataset.k : null, a = sec && sec.ayat.includes(S.ayah) ? S.ayah : sec ? sec.ayat[0] : S.ayah;
  if (sec && k != null) {
    const nat = S.style === 'natural' && row.querySelector('.en') && !gs && t.kind !== 'notes', p = nat && secSegs(sec)[k].p;
    const c = {s: M.n, a, t: key, ref: {s: M.n, a, t: key, sec: sec.ayat[0], seg: k, ...(nat ? {n: p.segs.length, nat: 1} : {})}};
    const src = srcOf(c); if (!src) return null;
    if (selText) { const inAr = /[\u0600-\u06FF]/.test(selText) && !/[a-z]{3}/i.test(selText), f = inAr ? 'ar' : 'en', hay = src[f];
      const re = new RegExp(selText.trim().split(/\s+/).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+')), m = hay.match(re);
      if (m) c.excerpt = {[f]: [[m.index, m.index + m[0].length]], [inAr ? 'en' : 'ar']: false};
      else return {s: M.n, a, t: key, v: 2, ar: inAr ? selText : '', en: inAr ? '' : selText};   // spans several passages: a plain copy
    } else if (S.show === 'ar') c.show = 'ar'; else if (S.show === 'en') c.show = 'en';
    return newRefClip(c, src);
  }
  const en = row.querySelector('.en'), ar = row.querySelector('.ar');   // Arabic-only passages still in progress: plain copy
  return {s: M.n, a, t: key, v: 2, en: selText && !/[\u0600-\u06FF]/.test(selText) ? selText : en ? en.innerText.trim() : '', ar: selText && /[\u0600-\u06FF]/.test(selText) ? selText : ar ? ar.innerText.trim() : ''};
}
function ayahTrText(A) { const k = trSel()[0], t = TRC().find(x => x.key === k); if (!t) return aEn(A); return (t.builtin ? A.en : (A.tr || {})[k]) || aEn(A); }
function ayahClip(n, a) { const m = META[n], A = m.ayat[a - 1], c = {kind: 'ayah', s: n, a, ref: {s: n, a, tr: trSel()[0] || 'sahih'}}; return newRefClip(c, srcOf(c) || {ar: A.ar, en: ayahTrText(A)}); }
function citeLine(c) {
  if (c.kind === 'study') return c.src || c.label || '';
  if (c.kind === 'lex') return lexCiteLine(c);
  if (c.kind === 'phrase') return `${sName(c.s)} ${c.s}:${c.a}, ${phRange(c.ref.w1, c.ref.w2)}`;
  const t = REG(c.t);
  if (!t) return `${sName(c.s)} ${c.s}:${c.a}`;
  const tl = t.about && t.about.title ? `, ${t.about.title}` : '';
  return `${t.author || t.name}${tl}, on ${sName(c.s)} ${c.s}:${c.a}` + (cEn(c) && t.kind !== 'notes' ? '. English: Comparative Tafseer (AI translation, not yet reviewed)' : '');
}
function clipText(c, md) {
  const q = md ? '> ' : '', ar = cAr(c), en = cEn(c);
  if (c.kind === 'text') return [c.title && (md ? '### ' : '') + c.title, c.body].filter(Boolean).join('\n');
  if (c.kind === 'space') return md ? '\n\n\n' : '';
  if (c.kind === 'ayah') return [ar && q + ar, en && q + en, `— ${sName(c.s)} ${c.s}:${c.a}`].filter(Boolean).join('\n');
  if (c.kind === 'phrase') return [ar && q + ar, ...(en ? en.split('\n').map(x => q + x) : []), `— ${citeLine(c)}`].filter(Boolean).join('\n');
  return [ar && q + ar, en && `${q}“${en}”`, `— ${citeLine(c)}${md || c.kind === 'study' ? (c.kind === 'study' && !md && c.url ? '\n' + c.url : '') : '\n' + absURL(clipPath(c))}`].filter(Boolean).join('\n');
}
const clipPath = c => c.kind === 'lex' ? lexPath(c) : c.kind === 'study' || !c.s ? '' : ayP(c.s, c.a) + (c.t && REG(c.t) ? '/' + wSlug(c.t) : '');
function clipBar(clip, rect) {
  const b = $('#clipbar'); CLIP = clip; if (!clip) { b.hidden = true; return; } sources2();
  const L = lec(), cur = !isInbox(L) ? `<button data-ca="add" title="Add to “${esc(L.title)}”${sections(L).length ? ', choosing a section' : ''}"${sections(L).length ? ' aria-haspopup="menu"' : ''}>Add to lecture${sections(L).length ? ' ▾' : ''}</button>` : '';
  const ph = clip.kind === 'phrase' && clip.ref, ov = ph ? phOver(ph.s, ph.a, ph.w1, ph.w2) : [];
  const same = ph ? phSame(ph.s, ph.a, ph.w1, ph.w2).length : 0, mv = ph && S.phMove && phParse(S.phMove);
  const phb = ph ? (mv && mv.s === ph.s && mv.a === ph.a ? '<button data-ca="pmove" class="cbpn">Move the note here</button>' : '') + `<button data-ca="pnote" class="cbpn">${same ? 'Add another note' : `Note on ${ph.w1 === ph.w2 ? 'this word' : 'these words'}`}</button>${ov.length ? `<button data-ca="pnview">${ov.length === 1 ? 'Your note here' : `Notes here <small>${ov.length}</small>`}</button>` : ''}` : '';
  b.classList.toggle('cbph', !!ph);
  b.innerHTML = (PH() ? `<div class="cbh"><span class="grab" aria-hidden="true"></span><b>${ph ? `<span lang="ar" dir="rtl">${esc((srcOf(clip) || {}).ar || '')}</span> <small>${ph.s}:${ph.a} · ${phRange(ph.w1, ph.w2)}</small>` : esc(colLab(clip))}</b><button class="pic sm" data-cbx aria-label="Close">✕</button></div>${ph ? '<p class="cbhint">Drag the selection handles to change the words.</p>' : ''}` : '') + phb + `<span class="cbgrp"><button data-ca="collect" title="Save it in “${esc(lastCol().title)}”, to sort later">Save${lastCol().id !== 'collected' ? ` <small>→ ${esc(lastCol().title)}</small>` : ''}</button><button data-ca="colpick" aria-label="Choose a collection" title="Choose a collection">▾</button></span>${clip.ref && clip.ref.t && clip.ref.seg != null ? '<button data-ca="note">Note</button>' : ''}${cur}<span class="cbsep"></span><button data-ca="copy">Copy with citation</button>${clip.kind !== 'study' ? '<button data-ca="link">Copy link</button>' : ''}${clip.ref && clip.ref.t ? '<button data-ca="cite">Cite…</button><button data-ca="report">Report a problem</button>' : ''}`;
  b.hidden = false;
  if (PH()) { b.style.top = b.style.left = ''; const f = b.querySelector('[data-ca]'); if (f) setTimeout(() => f.focus({preventScroll: true}), 30); return; }
  const top = rect.top - b.offsetHeight - 8 < 60 ? rect.bottom + 8 : rect.top - b.offsetHeight - 8;
  b.style.top = top + 'px'; b.style.left = Math.max(8, Math.min(innerWidth - b.offsetWidth - 8, rect.left + rect.width / 2 - b.offsetWidth / 2)) + 'px';
}
let CLIP = null, LECPAGE = false;

/* ---------- lectures ---------- */
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
let LEC = store('ct-lectures') || {cur: 0, list: [{title: 'My lecture', clips: []}]};
(() => { try { const raw = localStorage.getItem('ct-lectures'); if (raw && LEC.list.some(l => l.clips.some(c => !(c.v >= 2))) && !localStorage.getItem('ct-lectures-backup-v1')) localStorage.setItem('ct-lectures-backup-v1', raw); } catch (e) {} })();
LEC.list.forEach(l => { l.id ||= newId(); l.ts ||= 0; l.clips.forEach(upgradeClip); if (l.id === 'collected' && l.title === 'Collected') l.title = 'Saved'; }); LEC.gone ||= {}; LEC.v = 2;
const isInbox = l => !!l && (l.id === 'collected' || String(l.id).startsWith('col-'));   // research collections (Collected is the default one)
const isColl = isInbox;
const isSecHead = c => c.kind === 'text' && !!c.sec;   // F17: a template's section heading is structure, not an item
const nItems = L => L.clips.filter(c => !isSecHead(c)).length;
const inbox = () => LEC.list.find(l => l.id === 'collected') || (LEC.list.unshift({id: 'collected', ts: 0, title: 'Saved', clips: []}), LEC.cur++, LEC.list[0]);
const collections = () => { const ib = inbox(); if (ib.title === 'Collected') ib.title = 'Saved'; return LEC.list.filter(isColl).sort((x, y) => x.id === 'collected' ? -1 : y.id === 'collected' ? 1 : x.title.localeCompare(y.title)); };
const colById = id => LEC.list.find(l => isColl(l) && l.id === id);
const lastCol = () => colById(S.lastCol) || inbox();
function lec() { let L = LEC.list[LEC.cur]; if (!L || isColl(L)) { LEC.cur = LEC.list.findIndex(l => !isColl(l)); if (LEC.cur < 0) { LEC.list.push({id: newId(), ts: 0, title: 'My lecture', clips: []}); LEC.cur = LEC.list.length - 1; } L = LEC.list[LEC.cur]; } return L; }
const lectures = () => LEC.list.filter(l => !isColl(l));
let COLCUR = null;   // the collection shown on /collections/<slug>
const curList = () => PAGE === 'collections' && COLCUR ? COLCUR : lec();
inbox(); store('ct-lectures', LEC);
const saveLecRaw = () => { BL = null; store('ct-lectures', LEC); };
const touchLec = l => { l.ts = Date.now(); SYNC.mark('l', l.id); };
const saveLec = () => { touchLec(curList()); saveLecRaw(); };   // the current lecture changed
const lopt = () => { const L = lec(); return L.opt = {cite: true, heads: true, nums: false, foot: true, size: 'm', margin: 0, ...(L.opt || {})}; };
function addClip(c, L = lec(), at) {
  const item = {note: '', ...c, id: c.id || newId(), v: 2};
  if (at == null) L.clips.push(item); else L.clips.splice(at, 0, item);
  touchLec(L); saveLecRaw(); render(); const pr = TOUR ? ' (practice: removed when the tour ends)' : '';
  if (isColl(L)) toast((L.id === 'collected' ? 'Saved' : `Saved to “${L.title}”`) + pr, ['View', 'collections/' + lslug(L)]); else toast(`Added to “${L.title}” (${nItems(L)})` + pr, ['View', 'lecture/' + lslug(L)]);
}
function moveClip(from, i, to, at) {   // move an item between lists (Collected → a lecture, or back)
  const c = from.clips.splice(i, 1)[0]; if (!c) return;
  if (at == null || at > to.clips.length) to.clips.push(c); else to.clips.splice(at, 0, c);
  touchLec(from); if (to !== from) touchLec(to); saveLecRaw(); render();
}
const SP = [[0, 'No space'], [3, '3 lines'], [6, '6 lines'], [10, '10 lines'], [20, 'Half page']];
function clipFlag(c, v, i) {
  if (v.st === 'loading') return `<p class="cflag2">Loading the passage…</p>`;
  if (v.st === 'missing') return `<p class="cflag2">This passage is no longer at its place in the source. Showing the copy saved when you added it.</p>`;
  if (v.st === 'plain' && c.kind !== 'text') return `<p class="cflag2 q">Saved copy, not linked to a passage.</p>`;
  if (v.st !== 'changed') return '';
  const open = S.cview === c.id, now = v.src, x = c.excerpt || {};
  return `<p class="cflag2 up">Source updated: <button class="lnk" data-cview="${c.id}">${open ? 'hide' : 'view'}</button> / <button class="lnk" data-cacc="${i}">accept</button></p>${open ? `<div class="cdiff"><div><b>When you added it</b>${c.snapshot.ar ? `<p class="car sm">${esc(exc(c.snapshot.ar, x.ar))}</p>` : ''}<p>${esc(exc(c.snapshot.en || '', x.en))}</p></div><div><b>Now</b>${now.ar ? `<p class="car sm">${esc(now.ar)}</p>` : ''}<p>${esc(now.en)}</p></div></div>` : ''}`;
}
function trimUI(c, i, v) {   // choose the sentences to keep, from the source as it is now
  const s = v.src || c.snapshot || {}, x = c.excerpt || {};
  const field = (f, ar) => { const t = s[f] || ''; if (!t) return ''; const keep = x[f], on = ([a, b]) => keep === undefined || Array.isArray(keep) && keep.some(([p, q]) => p < b && q > a);
    return `<fieldset class="ctrim"${ar ? ' dir="rtl" lang="ar"' : ''}><legend>${ar ? 'Arabic' : 'English'}</legend>${sentSpans(t, ar).map(([a, b]) => `<label><input type="checkbox" data-trim="${i}:${f}:${a}:${b}"${on([a, b]) ? ' checked' : ''}> <span>${esc(t.slice(a, b))}</span></label>`).join('')}</fieldset>`; };
  return `<div class="ctrimw">${field('ar', true)}${field('en')}<p class="chint">Tick the sentences to keep. The item stays linked to the passage. <button class="lnk" data-cres="${i}:trim">Keep all</button></p></div>`;
}
function rewordUI(c, i, v) {
  const e = c.edit || {}, showO = S.corig === c.id, ak = !!(v.orig.ar || e.ar), ek = !!(v.orig.en || e.en);
  return `${ak ? `<textarea class="cedit" lang="ar" dir="rtl" data-rw="${i}:ar" rows="3">${esc(v.ar)}</textarea>` : ''}${ek ? `<textarea class="cedit" data-rw="${i}:en" rows="4">${esc(v.en)}</textarea>` : ''}
    <p class="chint">Reword it in your own way. The link to the source is kept. <button class="lnk" data-corig="${c.id}">${showO ? 'Hide original' : 'Show original'}</button>${c.edit ? ` · <button class="lnk" data-cres="${i}:edit">Back to the source wording</button>` : ''}</p>
    ${showO ? `<div class="corig">${v.orig.ar ? `<p class="car sm">${esc(v.orig.ar)}</p>` : ''}${v.orig.en ? `<p class="cen">${esc(v.orig.en)}</p>` : ''}</div>` : ''}`;
}
function clipItem(c, i, cs, L, page) {
  const t = REG(c.t), ed = S.lecEdit === c.id ? S.lecMode : null;
  const mv = `<span class="cmv"><button data-cm="${i}:-1" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button data-cm="${i}:1" aria-label="Move down"${i < cs.length - 1 ? '' : ' disabled'}>↓</button><button data-cm="${i}:x" aria-label="Remove">✕</button></span>`;
  const others = LEC.list.filter(l => l !== L), mvTo = others.length ? `<select class="cmvto" data-cmv="${i}" aria-label="Move to another lecture"><option value="">Move to…</option>${others.map(l => `<option value="${esc(l.id)}">${esc(isInbox(l) ? 'Saved' : l.title)}</option>`).join('')}</select>` : '';
  const spSel = `<label class="csp">Writing space after <select data-csp="${i}">${SP.map(([v, l]) => `<option value="${v}"${(c.sp || 0) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  const drag = page ? ` draggable="true" data-drag="${isInbox(L) ? 'in' : 'cur'}:${i}"` : '';
  const time = page && L.timing ? `<span class="ctime" title="Estimated speaking time">${fmtMin(itemSecs(c))}</span>` : '';
  if (c.kind === 'space') return `<li class="clip sp"${drag}><div class="ch"><b>Writing space</b>${mv}</div><label class="csp">Lines <select data-cl="${i}">${[3, 6, 10, 15, 20, 30].map(v => `<option${(c.lines || 6) === v ? ' selected' : ''}>${v}</option>`).join('')}</select></label> <label class="csp"><input type="checkbox" data-cru="${i}"${c.ruled === false ? '' : ' checked'}> ruled</label></li>`;
  if (c.kind === 'text' && c.sec) return `<li class="clip tx tsec slim"${drag}><div class="ch"><input class="ctitle" data-ct="${i}" value="${esc(c.title || '')}" placeholder="Section heading" aria-label="Section heading">${time}<details class="cmore"><summary aria-label="Section tools" title="Section tools">⋯</summary><div class="cmorep">${mv}${mvTo ? `<div class="ctools">${mvTo}</div>` : ''}${spSel}</div></details></div><textarea class="cnote sbody2" data-cb="${i}" rows="1" placeholder="${esc(c.prompt || 'Notes for this section (optional)')}" aria-label="${esc((c.title || 'Section') + ': your words')}">${esc(c.body || '')}</textarea></li>`;   // F18
  if (c.kind === 'text') return `<li class="clip tx${c.sec ? ' tsec' : ''}"${drag}><div class="ch"><b>${c.sec ? 'Section' : 'Your text'}</b>${time}${mv}</div><input class="ctitle" data-ct="${i}" value="${esc(c.title || '')}" placeholder="${c.sec ? 'Section heading' : 'Heading (optional)'}"><textarea class="cnote" data-cb="${i}" rows="${c.sec ? 2 : 3}" placeholder="${esc(c.prompt || 'Your words: an introduction, a point, a question for the audience…')}">${esc(c.body || '')}</textarea><div class="ctools">${mvTo}</div>${spSel}</li>`;
  const v = cview(c), head = c.kind === 'lex' ? `${esc(lexLab(c))}${lexPartLab(c) ? ` <small>${esc(lexPartLab(c))}</small>` : ''}` : c.kind === 'phrase' ? `Words · ${esc(sName(c.s))} ${c.s}:${c.a} <small>${phRange(c.ref.w1, c.ref.w2)}</small>` : c.kind === 'ayah' ? `Ayah · ${esc(sName(c.s))} ${c.s}:${c.a}` : c.kind === 'study' ? `${esc(c.label || 'Study')} · ${esc(sName(c.s))} ${c.s}:${c.a}` : `${esc(t ? t.name : c.t)} · ${esc(sName(c.s))} ${c.s}:${c.a}`;
  const hasAr = !!(v.orig.ar || v.ar), hasEn = !!(v.orig.en || v.en), show = c.show || 'both';
  const seg = hasAr && hasEn ? `<span class="cseg">${[['both', 'Both'], ['ar', 'Arabic'], ['en', 'English']].map(([x, l]) => `<button data-cs="${i}:${x}" aria-pressed="${show === x}">${l}</button>`).join('')}</span>` : '';
  const linked = isLinked(c) && v.st !== 'missing' && c.kind !== 'phrase';
  const body = ed === 'trim' && linked ? trimUI(c, i, v) : ed === 'reword' ? rewordUI(c, i, v)
    : c.kind === 'phrase' ? phItemBody(c, v, page)
    : `${cAr(c) ? `<p class="car${c.kind === 'ayah' ? '' : ' sm'}">${esc(cAr(c))}</p>` : ''}${cEn(c) ? `<p class="cen">${esc(cEn(c))}</p>` : ''}`;
  const tools = `${seg}${linked ? `<button class="lnk" data-cedt="${c.id}:trim" aria-pressed="${ed === 'trim'}">${ed === 'trim' ? 'Done' : 'Trim'}</button>` : ''}<button class="lnk" data-cedt="${c.id}:reword" aria-pressed="${ed === 'reword'}">${ed === 'reword' ? 'Done' : 'Reword'}</button>${c.excerpt && ed !== 'trim' ? '<span class="cedited">trimmed</span>' : ''}${c.edit && ed !== 'reword' ? '<span class="cedited">reworded</span>' : ''}${mvTo}`;
  const href = clipPath(c), pk = passKey(c), col = isColl(L);
  const colx = col ? `<div class="ctools cxa"><select class="cmvto" data-ccp="${i}" aria-label="Copy to another collection"><option value="">Copy to…</option>${collections().filter(l => l !== L).map(l => `<option value="${esc(l.id)}">${esc(l.title)}</option>`).join('')}<option value="+">New collection…</option></select>
    <select class="cmvto" data-csend="${i}" aria-label="Send to a lecture"><option value="">Send to lecture…</option>${lectures().map(l => `<optgroup label="${esc(l.title)}"><option value="${esc(l.id)}|">End of the lecture</option>${sections(l).map(([s, j]) => `<option value="${esc(l.id)}|${j}">Section: ${esc(s.title || 'Untitled')}</option>`).join('')}</optgroup>`).join('')}</select>
    ${href ? `<a class="lnk" href="${esc(hrefOf(href))}" data-ctx="${esc(c.t || '')}:${c.ref && c.ref.seg != null ? c.ref.seg : ''}">Open in context</a>` : ''}</div>` : '';
  const pn = pk && c.ref && c.ref.t ? `<button class="lnk pnl" data-pnopen="${pk}" aria-expanded="${S.pnOpen === pk}">${NOTES[pk] ? 'Note on the passage ✎' : '+ Note on the passage note'}</button>` : '';
  return `<li class="clip${c.kind === 'ayah' ? ' ay' : ''}${c.kind === 'phrase' ? ' phc' : ''}${c.kind === 'study' ? ' st' : ''}${c.kind === 'lex' ? ' lx' : ''}" data-cid="${esc(c.id)}"${drag}><div class="ch">${href ? `<a href="${esc(hrefOf(href))}">${head}</a>` : `<span>${head}</span>`}${time}${mv}</div>
    ${clipFlag(c, v, i)}${body}${page && c.kind === 'ayah' ? ayNotesHTML(c) : ''}<div class="ctools">${tools}${pn}</div>${S.pnOpen === pk && pk ? pnEditor(pk) : ''}${colx}
    ${attNotes(c, pk)}${noteEd('item-' + c.id, {val: c.note || '', attr: `data-cn="${i}"`, cls: 'cnote', rows: 2, noexp: true, on: col ? 'on this item' : 'on this lecture item (your speaker notes)', label: 'Note on this item', ph: col ? 'A note on this item (optional)' : 'Your point here: it becomes a speaker note (optional)'})}${col ? '' : spSel}${alsoIn(c, L)}</li>`;
}
function phItemBody(c, v, page) {   // a phrase item: the Arabic words, their word-by-word English, the translation; on the planner page, the notes on them
  const ar = cAr(c), en = cEn(c), [gl, ...tr] = (en || '').split('\n'), r = c.ref, m = META[r.s], A = m && m.ayat[r.a - 1];
  const ns = page && A ? phNotes(r.s, r.a).filter(p => p.w1 <= r.w2 && p.w2 >= r.w1) : [];
  return `${ar ? `<p class="car">${esc(ar)}</p>` : ''}${gl ? `<p class="cen pgl">${esc(gl)}</p>` : ''}${tr.length ? `<p class="cen ptr">${esc(tr.join(' '))}</p>` : ''}
    ${ns.map(p => `<details class="cpn"${p.w1 === r.w1 && p.w2 === r.w2 ? ' open' : ''}><summary>${p.t ? esc(p.t) + ' · ' : ''}Your note on <span lang="ar" dir="rtl">${esc(phAr(A, p.w1, p.w2))}</span> <small>${phRange(p.w1, p.w2)}</small></summary><div class="mdv">${mdHTML(p.b)}</div></details>`).join('')}
    ${!page ? '' : `<p class="chint"><button class="lnk" data-phopen="${phNew(r.s, r.a, r.w1, r.w2)}">${ns.some(p => p.w1 === r.w1 && p.w2 === r.w2) ? 'Add another note on these words' : 'Add a note on these words'}</button></p>`}`;
}
function ayNotesHTML(c) {   // on the planner page: notes on parts of an ayah item, headed by their Arabic words
  const m = META[c.s], A = m && m.ayat[c.a - 1], ns = A ? phNotes(c.s, c.a) : []; if (!ns.length) return '';
  return `<details class="cpn"><summary>Your notes on parts of this ayah <small>${ns.length}</small></summary>${ns.map(p => `<div class="cpnx"><p class="cpnh"><span lang="ar" dir="rtl">${esc(phAr(A, p.w1, p.w2))}</span> <small>${esc(phGl(A, p.w1, p.w2))}</small>${p.t ? ` <b>${esc(p.t)}</b>` : ''}</p><div class="mdv">${mdHTML(p.b)}</div></div>`).join('')}</details>`;
}
function attNotes(c, pk) {   // notes on the passage, words or ayah that an item uses: shown with the item, read-only here
  const ns = itemNotes(c).filter(n => n.on !== 'on this lecture item'); if (!ns.length || (pk && S.pnOpen === pk) || c.kind === 'phrase') return '';
  return `<div class="attn">${ns.map(n => `<details class="cpn"><summary>Note · ${esc(n.on)}</summary><div class="mdv">${mdHTML(n.t)}</div></details>`).join('')}</div>`;
}
const sideCol = () => colById(S.sideCol) || inbox();
function inboxSide(L) {   // on the planner page: a collection, ready to drag or send into this lecture
  const ib = sideCol(); if (isInbox(L)) return '';
  const lab = c => c.kind === 'lex' ? lexLab(c) : c.kind === 'ayah' ? `Ayah ${c.s}:${c.a}` : c.kind === 'phrase' ? colLab(c) : c.kind === 'study' ? `${c.label || 'Study'} · ${c.s}:${c.a}` : `${REG(c.t) ? REG(c.t).name : c.t || ''} · ${c.s}:${c.a}`;
  return `<section class="lpinbox"><h3><label for="sideColSel">Collection</label> <small>${ib.clips.length}</small></h3><select id="sideColSel" class="cmvto wide">${collections().map(l => `<option value="${esc(l.id)}"${l === ib ? ' selected' : ''}>${esc(l.title)} (${l.clips.length})</option>`).join('')}</select> <a class="lnk sml" href="${hrefOf('collections')}">All collections</a>${ib.clips.length ? `<p class="sub">Drag into the lecture, or use the buttons.</p><ul class="inb">${ib.clips.map((c, i) => { const v = c.kind === 'text' || c.kind === 'space' ? {en: c.title || c.body || ''} : cview(c);
    return `<li draggable="true" data-drag="in:${i}"><b>${esc(lab(c))}</b><span>${esc((v.en || v.ar || '').slice(0, 110))}</span><div class="inbb"><button class="tool2 q" data-inb="${i}">Add here</button>${sections(L).length ? `<button class="tool2 q" data-insec="${i}">Send to section…</button>` : ''}</div></li>`; }).join('')}</ul>` : '<p class="sub">Nothing waiting. In the reader, tap a sentence and choose <b>Save</b>.</p>'}</section>`;
}
function hoptsHTML(L, page) {
  const ib = isInbox(L);
  const o = lopt(), hck = (k, l, id) => `<label class="hock"><input type="checkbox" ${id ? `id="${id}"` : `data-lo="${k}"`}${(id ? LEC.withNotes : o[k]) ? ' checked' : ''}><span>${l}</span></label>`;
  const hsel = (k, l, opts) => `<label class="hosel"><span>${l}</span><select data-lo="${k}">${opts.map(([v, t]) => `<option value="${v}"${String(o[k]) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  return ib ? '' : `<details class="hopts"${page ? ' open' : ''}><summary>Handout options</summary><div class="hogrid">
    <div class="hogroup"><div class="hoh">Show on the handout</div>${hck('cite', 'Where each quote comes from')}${hck('heads', 'Source headings (tafsir · surah:ayah)')}${hck('nums', 'Numbers on the items')}${hck('foot', 'Footer note about the English')}${Object.values(NOTES).some(x => x && x.trim()) ? hck('', 'Notes on the ayat, words and passages used', 'lecNotes') : ''}</div>
    <div class="hogroup"><div class="hoh">Page</div>${hsel('size', 'Text size', [['s', 'Small'], ['m', 'Normal'], ['l', 'Large']])}${hsel('margin', 'Margin for handwriting', [['0', 'None'], ['1', 'Narrow (right)'], ['2', 'Wide (right)']])}</div></div></details>`;
}
function lecPanel(page) {
  const L = lec(), cs = L.clips, ib = isInbox(L);
  const pick = `<select id="lecSel" aria-label="Choose lecture">${LEC.list.map((l, i) => isColl(l) ? '' : `<option value="${i}"${i === LEC.cur ? ' selected' : ''}>${esc(l.title)} (${nItems(l)})</option>`).join('')}</select>`;
  const items = cs.map((c, i) => clipItem(c, i, cs, L, page)).join('');
  if (page && PH()) return lecPhone();
  const hopts = hoptsHTML(L, page);
  const empty = ib ? `<div class="lempty"><p><b>Saved is empty.</b></p><p>While you read, tap a sentence (or select some words) and choose <b>Save</b>. Everything lands here, linked to its source, ready to be moved into a lecture with <b>Move to…</b> or by dragging it on the lecture page.</p></div>`
    : `<div class="lempty"><p><b>Nothing in this lecture yet.</b></p><p>In any tafsir, tap a sentence or select some words, then choose <b>Add to lecture</b> or <b>Save</b>. Use <b>+ This ayah</b> to add the ayah itself as a heading slide. Items in the Study drawer have a <b>+ Lecture</b> button. <b>+ Text</b> adds your own words; <b>+ Writing space</b> leaves room to write by hand.</p><p>When you're ready, print a handout or present it.</p></div>`;
  const acts = ib ? `${S.surah != null ? '<button class="tool2 q" id="lecAyah">+ This ayah</button>' : ''}${cs.length ? '<button class="tool2 q" id="inbClear">Clear Saved</button>' : ''}`
    : `${nItems(L) ? `<button class="tool2" id="lecPresent">Present</button><button class="tool2" id="lecPrint">Print handout</button><button class="tool2" id="lecCopy">Copy as text</button>${xmenu(cs.length)}${SYNC.sb ? `<button class="tool2 q" id="lecShare" title="A read-only link anyone can open">Share link</button>` : ''}${cs.some(c => c.t) ? '<button class="tool2 q" id="lecBib">Bibliography</button>' : ''}` : ''}
    ${S.surah != null ? '<button class="tool2 q" id="lecAyah">+ This ayah</button>' : ''}<button class="tool2 q" id="lecText">+ Text</button><button class="tool2 q" id="lecSpace">+ Writing space</button>`;
  const title = ib ? `<h2 class="lptitle ib">Saved</h2>` : `<input id="lecTitle" class="lptitle" value="${esc(L.title)}" aria-label="Lecture title">`;
  if (page) {
    const outl = cs.map((c, i) => { const lab = c.kind === 'space' ? 'Writing space' : c.kind === 'text' ? (c.title || (c.body || '').slice(0, 40) || 'Your text') : c.kind === 'lex' ? lexLab(c) : c.kind === 'ayah' ? `Ayah ${c.s}:${c.a}` : c.kind === 'phrase' ? colLab(c) : `${c.kind === 'study' ? (c.label || 'Study') : (REG(c.t) ? REG(c.t).name : c.t)} · ${c.s}:${c.a}`; return `<li class="${c.kind === 'ayah' || c.sec ? 'oy' : ''}"><button class="lnk" data-lgo="${i}">${esc(lab)}</button></li>`; }).join('');
    return `<div class="lpage"><div class="lptop"><button class="tool2 q" id="lecBack">← Back to reading</button><h1>Lecture planner ${hq('planning-a-lecture', 'planning a lecture')}</h1></div>
    <div class="lpgrid"><aside class="lpside">
      <section><h3>Your lectures</h3><ul class="lplist">${LEC.list.map((l, i) => isColl(l) ? '' : `<li><button data-lsel="${i}" aria-current="${i === LEC.cur}"${isInbox(l) ? ' class="ibx"' : ''}><span>${esc(isInbox(l) ? 'Saved' : l.title)}</span><small>${nItems(l)} item${nItems(l) === 1 ? '' : 's'}</small></button></li>`).join('')}</ul>
        <div class="lacts"><button class="tool2 q" id="lecNew">+ New lecture</button>${!ib && (lectures().length > 1 || cs.length) ? `<button class="tool2 q" id="lecDel">Delete this one</button>` : ''}</div></section>
      ${inboxSide(L)}
      ${cs.length ? `<section><h3>Outline</h3><ol class="lpout">${outl}</ol></section>` : ''}
      ${hopts ? `<section>${hopts}</section>` : ''}${ib ? '' : `<section>${tplSide(L)}</section>`}</aside>
    <section class="lpmain">${title}${ib ? '' : timingBar(L, true)}<div class="lacts">${acts}</div>${ib ? '' : slideStrip()}
      ${cs.length ? `<ol class="clips" data-drop="1">${items}</ol>` : `<div class="clips-empty" data-drop="1">${empty}</div>`}</section></div></div>`;
  }
  return `<div class="stop"><div class="sttl">Lecture ${hq('planning-a-lecture', 'planning a lecture')}</div><button class="sclose" id="lecFull" aria-label="Open the lecture planner as a full page" title="Open as a full page">⤢</button>${dockOn() ? `<button class="sclose" id="lecClose" aria-label="Collapse the lecture panel" title="Collapse the lecture panel">›</button>` : `<button class="sclose" id="lecClose" aria-label="Close">✕</button>`}</div>
  <div class="lbar"><p class="lcol"><a class="lnk" href="${hrefOf('collections')}">Collections</a> <small>${collections().reduce((n, l) => n + l.clips.length, 0)} items</small></p>${pick}${ib ? '' : `<input id="lecTitle" value="${esc(L.title)}" aria-label="Lecture title">`}<div class="lacts">
    ${acts}<button class="tool2 q" id="lecNew">New lecture</button>${!ib && (lectures().length > 1 || cs.length) ? `<button class="tool2 q" id="lecDel">Delete</button>` : ''}</div>
    ${ib ? '' : timingBar(L)}${hopts}</div>
  <div class="sbody">${cs.length ? `<ol class="clips">${items}</ol>` : empty}</div>`;
}

/* ---------- lecture templates and timing ---------- */
const TPLS = [
  {id: 'blank', name: 'Blank', items: []},
  {id: 'khutbah', name: 'Khutbah', target: 25, items: [['Opening praise', 'Ḥamd, shahāda, ṣalawāt and the call to taqwā'], ['The ayah', 'The ayah at the heart of the khutbah'], ['Points', 'Two or three points from the tafsirs'], ['Reminder', 'What should the listener take home?'], ['Closing duʿāʾ', 'End of the first khutbah'], ['Second khutbah', 'Praise, ṣalawāt, a short reminder and duʿāʾ']]},
  {id: 'halaqa', name: 'Halaqa / dars', target: 45, items: [['Introduction', 'Why this passage, and what we will cover'], ['The ayah', ''], ['Word study', 'Key words and their roots'], ['Tafsir points', 'What the mufassirūn say'], ['Lessons', 'What we take from it'], ['Questions and answers', '']]},
  {id: 'ayah', name: 'Āyah study', target: 30, items: [['The ayah', ''], ['Words', 'Key words and roots'], ['Occasion of revelation', 'If one is reported'], ['First tafsir view', ''], ['Second tafsir view', ''], ['Third tafsir view', ''], ['Reflections', '']]},
  {id: 'theme', name: 'Thematic talk', target: 40, items: [['The question', 'What does the Qurʾan say about…?'], ['First ayah', ''], ['Second ayah', ''], ['Third ayah', ''], ['Drawing it together', 'Where the mufassirūn agree and differ'], ['Conclusion', '']]},
];
let MYTPL = store('ct-templates') || [];
const saveTpl = () => store('ct-templates', MYTPL);
function newLecture(tp) {
  const items = (tp ? tp.items : []).map(([title, prompt]) => ({kind: 'text', sec: 1, id: newId(), v: 2, s: M ? M.n : 1, a: S.ayah, title, prompt, body: ''}));
  const onAyah = M && S.surah === M.n && !PAGE && tp && tp.id !== 'blank', ai = items.findIndex(c => /^the ayah$/i.test(c.title || ''));
  if (onAyah && ai >= 0) items.splice(ai + 1, 0, {note: '', ...ayahClip(M.n, S.ayah)});   // F17: started on an ayah: it goes into "The ayah"
  LEC.list.push({id: newId(), ts: 0, title: tp && tp.id !== 'blank' ? tp.name + (onAyah ? ` – ${sName(M.n)} ${M.n}:${S.ayah}` : '') : 'Lecture ' + (lectures().length + 1), clips: items, ...(tp && tp.target ? {target: tp.target, timing: true} : {})});
  LEC.cur = LEC.list.length - 1; saveLec(); render();
}
function tplDialog() {
  let d = $('#tplDlg'); if (!d) { d = document.createElement('dialog'); d.id = 'tplDlg'; d.className = 'setdlg tpldlg'; d.setAttribute('aria-label', 'New lecture'); document.body.appendChild(d); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  const card = (t, own) => `<button class="tplc" data-tpl="${own ? 'my:' : ''}${esc(t.id)}"><b>${esc(t.name)}</b><small>${t.items.length ? t.items.map(x => esc(x[0])).join(' · ') : 'Start from nothing'}${t.target ? ` · about ${t.target} min` : ''}</small></button>`;
  d.innerHTML = `<div class="sethead"><h2>New lecture</h2><form method="dialog"><button class="sx" aria-label="Close">✕</button></form></div><section class="tplb"><p class="sub">A template gives you section headings to fill. Send passages into a section from Saved or from any tafsir row.</p>
    <div class="tplg">${TPLS.map(t => card(t)).join('')}</div>${MYTPL.length ? `<h3>Your templates</h3><div class="tplg">${MYTPL.map(t => card(t, true)).join('')}</div>` : ''}</section>`;
  if (!d.open) d.showModal();
}
function tplSide(L) {
  return `<h3>Template</h3><div class="lacts"><button class="tool2 q" id="tplSave"${L.clips.some(c => c.kind === 'text') ? '' : ' disabled title="Add some headings (+ Text) first"'}>Save structure as a template</button></div>
    ${MYTPL.length ? `<ul class="mytpl">${MYTPL.map((t, i) => `<li><span>${esc(t.name)}</span><button class="lnk" data-tplren="${i}">Rename</button><button class="lnk" data-tpldel="${i}">Delete</button></li>`).join('')}</ul>` : ''}
    <p class="sub">Saves the headings, prompts and target length, not the content.</p>`;
}
const sections = L => L.clips.map((c, i) => [c, i]).filter(([c]) => c.kind === 'text' && (c.sec || c.title));
function sendToSection(L, j, item) {   // after the section's own items, before the next heading
  let at = L.clips.length; for (let k = j + 1; k < L.clips.length; k++) if (L.clips[k].kind === 'text' && (L.clips[k].sec || L.clips[k].title)) { at = k; break; }
  return at;
}
function secMenu(rect, what) {   // F19: choose a section (or the end); the last choice is remembered for this lecture
  const L = lec(), p = $('#pop'), last = (S.lastSec || {})[L.id]; SECPICK = what;
  const secs = sections(L), cur = secs.find(([c]) => c.id === last) ? last : last === 'end' ? 'end' : null;
  p.classList.remove('wpop'); p.innerHTML = `<div class="secm" role="menu"><b>Add to a section of “${esc(L.title)}”</b>${secs.map(([c, i]) => `<button role="menuitem" data-tosec="${i}"${c.id === cur ? ' aria-current="true"' : ''}>${esc(c.title || (c.body || '').slice(0, 40) || 'Untitled section')}${c.id === cur ? ' <small>last used</small>' : ''}</button>`).join('')}<button role="menuitem" data-tosec="end"${cur === 'end' ? ' aria-current="true"' : ''}>End of the lecture${cur === 'end' ? ' <small>last used</small>' : ''}</button></div>`; p.hidden = false;
  p.style.left = Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, rect.left)) + 'px'; p.style.top = Math.max(8, Math.min(innerHeight - p.offsetHeight - 8, rect.bottom + 6)) + 'px';
  const f = p.querySelector('[aria-current=true]') || p.querySelector('[data-tosec]'); if (f) setTimeout(() => f.focus({preventScroll: true}), 20);
}
let SECPICK = null;
const wc = s => ((s || '').match(/\S+/g) || []).length;
function itemSecs(c) {   // estimated speaking time: English ~130 words a minute, Arabic ~90, an ayah slide 30 s, writing space 0
  if (c.kind === 'space') return 0;
  if (c.kind === 'text') return ((c.sec ? 0 : wc(c.title)) + wc(c.body)) / 130 * 60;   // a section heading takes no time
  if (c.kind === 'ayah') return 30 + wc(c.note) / 130 * 60;
  return wc(cEn(c)) / 130 * 60 + wc(cAr(c)) / 90 * 60 + wc(c.note) / 130 * 60;
}
const fmtMin = s => s < 60 ? `${Math.max(0, Math.round(s))} s` : `${Math.round(s / 60)} min`;
const lecSecs = L => L.clips.reduce((t, c) => t + itemSecs(c), 0);
function timingBar(L, page) {
  if (!L.timing) return `<p class="tbar off"><button class="lnk" id="lecTiming">Show timing</button></p>`;
  const tot = lecSecs(L), tg = (+L.target || 0) * 60, pc = tg ? Math.min(100, tot / tg * 100) : 0;
  return `<div class="tbar"><span>About <b>${fmtMin(tot)}</b> to deliver</span><label>Target <input type="number" min="0" max="300" step="5" id="lecTarget" value="${L.target || ''}" placeholder="—"> min</label>${tg ? `<span class="tmeter${tot > tg ? ' over' : ''}" role="meter" aria-valuemin="0" aria-valuemax="${tg}" aria-valuenow="${Math.round(tot)}" aria-label="Estimated length against the target"><i style="width:${pc}%"></i></span><span class="sub">${tot > tg ? fmtMin(tot - tg) + ' over' : fmtMin(tg - tot) + ' to spare'}</span>` : ''}<button class="lnk" id="lecTiming">Hide timing</button>${page ? '<span class="sub">English ~130 words a minute, Arabic ~90, ayah slides 30 s.</span>' : ''}</div>`;
}

function lecMarkdown() {
  const L = lec(), out = [`# ${L.title}`, ''], seen = new Set();
  for (const c of L.clips) {
    if (c.kind === 'space') { out.push('_(space for notes)_', ''); continue; }
    out.push(c.kind === 'ayah' ? `## ${sName(c.s)} ${c.s}:${c.a}\n\n${clipText(c, true)}` : clipText(c, true));
    if (c.note) out.push(`\n${c.note}`);
    const k = `${c.s}:${c.a}`;
    if (LEC.withNotes && !seen.has(k) && NOTES[k] && NOTES[k].trim()) { seen.add(k); out.push(`\n**Note on ${k}:** ${NOTES[k].trim()}`); }
    if (LEC.withNotes && c.ref && c.ref.t) { const pk = passKey(c); if (pk && (NOTES[pk] || '').trim()) out.push(`\n**Note on ${tafName(c.ref.t)}’s comment:** ${NOTES[pk].trim()}`); }
    if (LEC.withNotes && (c.kind === 'ayah' || c.kind === 'phrase') && !seen.has(k + 'w')) { seen.add(k + 'w'); for (const p of phNotes(c.s, c.a)) { const A = META[c.s] && META[c.s].ayat[c.a - 1]; out.push(`\n#### ${A ? phAr(A, p.w1, p.w2) : ''} (${k}, ${phRange(p.w1, p.w2)}${A ? ': ' + phGl(A, p.w1, p.w2) : ''})${p.t ? ' ' + p.t : ''}\n\n${p.b.trim()}`); } }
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
    const k = `${c.s}:${c.a}`, A = META[c.s] && META[c.s].ayat[c.a - 1];
    let nt = LEC.withNotes && !seen.has(k) && NOTES[k] && NOTES[k].trim() ? (seen.add(k), `<div class="pnote"><b>Note on ${k}:</b> ${mdHTML(NOTES[k].trim())}</div>`) : '';
    if (LEC.withNotes && c.ref && c.ref.t) { const pk = passKey(c); if (pk && (NOTES[pk] || '').trim()) nt += `<div class="pnote"><b>Note on ${esc(tafName(c.ref.t))}’s comment:</b> ${mdHTML(NOTES[pk].trim())}</div>`; }
    if (LEC.withNotes && A && (c.kind === 'ayah' || c.kind === 'phrase') && !seen.has(k + 'w')) { seen.add(k + 'w'); nt += phNotes(c.s, c.a).map(p => `<div class="pnote"><h4 class="pnh"><span lang="ar" dir="rtl">${esc(phAr(A, p.w1, p.w2))}</span> <small>${esc(phGl(A, p.w1, p.w2))} · ${k}, ${phRange(p.w1, p.w2)}</small>${p.t ? ` ${esc(p.t)}` : ''}</h4>${mdHTML(p.b)}</div>`).join(''); }
    const ar = cAr(c), en = cEn(c);
    if (c.kind === 'phrase') return `<section class="pay"><h2>${n}${esc(sName(c.s))} ${k} <small>${phRange(c.ref.w1, c.ref.w2)}</small></h2>${ar ? `<p class="par">${esc(ar)}</p>` : ''}${en ? `<p class="pen">${esc(en).replace(/\n/g, '<br>')}</p>` : ''}${c.note ? `<p class="pmy">${esc(c.note)}</p>` : ''}${nt}${lines(c.sp)}</section>`;
    if (c.kind === 'ayah') return `<section class="pay"><h2>${n}${esc(sName(c.s))} ${k}</h2>${ar ? `<p class="par">${esc(ar)}</p>` : ''}${en ? `<p class="pen">${esc(en)}</p>` : ''}${c.note ? `<p class="pmy">${esc(c.note)}</p>` : ''}${nt}${lines(c.sp)}</section>`;
    const t = REG(c.t), hd = o.heads ? `<p class="phd">${n}${c.kind === 'lex' ? esc(lexLab(c)) : `${esc(c.kind === 'study' ? (c.label || '') : (t ? t.name : ''))} · ${esc(sName(c.s))} ${k}`}</p>` : (n ? `<p class="phd">${n}</p>` : '');
    return `<section class="pclip">${hd}${ar ? `<p class="par sm">${esc(ar)}</p>` : ''}${en ? `<p class="pen">“${esc(en)}”</p>` : ''}${o.cite ? `<p class="pcite">— ${esc(citeLine(c))}</p>` : ''}${c.note ? `<p class="pmy">${esc(c.note)}</p>` : ''}${nt}${lines(c.sp)}</section>`;
  }).join('') + (o.foot ? `<p class="pfoot">Prepared with Comparative Tafseer. Tafsir English is AI-assisted and unverified; check it against the Arabic.</p>` : '');
  const css = [...document.styleSheets].map(sh => { try { return [...sh.cssRules].filter(r => r.media && /print/.test(r.media.mediaText)).map(r => [...r.cssRules].filter(x => x.selectorText && x.selectorText.includes('#printArea')).map(x => x.cssText).join('\n')).join('\n'); } catch (e) { return ''; } }).join('\n');
  printFrame(L.title, `html,body{background:#fff;color:#000;margin:0}@page{margin:16mm}#printArea{display:block}${css}`, `<div id="printArea" class="${$('#printArea').className}">${$('#printArea').innerHTML}</div>`);
}

function fallbackPrint() {
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); removeEventListener('afterprint', done); };
  addEventListener('afterprint', done); setTimeout(() => window.print(), 50);
}

/* ---------- slides: presenter view, audience window, PowerPoint and PDF export ----------
   One list of slides (buildSlides) feeds the presenter, the audience window, the preview strip and both exports.
   Settings live with each lecture (L.slides). Long passages are split by sentence so no slide is a wall of text. */
const SDEF = {theme: 'dark', scale: 'm', show: 'item', side: false, cite: true, ref: true};
const sopt = (L = lec()) => L.slides = {...SDEF, ...(L.slides || {})};
const STHEME = {dark: ['Dark', '0F1D4A', 'FFFFFF', 'FFB38A'], light: ['Light', 'FFFFFF', '1B2230', '1F3A8F'], parch: ['Parchment', 'F4ECD8', '33271A', '8E2F1F'], plain: ['Plain, high contrast', '000000', 'FFFFFF', 'FFD400']};
const SZ = {s: .85, m: 1, l: 1.15, xl: 1.32};
const nWords = s => ((s || '').match(/\S+/g) || []).length;
function sentences(t, ar) {
  const lim = ar ? 45 : 70, out = [];
  for (const s of t.replace(/[ \t]+/g, ' ').trim().split(ar ? /(?<=[.!?؟۔:؛])\s+/ : /(?<=[.!?;:]["”’)]?)\s+/)) {
    const w = s.split(' '); for (let i = 0; i < w.length; i += lim) out.push(w.slice(i, i + lim).join(' '));
  }
  return out.filter(Boolean);
}
function chunks(t, n, ar) {   // n parts of about equal length, cut between sentences
  if (!t || n <= 1) return [t || '']; const ss = sentences(t, ar), tot = nWords(t), out = []; let cur = [], cw = 0, done = 0;
  for (const s of ss) { const w = nWords(s); if (cur.length && out.length < n - 1 && cw + w / 2 > (tot - done) / (n - out.length)) { out.push(cur.join(' ')); done += cw; cur = []; cw = 0; } cur.push(s); cw += w; }
  if (cur.length) out.push(cur.join(' ')); while (out.length < n) out.push(''); return out;
}
const lecDate = () => new Date().toLocaleDateString(undefined, {day: 'numeric', month: 'long', year: 'numeric'});
function buildSlides(L = lec()) {
  const o = sopt(L), out = [{kind: 'title', title: L.title, date: lecDate(), ci: -1}];
  if (!L.clips.length && M) { const A = M.ayat[S.ayah - 1]; return [{kind: 'ayah', ci: -1, ref: `${sName(M.n)} ${M.n}:${A.n}`, ar: A.ar, en: ayahTrText(A), note: ''}]; }
  L.clips.forEach((c, ci) => {
    if (c.kind === 'space') return;
    if (c.kind === 'text') { const n = Math.max(1, Math.ceil(nWords(c.body) / 70)); chunks(c.body || '', n).forEach((x, j) => out.push({kind: 'text', ci, title: c.title || '', en: x, part: n > 1 ? `${j + 1}/${n}` : '', note: c.note || ''})); return; }
    const show = c.sshow || (o.show === 'item' ? c.show || 'both' : o.show), ay = c.kind === 'ayah' || c.kind === 'phrase', t = REG(c.t);
    const v = cview(c); let ar = show === 'en' ? '' : v.ar, en = show === 'ar' ? '' : v.en;
    if (!ar && !en) { ar = v.ar; en = v.en; }   // asked for a side the item doesn't have
    const ref = c.kind === 'lex' ? lexLab(c) : c.kind === 'phrase' ? `${sName(c.s)} ${c.s}:${c.a} · ${phRange(c.ref.w1, c.ref.w2)}` : ay ? `${sName(c.s)} ${c.s}:${c.a}` : `${c.kind === 'study' ? c.label || 'Study' : t ? t.name : ''} · ${sName(c.s)} ${c.s}:${c.a}`;
    const cite = ay ? '' : c.kind === 'lex' ? lexCiteLine(c).split('. Arabic text')[0] : c.kind === 'study' ? c.src || '' : t ? (t.author || t.name) + (t.about && t.about.title ? ', ' + t.about.title : '') : '';
    const n = Math.max(1, Math.ceil(nWords(en) / 70), Math.ceil(nWords(ar) / 45)), A = chunks(ar, n, true), E = chunks(en, n);
    for (let j = 0; j < n; j++) out.push({kind: ay ? 'ayah' : 'clip', ci, ref, ar: A[j], en: E[j], cite, part: n > 1 ? `${j + 1}/${n}` : '', note: itemNoteText(c)});
  });
  return out;
}
function slideHTML(sl, o) {
  let h;
  if (sl.kind === 'title') h = `<div class="s-st">${esc(sl.title)}</div>${sl.date ? `<div class="s-sdt">${esc(sl.date)}</div>` : ''}`;
  else if (sl.kind === 'text') h = `${sl.title ? `<div class="s-st sm">${esc(sl.title)}</div>` : ''}${sl.en ? `<div class="s-se">${esc(sl.en).replace(/\n/g, '<br>')}</div>` : ''}`;
  else { const ay = sl.kind === 'ayah', q = !ay && !sl.part;
    h = `${o.ref && sl.ref ? `<div class="s-sr">${esc(sl.ref)}</div>` : ''}<div class="s-sx${sl.ar && sl.en ? ' two' : ''}">${sl.ar ? `<div class="s-sa${ay ? ' big' : ''}" lang="ar" dir="rtl">${esc(sl.ar)}</div>` : ''}${sl.en ? `<div class="s-se">${q ? '“' : ''}${esc(sl.en).replace(/\n/g, '<br>')}${q ? '”' : ''}</div>` : ''}</div>${o.cite && sl.cite ? `<div class="s-sc">— ${esc(sl.cite)}</div>` : ''}`; }
  return `<div class="sl th-${o.theme} sc-${o.scale}${o.side ? ' side' : ''}"><div class="s-sb">${h}</div>${sl.part ? `<span class="s-spt">${sl.part}</span>` : ''}</div>`;
}
function fitSlides(root) {   // shrink the text of any slide whose content overflows
  root.querySelectorAll('.sl').forEach(s => { const b = s.querySelector('.s-sb'); if (!b || !s.offsetHeight) return; let k = 1; s.style.setProperty('--k', 1);
    while (k > .4 && (b.scrollHeight > b.clientHeight + 2 || b.scrollWidth > b.clientWidth + 2)) { k -= .06; s.style.setProperty('--k', k.toFixed(2)); } });
}
function slideOpts() {
  const o = sopt(), so = (k, v, l) => `<button data-so="${k}" data-v="${v}" aria-pressed="${String(o[k]) === String(v)}">${l}</button>`, row = (l, x) => `<div class="sorow"><span>${l}</span><div class="opts sm">${x}</div></div>`;
  return `<div class="sogrid">${row('Theme', Object.entries(STHEME).map(([k, v]) => so('theme', k, v[0])).join(''))}${row('Text size', ['s', 'm', 'l', 'xl'].map(k => so('scale', k, k.toUpperCase())).join(''))}
    ${row('Show', so('show', 'item', 'As set on each item') + so('show', 'both', 'Both') + so('show', 'ar', 'Arabic') + so('show', 'en', 'English'))}${row('Arabic and English', so('side', 'false', 'Arabic on top') + so('side', 'true', 'Side by side'))}
    ${row('Source line', so('cite', 'true', 'Show') + so('cite', 'false', 'Hide'))}${row('Reference', so('ref', 'true', 'Show') + so('ref', 'false', 'Hide'))}</div><p class="srcnote">${hq('presenting#slide-settings', 'slide settings')} Saved with this lecture. Long passages are split over several slides (numbered 1/3, 2/3…). Writing spaces are skipped.</p>`;
}
function slideStrip() {
  const L = lec(); if (!L.clips.length) return ''; const o = sopt(L), sl = buildSlides(L);
  return `<section class="sstrip"><div class="ssh"><h3>Slides <small>${sl.length}</small></h3><span class="sub">Click a slide to start presenting from it.</span></div><div class="ssrow">${sl.map((s, i) => `<button class="sthumb" data-pgo="${i}" aria-label="Present from slide ${i + 1}">${slideHTML(s, o)}<span>${i + 1}</span></button>`).join('')}</div>
    <details class="sopts"><summary>Slide options</summary>${slideOpts()}</details></section>`;
}
const xmenu = n => `<details class="xmenu"><summary class="tool2 q"${n ? '' : ' aria-disabled="true"'}>Export slides</summary><div class="xm"><button class="tool2" id="lecPptx"${n ? '' : ' disabled'}>PowerPoint (.pptx)</button><button class="tool2 q" id="lecSPdf"${n ? '' : ' disabled'}>PDF of the slides</button>
  <p class="xhint">Arabic shows best with the free <a href="https://fonts.google.com/specimen/Amiri" target="_blank" rel="noopener">Amiri font</a> installed.</p><p class="xhint">Want it in Canva? Upload the .pptx in Canva (Create a design › Import).</p></div></details>`;

/* presenter: the lecturer's screen. The audience window shows only the slide; both stay in step over BroadcastChannel. */
let PRES = null, AUD = null, AUDW = null;
const BC = (() => { try { return new BroadcastChannel('ct-present'); } catch (e) { return null; } })();
function psend(m) { m.ct = 1; try { if (BC) BC.postMessage(m); else if (AUD && window.opener) window.opener.postMessage(m, location.origin); else if (AUDW && !AUDW.closed) AUDW.postMessage(m, location.origin); } catch (e) {} }
const pstate = () => PRES && psend({t: 'state', i: PRES.i, slides: PRES.slides, o: sopt()});
function onPres(m) {
  if (!m || !m.ct) return;
  if (PRES && !AUD) { if (m.t === 'hello') pstate(); if (m.t === 'go') { PRES.i = Math.max(0, Math.min(PRES.slides.length - 1, m.i)); drawPres(); } return; }
  if (AUD) { if (m.t === 'state') { AUD.slides = m.slides; AUD.o = m.o; AUD.i = m.i; AUD.live = true; } if (m.t === 'end') { AUD.ended = true; try { window.close(); } catch (e) {} } drawAud(); }
}
if (BC) BC.onmessage = e => onPres(e.data);
addEventListener('message', e => { if (e.origin === location.origin) onPres(e.data); });
function present(at = 0) {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const slides = buildSlides(); if (!slides.length) return;
  PRES = {slides, i: Math.max(0, Math.min(slides.length - 1, at)), set: false, el: 0, st: null}; $('#present').hidden = false; drawPres();
  try { $('#present').requestFullscreen && $('#present').requestFullscreen().catch(() => {}); } catch (e) {}
  clearInterval(present.tk); present.tk = setInterval(tick, 1000);
}
const hms = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
function tick() {
  if (!PRES) return clearInterval(present.tk);
  const c = $('#ppClock'), el = $('#ppEl'); if (c) c.textContent = new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
  const used = PRES.el + (PRES.st ? Date.now() - PRES.st : 0); if (el) el.textContent = hms(used);
  const mt = $('#ppMeter'), tg = (+lec().target || 0) * 60000; if (mt && tg) { mt.classList.toggle('over', used > tg); mt.firstChild.style.width = Math.min(100, used / tg * 100) + '%'; }
}
function pgo(i) {
  const P = AUD || PRES; if (!P || !P.slides) return; P.i = Math.max(0, Math.min(P.slides.length - 1, i));
  if (AUD) { psend({t: 'go', i: P.i}); drawAud(); } else drawPres();
}
function drawPres() {
  if (PH()) return drawPresPh();
  const {slides, i} = PRES, o = sopt(), c = slides[i], nx = slides[i + 1], clip = c.ci >= 0 ? lec().clips[c.ci] : null, run = !!PRES.st;
  const lab = s => s.kind === 'title' ? 'Title' : s.kind === 'text' ? (s.title || 'Your text') : s.ref || '';
  const per = clip && clip.kind !== 'text' && (cAr({...clip, show: 'both'}) && cEn({...clip, show: 'both'})) ? `<div class="pph">This slide shows</div><div class="opts sm">${[['', 'As set'], ['both', 'Both'], ['ar', 'Arabic'], ['en', 'English']].map(([v, l]) => `<button data-ss="${v}" aria-pressed="${(clip.sshow || '') === v}">${l}</button>`).join('')}</div>` : '';
  $('#present').innerHTML = `<div class="pp${PRES.set ? ' pset' : ''}" role="dialog" aria-label="Presenter view">
    <div class="pptop"><b class="ppt">${esc(lec().title)}</b><span class="ppclock" id="ppClock" title="Time now"></span>
      <span class="pptimer" title="Time since you started"><span id="ppEl">${hms(PRES.el + (run ? Date.now() - PRES.st : 0))}</span><button data-tm="go">${run ? 'Pause' : PRES.el ? 'Resume' : 'Start timer'}</button><button data-tm="0" aria-label="Reset the timer">Reset</button></span>${lec().timing ? `<span class="pptgt">Est. ${fmtMin(lecSecs(lec()))}${lec().target ? ` · target ${lec().target} min <span class="tmeter" id="ppMeter" aria-label="Time used against the target"><i></i></span>` : ''}</span>` : ''}
      <span class="spacer"></span><button id="ppAud" title="Open a second window for the projector or shared screen">Open audience window</button><button id="ppSet" aria-expanded="${PRES.set}">Slide settings</button><button id="presX">Exit</button></div>
    <div class="ppmain"><div class="ppcur">${slideHTML(c, o)}</div>
      <aside class="ppside"><div class="pph">Next</div><div class="ppnext">${nx ? slideHTML(nx, o) : '<div class="ppend">End of the lecture</div>'}</div>
        <div class="pph">Speaker notes</div><div class="ppnotes">${c.note ? esc(c.note).replace(/\n/g, '<br>') : '<i>No notes for this slide. Add a note to the item in the lecture, or to the passage it uses.</i>'}</div>${per}</aside>
      ${PRES.set ? `<aside class="ppsheet" aria-label="Slide settings"><div class="pph">Slide settings</div>${slideOpts()}</aside>` : ''}</div>
    <div class="ppbar"><button data-pv="-1"${i ? '' : ' disabled'} title="Previous slide (← key)">‹ Previous</button><span class="ppn">${i + 1} / ${slides.length}</span><button data-pv="1"${i < slides.length - 1 ? '' : ' disabled'} title="Next slide (→ key)">Next ›</button>
      <select id="ppJump" aria-label="Jump to slide">${slides.map((s, j) => `<option value="${j}"${j === i ? ' selected' : ''}>${j + 1}. ${esc(lab(s).slice(0, 60))}${s.part ? ' (' + s.part + ')' : ''}</option>`).join('')}</select></div></div>`;
  fitSlides($('#present')); tick(); pstate(); areaAuto();
}
function drawPresPh() {   // a phone: the slide, swipe or ‹ › to move, a notes toggle, Exit
  const {slides, i} = PRES, o = sopt(), c = slides[i];
  $('#present').innerHTML = `<div class="pp pphone" role="dialog" aria-label="Presenter view"><div class="pptop"><button id="presX">Exit</button><span class="ppn" aria-live="polite">${i + 1} / ${slides.length}</span><button id="ppNotes" aria-pressed="${!!PRES.notes}">Notes</button></div>
    <div class="ppcur">${slideHTML(c, o)}</div>${PRES.notes ? `<div class="ppnotes">${c.note ? esc(c.note).replace(/\n/g, '<br>') : '<i>No notes for this slide. Add a note to the item in the lecture, or to the passage it uses.</i>'}</div>` : ''}
    <div class="ppbar"><button data-pv="-1"${i ? '' : ' disabled'} aria-label="Previous slide">‹ Previous</button><button data-pv="1"${i < slides.length - 1 ? '' : ' disabled'} aria-label="Next slide">Next ›</button></div><p class="pphint">Swipe sideways to change slides.</p></div>`;
  fitSlides($('#present')); pstate(); areaAuto();
}
function endPresent() { psend({t: 'end'}); PRES = null; clearInterval(present.tk); $('#present').hidden = true; $('#present').innerHTML = ''; try { document.fullscreenElement && document.exitFullscreen(); } catch (e) {} }
function openAudience() {
  try { AUDW = window.open(hrefOf('audience'), 'ct-audience', 'popup,width=1280,height=720'); } catch (e) { AUDW = null; }
  if (!AUDW) return toast('The browser blocked the new window. Allow pop-ups for this site and try again.');
  setTimeout(pstate, 800);
}
/* the audience window: #/audience. It starts from this browser's saved lecture, then follows the presenter. */
function drawAud() {
  if (!AUD.slides) { AUD.slides = buildSlides(); AUD.o = sopt(); AUD.i = 0; }
  const s = AUD.slides[Math.min(AUD.i, AUD.slides.length - 1)];
  $('#present').hidden = false;
  $('#present').innerHTML = AUD.ended ? '<div class="audend">The presentation has ended. You can close this window.</div>' : `<div class="audw th-${AUD.o.theme}">${slideHTML(s, AUD.o)}</div>${AUD.hint === false ? '' : '<div class="audhint">Click for full screen · arrow keys move the slides</div>'}`;
  fitSlides($('#present'));
}

/* PowerPoint: PptxGenJS (MIT), loaded only when asked for */
const loadScript = src => new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
const fname = t => (t || 'Lecture').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Lecture';
function fitPt(text, w, h, max, ar) {   // a font size (pt) at which the text should fill the box without spilling
  const n = Math.max(1, (text || '').length), lh = ar ? 1.75 : 1.3, cw = ar ? .42 : .5;
  return Math.max(11, Math.min(max, Math.floor(Math.sqrt(.78 * w * h * 5184 / (n * cw * lh)))));
}
async function exportPptx() {
  const L = lec(), o = sopt(L), sl = buildSlides(L), [, bg, fg, acc] = STHEME[o.theme], z = SZ[o.scale] || 1;
  if (!window.PptxGenJS) { toast('Preparing the PowerPoint file…'); try { await loadScript('assets/vendor/pptxgen.bundle.js'); } catch (e) { return toast('Couldn’t load the PowerPoint exporter. Check your connection and try again.'); } }
  const P = new window.PptxGenJS(), W = 13.333, H = 7.5; P.layout = 'LAYOUT_WIDE'; P.title = L.title; P.company = 'Comparative Tafseer';
  const AR = {fontFace: 'Amiri', rtlMode: true, lang: 'ar-SA', align: 'center', valign: 'middle', color: fg, fit: 'shrink', margin: 6};
  const EN = {fontFace: 'Calibri', align: 'center', valign: 'middle', color: fg, fit: 'shrink', margin: 6};
  for (const s of sl) {
    const p = P.addSlide(); p.background = {color: bg};
    if (s.kind === 'title') { p.addText(s.title, {...EN, x: .8, y: 2.2, w: W - 1.6, h: 2, bold: true, fontSize: fitPt(s.title, W - 1.6, 2, 54 * z)}); p.addText(s.date, {...EN, x: .8, y: 4.3, w: W - 1.6, h: .6, fontSize: 18, color: acc}); }
    else if (s.kind === 'text') {
      let y = .7; if (s.title) { p.addText(s.title, {...EN, x: .8, y, w: W - 1.6, h: 1.3, bold: true, fontSize: fitPt(s.title, W - 1.6, 1.3, 40 * z)}); y = 2.1; }
      if (s.en) p.addText(s.en, {...EN, x: .9, y: s.title ? y : 1, w: W - 1.8, h: H - (s.title ? y : 1) - .7, fontSize: fitPt(s.en, W - 1.8, H - y - .7, 30 * z)});
    } else {
      const top = o.ref && s.ref ? 1.05 : .6, bot = o.cite && s.cite ? H - 1.05 : H - .6, ay = s.kind === 'ayah';
      if (o.ref && s.ref) p.addText(s.ref.toUpperCase(), {...EN, x: .8, y: .35, w: W - 1.6, h: .55, fontSize: 14, bold: true, color: acc, charSpacing: 2});
      if (o.cite && s.cite) p.addText('— ' + s.cite, {...EN, x: .8, y: H - .95, w: W - 1.6, h: .55, fontSize: 13, color: fg, transparency: 25});
      const hh = bot - top;
      if (s.ar && s.en && o.side) { const bw = (W - 2) / 2; p.addText(s.en, {...EN, x: .7, y: top, w: bw, h: hh, align: 'left', fontSize: fitPt(s.en, bw, hh, 28 * z)}); p.addText(s.ar, {...AR, x: .7 + bw + .6, y: top, w: bw, h: hh, align: 'right', fontSize: fitPt(s.ar, bw, hh, (ay ? 44 : 32) * z, true)}); }
      else if (s.ar && s.en) { const ra = Math.min(.68, Math.max(.32, s.ar.length / (s.ar.length + s.en.length * .9))), ha = hh * ra;
        p.addText(s.ar, {...AR, x: .8, y: top, w: W - 1.6, h: ha, fontSize: fitPt(s.ar, W - 1.6, ha, (ay ? 48 : 34) * z, true)});
        p.addText(ay || s.part ? s.en : `“${s.en}”`, {...EN, x: 1, y: top + ha, w: W - 2, h: hh - ha, fontSize: fitPt(s.en, W - 2, hh - ha, 28 * z)}); }
      else if (s.ar) p.addText(s.ar, {...AR, x: .8, y: top, w: W - 1.6, h: hh, fontSize: fitPt(s.ar, W - 1.6, hh, (ay ? 54 : 40) * z, true)});
      else if (s.en) p.addText(ay || s.part ? s.en : `“${s.en}”`, {...EN, x: 1, y: top, w: W - 2, h: hh, fontSize: fitPt(s.en, W - 2, hh, 32 * z)});
    }
    if (s.part) p.addText(s.part, {...EN, x: W - 1.3, y: H - .5, w: 1, h: .35, fontSize: 11, align: 'right', transparency: 40});
    if (s.note) p.addNotes(s.note);
  }
  try { await P.writeFile({fileName: fname(L.title) + '.pptx'}); toast('PowerPoint file saved'); } catch (e) { toast('The PowerPoint file could not be saved.'); }
}
/* print from a separate plain page (an iframe), so the reader's layout and theme can't leak in */
function printFrame(title, css, html, before) {
  const fonts = document.querySelector('link[href*="fonts.googleapis"]'), old = document.getElementById('printFrame'); if (old) old.remove();
  const f = document.createElement('iframe'); f.id = 'printFrame'; f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  f.srcdoc = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>${fonts ? fonts.outerHTML : ''}<style>${css}</style></head><body>${html}</body></html>`;
  f.onload = () => { const w = f.contentWindow; const go = () => { try { if (before) before(w.document); w.focus(); w.print(); } catch (e) { fallbackPrint(); } }; (w.document.fonts && w.document.fonts.ready ? w.document.fonts.ready : Promise.resolve()).then(() => setTimeout(go, 60)); };
  document.body.appendChild(f);
}
const slideCSS = () => [...document.styleSheets].map(sh => { try { return [...sh.cssRules].filter(r => r.selectorText && /^\.sl\b/.test(r.selectorText.trim())).map(r => r.cssText).join('\n'); } catch (e) { return ''; } }).join('\n');
function printSlides() {
  const L = lec(), o = sopt(L);
  printFrame(L.title, `@page{size:13.333in 7.5in;margin:0}html,body{margin:0;background:#fff}${slideCSS()}.sl.sl{width:13.333in;height:7.5in;aspect-ratio:auto;break-after:page;page-break-after:always;-webkit-print-color-adjust:exact;print-color-adjust:exact}`,
    buildSlides(L).map(s => slideHTML(s, o)).join(''), fitSlides);
}

/* ---------- search across the tafaseer ---------- */
const arNorm = s => s.replace(/[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
const enNorm = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[ʿʾ‘’'`]/g, '').toLowerCase();
let FIND = {q: '', scope: 'all', taf: '', res: null, busy: false, done: 0, total: 0};
function findPanel() {
  const opts = CAT.tafsirs.map(t => `<option value="${t.key}"${FIND.taf === t.key ? ' selected' : ''}>${esc(t.name)}</option>`).join('');
  let res = '';
  const total = FIND.ids ? FIND.ids.length : FIND.res ? FIND.res.length : 0;
  if (FIND.busy && !(FIND.res && FIND.res.length)) res = `<p class="loading">Searching…${FIND.total ? ` ${FIND.done} of ${FIND.total} texts` : ''}</p>`;
  else if (FIND.res) res = findResHTML(total);
  return `<div class="sethead"><h2>Search the tafsirs</h2><form method="dialog"><button class="sx" aria-label="Close">✕</button></form></div>
  <form class="fform" id="findForm"><input id="findQ" type="search" value="${esc(FIND.q)}" placeholder="English or Arabic, e.g. rashad, Dajjal, الرقيم" aria-label="Search text" autocomplete="off">
  <div class="frow"><div class="opts">${(opt('fscope', 'all', 'All surahs', FIND.scope) + opt('fscope', 'surah', 'This surah', FIND.scope) + opt('fscope', 'range', 'Surahs…', FIND.scope)).replace(/<button data-o=/g, '<button type="button" data-o=')}</div>${FIND.scope === 'range' ? `<input id="findR" class="frange" value="${esc(FIND.range || '')}" placeholder="e.g. 2-5 or 18" aria-label="Surah or range of surahs">` : ''}<select id="findT" aria-label="Which tafsir"><option value="">All tafsirs</option>${opts}</select></div>
  <div class="frow"><select id="findL" aria-label="Language"><option value="">English and Arabic</option><option value="en"${FIND.lang === 'en' ? ' selected' : ''}>English only</option><option value="ar"${FIND.lang === 'ar' ? ' selected' : ''}>Arabic only</option></select><label class="chk2"><input type="checkbox" id="findX"${FIND.exact ? ' checked' : ''}> Exact phrase</label><button class="tool2" type="submit">Search</button></div></form>
  <div class="fbody">${findRootHit()}${res}<p class="srcnote">Looking for a word’s root rather than passages? <a href="${hrefOf('root/')}">Open the root explorer</a>.</p><p class="srcnote">Finds passages that contain all your words, in any order. Arabic ignores vowel marks, hamza forms and the prefixes و ف ال; English ignores accents and case. A word also matches longer words that start with it.</p></div>`;
}
function findRootHit() {   // a query that is a root (كتب, k-t-b) gets a link to the root explorer above the passages
  const q = (FIND.q || '').trim(); if (!q || q.split(/\s+/).length > 3 || !(/^[\u0621-\u064A\s]{3,9}$/.test(q) || /^[a-z'ʿʾ]{1,3}(-[a-z'ʿʾ]{1,3}){2,3}$/i.test(q))) return '';
  const m = rootMatches(q, 1)[0]; if (!m || (rootFrom(q) && m.k !== rnorm(rootFrom(q)))) return '';
  return `<p class="froot"><a href="${hrefOf('root/' + rootSlug(m.k))}" data-fclose>Root <b lang="ar" dir="rtl">${esc(m.disp)}</b> (${esc(rootSlug(m.k))}): ${m.n} words in the Qurʾan, with the classical lexicons →</a></p>`;
}
function findResHTML(total) {   // the results: a count, then groups by surah:ayah, each result named by its tafsir (pages of 25)
  const note = FIND.note && !FIND.exact ? `<p class="srcnote">${esc(FIND.note)}</p>` : '';
  if (!FIND.res.length && !FIND.busy) {
    const where = FIND.scope === 'surah' && M ? ` in ${esc(sName(M.n))}` : FIND.scope === 'range' ? ' in these surahs' : '';
    const wide = FIND.scope !== 'all' && FIND.allN !== 0 ? `<p class="fwide">${FIND.allN ? `${FIND.allN} in all surahs: <button type="button" class="lnk" id="fAll">show</button>` : `<button type="button" class="lnk" id="fAll">Search all surahs</button>`}</p>` : '';
    return `<p class="fnone">No matches${where}.</p>${wide}${note}`;
  }
  const n = FIND.res.length, more = FIND.ids && (FIND.chk || 0) < FIND.ids.length;
  const count = FIND.ids ? (FIND.exact ? `${n} exact match${n === 1 ? '' : 'es'}${more ? ` so far (${FIND.chk} of ${total} passages with these words checked)` : ''}` : `${total} result${total === 1 ? '' : 's'}${total > n ? `, showing ${n}` : ''}`) : `${n >= 300 ? 'First 300' : n} result${n === 1 ? '' : 's'}`;
  let out = '', g = null;
  FIND.res.forEach((r, i) => {
    const key = `${r.s}:${r.ayat[0] || ''}`;
    if (key !== g) { if (g !== null) out += '</ol></li>'; g = key; out += `<li class="fgrp"><h3 class="fgh">${esc(sName(r.s))} ${r.s}:${r.ayat[0] || '…'}</h3><ol class="fres2">`; }
    out += `<li><button data-fr="${i}"><span class="fh">${esc(REG(r.t).name)}${r.ayat.length > 1 ? ` <span class="fcov">· comment on ayat ${r.ayat[0]}–${r.ayat[r.ayat.length - 1]}</span>` : ''}</span><span class="fx${r.ar ? ' ar' : ''}"${r.ar ? ' dir="rtl" lang="ar"' : ''}>${r.snip == null ? '<i class="ld">Loading the passage…</i>' : r.snip}</span></button></li>`;
  });
  if (g !== null) out += '</ol></li>';
  return `<p class="fcount">${count}</p>${note}<ol class="fres">${out}</ol>${FIND.busy ? '' : more ? '<p><button class="tool2" id="fMore">Show 25 more</button></p>' : ''}`;
}
function findRerun() {   // a filter changed: search again with the words in the box
  const q = $('#findQ'); if (q) FIND.q = q.value;
  if (FIND.q.trim().length >= 2) runFind(); else drawFind();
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
const shardName = t => String([...t.slice(0, 2)].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 1000003, 0) % ((SIDX && SIDX.shards) || 128));   // same as tools/search_index.py (shard count is in files.json)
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
async function idxSearch(raw, scope = FIND.scope) {
  if (!SIDX) { try { SIDX = await getJSON('data/sidx/files.json'); } catch (e) { return null; } }
  const all = qWords(raw).filter(w => !FIND.lang || (FIND.lang === 'ar') === /[\u0600-\u06FF]/.test(w)), common = all.filter(w => SIDX.common.includes(w)), words = all.filter(w => !SIDX.common.includes(w));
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
  const inSurah = scope === 'all' || scope === 'range' || !M ? null : M.n, rg = scope === 'range' ? (FIND.range || '').match(/^\s*(\d{1,3})\s*(?:[-–]\s*(\d{1,3}))?\s*$/) : null, lo = rg ? +rg[1] : 1, hi = rg ? +(rg[2] || rg[1]) : 114;
  const ord = CAT.tafsirs.map(t => t.key), L = [...hit].map(id => [id, locate(id)]).filter(([, l]) => (inSurah == null || l.n === inSurah) && l.n >= lo && l.n <= hi && (!FIND.taf || l.key === FIND.taf));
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
async function showMore() {   // the next 25 results (with Exact phrase, keep reading until 25 more match)
  const isAr = /[\u0600-\u06FF]/.test(FIND.q), words = qWords(FIND.q).filter(w => !(SIDX && SIDX.common.includes(w))).sort((a, b) => b.length - a.length), gen = FIND.gen, want = FIND.res.length + 25;
  FIND.busy = true;
  do {
    const from = FIND.chk || 0, add = FIND.ids.slice(from, from + 25).map(locate).map(l => ({s: l.n, t: l.key, si: l.si, ayat: (l.a ? [l.a] : []), k: l.k, ar: isAr, snip: null}));
    FIND.chk = from + add.length; FIND.res.push(...add); drawFind();          // references show at once; snippets fill in as each tafsir arrives
    const byFile = {}; add.forEach(r => (byFile[`${r.s}/${r.t}`] ||= []).push(r));
    await Promise.all(Object.entries(byFile).map(async ([id, rs]) => {
      if (!TAF[id]) { const [n, k] = id.split('/'); try { TAF[id] = (await getJSON(`data/${pad3(+n)}/${k}.json`)).secs; } catch (e) { TAF[id] = []; } }
      if (FIND.gen !== gen) return;
      rs.forEach(r => { const s = TAF[id][r.si]; if (s) r.ayat = s.ayat; if (FIND.exact) { const x = s && s.paras.flatMap(p => p.segs)[r.k], ph = FIND.q.trim(), f = x && (findIn(x[1], enNorm(ph), false) || findIn(x[0], arNorm(ph), true));
        if (!f) { r.drop = true; return; } const ar = !findIn(x[1], enNorm(ph), false); r.snip = snippet(ar ? x[0] : x[1], f[0], f[1]); r.ar = ar; return; } fillSnip(r, words, isAr); });
      FIND.res = FIND.res.filter(r => !r.drop); drawFind();
    }));
    if (FIND.gen !== gen) return;
  } while (FIND.exact && FIND.res.length < want && FIND.chk < FIND.ids.length);
  FIND.busy = false; drawFind();
}
async function runFind() {
  const raw = FIND.q.trim(); if (raw.length < 2) return;
  const qs = new URLSearchParams(); if (FIND.taf) qs.set('work', wSlug(FIND.taf)); if (FIND.scope !== 'all') qs.set('scope', FIND.scope); if (FIND.lang) qs.set('lang', FIND.lang); if (FIND.exact) qs.set('exact', '1');
  OVER = 'search/' + encodeURIComponent(raw) + ([...qs].length ? '?' + qs : ''); NAVREP = true; syncURL();
  FIND = {...FIND, busy: true, done: 0, total: 0, res: null, ids: null, note: '', chk: 0, allN: undefined, gen: (FIND.gen || 0) + 1}; drawFind();
  const gen = FIND.gen;
  const ids = await idxSearch(raw).catch(() => null);
  if (ids === null) return runScan();
  FIND.ids = ids; FIND.res = [];
  if (!ids.length) { if (FIND.scope !== 'all' && !FIND.exact) { const all = await idxSearch(raw, 'all').catch(() => null); if (FIND.gen !== gen) return; FIND.allN = all ? all.length : undefined; } FIND.busy = false; return drawFind(); }
  return showMore();
}
async function runScan() {
  const raw = FIND.q.trim(); if (raw.length < 2) return;
  const isAr = /[\u0600-\u06FF]/.test(raw), q = isAr ? arNorm(raw) : enNorm(raw);
  const rg = FIND.scope === 'range' && (FIND.range || '').match(/(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?/), surahs = FIND.scope === 'all' || FIND.scope === 'range' || !M ? CAT.surahs.filter(s => s.available && (!rg || s.n >= +rg[1] && s.n <= +(rg[2] || rg[1]))).map(s => s.n) : [M.n];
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
    if (!this.sb || !this.user || this.busy) return;
    if (TOUR) { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 4000); return; }   // a tour's practice items never leave this browser
    this.busy = true; this.badge();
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
    else if (l) { Object.assign(l, v, {ts}); l.clips.forEach(upgradeClip); }
    else {
      const e = LEC.list.findIndex(x => !x.clips.length && !x.ts && x.title === 'My lecture');   // drop this browser's empty starter lecture
      if (e >= 0 && lectures().length === 1 && !isColl({id})) LEC.list.splice(e, 1);
      LEC.list.push({id, ...v, ts}); delete LEC.gone[id]; v.clips.forEach(upgradeClip);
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
      <details class="adel" id="aShD"${ACCT.shares ? ' open' : ''}><summary>Your share links</summary>${ACCT.shares ? (ACCT.shares.length ? `<ul class="myrep">${ACCT.shares.map(s => `<li><a href="${esc(hrefOf('shared/' + s.id))}">${esc(s.title || 'Lecture')}</a> <small>${new Date(s.created_at).toLocaleDateString()}</small> <button class="lnk" data-unshare="${esc(s.id)}">Withdraw</button></li>`).join('')}</ul>` : '<p class="sub">No active links.</p>') : '<button class="tool2 q" id="aShares">Show my links</button>'}</details>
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
  for (const [k, body] of Object.entries(d.notes || {})) if (isNoteKey(k) && SYNC.takeNote(k, String(body), +(d.noteTimes || {})[k] || 1)) { n++; SYNC.dirty.n.add(k); }
  for (const x of d.lectures || []) if (x && x.id && Array.isArray(x.clips) && SYNC.takeLecture(String(x.id), {title: String(x.title || 'Lecture'), clips: x.clips}, +x.ts || 1)) { l++; SYNC.dirty.l.add(String(x.id)); }
  store('ct-notes', NOTES); store('ct-notes-ts', NOTE_TS); saveLecRaw(); SYNC.saveDirty(); if (SYNC.user) SYNC.run(); render();
  toast(n || l ? `Imported ${n} note${n === 1 ? '' : 's'} and ${l} lecture${l === 1 ? '' : 's'}.` : 'Nothing new in that file.');
}
document.addEventListener('click', e => { if (e.target.closest('#expBtn')) exportData(); });
document.addEventListener('change', e => { if (e.target.id === 'impFile' && e.target.files[0]) { importData(e.target.files[0]); e.target.value = ''; } });

/* ---------- phone shell (≤ 700px): top bar, bottom tabs, bottom sheets ----------
   On phones the four layouts change only colours and type; the structure comes from here and the .ph rules in style.css.
   Every sheet (the Study sheet, the clip sheet and pop-ups too) adds a history entry, so the system back gesture closes it
   before it leaves the page. */
const PHQ = matchMedia('(max-width: 700px), (max-height: 500px) and (pointer: coarse)');   // phones, upright or sideways
const PH = () => PHQ.matches;
const phClass = () => document.documentElement.classList.toggle('ph', PH());
phClass();
const phChange = () => { phClass(); closeSheet(); if (CAT) render(); };
if (PHQ.addEventListener) PHQ.addEventListener('change', phChange); else PHQ.addListener(phChange);
const LAYERS = [];
function pushLayer(name, close) {
  if (!PH() || LAYERS.some(l => l.name === name)) return;
  LAYERS.push({name, close}); try { history.pushState({...(history.state || {}), layer: LAYERS.length}, '', location.href); } catch (e) {}
}
function dropLayer(name) {   // closed from the page (✕, a tap outside, a swipe): take its history entry off too
  const i = LAYERS.findIndex(l => l.name === name); if (i < 0) return;
  if (i === LAYERS.length - 1 && history.state && history.state.layer) { LAYERS[i].gone = true; BACKPEND = true; history.back(); } else LAYERS.splice(i, 1);
}
let BACKPEND = false, NAVQ = null;   // a sheet's history entry is being taken off: a navigation waits for it
addEventListener('popstate', () => { const gi = LAYERS.findIndex(x => x.gone), l = gi >= 0 ? LAYERS.splice(gi, 1)[0] : LAYERS.pop(); if (l && !l.gone) l.close(); if (BACKPEND) { BACKPEND = false; if (NAVQ != null) { const q = NAVQ; NAVQ = null; setTimeout(() => nav(q), 0); } } });
function clearLayers() { for (const l of LAYERS.splice(0)) if (!l.gone) l.close(); }
const LAYEREL = {study: () => { S.studyOpen = false; render(); }, clipbar: () => { if (CLIP && CLIP.kind === 'phrase') pselClear(true); $('#clipbar').hidden = true; document.querySelectorAll('.row.on').forEach(r => r.classList.remove('on')); }, pop: () => { $('#pop').hidden = true; }};
const layerSeen = {};
const layerObs = new MutationObserver(ms => { for (const m of ms) { const el = m.target, open = !el.hidden; if (layerSeen[el.id] === open) continue; layerSeen[el.id] = open;
  if (open) pushLayer(el.id, LAYEREL[el.id]); else dropLayer(el.id); } });
for (const id of Object.keys(LAYEREL)) { const el = document.getElementById(id); if (el) { layerSeen[id] = !el.hidden; layerObs.observe(el, {attributes: true, attributeFilter: ['hidden']}); } }

/* one bottom-sheet component for the location picker, More, and the lecture's Add and Options */
let SHEETK = null, SHEETFOCUS = null;
const SHEETS = {};   // kind -> {label, html(), refresh?: true, full?: true}
function openSheet(kind) {
  const d = SHEETS[kind], s = $('#psheet'); if (!d) return;
  if (!s.hidden && SHEETK === kind) return;
  SHEETFOCUS = SHEETK ? SHEETFOCUS : document.activeElement; SHEETK = kind;
  s.innerHTML = `<div class="psh-h" data-dragclose="sheet"><span class="grab" aria-hidden="true"></span><h2 id="pshT">${esc(d.label())}</h2><button class="pic psx" data-psx aria-label="Close">✕</button></div><div class="psh-b">${d.html()}</div>`;
  s.setAttribute('aria-labelledby', 'pshT'); s.dataset.kind = kind; s.classList.toggle('full', !!d.full); s.hidden = false; $('#psheetBg').hidden = false;
  document.body.classList.add('psheet-on'); pushLayer('sheet', () => closeSheet(true));
  setTimeout(() => { const f = s.querySelector('[data-autofocus]') || s.querySelector('.psx'); if (f) f.focus({preventScroll: true}); }, 40);
}
function closeSheet(fromHistory) {
  const s = $('#psheet'); if (!s || s.hidden) return;
  s.hidden = true; $('#psheetBg').hidden = true; s.innerHTML = ''; s.style.transform = ''; document.body.classList.remove('psheet-on'); SHEETK = null;
  if (!fromHistory) dropLayer('sheet');
  if (SHEETFOCUS && SHEETFOCUS.isConnected && SHEETFOCUS.focus) SHEETFOCUS.focus({preventScroll: true}); SHEETFOCUS = null;
}
function refreshSheet(force) {   // after a change made inside a sheet
  const s = $('#psheet'); if (!s || s.hidden || !SHEETK) return; const d = SHEETS[SHEETK]; if (!d || !(d.refresh || force)) return;
  const b = s.querySelector('.psh-b'), top = b ? b.scrollTop : 0, f = document.activeElement && s.contains(document.activeElement) ? document.activeElement.id : '';
  if (document.activeElement && document.activeElement.matches && document.activeElement.matches('#psheet input:not([type=checkbox]):not([type=radio]),#psheet textarea')) return;
  b.innerHTML = d.html(); b.scrollTop = top; if (f && document.getElementById(f)) document.getElementById(f).focus({preventScroll: true});
}
/* drag a sheet's handle down to close it (the Study sheet's header, the clip sheet, the picker…) */
let DRG = null;
document.addEventListener('touchstart', e => {
  if (!PH() || e.touches.length !== 1) return; const h = e.target.closest('[data-dragclose],#study .stop,#clipbar .cbh,#pop .grab'); if (!h || e.target.closest('button:not(.grab),input,select,textarea,a')) return;
  const el = h.closest('#psheet,#study,#clipbar,#pop'); if (!el) return; DRG = {el, y: e.touches[0].clientY, dy: 0}; el.style.transition = 'none';
}, {passive: true});
document.addEventListener('touchmove', e => { if (!DRG) return; DRG.dy = Math.max(0, e.touches[0].clientY - DRG.y); DRG.el.style.transform = `translateY(${DRG.dy}px)`; }, {passive: true});
document.addEventListener('touchend', () => { if (!DRG) return; const {el, dy} = DRG; DRG = null; el.style.transition = ''; el.style.transform = '';
  if (dy < 90) return; if (el.id === 'psheet') closeSheet(); else if (el.id === 'study') { S.studyOpen = false; render(); } else el.hidden = true; });

/* where we are, for the tabs */
const reading = () => S.surah != null && !PAGE && !!M && M.n === S.surah;
function ptab() {
  if (PAGE === 'lecture') return 'lecture';
  if (PAGE) return 'more';
  if (S.surah == null) return 'home';
  return S.mode === 'compare' || S.mode === 'topics' || (S.mode === 'read' && S.wsel) ? 'comm' : 'read';
}
const lastPlace = () => { const n = S.surah != null ? S.surah : S.lastS && surahInfo(S.lastS) ? S.lastS : (CAT.surahs.find(s => s.available && s.tafsirs.length) || CAT.surahs.find(s => s.available) || {n: 1}).n; return ayP(n, S.surah === n ? S.ayah : (S.last[n] || 1)); };
const commSuffix = () => S.mode === 'compare' ? '/compare' : S.mode === 'topics' ? '/topics' : '/' + wSlug(S.taf || 'ibnkathir');
const IC = {
  read: '<path d="M4 5.5C6.5 4 9.5 4 12 5.5v14C9.5 18 6.5 18 4 19.5z"/><path d="M20 5.5C17.5 4 14.5 4 12 5.5v14c2.5-1.5 5.5-1.5 8 0z"/>',
  comm: '<path d="M4 5h16M4 10h16M4 15h10M4 20h7"/>',
  study: '<circle cx="11" cy="11" r="6"/><path d="M11 8v6M8 11h6"/><path d="m20 20-4.5-4.5"/>',
  lecture: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  find: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', prev: '<path d="M14 6l-6 6 6 6"/>', next: '<path d="M10 6l6 6-6 6"/>'};
const svgI = (k, sz = 22) => `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
function phShell() {
  const on = PH() && !AUD, top = $('#ptop'), tabs = $('#ptabs'), ban = $('#pbanner');
  top.hidden = tabs.hidden = !on; document.body.classList.toggle('phs', on);
  if (!on) { ban.hidden = true; delete document.body.dataset.pt; return; }
  document.body.dataset.pt = ptab();
  const t = ptab(), rd = reading(), nc = nItems(lec());
  const loc = rd ? `${sName(S.surah)} ${S.surah}:${S.range ? S.range.join('–') : S.ayah}` : PAGE ? pageTitle().split(' · ')[0] : S.surah != null ? sName(S.surah) : 'All surahs';
  const back = PAGE && PAGE !== 'lecture';
  top.innerHTML = `${back ? `<button class="pic" id="pBack" aria-label="Back">${svgI('back')}</button>` : `<a class="pic pbrand" href="${hrefOf('')}" aria-label="All surahs"><img src="assets/icon.svg" alt="" width="26" height="26"></a>`}<button class="ploc" id="pLoc" aria-haspopup="dialog" aria-label="Go to a surah or ayah. Now showing ${esc(loc)}"><span>${esc(loc)}</span><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>${rd ? `<button class="pic" data-dk="next" aria-label="Next ayah"${S.ayah >= M.ayat.length ? ' disabled' : ''}>${svgI('prev')}</button><button class="pic" data-dk="prev" aria-label="Previous ayah"${S.ayah <= 1 ? ' disabled' : ''}>${svgI('next')}</button>` : ''}${navigator.onLine === false ? '<span class="poff" title="You are offline. Saved surahs and pages you have opened still work.">Offline</span>' : ''}<button class="pic" id="pFind" aria-label="Search the tafsirs">${svgI('find')}</button><button class="pic phelp" id="pHelp" aria-label="Help">?</button>`;
  const T = [['read', 'Read'], ['comm', 'Tafsir'], ['study', 'Study'], ['lecture', 'Lecture'], ['more', 'More']];
  const cur = S.studyOpen && rd ? 'study' : SHEETK === 'more' ? 'more' : t;
  tabs.innerHTML = T.map(([k, l]) => `<button data-ptab="${k}"${cur === k ? ' aria-current="page"' : ''}${k === 'study' && !rd ? ' title="Study the last ayah you read"' : ''}>${svgI(k)}<span>${l}</span>${k === 'lecture' && nc ? `<b class="pbadge" aria-label="${nc} items">${nc}</b>` : ''}</button>`).join('');
  ban.hidden = true;   // F14: one slim banner per browser session instead (sessionBanner)
}
/* the reading screen on a phone: the Read tab (ayah, translation, words) or the Commentary tab */
function phoneView() {
  if (ptab() === 'read') return rangeBox() + (S.simple ? simpleView() : phWords());
  const A = M.ayat[S.ayah - 1];
  const strip = `<button class="pstrip" data-ptab="read" aria-label="Show the ayah ${S.surah}:${S.ayah}"><span class="psa" lang="ar" dir="rtl">${esc(A.ar)}</span><span class="psr">${S.surah}:${S.ayah}</span></button>`;
  return strip + (S.mode === 'compare' ? cmpView() : S.mode === 'topics' ? topicView() : readView());
}
function phWords() {
  const A = M.ayat[S.ayah - 1], n = here().filter(t => hasSec(t.key, S.ayah)).length;
  const go = n ? `<button class="pgo" data-ptab="comm">${n} tafsir${n === 1 ? '' : 's'} on this ayah <span aria-hidden="true">→</span></button>` : '';
  if (!A.w) return go + '<p class="sub">Word-by-word data isn’t available for this ayah.</p>';
  return `${go}<section class="pwords"><h2>Word by word</h2><ol class="pwl" dir="rtl" tabindex="0" aria-label="The words of the ayah. Arrow keys move between words; Enter opens a word.">${(mk => A.w.map((x, i) => `<li><span class="pwc${wAttrs(A, i, mk)} data-w="${i}" dir="ltr"><span class="wa" lang="ar" dir="rtl">${esc(x[0])}</span> <span class="wgl"><span class="wt">${esc(x[1])}</span>${wMeaning(x, true)}${x[5] ? `<span class="wr" lang="ar" dir="rtl">${esc([...x[5]].join(' '))}</span>` : ''}</span></span></li>`).join(''))(phMarks(A))}</ol>
    <p class="srcnote">Tap a word for its grammar, lemma and root. To note or collect a phrase, highlight its words: press and hold a word, then drag the handles. Meanings: word-by-word glosses; lemmas and roots: Quranic Arabic Corpus / QUL.</p></section>`;
}
/* the location picker: surah (searchable, recent places), then ayah */
let PLS = null;
SHEETS.loc = {label: () => PLS ? sName(PLS) : 'Go to', full: true, html: () => {
  if (PLS) { const s = surahInfo(PLS); return `<p><button class="lnk" data-plback>← All surahs</button></p><p class="sub">${esc(s.name)} <bdi lang="ar" dir="rtl">${esc(s.ar)}</bdi> · ${s.ayat} ayat. Choose an ayah.</p><div class="plgrid">${Array.from({length: s.ayat}, (_, i) => `<button data-plgo="${PLS}:${i + 1}"${S.surah === PLS && S.ayah === i + 1 ? ' aria-current="true"' : ''}>${i + 1}</button>`).join('')}</div>`; }
  const rec = (S.recent || []).filter(([n]) => surahInfo(n));
  return `<form id="plForm" class="plform"><input id="plq" type="search" data-autofocus autocomplete="off" placeholder="Surah name or number, or 18:10" aria-label="Find a surah, or type surah:ayah"></form>
    ${rec.length ? `<h3 class="plh">Recent</h3><div class="plrec">${rec.map(([n, a]) => `<button data-plgo="${n}:${a}">${esc(sName(n))} ${n}:${a}</button>`).join('')}</div>` : ''}
    <h3 class="plh">Surahs <small class="pllg"><span class="tfmark" aria-hidden="true"></span> has tafsirs</small></h3><ul class="pllist" id="plList">${plList('')}</ul>`; }};
function plList(q) {
  const f = deacc(q.trim()).replace(/[^a-z0-9]/g, '');
  return CAT.surahs.filter(s => s.available && (!f || String(s.n) === f || skey(deacc(s.name)).includes(f) || s.ar.includes(q.trim()))).map(s => `<li><button data-pls="${s.n}"><i>${s.n}</i><b>${esc(s.name)}</b><span lang="ar" dir="rtl">${esc(s.ar)}</span>${s.tafsirs.length ? '<span class="tfmark" aria-label="has tafsirs"></span>' : ''}</button></li>`).join('') || '<li class="sub">No surah by that name.</li>';
}
function plGo(n, a) { const path = ayP(n, a) + (ptab() === 'comm' && !PAGE ? commSuffix() : ''); PLS = null; closeSheet(); nav(path); }
SHEETS.more = {label: () => 'More', html: () => {
  const L = (p, t, d) => `<li><a href="${hrefOf(p)}"><b>${t}</b><small>${d}</small></a></li>`, B = (id, t, d, x = '') => `<li><button id="${id}"${x}><b>${t}</b><small>${d}</small></button></li>`;
  return `<ul class="pmore">${L('', 'All surahs', 'The home page and the list of surahs')}${L('collections', 'Collections', 'Passages you gathered by theme')}${L('topics', 'Topics', 'Questions the commentators take positions on')}${L('root/', 'Roots', 'Look up a root: every use and six classical lexicons')}${L('sources', 'Sources', 'Where each text comes from; what the labels mean')}${L('help', 'Help', 'The user manual and guided tours')}
    ${B('pmSet', 'Settings', 'Layout, theme, translations, text size, offline')}${SYNC.sb ? B('pmAcct', 'Account and sync', SYNC.user ? 'Signed in' : 'Sign in to sync notes and lectures') : ''}${B('pmAbout', 'About and limitations', 'What this site is and is not')}</ul>`; }};
SHEETS.about = {label: () => 'About and limitations', html: () => `<div class="pabout">${CAT.site.notice ? `<p><b>${esc(CAT.site.notice)}</b></p>` : ''}${(CAT.site.footer || []).map(p => `<p>${esc(p)}</p>`).join('')}<p><button class="tool2 q" data-notice="1">Scope and limitations</button> <button class="tool2 q" id="srcBtn">Sources and licences</button></p></div>`};
/* the lecture tab's Add and Options sheets */
SHEETS.lecadd = {label: () => 'Add to the lecture', refresh: true, html: () => {
  const L = lec(), mk = S.surah != null && META[S.surah];
  return `<div class="padd">${mk ? `<button class="tool2" id="lecAyah" data-psclose>+ Ayah ${S.surah}:${S.ayah} <small>as a heading slide</small></button>` : ''}<button class="tool2" id="lecText" data-psclose>+ Your text <small>a heading, a point, a question</small></button><button class="tool2" id="lecSpace" data-psclose>+ Writing space <small>room to write by hand</small></button></div>
    ${inboxSide(L)}<p class="sub">To add a passage, open it in the Tafsir tab, tap the sentence and choose <b>Add to lecture</b>.</p>`; }};
SHEETS.lecopts = {label: () => 'Lecture options', refresh: true, html: () => {
  const L = lec(), cs = L.clips, n = nItems(L);
  return `<section class="popt"><h3>Share and export</h3><div class="lacts"><button class="tool2" id="lecPrint"${n ? '' : ' disabled'}>Print handout</button><button class="tool2 q" id="lecCopy"${n ? '' : ' disabled'}>Copy as text</button><button class="tool2 q" id="lecPptx"${n ? '' : ' disabled'}>PowerPoint (.pptx)</button><button class="tool2 q" id="lecSPdf"${n ? '' : ' disabled'}>PDF of the slides</button>${SYNC.sb ? `<button class="tool2 q" id="lecShare"${n ? '' : ' disabled'}>Share link</button>` : ''}<button class="tool2 q" id="lecBib"${cs.some(c => c.t) ? '' : ' disabled'}>Bibliography</button></div>
    <p class="xhint">Want it in Canva? Upload the .pptx in Canva (Create a design › Import).</p></section>
    <section class="popt"><h3>Handout</h3>${hoptsHTML(L, true)}</section>
    <section class="popt"><h3>Slides</h3>${slideOpts()}</section>
    <section class="popt"><h3>Lectures and templates</h3><div class="lacts"><button class="tool2 q" id="lecNew" data-psclose>+ New lecture</button>${tplSide(L).match(/<button[^>]*id="tplSave"[^>]*>[^<]*<\/button>/)[0]}${lectures().length > 1 || n ? '<button class="tool2 q" id="lecDel" data-psclose>Delete this lecture</button>' : ''}</div></section>`; }};
/* the planner on a phone: switcher, title, Present and Options, a list with drag handles, and a floating Add button */
function lecPhone() {
  const L = lec(), cs = L.clips, ib = isInbox(L);
  const pick = `<select id="lecSel" aria-label="Choose lecture">${LEC.list.map((l, i) => isColl(l) ? '' : `<option value="${i}"${i === LEC.cur ? ' selected' : ''}>${esc(l.title)} (${nItems(l)})</option>`).join('')}</select>`;
  const items = cs.map((c, i) => clipItemPh(c, i, cs, L)).join('');
  return `<div class="plec"><div class="plec-top">${pick}${hq('planning-a-lecture', 'planning a lecture')}<a class="tool2 q" href="${hrefOf('collections')}">Collections</a></div>
    ${ib ? '' : `<input id="lecTitle" class="lptitle" value="${esc(L.title)}" aria-label="Lecture title">`}
    <div class="lacts plec-acts">${nItems(L) ? '<button class="tool2" id="lecPresent">Present</button>' : ''}<button class="tool2 q" id="plOpts">Options</button></div>${timingBar(L)}
    ${cs.length ? `<ol class="clips pclips">${items}</ol>` : `<div class="lempty"><p><b>Nothing in this lecture yet.</b></p><p>In the Tafsir tab, tap a sentence and choose <b>Add to lecture</b> or <b>Save</b>. Or tap <b>+ Add</b> below for the ayah, your own text, a writing space or something from a collection.</p></div>`}
    <button class="pfab" id="plAdd" aria-haspopup="dialog">+ Add</button></div>`;
}
function clipItemPh(c, i, cs, L) {
  const ex = S.pexp === c.id, h = clipItem(c, i, cs, L, true);
  return h.replace(/^<li class="clip/, `<li data-pi="${i}" class="clip${ex ? ' pexp' : ''}`)
    .replace('<div class="ch">', `<div class="ch"><button class="pdrag" data-pdrag="${i}" aria-label="Drag to reorder (or use the arrows)">${'<i></i>'.repeat(3)}</button>`)
    .replace('<span class="cmv">', `<button class="pxt lnk" data-pexp="${esc(c.id)}" aria-expanded="${ex}">${ex ? 'Less' : 'Edit'}</button><span class="cmv">`);
}
/* touch drag on the handle: reorder lecture items */
let PD = null;
document.addEventListener('pointerdown', e => {
  const h = e.target.closest && e.target.closest('.pdrag'); if (!h) return; const li = h.closest('li.clip'), ol = li && li.parentElement; if (!ol) return;
  e.preventDefault(); try { h.setPointerCapture(e.pointerId); } catch (x) {}
  const its = [...ol.children]; PD = {h, li, from: its.indexOf(li), y0: e.pageY, mids: its.map(x => { const r = x.getBoundingClientRect(); return r.top + scrollY + r.height / 2; }), to: its.indexOf(li)};
  li.classList.add('pdragging');
});
document.addEventListener('pointermove', e => {
  if (!PD) return; const dy = e.pageY - PD.y0; PD.li.style.transform = `translateY(${dy}px)`;
  let to = 0; PD.mids.forEach((m, j) => { if (j !== PD.from && m < e.pageY) to++; }); PD.to = to;
  [...PD.li.parentElement.children].forEach((x, j) => x.classList.toggle('pdropat', x !== PD.li && j === (to >= PD.from ? to + 1 : to)));
  if (e.clientY > innerHeight - 90) scrollBy(0, 12); else if (e.clientY < 110) scrollBy(0, -12);
});
const pdEnd = () => { if (!PD) return; const {li, from, to} = PD; PD = null; li.style.transform = ''; li.classList.remove('pdragging'); document.querySelectorAll('.pdropat').forEach(x => x.classList.remove('pdropat'));
  if (to === from) return; const cs = curList().clips, [c] = cs.splice(from, 1); cs.splice(to, 0, c); saveLec(); render(); toast('Moved'); };
document.addEventListener('pointerup', pdEnd); document.addEventListener('pointercancel', pdEnd);
/* swipes: the ayah (next / previous ayah) and a compared work (next / previous work) */
let SW = null;
document.addEventListener('touchstart', e => {
  SW = null; if (!PH() || PRES || AUD || e.touches.length !== 1 || DRG || PD) return;
  const t = e.target; if (t.closest('input,textarea,select,.tlist,.pcone,.ptwrap,.wtab,.cmp-pick,.plrec,#psheet,#study,#clipbar,#pop,.pdrag')) return;
  const zone = t.closest('#surahHead,.pwords,.rangebox') && reading() ? 'ayah' : t.closest('[data-swipe=cmp]') ? 'cmp' : null; if (!zone) return;
  SW = {zone, x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now()};
}, {passive: true});
document.addEventListener('touchend', e => {
  if (!SW) return; const s = SW; SW = null; const p = e.changedTouches[0], dx = p.clientX - s.x, dy = p.clientY - s.y;
  if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6 || Date.now() - s.t > 900) return;
  const sel = window.getSelection(); if (sel && !sel.isCollapsed) return;
  if (s.zone === 'ayah') { go(S.ayah + (dx > 0 ? 1 : -1)); return; }   // like turning an Arabic page: swipe right for the next ayah
  const ch = S.cmp.map(REG).filter(t => t && M.index[t.key]); if (ch.length < 2) return;
  const i = Math.max(0, ch.findIndex(t => t.key === S.cmpOne)), j = (i + (dx < 0 ? 1 : -1) + ch.length) % ch.length; S.cmpOne = ch[j].key; render(); window.scrollTo({top: 0});
}, {passive: true});
/* taps */
document.addEventListener('click', e => {
  if (e.target.id === 'psheetBg') { e.stopPropagation(); return closeSheet(); }
  const b = e.target.closest('button,a'); if (!b) return;
  if (b.closest('#psheet') && b.hasAttribute('data-psclose')) setTimeout(closeSheet, 0);
  if (b.hasAttribute('data-psx')) { e.stopPropagation(); return closeSheet(); }
  if (b.closest('#psheet') && b.tagName === 'A' && b.getAttribute('href') && !b.target) { closeSheet(true); clearLayers(); }
  const pt = b.dataset.ptab; if (pt) { e.stopPropagation(); if (b.getAttribute('aria-disabled') === 'true') return toast('Open an ayah first');
    if (pt !== 'more') closeSheet();
    if (pt === 'read' || pt === 'comm') { if (!reading()) return nav(lastPlace() + (pt === 'comm' ? '/' + wSlug(S.taf || 'ibnkathir') : ''));
      S.studyOpen = false; if (pt === 'read') { S.wsel = false; if (S.mode !== 'words') S.mode = 'read'; } else { S.wsel = true; S.mode = ['read', 'compare', 'topics'].includes(S.pcomm) ? S.pcomm : 'read'; }
      render(); return window.scrollTo({top: 0}); }
    if (pt === 'study') { if (!reading()) { S.studyOpen = true; S.lecOpen = false; return nav(lastPlace()); } S.studyOpen = !S.studyOpen; if (S.studyOpen) S.lecOpen = false; return render(); }   // F36: never a disabled tab; away from an ayah, it opens the last ayah read
    if (pt === 'lecture') { S.studyOpen = false; return PAGE === 'lecture' ? window.scrollTo({top: 0}) : nav('lecture/' + lslug(lec())); }
    if (pt === 'more') { if (SHEETK === 'more') return closeSheet(); S.studyOpen = false; render(); return openSheet('more'); } }
  if (b.id === 'pLoc') { PLS = null; return openSheet('loc'); }
  if (b.id === 'pBack') { if (NAVN > 0) return history.back(); return nav(S.surah != null ? ayP(S.surah, S.ayah) : ''); }
  if (b.id === 'banX') { try { localStorage.setItem('ct-banner', '1'); } catch (x) {} $('#pbanner').hidden = true; return; }
  if (b.dataset.pls) { PLS = +b.dataset.pls; $('#pshT').textContent = sName(PLS); $('#psheet .psh-b').innerHTML = SHEETS.loc.html(); $('#psheet .psh-b').scrollTop = 0; const c = $('#psheet [aria-current=true]') || $('#psheet .plgrid button'); if (c) c.focus(); return; }
  if (b.hasAttribute('data-plback')) { PLS = null; $('#pshT').textContent = 'Go to'; $('#psheet .psh-b').innerHTML = SHEETS.loc.html(); return; }
  if (b.dataset.plgo) { const [n, a] = b.dataset.plgo.split(':').map(Number); return plGo(n, a); }
  if (b.id === 'pmSet') { closeSheet(true); clearLayers(); return nav('settings'); }
  if (b.id === 'pmAcct') { closeSheet(); ACCT.view = 'main'; ACCT.err = ACCT.msg = ''; return openAcct(); }
  if (b.id === 'pmAbout') { SHEETK = null; return openSheet('about'); }
  if (b.id === 'plAdd') return openSheet('lecadd');
  if (b.id === 'plOpts') return openSheet('lecopts');
  if (b.dataset.pexp) { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); S.pexp = S.pexp === b.dataset.pexp ? null : b.dataset.pexp; return render(); }
  if (b.dataset.cone) { S.cmpOne = b.dataset.cone; return render(); }
  if (b.id === 'ppNotes' && PRES) { PRES.notes = !PRES.notes; return drawPres(); }
  if (b.hasAttribute('data-cbx')) { e.stopPropagation(); if (CLIP && CLIP.kind === 'phrase') pselClear(true); $('#clipbar').hidden = true; document.querySelectorAll('.row.on').forEach(r => r.classList.remove('on')); return; }
}, true);
document.addEventListener('submit', e => { if (e.target.id !== 'rootForm') return; e.preventDefault(); const q = $('#rootQ').value.trim(), ul = $('#rootSug'), sel = ul && !ul.hidden && ul.querySelector('[aria-selected=true] a'), m = rootMatches(q, 1), r = rootFrom(q), I = rootsIdx();
  const dest = sel ? sel.dataset.rsug : I && r && !(I.roots || {})[rnorm(r)] && m.length ? rootSlug(m[0].k) : r ? rootSlug(r) : m.length ? rootSlug(m[0].k) : '';
  if (dest) nav('root/' + dest); });
document.addEventListener('input', e => { if (e.target.id === 'plq') { const l = $('#plList'); if (l) l.innerHTML = plList(e.target.value); } });
document.addEventListener('submit', e => {
  if (e.target.id !== 'plForm') return; e.preventDefault(); const q = $('#plq').value.trim(), m = q.match(/^(.+?)[\s:.]+(\d{1,3})$/);
  if (m) { const n = surahN(m[1].trim()); if (n && surahInfo(n)) { const A = surahInfo(n).ayat; if (+m[2] > A) toast(`${sName(n)} has ${A} ayat, so this is ayah ${A}.`); return plGo(n, Math.min(Math.max(1, +m[2]), A)); } }
  const first = $('#plList [data-pls]'); if (first) first.click();
});
document.addEventListener('keydown', e => {
  const s = $('#psheet'); if (!s || s.hidden) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); return closeSheet(); }
  if (e.key === 'Tab') { const f = [...s.querySelectorAll('button,a[href],input,select,textarea')].filter(x => !x.disabled && x.offsetParent); if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } }
}, true);

/* ---------- the user manual: /help and /help/<topic>, from data/help.json (built from content/help/*.md) ---------- */
let HELP = null, helpP = null, HELPQ = '', HELPA = '', HELPBACK = null;
function helpData() { if (HELP) return HELP; helpP ||= getJSON('data/help.json').then(d => { HELP = d; render(); helpSheetDraw(); }).catch(() => { HELP = {topics: []}; render(); }); return null; }
const helpT = s => HELP && HELP.topics.find(t => t.slug === s);
const TOURNAME = {welcome: 'Welcome tour', compare: 'Compare', planner: 'Lecture planner', collections: 'Collections', presenter: 'Presenter', root: 'Root explorer'};
function helpHTML(t) {   // a topic's text, with site links made to work in this copy of the site
  return t.html.replace(/href="\/([^"]*)" data-site="1"/g, (m, p) => `href="${esc(hrefOf(p))}" data-hl="${esc(p)}"`);
}
function helpSearch(q) {
  const ws = enNorm(q).split(/\s+/).filter(w => w.length > 1); if (!ws.length || !HELP) return null;
  const res = [];
  for (const t of HELP.topics) {
    const ti = enNorm(t.title), tx = enNorm(t.text); if (!ws.every(w => ti.includes(w) || tx.includes(w))) continue;
    const score = ws.reduce((n, w) => n + (ti.includes(w) ? 10 : 0) + Math.min(5, tx.split(w).length - 1), 0), at = tx.indexOf(ws[0]);
    const a = Math.max(0, at - 70), snip = t.text.slice(a, a + 200);
    res.push({t, score, snip: (a ? '…' : '') + snip + (a + 200 < t.text.length ? '…' : '')});
  }
  return res.sort((x, y) => y.score - x.score);
}
function helpResHTML(q) {
  const r = helpSearch(q); if (!r) return '';
  if (!r.length) return `<p class="sub" role="status">Nothing in the manual matches “${esc(q)}”. Try fewer or simpler words.</p>`;
  const mark = s => { let h = esc(s); for (const w of enNorm(q).split(/\s+/).filter(w => w.length > 1)) h = h.replace(new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'), '<mark>$1</mark>'); return h; };
  return `<p class="sub" role="status">${r.length} topic${r.length === 1 ? '' : 's'}</p><ul class="hres">${r.map(x => `<li><a href="${hrefOf('help/' + x.t.slug)}"><b>${esc(x.t.title)}</b><span>${mark(x.snip)}</span></a></li>`).join('')}</ul>`;
}
const helpSearchBox = () => `<form class="hsearch" id="helpForm" role="search"><input id="helpQ" type="search" placeholder="Search the manual" aria-label="Search the manual" autocomplete="off" value="${esc(S.helpQ || '')}"></form><div id="helpRes" aria-live="polite">${helpResHTML(S.helpQ || '')}</div>`;
const tourBtn = (k, label) => `<button class="tool2 q" data-tour="${k}">${esc(label || 'Show me')}</button>`;
function helpPage() {
  if (!helpData()) return loading('the manual');
  const T = HELP.topics, t = HELPQ && helpT(HELPQ);
  const toc = `<ol class="htoc">${T.map(x => `<li><a href="${hrefOf('help/' + x.slug)}"${t === x ? ' aria-current="page"' : ''}>${esc(x.title)}</a></li>`).join('')}</ol>`;
  if (HELPQ && !t) return `<div class="xpage"><h1>Help</h1><div class="empty">There is no help topic called “${esc(HELPQ)}”.</div>${toc}</div>`;
  const back = HELPBACK != null && !/^help/.test(HELPBACK) ? `<p><button class="lnk" id="helpBack">← Back to where you were</button></p>` : '';
  if (!t) return `<div class="xpage helpp">${back}<h1>Help</h1><p class="sub">How to use Comparative Tafseer, from first steps to presenting a lecture. Search, or pick a topic.</p>${helpSearchBox()}
    <div class="hcols"><section><h2>Contents</h2>${toc}</section><section><h2>Guided tours</h2><p class="sub">Hands-on: each tour points at the real buttons, and you try them. Anything you add during a tour is removed at the end.</p><ul class="htours">${Object.entries(TOURNAME).map(([k, l]) => `<li>${tourBtn(k, l)}</li>`).join('')}</ul></section></div></div>`;
  const i = T.indexOf(t), pv = T[i - 1], nx = T[i + 1];
  const rel = t.related.map(helpT).filter(Boolean);
  return `<div class="xpage helpp"><div class="hgrid"><aside class="hside"><p><a href="${hrefOf('help')}">Help contents</a></p>${helpSearchBox()}<nav aria-label="Help topics">${toc}</nav></aside>
    <article class="harticle">${back}<p class="sub">Help · ${t.n} of ${T.length}</p><h1>${esc(t.title)}</h1>${t.tour ? `<p class="hshow">${tourBtn(t.tour, 'Show me')} <small>A short guided tour of this on the screen.</small></p>` : ''}
    <div class="hbody">${helpHTML(t)}</div>
    ${rel.length ? `<section class="hrel"><h2>Related</h2><ul>${rel.map(r => `<li><a href="${hrefOf('help/' + r.slug)}">${esc(r.title)}</a></li>`).join('')}</ul></section>` : ''}
    <nav class="hpn" aria-label="Previous and next topic">${pv ? `<a href="${hrefOf('help/' + pv.slug)}" rel="prev">← ${esc(pv.title)}</a>` : '<span></span>'}${nx ? `<a href="${hrefOf('help/' + nx.slug)}" rel="next">${esc(nx.title)} →</a>` : ''}</nav></article></div></div>`;
}
function helpScroll() { if (!HELPA) return; const el = document.getElementById('h-' + HELPA); HELPA = ''; if (el) setTimeout(() => el.scrollIntoView({block: 'start'}), 30); }
/* the side sheet: a help topic over the page, so nobody loses their place */
let HSHEET = null;
const hq = (slug, label) => `<button class="hq" data-help="${slug}" aria-label="Help: ${esc(label)}" title="Help: ${esc(label)}">?</button>`;
function openHelpSheet(slug, anchor) {
  HSHEET = {slug, anchor}; let d = $('#helpDlg');
  if (!d) { d = document.createElement('dialog'); d.id = 'helpDlg'; d.className = 'helpsheet'; d.setAttribute('aria-labelledby', 'helpDlgT'); d.addEventListener('click', e => { if (e.target === d) d.close(); }); d.addEventListener('close', () => { HSHEET = null; dropLayer('help'); }); }
  const host = document.fullscreenElement || document.body; if (d.parentElement !== host) host.appendChild(d);
  helpSheetDraw(); if (!d.open) d.showModal(); pushLayer('help', () => { if (d.open) d.close(); });
}
function helpSheetDraw() {
  const d = $('#helpDlg'); if (!d || !HSHEET) return; const t = helpData() && helpT(HSHEET.slug);
  d.innerHTML = `<div class="sethead"><h2 id="helpDlgT">${t ? esc(t.title) : 'Help'}</h2><form method="dialog"><button class="sx" aria-label="Close help">✕</button></form></div><div class="hsb">${!HELP ? loading('the manual') : !t ? '<p>Topic not found.</p>' : `${t.tour ? `<p class="hshow">${tourBtn(t.tour, 'Show me')}</p>` : ''}<div class="hbody">${helpHTML(t)}</div><p class="hfull"><a href="${hrefOf('help/' + t.slug)}" data-hfull="1">Open in the full manual →</a></p>`}</div>`;
  const el = HSHEET.anchor && d.querySelector('#h-' + CSS.escape(HSHEET.anchor)); if (el) setTimeout(() => el.scrollIntoView({block: 'start'}), 30); else d.querySelector('.hsb').scrollTop = 0;
}
document.addEventListener('click', e => {
  const b = e.target.closest('button,a'); if (!b) return;
  if (b.dataset.help) { e.preventDefault(); e.stopPropagation(); const [s, a] = b.dataset.help.split('#'); return openHelpSheet(s, a); }
  if (b.closest('#helpDlg') && b.tagName === 'A' && b.dataset.hl != null) {   // inside the sheet: other help topics open in the sheet, other links leave it
    const p = b.dataset.hl; e.preventDefault(); e.stopPropagation();
    const m = p.match(/^help\/([^/]+)(?:\/(.+))?$/); if (m) { HSHEET = {slug: m[1], anchor: m[2]}; return helpSheetDraw(); }
    $('#helpDlg').close(); return nav(p);
  }
  if (b.dataset.hfull) { e.preventDefault(); e.stopPropagation(); const s = HSHEET && HSHEET.slug; $('#helpDlg').close(); return nav('help/' + s); }
  if (b.id === 'helpBtn' || b.id === 'pHelp' || b.id === 'footHelp') { e.preventDefault(); e.stopPropagation(); if (PAGE !== 'help') HELPBACK = canon(); return nav('help'); }
  if (b.id === 'helpBack') { const p = HELPBACK; HELPBACK = null; return nav(p || ''); }
  if (b.dataset.tour) { e.preventDefault(); e.stopPropagation(); const n = b.dataset.tour; const d = b.closest('dialog'); if (d && d.open) d.close(); setTimeout(() => startTour(n, {manual: true}), 60); return; }
  if (b.dataset.tips != null) { const t = tourState(); t.off = !b.dataset.tips; tourState(t); toast(t.off ? 'Tips are off' : 'Tips are on'); return drawSettings(); }
  if (b.id === 'tipsReset') { tourState({seen: {welcome: 'done'}, off: false}); toast('Tips reset: each area offers its tour once more'); return drawSettings(); }
}, true);
document.addEventListener('input', e => { if (e.target.id === 'helpQ') { S.helpQ = e.target.value; const r = $('#helpRes'); if (r) r.innerHTML = helpResHTML(S.helpQ); } });
document.addEventListener('submit', e => { if (e.target.id !== 'helpForm') return; e.preventDefault(); const a = $('#helpRes a'); if (a) a.click(); });
document.addEventListener('keydown', e => {
  if (e.key !== '?' || TOUR || PRES || AUD || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,textarea,select,[contenteditable]') || document.querySelector('dialog[open]')) return;
  e.preventDefault(); if (PAGE !== 'help') HELPBACK = canon(); nav('help');
});
document.addEventListener('keydown', e => {   // / opens search (F29)
  if (e.key !== '/' || TOUR || PRES || AUD || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,textarea,select,[contenteditable]') || document.querySelector('dialog[open]')) return;
  e.preventDefault(); const d = $('#findDlg'); d.innerHTML = findPanel(); d.showModal(); $('#findQ').focus();
});
/* keyboard (F29): a skip link, focusable tafsir sentences (Enter opens their actions), and the ayah list as one tab stop */
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('#skipLink'); if (!a) return;
  e.preventDefault(); e.stopImmediatePropagation(); const v = $('#view'); v.tabIndex = -1;
  const t = v.querySelector('article .row[data-k]') || v; t.focus({preventScroll: true}); t.scrollIntoView({block: 'start'}); window.scrollBy(0, -80);
}, true);
new MutationObserver(() => { for (const r of document.querySelectorAll('#view .row[data-k]:not([tabindex])')) r.tabIndex = 0; }).observe(document.getElementById('view'), {childList: true, subtree: true});
document.addEventListener('keydown', e => {
  const t = e.target;
  if (e.key === 'Enter' && t.matches && t.matches('#view .row[data-k]') && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault(); if (t.classList.contains('on')) { t.click(); return; } t.click(); setTimeout(() => { const b = $('#clipbar'); if (!b.hidden) { const f = b.querySelector('button:not([disabled])'); if (f) f.focus(); } }, 30); return;
  }
  if (t.matches && t.matches('#rail a[data-ra]') && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
    const L = [...$('#rail').querySelectorAll('a[data-ra]')].filter(x => x.offsetParent !== null), i = L.indexOf(t);
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? L.length - 1 : Math.max(0, Math.min(L.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
    e.preventDefault(); e.stopImmediatePropagation(); if (!L[j]) return; L.forEach(x => x.tabIndex = -1); L[j].tabIndex = 0; L[j].focus();
  }
}, true);
function helpSettings(row) {
  const t = tourState(), on = !t.off;
  return row('User manual', `<div class="lacts"><a class="tool2 q" href="${hrefOf('help')}">Open the manual</a></div>`, 'How everything works, with search.') +
    row('Guided tours', `<div class="lacts">${tourBtn('welcome', 'Replay the welcome tour')}</div><ul class="htours sm">${Object.entries(TOURNAME).filter(([k]) => k !== 'welcome').map(([k, l]) => `<li>${tourBtn(k, l)}${t.seen && t.seen[k] ? ' <small>seen</small>' : ''}</li>`).join('')}</ul>`, 'Hands-on: you try the real buttons. Anything you add during a tour is removed at the end.') +
    row('Tips', `<div class="opts">${opt('tipsx', '1', 'On', on ? '1' : '').replace('data-o="tipsx"', 'data-tips="1"')}${opt('tipsx', '', 'Off', on ? '1' : '').replace('data-o="tipsx"', 'data-tips=""')}</div><div class="lacts"><button class="tool2 q" id="tipsReset">Reset all tips</button></div>`, 'A “Show me how” chip, the first time you open Compare, the planner, collections, the presenter or a root page. Tours never start by themselves.');
}

/* ---------- onboarding tours: a spotlight on the real element, and a bubble with Back / Next / Skip ----------
   A tour never changes the person's notes, lectures or collections. If it needs an example it opens one
   (al-Mulk 67:1) and goes back to where the person was at the end. Steps whose element is hidden in the
   current layout or width are shown in the middle of the screen with a note instead. */
const tourState = v => { if (v === undefined) { const t = store('ct-tours') || {}; t.seen ||= {}; return t; } store('ct-tours', v); };
let NOTOUR = false; try { NOTOUR = !!sessionStorage.getItem('ct-notour'); } catch (e) {}
(() => {   // ?notour=1 (for automated tests): no tour starts in this tab
  const re = /([?&])notour=1(&|$)/;
  if (!re.test(location.search) && !re.test(location.hash)) return;
  NOTOUR = true; try { sessionStorage.setItem('ct-notour', '1'); } catch (e) {}
  const clean = x => x.replace(re, (m, a, b) => b ? a : '').replace(/[?&]$/, '');
  try { history.replaceState(history.state, '', location.pathname + clean(location.search) + clean(location.hash)); } catch (e) {}
})();
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, ms = 6000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (fn()) return true; } catch (e) {} await sleep(100); } return false; }
const firstRow = () => document.querySelector('#view article[data-sec] .row[data-k]');
function showClip() { const r = firstRow(); if (!r) return; document.querySelectorAll('.row.on').forEach(x => x.classList.remove('on')); r.classList.add('on'); const c = rowClip(r); if (c) clipBar(c, r.getBoundingClientRect()); }
function hideClip() { $('#clipbar').hidden = true; document.querySelectorAll('.row.on').forEach(x => x.classList.remove('on')); }
/* the steps. A "look" step has Next. A "try it" step says what to do (try) and moves on by itself when done() becomes true;
   it keeps a small "Skip this step". enter() sets up what the step needs on the page the person is on (it also runs on Back
   and on Resume); a tour never takes the person to another page by itself. init() notes the starting state for done().
   practice: the step may add something; anything added during a tour is removed at the end. A step whose element is not on
   this page is shown in the middle with a note. An area tour started away from its area first offers to open the area. */
const dlgOpen = id => !!($(id) && $(id).open);
const itemCount = () => LEC.list.reduce((n, l) => n + l.clips.length, 0);
const calm = async () => { if (!reading()) return; $('#pop').hidden = true; if (S.studyOpen) { S.studyOpen = false; render(); await sleep(250); } };
const presOn = async () => { if (!PRES && PAGE === 'lecture' && lec().clips.length) { present(0); if (TOUR) TOUR.pres = true; await sleep(400); } };
const rootTab = t => async () => {   // the root page's tabs (Occurrences / Meaning & lexicons), where the page has them
  const b = document.querySelector(`[data-rtab=${t}]`); if (!b) return;
  const on = t === 'lex' ? tourVisible($('#rootLex')) : !tourVisible($('#rootLex')); if (on) return; b.click(); await waitFor(() => t === 'lex' ? tourVisible($('#rootLex')) : !tourVisible($('#rootLex')), 3000); await sleep(250);
};
const TOURS = {
  welcome: {title: 'Welcome', steps: [
    {title: 'Welcome to Comparative Tafseer', text: 'Four quick things to try, on the page you are on. Do each one and the tour moves on by itself, or use “Skip this step”. Anything you save along the way is practice and is removed when the tour ends. End tour, or Esc, stops it at any time.'},
    {el: ['#ayahAr'], title: 'Notes on any words', text: 'A lecture can rest on one phrase. Highlight any words of the ayah, as you would highlight text anywhere, to write a note on just those words, save them, or add them to a lecture.', try: () => PH() ? 'Press and hold a word of the ayah, then drag to highlight a few words.' : 'Drag across a few words of the ayah to highlight them.', need: 'an ayah', enter: async () => { await calm(); pselClear(); hideClip(); }, done: () => !!(PSEL && !PSEL.soft && M && PSEL.s === M.n), leave: () => { pselClear(); hideClip(); const s = window.getSelection(); if (s) s.removeAllRanges(); }},
    {el: ['#ptabs [data-ptab=comm]'], only: 'phone', title: 'The tafsirs', text: 'The Tafsir tab has every tafsir on this ayah, one at a time, or side by side in Compare.', try: 'Tap Tafsir.', need: 'an ayah', enter: calm, done: () => ptab() === 'comm'},
    {el: ['#view article[data-sec] .row[data-k]'], title: 'Every sentence has actions', text: 'Tap a sentence of a tafsir to Save it for later, write a Note on it, add it to your lecture, or copy it with its source.', try: 'Tap any sentence of a tafsir.', need: 'a tafsir open on an ayah', enter: async () => { if (PH() || !reading()) return; await calm(); hideClip(); const r = firstRow(); if (r) { const b = r.getBoundingClientRect(); if (b.top < 80 || b.bottom > innerHeight - 80) { r.scrollIntoView({block: 'center'}); await sleep(350); } } }, done: () => !$('#clipbar').hidden && CLIP && CLIP.kind !== 'phrase', after: 1800, leave: hideClip},
    {el: ['#studyBtn', '#ptabs [data-ptab=study]'], title: 'Study', text: 'Your notes on the ayah, the occasion of revelation, related ayat, ahadith and reflections.', try: () => PH() ? 'Tap Study.' : 'Click Study.', need: 'an ayah', enter: async () => { hideClip(); if (S.studyOpen) { S.studyOpen = false; render(); await sleep(200); } }, done: () => S.studyOpen && tourVisible($('#study')), after: 900},
    {el: ['#helpBtn', '#pHelp'], title: 'Help, and more tours', text: 'The ? opens the user manual. Each area (Compare, the lecture planner, collections, the presenter, roots) offers its own short tour with “Show me how” the first time you open it. Replay any tour from Settings › Help.', enter: async () => { if (S.studyOpen) { S.studyOpen = false; render(); await sleep(200); } }}]},
  compare: {title: 'Compare', area: () => reading() && S.mode === 'compare', where: 'Compare (on any ayah)', go: () => ayP(S.surah || lastPlaceN(), S.surah != null ? S.ayah : 1) + '/compare', steps: [
    {el: ['.cmp-pick'], only: 'wide', title: 'Choose the tafsirs', text: 'The tafsirs in the comparison are marked. Your choice is remembered.', try: 'Click a name to add a tafsir, or take one out.', init: () => S.cmp.join(), done: i => S.cmp.join() !== i},
    {el: ['.cmphead .opts'], only: 'wide', title: 'Two arrangements', text: 'Phrase by phrase puts each comment beside the words of the ayah it quotes. Ayah by ayah shows each tafsir’s whole comment in columns.', try: 'Switch to the other arrangement.', init: () => S.cmpView, done: i => S.cmpView !== i},
    {el: ['.ptab .row', '.cols .row'], only: 'wide', title: 'Read across', text: 'Rows follow the phrases of the ayah, matched automatically, so a passage can land a row early or late. Every sentence has the same actions as in a single tafsir.', try: 'Click any sentence.', enter: hideClip, done: () => !$('#clipbar').hidden, after: 1500, leave: hideClip},
    {el: ['.pcpick'], only: 'phone', title: 'Choose the tafsirs', text: 'Add or remove tafsirs here.', try: 'Tap “Choose tafsirs” to open it.', enter: async () => { const d = $('.pcpick'); if (d) d.open = false; }, done: () => !!($('.pcpick') && $('.pcpick').open)},
    {el: ['.pcone'], only: 'phone', title: 'One at a time', text: 'On a phone you read the compared tafsirs one at a time.', try: 'Tap another name, or swipe sideways on the text.', init: () => S.cmpOne, done: i => S.cmpOne !== i},
    {el: ['.cmphead .hq', '.pcmph .hq'], title: 'Help on Compare', text: 'This ? opens the help on Compare without leaving the page.'}]},
  planner: {title: 'Lecture planner', area: () => PAGE === 'lecture', where: 'the lecture planner', go: () => 'lecture/' + lslug(lec()), steps: [
    {el: ['.lplist', '#lecSel'], title: 'Your lectures', text: 'Every lecture you have made. + New lecture offers templates such as Khutbah and Halaqa, with sections to fill.'},
    {el: ['#lecText'], only: 'wide', title: 'Your own words', text: '+ Text adds a heading or a point of your own. + Writing space leaves room to write by hand on the handout.', try: 'Click + Text.', practice: true, init: itemCount, done: i => itemCount() > i},
    {el: ['#plAdd'], only: 'phone', title: 'Add', text: 'Add the ayah, your own text, a writing space, or items from a collection.', try: 'Tap + Add.', enter: async () => { closeSheet(); await sleep(100); }, done: () => SHEETK === 'lecadd', after: 1000},
    {el: ['#psheet .padd'], only: 'phone', title: 'Add something', text: 'Each button adds one item at the end of the lecture.', try: 'Tap + Your text.', practice: true, enter: async () => { if (SHEETK !== 'lecadd') { openSheet('lecadd'); await sleep(250); } }, init: itemCount, done: i => itemCount() > i},
    {el: ['#lecTiming'], only: 'wide', title: 'Timing', text: 'An estimate of how long the lecture takes to deliver, against a target you set.', try: 'Click Show timing (or Hide timing).', init: () => !!lec().timing, done: i => !!lec().timing !== i},
    {el: ['.lpmain .lacts', '.plec-acts'], title: 'Present, print, export', text: 'Present on screen, print a handout, export PowerPoint or PDF slides, and make a bibliography. Notes on the passages you used become speaker notes.'},
    {el: ['.lptop .hq', '.plec-top .hq'], title: 'Help on planning', text: 'This ? opens the help on planning a lecture without leaving the page.'}]},
  collections: {title: 'Collections', area: () => PAGE === 'collections' && !COLCUR, where: 'your collections', go: () => 'collections', steps: [
    {el: ['.collist'], title: 'Your collections', text: 'Saved is where everything you save lands first. Make collections by theme, then send items into lectures. Each item points at its passage, so nothing is copied.'},
    {el: ['#colNew'], title: 'Make a collection', text: 'Name it after a theme or a series.', try: 'Type a name, for example “Friday series”, and press Create.', practice: true, init: () => collections().length, done: i => collections().length > i, after: 1500},
    {title: 'Saving while you read', text: 'In a tafsir, tap a sentence and choose Save. The ▾ beside it picks another collection or makes a new one. You can save a phrase of the ayah too: highlight its words, then Save.'}]},
  presenter: {title: 'Presenter', area: () => !!PRES || (PAGE === 'lecture' && lec().clips.length > 0), where: 'a lecture with something in it', go: () => 'lecture/' + lslug(lec()), steps: [
    {el: ['.ppbar'], title: 'Move through the slides', text: 'This is what the audience sees. The arrow keys and a swipe also move.', try: () => PH() ? 'Tap › or swipe to go to the next slide.' : 'Click › (or press →) to go to the next slide.', enter: async () => { await presOn(); if (PRES && PRES.slides.length > 1 && PRES.i === PRES.slides.length - 1) pgo(0); }, init: () => PRES && PRES.i, done: i => !!PRES && PRES.i !== i},
    {el: ['.ppside'], only: 'wide', title: 'Next slide and notes', text: 'The next slide, and your speaker notes: each item’s notes, including notes on the passages and words it uses.', enter: presOn},
    {el: ['#ppNotes'], only: 'phone', title: 'Your notes', text: 'Your speaker notes, under the slide.', try: 'Tap Notes to show or hide them.', enter: presOn, init: () => !!(PRES && PRES.notes), done: i => !!PRES && !!PRES.notes !== i},
    {el: ['#ppSet'], only: 'wide', title: 'Slide settings', text: 'Theme, text size, Arabic and English side by side or stacked, and the source line. Saved with the lecture.', try: 'Click Slide settings.', enter: async () => { await presOn(); if (PRES && PRES.set) { PRES.set = false; drawPres(); } }, done: () => !!(PRES && PRES.set), leave: () => { if (PRES && PRES.set) { PRES.set = false; drawPres(); } }},
    {el: ['#presX', '.ppbar'], title: 'Ending', text: 'Exit, or Esc, ends the presentation. (During this tour Esc ends the tour.)', enter: presOn}]},
  root: {title: 'Root explorer', area: () => PAGE === 'root' && !!rootFrom(ROOTQ), where: 'a root page', go: () => 'root/k-h-f', steps: [
    {el: ['.rootp h1'], title: 'A root', text: 'Arabic words are built on roots, usually three letters. This page gathers one root: where it occurs in the Qurʾan, and what the lexicons say.'},
    {el: ['[data-rtab=lex]', '#rootTabs'], title: 'Meaning and lexicons', text: 'The page has two tabs: the occurrences, and the meaning of the root in the classical lexicons. Each tab has its own address, and Back moves between them.', try: () => PH() ? 'Tap “Meaning & lexicons”.' : 'Click “Meaning & lexicons”.', anyPath: true, enter: rootTab('occ'), done: () => tourVisible($('#rootLex'))},
    {el: ['#lxSw', '#rootLex'], title: 'Six lexicons', text: 'Lane in English, and five classical Arabic lexicons. Tap a name to jump to its card; the row stays at the top as you read. Lexicons without this root are listed underneath, with the reason when it is known.', anyPath: true, enter: rootTab('lex')},
    {el: ['#lx-maqayis .lxh', '.lxcard .lxh'], title: 'Which one to read', text: 'Each card says what the lexicon is good for: Maqāyīs for the core meaning, al-Mufradāt and the ʿUmda for Qurʾanic usage, Lisān and Tāj for everything, Lane for English. Nothing on this page is written by AI.', anyPath: true, enter: rootTab('lex')},
    {el: ['#rootLex .lxmore', '.lxcard'], title: 'Long entries', text: 'Long entries open as a preview. Very long ones have a list of their words, poetry, hadith and Qurʾan quotations to jump to.', try: () => (PH() ? 'Tap' : 'Click') + ' “Show the whole entry” on one of the cards.', anyPath: true, enter: rootTab('lex'), init: () => LXOPEN.size, done: i => LXOPEN.size > i},
    {el: ['#rootLex .lxact', '.lxcard'], title: 'Use a passage', text: 'Copy it with its citation (volume and page), save it, or add it to your lecture. Tap paragraphs first to take only part of an entry. Like everything you save, it stays linked to its source.', anyPath: true, enter: rootTab('lex')}]},
};
const lastPlaceN = () => S.lastS && surahInfo(S.lastS) ? S.lastS : (CAT.surahs.find(s => s.available && s.tafsirs.length) || {n: 67}).n;
/* the engine */
let TOUR = null, TOURQUIET = null;
const TSNAP = ['studyOpen', 'lecOpen', 'lecDock', 'recent', 'last', 'lastS', 'pcomm', 'wsel', 'mode', 'taf', 'cmp', 'cmpOne', 'cmpView', 'study', 'lastCol', 'phMerge', 'sideCol', 'phOpen'];
function tourData() { return {lec: JSON.stringify(LEC), notes: JSON.stringify(NOTES), ts: JSON.stringify(NOTE_TS), dirty: JSON.stringify({n: [...SYNC.dirty.n], l: [...SYNC.dirty.l]})}; }
function tourUndo(d) {   // practice items, collections and notes made during a tour go; everything is as it was before the tour
  if (!d) return; let ch = false;
  if (JSON.stringify(LEC) !== d.lec) { LEC = JSON.parse(d.lec); LEC.gone ||= {}; saveLecRaw(); ch = true; if (COLCUR) COLCUR = colById(COLCUR.id) || null; }
  if (JSON.stringify(NOTES) !== d.notes) { NOTES = JSON.parse(d.notes); NOTE_TS = JSON.parse(d.ts); store('ct-notes', NOTES); store('ct-notes-ts', NOTE_TS); PHIX = null; ch = true; }
  if (ch) { const x = JSON.parse(d.dirty); SYNC.dirty = {n: new Set(x.n), l: new Set(x.l)}; SYNC.saveDirty(); }
  try { localStorage.removeItem('ct-tour-undo'); } catch (e) {}
  return ch;
}
(() => { const d = store('ct-tour-undo'); if (d && d.lec && Date.now() - (d.at || 0) < 864e5) tourUndo(d); else if (d) try { localStorage.removeItem('ct-tour-undo'); } catch (e) {} })();   // a tour that was cut off (tab closed)
async function startTour(name, o = {}) {
  const T = TOURS[name]; if (!T || TOUR) return;
  closeSheet(); if ($('#helpDlg') && $('#helpDlg').open) $('#helpDlg').close();
  for (const d of document.querySelectorAll('dialog[open]')) if (!d.classList.contains('firstv')) d.close();
  if (document.querySelector('dialog.firstv[open]')) return;
  pselClear(); hideClip();
  const snap = {}; for (const k of TSNAP) snap[k] = JSON.stringify(S[k] === undefined ? null : S[k]);
  const data = tourData(); try { localStorage.setItem('ct-tour-undo', JSON.stringify({at: Date.now(), ...data})); } catch (e) {}
  TOUR = {name, back: curPath(), snap, data, moved: false, pres: !!PRES, wasPres: !!PRES, focus: document.activeElement, busy: true, steps: [], i: 0};
  tourOffer(null); S.studyOpen = false; render();
  TOUR.steps = T.area && !T.area() ? [{gate: true, title: T.title, text: `This tour shows ${T.where}, which isn’t open now. Open it? Your place is kept: Back takes you here again.`}] : tourSteps(T); TOUR.busy = false; TOUR.T = T;
  tourLayer(); TOUR.tick = setInterval(tourTick, 200); tourStep(0);
}
const tourSteps = T => T.steps.filter(s => !s.only || (s.only === 'phone') === PH());
async function tourGate() {   // the person chose to open the area this tour is about
  const T = TOUR.T; TOUR.busy = true; const L = $('#tourL'); if (L) L.classList.add('tour-wait'); nav(T.go()); await waitFor(() => !TOUR || T.area(), 5000); await sleep(400); if (!TOUR) return;
  TOUR.steps = tourSteps(T); TOUR.busy = false; TOUR.i = -1; tourStep(0);
}
function tourLayer() {
  let L = $('#tourL'); if (L) L.remove();
  L = document.createElement('div'); L.id = 'tourL'; L.className = 'tour';
  L.innerHTML = `<div class="tour-sh"></div><div class="tour-sh"></div><div class="tour-sh"></div><div class="tour-sh"></div><div class="tour-spot" aria-hidden="true"></div><div class="tour-bub" role="dialog" aria-modal="false" aria-labelledby="tourT" aria-describedby="tourX" tabindex="-1"><p class="tour-n" id="tourN"></p><h2 id="tourT"></h2><p id="tourX"></p><p class="tour-try" id="tourTry" hidden></p><p class="tour-prac" id="tourPrac" hidden>Practice: anything you add now is removed when the tour ends.</p><p class="tour-note" id="tourNote" hidden></p>${TOUR.name !== 'welcome' ? '<label class="tour-off"><input type="checkbox" id="tourOff"> Don’t show tips</label>' : ''}<div class="tour-b"><button class="tool2 q" id="tourSkip">End tour</button><span class="spacer"></span><button class="tool2 q" id="tourBack">Back</button><button class="lnk tour-ss" id="tourSkipStep">Skip this step</button><button class="tool2" id="tourNext">Next</button></div></div>
    <div class="tour-chip" id="tourChip" hidden role="status"><span>Tour paused</span><button class="tool2" id="tourResume">Resume tour</button><button class="pic sm" id="tourEndX" aria-label="End the tour">✕</button></div><div class="sr-only" aria-live="polite" id="tourLive"></div>`;
  L.addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'tourNext' || b.id === 'tourSkipStep') tourGo(1); if (b.id === 'tourBack') tourGo(-1); if (b.id === 'tourSkip' || b.id === 'tourEndX') tourEnd('skipped'); if (b.id === 'tourResume') tourResume(); });
  ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'dblclick', 'contextmenu'].forEach(t => L.addEventListener(t, e => e.stopPropagation(), {passive: true}));
  tourHost().appendChild(L);
}
const tourHost = () => [...document.querySelectorAll('dialog[open]')].filter(d => { try { return d.matches(':modal'); } catch (e) { return true; } }).pop() || document.fullscreenElement || document.body;
const tourVisible = el => { if (!el || !el.isConnected || el.closest('[hidden]')) return false; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
const tourTarget = s => { for (const q of s.el || []) { const el = document.querySelector(q); if (tourVisible(el)) return el; } return null; };
const tval = (f, ...a) => typeof f === 'function' ? f(...a) : f;
async function tourStep(i) {
  if (!TOUR) return; const prev = TOUR.steps[TOUR.i];
  if (prev && TOUR.entered && prev.leave && TOUR.i !== i) { try { await prev.leave(); } catch (e) {} }
  TOUR.i = i; TOUR.entered = false; TOUR.busy = true; TOUR.paused = false; TOUR.done = false; const s = TOUR.steps[i];
  const L = $('#tourL'); if (L) L.classList.add('tour-wait'), L.classList.remove('tour-paused', 'tour-ok');
  try { if (s.enter) await s.enter(TOUR); } catch (e) {}
  if (!TOUR) return; TOUR.entered = true;
  if (s.el) await waitFor(() => !TOUR || tourTarget(s), 1500);   // something that has just opened takes a moment
  if (!TOUR) return;
  const el = tourTarget(s);
  if (el && getComputedStyle(el).position !== 'fixed' && !el.closest('#study,#psheet,#clipbar,#present,dialog,.ptabs,.ptop,#lect')) { const r = el.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight - 70) { el.scrollIntoView({block: r.height > innerHeight * .6 ? 'start' : 'center'}); await sleep(320); } }
  if (!TOUR) return;
  TOUR.path = curPath(); try { TOUR.init = s.init ? s.init() : null; } catch (e) { TOUR.init = null; }
  let already = false; try { already = !!(s.done && s.done(TOUR.init)); } catch (e) {}
  TOUR.isTry = !!s.try && !!(el || !s.el) && !already; TOUR.had = !!el; TOUR.miss = 0;
  TOUR.busy = false; if (L) L.classList.remove('tour-wait');
  TOUR.miss0 = !!(s.el && !el); tourFill(true);
  tourPlace(); const bub = $('#tourL .tour-bub'); if (bub && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('input,textarea'))) bub.focus({preventScroll: true});
}
function tourFill(live) {   // the bubble's text for the current step (also after the layer had to be made again)
  const i = TOUR.i, s = TOUR.steps[i], n = TOUR.steps.length, tr = tval(s.try);
  $('#tourN').textContent = `Step ${i + 1} of ${n}${TOUR.isTry ? ' · Try it' : ''}`; $('#tourT').textContent = s.title; $('#tourX').textContent = s.text;
  const tt = $('#tourTry'); tt.hidden = !TOUR.isTry; tt.innerHTML = TOUR.isTry ? (TOUR.done ? '<b>✓ Done.</b> On to the next step…' : `<b>Try it:</b> ${esc(tr)}`) : '';
  $('#tourPrac').hidden = !(TOUR.isTry && s.practice);
  const note = $('#tourNote'); note.hidden = !TOUR.miss0; note.textContent = !TOUR.miss0 ? '' : s.need ? `This step needs ${s.need}, and there isn’t one on this page. Open one and replay the tour from Settings › Help, or go on.` : 'This part isn’t shown on this page, or in your current layout or screen size.';
  $('#tourBack').disabled = i === 0; $('#tourBack').hidden = !!s.gate; $('#tourNext').hidden = TOUR.isTry; $('#tourSkipStep').hidden = !TOUR.isTry; $('#tourNext').textContent = s.gate ? 'Open it' : i === n - 1 ? 'Done' : 'Next';
  $('#tourN').textContent = s.gate ? 'Guided tour' : $('#tourN').textContent;
  $('#tourSkipStep').textContent = TOUR.isTry && i === n - 1 ? 'Finish' : 'Skip this step';
  if (live) $('#tourLive').textContent = `Step ${i + 1} of ${n}. ${s.title}. ${s.text}${TOUR.isTry ? ' Try it: ' + tr : ''}`;
}
function tourTick() {
  if (TOUR && !TOUR.busy && TOUR.steps.length && !$('#tourL')) { tourLayer(); tourFill(); if (TOUR.paused) { $('#tourL').classList.add('tour-paused'); $('#tourChip').hidden = false; } if (TOUR.done) $('#tourL').classList.add('tour-ok'); }   // a dialog redrew itself over the layer   // try steps: did it happen? wandering off: pause. And keep the spotlight on its element as things move.
  if (!TOUR || TOUR.busy) return; const s = TOUR.steps[TOUR.i], L = $('#tourL'); if (!s || !L) return;
  if (TOUR.isTry && !TOUR.done && s.done) { let ok = false; try { ok = !!s.done(TOUR.init); } catch (e) {}
    if (ok) { TOUR.done = true; if (TOUR.paused) tourUnpause(); L.classList.add('tour-ok'); $('#tourTry').innerHTML = '<b>✓ Done.</b> On to the next step…'; const at = TOUR.i; setTimeout(() => { if (TOUR && TOUR.done && TOUR.i === at && !TOUR.busy) tourGo(1); }, s.after || 750); return; } }
  if (TOUR.done) return tourPlace();
  const el = s.el ? tourTarget(s) : null, off = (s.el && TOUR.had && !el) || (!s.anyPath && curPath() !== TOUR.path);
  if (off) { TOUR.miss += 200; if (TOUR.miss >= 1000 && !TOUR.paused) tourPause(); }
  else { TOUR.miss = 0; if (TOUR.paused) tourUnpause(); }
  if (!TOUR.paused) tourPlace();
}
function tourPause() { const L = $('#tourL'); if (!L || !TOUR) return; TOUR.paused = true; L.classList.add('tour-paused'); $('#tourChip').hidden = false; $('#tourLive').textContent = 'Tour paused. Resume tour picks it up again.'; if (L.parentElement !== document.body && !tourHost().contains(L)) document.body.appendChild(L); }
function tourUnpause() { const L = $('#tourL'); if (!L || !TOUR) return; TOUR.paused = false; L.classList.remove('tour-paused'); $('#tourChip').hidden = true; tourPlace(); }
async function tourResume() {
  if (!TOUR) return; $('#tourChip').hidden = true; const L = $('#tourL'); if (L) L.classList.remove('tour-paused'); TOUR.paused = false; TOUR.busy = true;
  for (const d of document.querySelectorAll('dialog[open]')) if (!d.classList.contains('firstv') && TOUR.steps[TOUR.i].el && !TOUR.steps[TOUR.i].el.some(q => q.includes(d.id))) d.close();
  if (TOUR.path != null && curPath() !== TOUR.path && !/(^|\/)(settings|search)(\/|$)/.test(TOUR.path)) { const p = TOUR.path; nav(p); await waitFor(() => curPath() === p, 4000); await sleep(300); }
  if (TOUR) tourStep(TOUR.i);
}
function tourPlace() {
  if (!TOUR || TOUR.busy || TOUR.paused) return; const L = $('#tourL'); if (!L) return;
  const host = tourHost(); if (L.parentElement !== host) host.appendChild(L);
  const s = TOUR.steps[TOUR.i], el = tourTarget(s), spot = L.querySelector('.tour-spot'), bub = L.querySelector('.tour-bub'), sh = L.querySelectorAll('.tour-sh');
  const vw = document.documentElement.clientWidth, vh = innerHeight, bw = Math.min(380, vw - 24), box = (e, x, y, w, h) => { e.style.cssText = `left:${x}px;top:${y}px;width:${Math.max(0, w)}px;height:${Math.max(0, h)}px`; };
  bub.style.width = bw + 'px';
  if (!el) { box(sh[0], 0, 0, vw, vh); for (const e of [sh[1], sh[2], sh[3]]) box(e, 0, 0, 0, 0); spot.style.cssText = 'left:50%;top:50%;width:0;height:0'; L.classList.add('tour-c'); bub.style.left = (vw - bw) / 2 + 'px'; bub.style.top = Math.max(12, (vh - bub.offsetHeight) / 2) + 'px'; return; }
  L.classList.remove('tour-c');
  const r = el.getBoundingClientRect(), p = 6, x = Math.max(0, r.left - p), y = Math.max(0, r.top - p), w = Math.min(vw, r.right + p) - x, h = Math.min(vh, r.bottom + p) - y;
  box(sh[0], 0, 0, vw, y); box(sh[1], 0, y + h, vw, vh - y - h); box(sh[2], 0, y, x, h); box(sh[3], x + w, y, vw - x - w, h);   // a dark frame round a hole; the hole is the real, working element
  box(spot, x, y, w, h);
  const bh = bub.offsetHeight, below = vh - (y + h), above = y, right = vw - (x + w), left = x;
  let top, lx;
  if (below >= bh + 16) { top = y + h + 10; lx = x + w / 2 - bw / 2; }
  else if (above >= bh + 16) { top = y - bh - 10; lx = x + w / 2 - bw / 2; }
  else if (right >= bw + 20) { lx = x + w + 12; top = y + h / 2 - bh / 2; }
  else if (left >= bw + 20) { lx = x - bw - 12; top = y + h / 2 - bh / 2; }
  else { top = below > above ? vh - bh - 12 : 12; lx = (vw - bw) / 2; }
  top = Math.max(8, Math.min(vh - bh - 8, top)); lx = Math.max(12, Math.min(vw - bw - 12, lx));
  const over = (t, l, hh) => t < y + h && t + hh > y && l < x + w && l + bw > x;
  if (over(top, lx, bh) && !L.classList.contains('tour-min')) { L.classList.add('tour-min'); return tourPlace(); }   // no room: a smaller bubble
  if (L.classList.contains('tour-min') && !over(top, lx, bh) && (below >= 260 || above >= 260 || right >= bw + 20 || left >= bw + 20)) L.classList.remove('tour-min');
  if (over(top, lx, bh)) { const b2 = bub.offsetHeight; top = below >= above ? Math.min(vh - b2 - 4, y + h + 4) : Math.max(4, y - b2 - 4); if (over(top, lx, b2)) top = below >= above ? vh - b2 - 4 : 4; }   // smallest bubble at the roomier edge
  bub.style.top = top + 'px'; bub.style.left = lx + 'px';
}
let tpRaf = 0; const tourPlaceSoon = () => { if (!TOUR || tpRaf) return; tpRaf = requestAnimationFrame(() => { tpRaf = 0; tourPlace(); }); };
addEventListener('resize', () => setTimeout(tourPlace, 60)); addEventListener('scroll', tourPlaceSoon, {passive: true, capture: true});
function tourGo(d) { if (!TOUR || TOUR.busy) return; if (d > 0 && TOUR.steps[TOUR.i] && TOUR.steps[TOUR.i].gate) return tourGate(); const j = TOUR.i + d; if (j < 0) return; if (j >= TOUR.steps.length) return tourEnd('done'); tourStep(j); }
async function tourEnd(how) {
  if (!TOUR) return; const t = TOUR, s = t.steps[t.i]; TOUR = null; clearInterval(t.tick);
  if (s && t.entered && s.leave) { try { await s.leave(); } catch (e) {} }
  const off = $('#tourOff') && $('#tourOff').checked; const L = $('#tourL'); if (L) L.remove();
  const st = tourState(); st.seen[t.name] = how; if (off) st.off = true; tourState(st);
  hideClip(); pselClear(); closeSheet(true); $('#pop').hidden = true; S.studyOpen = false;
  for (const l of LAYERS.splice(0)) if (!l.gone && l.name !== 'sheet') { try { l.close(); } catch (e) {} }   // no history.back() here: we put the address back ourselves
  for (const d of document.querySelectorAll('dialog[open]')) if (!d.classList.contains('firstv')) d.close();
  if (PRES && !t.wasPres) endPresent();
  const undone = tourUndo(t.data);
  for (const k of TSNAP) { const v = JSON.parse(t.snap[k]); if (v === null) delete S[k]; else S[k] = v; }
  if (curPath() !== t.back) { try { history.replaceState(null, '', hrefOf(t.back)); } catch (e) {} LASTP = null; await route(); }
  for (const k of TSNAP) { const v = JSON.parse(t.snap[k]); if (v === null) delete S[k]; else S[k] = v; }   // route() can change some of them again
  render(); TOURQUIET = curPath();
  if (SYNC.user) setTimeout(() => SYNC.run(), 500);
  if (t.focus && t.focus.isConnected && t.focus.focus) t.focus.focus({preventScroll: true});
  if (how === 'skipped' && t.name === 'welcome') toast('Tour ended. Replay it any time from Settings › Help.');
  else if (undone) toast('Tour finished. The practice items were removed.');
}
addEventListener('keydown', e => {
  if (!TOUR) return; const k = e.key, inBub = !!(e.target.closest && e.target.closest('#tourL'));
  if (k === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); return tourEnd('skipped'); }
  if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]') && !inBub) return;   // typing in the page goes through
  if (TOUR.isTry && !inBub) return;   // keys reach the page: they may be the thing to try
  if (k === 'ArrowRight' || (k === 'Enter' && inBub && !e.target.closest('button,input'))) { if (TOUR.isTry) return; e.preventDefault(); e.stopImmediatePropagation(); return tourGo(1); }
  if (k === 'ArrowLeft') { e.preventDefault(); e.stopImmediatePropagation(); return tourGo(-1); }
}, true);
/* when tours start by themselves */
function tourMayStart() {
  if (NOTOUR || TOUR || AUD || !CAT) return false;
  if (document.querySelector('dialog[open]') || ($('#psheet') && !$('#psheet').hidden)) return false;
  return !/^(audience|present\/)/.test(curPath());
}
/* tours are offered, never started by themselves: a small welcome card once, and a "Show me how" chip the first time each area opens */
function tourOffer(kind) {
  let c = $('#tourOffer'); if (!kind) { if (c) c.remove(); return; }
  if (!c) { c = document.createElement('div'); c.id = 'tourOffer'; c.setAttribute('role', 'region'); document.body.appendChild(c); }
  if (c.dataset.k === kind) return; c.dataset.k = kind; c.className = 'toffer' + (kind === 'welcome' ? ' big' : '');
  c.setAttribute('aria-label', kind === 'welcome' ? 'Guided tour' : 'Tip');
  c.innerHTML = kind === 'welcome' ? `<p><b>New here?</b> Take the 1-minute tour. It runs on this page and changes nothing of yours.</p><div class="tob"><button class="tool2" data-tofs="welcome">Start</button><button class="tool2 q" data-tofx="welcome">Not now</button></div>`
    : `<button class="tool2 q tochip" data-tofs="${kind}">Show me how: ${esc(TOURNAME[kind] || kind)}</button><button class="pic sm" data-tofx="${kind}" aria-label="Dismiss">✕</button>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tofs],[data-tofx]'); if (!b) return; e.stopPropagation();
  if (b.dataset.tofs) { const n = b.dataset.tofs; tourOffer(null); return startTour(n, {manual: true}); }
  const n = b.dataset.tofx, st = tourState(); st.seen[n] ||= 'declined'; tourState(st); tourOffer(null); if (n === 'welcome') toast('You can take the tour any time from Settings › Help.');
}, true);
const tourArea = () => PRES ? 'presenter' : PAGE === 'lecture' ? 'planner' : PAGE === 'collections' && !COLCUR ? 'collections' : PAGE === 'root' && rootFrom(ROOTQ) ? 'root' : !PAGE && reading() && S.mode === 'compare' && here().length ? 'compare' : null;
function welcomeAuto() { if (!tourMayStart() || tourState().seen.welcome) return; tourOffer('welcome'); }
let areaT = null;
function areaAuto() {
  clearTimeout(areaT); areaT = setTimeout(() => {
    if (TOUR) return; const st = tourState(), c = $('#tourOffer');
    if (c && c.dataset.k === 'welcome') return;
    const n = tourMayStart() && !st.off ? tourArea() : null;
    if (n && !st.seen[n]) tourOffer(n); else if (c) tourOffer(null);
  }, 700);
}

/* ---------- addresses: readable URLs ----------
   /al-kahf/10, /al-kahf/10-16, /al-kahf/10/ibn-kathir, /al-kahf/10/compare/tabari,qurtubi, /al-kahf/10/topics,
   /al-kahf/10/words, /root/k-h-f, /topics, /search/<q>, /lecture/<slug>, /present/<slug>, /sources/<work>, /settings.
   Real paths where the host sends every path to index.html (Vercel: the build marks the page data-routing="path");
   elsewhere the same paths after #/ (GitHub Pages, the preview, file://). Old #/18/10 links still work. */
const ROUTING = document.documentElement.dataset.routing === 'path' && /^https?:$/.test(location.protocol) ? 'path' : 'hash';
const BASE = ROUTING === 'path' ? new URL(document.baseURI).pathname.replace(/[^/]*$/, '') : '';
const hrefOf = p => ROUTING === 'path' ? BASE + p : '#/' + p;
const absURL = p => new URL(hrefOf(p), location.href).href;
const deacc = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[ʿʾ'’‘`]/g, '').toLowerCase();
const skey = x => x.replace(/[^a-z0-9]/g, '');
let SLUGS = null, SLOOK = {};
function slugs() {
  if (SLUGS) return SLUGS; SLUGS = {};
  const fix = {2: 'al-baqarah', 3: 'al-imran', 20: 'ta-ha', 36: 'ya-sin'}, put = (x, n) => { const k = skey(x); if (k && !(k in SLOOK)) SLOOK[k] = n; };
  for (const s of CAT.surahs) {
    const raw = deacc(s.name).replace(/\s+/g, '-'), c = fix[s.n] || raw.replace(/^al-(sh|th|dh|[tdrzsnl])/, (m, x) => 'a' + x + '-' + x);
    const base = c.replace(/^a(?:l|sh|th|dh|[tdrzsn])-/, ''); SLUGS[s.n] = c;
    [c, raw, base, 'al-' + base, String(s.n), /a$/.test(base) ? base + 'h' : base, /ah$/.test(base) ? base.slice(0, -1) : base].forEach(x => put(x, s.n));
  }
  [['ali-imran', 3], ['al-i-imran', 3], ['aal-imran', 3], ['imran', 3], ['baqara', 2], ['yasin', 36], ['taha', 20], ['fatihah', 1]].forEach(([x, n]) => put(x, n));
  return SLUGS;
}
const surahN = x => { if (/^\d{1,3}$/.test(x)) return +x >= 1 && +x <= 114 ? +x : null; slugs(); return SLOOK[skey(deacc(x))] || null; };
const surP = n => slugs()[n], ayP = (n, a) => `${slugs()[n]}/${a}`;
const WSLUG = {ibnkathir: 'ibn-kathir', kashshaf: 'zamakhshari', ibnashur: 'ibn-ashur', durr: 'durr-al-masun'};
const WALIAS = {kashshaf: ['kashshaf'], durr: ['durr', 'samin', 'al-samin'], zilal: ['qutb', 'sayyid-qutb'], razi: ['mafatih', 'mafatih-al-ghayb'], alusi: ['ruh-al-maani'], ibnkathir: ['ibnkathir'], ibnashur: ['tahrir', 'ibnashur']};
const wSlug = k => WSLUG[k] || k;
const workKey = x => { const k = skey(deacc(x)); const t = CAT.tafsirs.find(t => [t.key, wSlug(t.key), ...(WALIAS[t.key] || [])].some(y => skey(y) === k)); return t ? t.key : null; };
const LEXSRC = ['lane', 'maqayis', 'mufradat', 'umda', 'lisan', 'taj'];
const lexKeyOf = x => { const k = skey(deacc(x)); return LEXSRC.find(y => skey(y) === k) || null; };
const lslug = L => L.id === 'collected' ? 'saved' : deacc(L.title).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'lecture';
const CMPDEF = ['ibnkathir', 'qurtubi', 'kashshaf', 'ibnashur'];
function parseRoute(p) {
  const [path, qs] = p.split('?'), q = new URLSearchParams(qs || ''), seg = path.split('/').filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } }), s0 = (seg[0] || '').toLowerCase();
  if (!seg.length) return {page: 'home'};
  if ((s0 === 'lecture' || s0 === 'present' || s0 === 'collections') && ['collected', 'saved'].includes((seg[1] || '').toLowerCase())) return {page: 'collections', slug: 'saved'};   // /collections/collected (old) → /collections/saved
  if (s0 === 'lecture' || s0 === 'present') return {page: 'lecture', slug: (seg[1] || '').toLowerCase(), present: s0 === 'present'};
  if (s0 === 'collections' || s0 === 'collection') return {page: 'collections', slug: (seg[1] || '').toLowerCase()};
  if (s0 === 'audience') return {page: 'audience'};
  if (s0 === 'sources') return {page: 'sources', work: seg[1] ? workKey(seg[1]) || lexKeyOf(seg[1]) || '?' : null};
  if (s0 === 'topics') return {page: 'topics'};
  if (s0 === 'settings') return {page: 'home', settings: true};
  if (s0 === 'search') return {page: 'home', search: seg.slice(1).join('/'), q};
  if (s0 === 'root') return {page: 'root', root: seg[1] || '', tab: ['lexicon', 'occurrences'].includes((seg[2] || '').toLowerCase()) ? seg[2].toLowerCase() : '', from: q.get('from') || '', lx: q.get('lx') || ''};
  if (s0 === 'shared') return {page: 'shared', id: seg[1] || ''};
  if (s0 === 'help') return {page: 'help', topic: (seg[1] || '').toLowerCase(), anchor: (seg[2] || '').toLowerCase()};
  if (s0 === 'tour') return {page: 'tour', name: (seg[1] || 'welcome').toLowerCase()};
  const n = surahN(s0); if (!n) return {page: 'notfound'};
  const r = {page: 'surah', surah: n};
  const m = (seg[1] || '').match(/^(\d{1,3})(?:[-–](\d{1,3}))?$/); if (m) { r.ayah = +m[1]; if (m[2] && +m[2] > +m[1]) r.range = [+m[1], +m[2]]; }
  const v = (seg[m ? 2 : 1] || '').toLowerCase();
  if (v === 'compare') { r.mode = 'compare'; if (seg[m ? 3 : 2]) r.works = seg[m ? 3 : 2].split(',').map(workKey).filter(Boolean); }
  else if (v === 'topics' || v === 'words') r.mode = v;
  else if (v) { const k = workKey(v); if (k) { r.mode = 'read'; r.work = k; } }
  return r;
}
function curPath() {
  const h = location.hash;
  if (/^#ayah-\d+$/.test(h)) return '18/' + h.slice(6);
  if (h.startsWith('#/')) return h.slice(2);
  return ROUTING === 'path' ? decodeURI(location.pathname.slice(BASE.length)) + location.search : '';
}
let ROUTEBUSY = false, PAGE = null, OVER = '', LASTP = null, NAVREP = true, SRCW = null, ROOTQ = '', SHAREDID = '';
function canon() {
  if (AUD) return 'audience';
  if (OVER) return OVER;
  if (PAGE === 'lecture') return (PRES ? 'present/' : 'lecture/') + lslug(lec());
  if (PAGE === 'collections') return 'collections' + (COLCUR ? '/' + lslug(COLCUR) : '');
  if (PAGE === 'sources') return 'sources' + (SRCW && SRCW !== '?' ? '/' + wSlug(SRCW) : '');
  if (PAGE === 'topics') return 'topics';
  if (PAGE === 'root') return 'root/' + ROOTQ + (ROOTQ && ROOTTAB ? '/' + ROOTTAB : '') + (ROOTFROM ? '?from=' + ROOTFROM : '');
  if (PAGE === 'shared') return 'shared/' + SHAREDID;
  if (PAGE === 'help') return 'help' + (HELPQ ? '/' + HELPQ : '');
  if (PAGE === 'notfound') return LASTP || '';
  if (S.surah == null) return '';
  const base = ayP(S.surah, S.range ? S.range.join('-') : S.ayah);
  if (S.simple && !PH()) return base;
  const v = S.mode === 'compare' ? 'compare' + (S.cmp.join() !== CMPDEF.join() && S.cmp.length ? '/' + S.cmp.map(wSlug).join(',') : '') : S.mode === 'topics' || S.mode === 'words' ? S.mode : S.wsel ? wSlug(S.taf) : '';
  return base + (v ? '/' + v : '');
}
function syncURL() {
  const p = canon(); if (p === curPath() && !(ROUTING === 'path' && location.hash)) { NAVREP = false; LASTP = p; return; }
  if (!NAVREP) saveSY();
  try { history[NAVREP ? 'replaceState' : 'pushState'](null, '', hrefOf(p)); } catch (e) {}
  LASTP = p; NAVREP = false;
}
let NAVN = 0;
function nav(p) { if (BACKPEND) { NAVQ = p; return; } if (LAYERS.length) { closeSheet(true); clearLayers(); } NAVN++; saveSY(); try { history.pushState(null, '', hrefOf(p)); } catch (e) { location.hash = '#/' + p; return; } INNAV = true; try { route(); } finally { INNAV = false; } window.scrollTo(0, 0); }
/* scroll: a new page opens at the top; Back and Forward return to where you were on that page (F07) */
let INNAV = false;
try { history.scrollRestoration = 'manual'; } catch (e) {}
function saveSY() { try { history.replaceState({...(history.state || {}), sy: Math.round(scrollY)}, ''); } catch (e) {} }
function restoreSY(y) {   // wait until the page is tall enough (the surah or tafsir may still be loading)
  if (y == null) return; const t0 = Date.now(); SYREST = t0;
  const f = () => { if (document.documentElement.scrollHeight - innerHeight >= y - 2 || Date.now() - t0 > 2500) window.scrollTo(0, y); else setTimeout(f, 80); };
  setTimeout(f, 40);
}
/* breadcrumbs: where this page sits (All surahs › al-Kahf › 18:10 › Ibn Kathīr), plus a way back to the page the reader came from */
let ORIGIN = null;
const crumbKind = p => { const r = parseRoute(p || ''); return r.page === 'surah' ? 'surah' : r.page; };
function trackOrigin(prevP, p) {
  if (prevP == null) return; const k0 = crumbKind(prevP), k1 = crumbKind(p);
  if (k1 === 'home' || (ORIGIN && ORIGIN.p.split('?')[0] === p.split('?')[0])) { ORIGIN = null; return; }
  if (['tour', 'audience', 'notfound'].includes(k0) || /^search/.test(prevP) || /^settings/.test(prevP)) return;
  if (k0 !== k1) ORIGIN = {p: prevP, t: (document.title || '').split(' · ').slice(0, -1).join(' · ') || 'the previous page'};
}
function crumbList() {
  const L = [['All surahs', '']], cap = x => x.charAt(0).toUpperCase() + x.slice(1);
  if (PAGE === 'root') { L.push(['Roots', null]); if (ROOTQ) L.push([`Root ${ROOTQ}`, 'root/' + ROOTQ], [ROOTTAB === 'lexicon' ? 'Meaning & lexicons' : 'Occurrences', null]); }
  else if (PAGE === 'help') { L.push(['Help', HELPQ ? 'help' : null]); const t = HELPQ && HELP && helpT(HELPQ); if (t) L.push([t.title, null]); }
  else if (PAGE === 'lecture') L.push(['Lecture planner', null], [isInbox(lec()) ? 'Saved' : lec().title, null]);
  else if (PAGE === 'collections') { L.push(['Collections', COLCUR ? 'collections' : null]); if (COLCUR) L.push([COLCUR.title, null]); }
  else if (PAGE === 'sources') { L.push(['Sources', SRCW && SRCW !== '?' ? 'sources' : null]); if (SRCW && SRCW !== '?') L.push([REG(SRCW) ? REG(SRCW).name : LEXSRC.includes(SRCW) ? lexM(SRCW).title_tr : SRCW, null]); }
  else if (PAGE === 'topics') L.push(['Topics', null]);
  else if (PAGE === 'shared') L.push(['Shared lecture', null]);
  else if (PAGE === 'notfound') L.push(['Page not found', null]);
  else if (S.surah != null && M) {
    const info = surahInfo(S.surah), a = S.range ? S.range.join('–') : S.ayah, w = S.mode === 'read' ? (REG(S.taf) || {}).name : {compare: 'Compare', topics: 'Topics', words: 'Word study'}[S.mode];
    L.push([`${S.surah}. ${info.name}`, surP(S.surah)], [`Ayah ${a}`, w && !S.simple ? ayP(S.surah, S.ayah) : null]); if (w && !S.simple) L.push([w, null]);
  }
  L[L.length - 1][1] = null; return L;
}
function drawCrumbs() {
  const el = $('#crumbs'); if (!el) return; const home = !PAGE && S.surah == null;
  if (home || PRES) { el.hidden = true; el.innerHTML = ''; return; }
  const L = crumbList(), back = ORIGIN && ORIGIN.p.split('?')[0] !== curPath().split('?')[0] ? ORIGIN : null;
  el.hidden = false;
  el.innerHTML = `<div class="wrap"><ol>${L.map(([t, h], i) => `<li>${h != null ? `<a href="${hrefOf(h)}">${esc(t)}</a>` : `<span${i === L.length - 1 ? ' aria-current="page"' : ''}>${esc(t)}</span>`}</li>`).join('')}</ol>${back ? `<a class="crback" href="${hrefOf(back.p)}" title="Return to ${esc(back.t)}">↩ Back to <b>${esc(back.t)}</b></a>` : ''}</div>`;
}
function pageTitle() {
  const T = CAT.site.title, cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  if (PAGE === 'lecture') return `${isInbox(lec()) ? 'Saved' : lec().title} · Lecture planner · ${T}`;
  if (PAGE === 'collections') return (COLCUR ? COLCUR.title + ' · ' : '') + 'Collections · ' + T;
  if (PAGE === 'sources') return (SRCW && REG(SRCW) ? REG(SRCW).name + ' · ' : SRCW && LEXSRC.includes(SRCW) ? lexM(SRCW).title_tr + ' · ' : '') + 'Sources · ' + T;
  if (PAGE === 'topics') return 'Topics · ' + T;
  if (PAGE === 'root') return ROOTQ ? `Root ${ROOTQ} · ${ROOTTAB === 'lexicon' ? 'Meaning & lexicons' : 'Occurrences'} · ${T}` : `Roots · ${T}`;
  if (PAGE === 'shared') return 'Shared lecture · ' + T;
  if (PAGE === 'help') { const t = HELPQ && HELP && helpT(HELPQ); return (t ? t.title + ' · ' : '') + 'Help · ' + T; }
  if (PAGE === 'notfound') return 'Page not found · ' + T;
  if (S.surah == null) return T;
  const info = surahInfo(S.surah), w = S.mode === 'read' ? (REG(S.taf) || {}).name : {compare: 'Compare', topics: 'Topics', words: 'Word study'}[S.mode];
  return `${cap(info.name)} ${S.surah}:${S.range ? S.range.join('–') : S.ayah}${w && !S.simple ? ' · ' + w : ''} · ${T}`;
}
async function route() {
  const p = curPath(); if (p === LASTP) return; const prevP = LASTP; LASTP = p; NAVREP = true; trackOrigin(prevP, p);
  if (!INNAV && prevP != null) restoreSY(history.state && history.state.sy);
  if (document.activeElement && document.activeElement.blur && document.activeElement !== document.body) document.activeElement.blur();
  const r = parseRoute(p); OVER = '';
  if (r.page === 'tour') { const back = prevP != null && !/^tour/.test(prevP) ? prevP : ''; try { history.replaceState(null, '', hrefOf(back)); } catch (e) {} LASTP = null; await route(); setTimeout(() => startTour(TOURS[r.name] ? r.name : 'welcome', {manual: true}), 350); return; }
  if (r.page === 'audience') { AUD ||= {i: 0}; document.body.classList.add('aud'); document.title = 'Slides · ' + CAT.site.title; render(); psend({t: 'hello'}); return; }
  ROUTEBUSY = true; if ($('#findDlg').open && r.search == null) $('#findDlg').close();
  if ($('#setDlg').open && !r.settings) $('#setDlg').close(); ROUTEBUSY = false;
  PAGE = ['lecture', 'collections', 'sources', 'topics', 'root', 'shared', 'notfound', 'help'].includes(r.page) ? r.page : null; LECPAGE = PAGE === 'lecture';
  if (PAGE) {
    S.lecOpen = false; S.studyOpen = false;
    if (LECPAGE && r.slug) { const i = LEC.list.findIndex(l => !isColl(l) && lslug(l) === r.slug); if (i >= 0) LEC.cur = i; }
    if (PAGE === 'collections') COLCUR = r.slug ? collections().find(l => lslug(l) === r.slug) || null : null;
    if (PAGE === 'sources') SRCW = r.work; if (PAGE === 'root') { ROOTQ = rootFrom(r.root) ? rootSlug(rootFrom(r.root)) : r.root; ROOTFROM = r.from; ROOTLX = r.lx || ''; ROOTTAB = r.tab || ((S.rootTab || {})[ROOTQ] === 'lexicon' ? 'lexicon' : ''); } if (PAGE === 'shared') SHAREDID = r.id; if (PAGE === 'help') { HELPQ = r.topic; HELPA = r.anchor; }
    render(); if (r.present) present(0); return;
  }
  const over = () => {
    if (r.settings) { OVER = 'settings'; const d = $('#setDlg'); d.innerHTML = settingsPanel(); if (!d.open) d.showModal(); offStats(); }
    if (r.search != null) { OVER = 'search/' + r.search + (r.q && [...r.q].length ? '?' + r.q : ''); FIND.q = r.search; if (r.q.get('work')) FIND.taf = workKey(r.q.get('work')) || ''; FIND.scope = r.q.get('scope') || 'all'; if (r.q.get('lang')) FIND.lang = r.q.get('lang'); if (r.q.has('exact')) FIND.exact = true;
      const d = $('#findDlg'); d.innerHTML = findPanel(); if (!d.open) d.showModal(); if (r.search) runFind(); }
    syncURL();
  };
  if (r.page !== 'surah') { if (r.page === 'home' && (r.settings || r.search != null) && S.surah != null && M) { render(); return over(); } S.surah = null; M = null; render(); return over(); }
  const info = surahInfo(r.surah);
  if (!info || !info.available) { PAGE = 'notfound'; return render(); }
  S.surah = r.surah; S.range = r.range || null;
  if (r.mode) { S.mode = r.mode; S.fview = 'read'; } else if (!S.simple) S.mode = 'read';
  S.wsel = !!r.work; if (r.work) S.taf = r.work;
  if (r.works && r.works.length) S.cmp = r.works;
  S.ayah = Math.max(1, Math.min(r.ayah || S.last[r.surah] || 1, info.ayat));
  if (!M || M.n !== r.surah) {
    render();
    try { M = await loadMeta(r.surah); } catch (e) { $('#view').innerHTML = navigator.onLine === false ? `<div class="empty"><p><b>You are offline, and ${esc(sName(r.surah))} isn’t saved on this device.</b></p><p>Surahs you save in Settings › Offline and app open without a connection.</p><p>${offlineBtn()}</p></div>` : '<p class="loading">This surah could not be loaded. Reload the page to try again.</p>'; return; }
    if (S.surah !== r.surah) return;
    S.ayah = Math.min(S.ayah, M.ayat.length); if (S.range) S.range = [S.range[0], Math.min(S.range[1], M.ayat.length)];
  }
  S.last[S.surah] = S.ayah; S.lastS = S.surah; S.recent = [[S.surah, S.ayah], ...(S.recent || []).filter(x => x[0] !== S.surah)].slice(0, 6);
  render();
}
const go = (n, keep) => { if (!M || n < 1 || n > M.ayat.length) return; S.hadPages = 1; S.refPage = 1; $('#pop').hidden = true; S.ayah = n; if (!keep) S.range = null; S.last[S.surah] = n; if (S.recent && S.recent[0] && S.recent[0][0] === S.surah) S.recent[0][1] = n; render(); };
document.addEventListener('click', e => {   // in-site links: no page reload, and a URL in the history
  const a = e.target.closest('a[href]'); if (!a || a.target || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
  const h = a.getAttribute('href'); let p = null;
  if (h.startsWith('#/')) p = h.slice(2);
  else if (ROUTING === 'path' && h.startsWith(BASE) && !/^(assets|data|api)\//.test(h.slice(BASE.length))) p = h.slice(BASE.length);
  if (p == null) return; e.preventDefault(); if (a.dataset.ra && M && !PAGE) return go(+a.dataset.ra); if (a.dataset.topicgo) S.topic = +a.dataset.topicgo; nav(p);
});
addEventListener('popstate', route); addEventListener('hashchange', route);

/* ---------- events ---------- */
document.addEventListener('click', e => {
  if (S.studyOpen && e.target === document.body && innerWidth < 1180) { S.studyOpen = false; return render(); }
  if (!e.target.closest('#clipbar')) $('#clipbar').hidden = true;
  if (e.target.closest('.pnedit')) return;
  const b = e.target.closest('button,.row,#ayahAr [data-w],.pwl [data-w]'); if (!b) { $('#pop').hidden = true; return; }
  if (b.dataset.ca) { const c = CLIP, rr = b.getBoundingClientRect(); $('#clipbar').hidden = true; window.getSelection().removeAllRanges(); if (!c) return;
    if (b.dataset.ca === 'copy') { copyText(clipText(c)).then(ok => toast(ok ? 'Copied with citation' : 'Copy failed: your browser blocked it')); return; }
    if (b.dataset.ca === 'link') { copyText(absURL(clipPath(c))).then(ok => toast(ok ? 'Link copied' : 'Copy failed: your browser blocked it')); return; }
    if (b.dataset.ca === 'cite') { e.stopPropagation(); return citeMenu(c, rr); }
    if (b.dataset.ca === 'report') return reportForm(c);
    if (b.dataset.ca === 'sec') { e.stopPropagation(); return secMenu(rr, {clip: c}); }
    if (b.dataset.ca === 'collect') return addClip(c, lastCol());
    if (b.dataset.ca === 'colpick') { e.stopPropagation(); return colMenu(rr, c); }
    if (b.dataset.ca === 'pnote') { const r = c.ref; return openPhraseNote(phNew(r.s, r.a, r.w1, r.w2)); }
    if (b.dataset.ca === 'pmove') { const r = c.ref, k = phMoveTo(S.phMove, r.w1, r.w2); S.phMove = null; toast('Note moved to the new words'); return openPhraseNote(k, false); }
    if (b.dataset.ca === 'pnview') { const r = c.ref, ov = phOver(r.s, r.a, r.w1, r.w2); if (ov.length === 1) return openPhraseNote(ov[0].k); e.stopPropagation(); return phNotesPop(ov, rr, `${ov.length} notes on these words`); }
    if (b.dataset.ca === 'note') { const k = passKey(c); S.pnOpen = k; render(); setTimeout(() => { const ta = document.querySelector(`textarea[data-pnk="${k}"]`); if (ta) { ta.focus(); ta.scrollIntoView({block: 'center'}); } }, 50); return; }
    if (b.dataset.ca === 'add' && sections(lec()).length && !isInbox(lec())) { e.stopPropagation(); return secMenu(rr, {clip: c}); }   // F19
    return addClip(c); }
  if (b.dataset.fv) { S.fview = 'ayah'; render(); window.scrollTo({top: 0}); return; }
  if (b.dataset.fm) { const was = S.fview; S.fview = 'read'; S.mode = b.dataset.fm; render(); window.scrollTo({top: was === 'ayah' ? $('main').offsetTop - 20 : Math.min(scrollY, $('main').offsetTop - 20), behavior: 'smooth'}); return; }
  if (b.dataset.dk === 'study') { S.studyOpen = !S.studyOpen; if (S.studyOpen) S.lecOpen = false; return render(); }
  if (b.dataset.dk === 'prev') return go(S.ayah - 1);
  if (b.dataset.dk === 'next') return go(S.ayah + 1);
  if (b.dataset.dk === 'lec') { S.lecOpen = !S.lecOpen; if (S.lecOpen) S.studyOpen = false; return render(); }
  if (b.id === 'lecBtn' && LECPAGE) return;
  if (b.id === 'lecBtn') { if (S.layout === 'desk' && S.surah != null && innerWidth >= 1280) { S[cmpWide() ? 'cmpDock' : 'lecDock'] = !(dockOn()); S.lecOpen = false; S.studyOpen = false; } else { S.lecOpen = !S.lecOpen; if (S.lecOpen) S.studyOpen = false; } return render(); }
  if (b.id === 'lecFull') { if (!PAGE) S.lecBack = canon(); S.lecOpen = false; if (document.activeElement) document.activeElement.blur(); return nav('lecture/' + lslug(lec())); }
  if (b.id === 'lecBack') return nav(S.lecBack != null && !/^(lecture|present)/.test(S.lecBack) ? S.lecBack : S.surah != null ? ayP(S.surah, S.ayah) : '');
  if (b.dataset.lsel) { if (document.activeElement) document.activeElement.blur(); LEC.cur = +b.dataset.lsel; saveLecRaw(); return render(); }
  if (b.dataset.lgo) { const el = document.querySelectorAll('.lpmain .clips > .clip')[+b.dataset.lgo]; if (el) { el.scrollIntoView({behavior: 'smooth', block: 'start'}); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1400); } return; }
  if (b.id === 'lecClose') { if (dockOn()) S[cmpWide() ? 'cmpDock' : 'lecDock'] = false; S.lecOpen = false; return render(); }
  if (b.id === 'lecAyah' && M) return addClip(ayahClip(M.n, S.ayah));
  if (b.id === 'lecNew') return tplDialog();
  if (b.dataset.tpl) { const id = b.dataset.tpl, tp = id.startsWith('my:') ? MYTPL.find(x => x.id === id.slice(3)) : TPLS.find(x => x.id === id); $('#tplDlg').close(); newLecture(tp); const t = $('#lecTitle'); if (t) { t.focus(); t.select(); } return; }
  if (b.id === 'tplSave') { const L = lec(), name = prompt('Name for this template', L.title + ' structure'); if (!name) return; MYTPL.push({id: newId(), name, target: +L.target || 0, items: L.clips.filter(c => c.kind === 'text').map(c => [c.title || '', c.prompt || ''])}); saveTpl(); toast('Template saved'); return render(); }
  if (b.dataset.tplren) { const tp = MYTPL[+b.dataset.tplren], n = prompt('Rename template', tp.name); if (n) { tp.name = n; saveTpl(); render(); } return; }
  if (b.dataset.tpldel) { if (!confirm('Delete this template? Lectures made from it stay as they are.')) return; MYTPL.splice(+b.dataset.tpldel, 1); saveTpl(); return render(); }
  if (b.id === 'lecTiming') { const L = lec(); L.timing = !L.timing; saveLec(); return render(); }
  if (b.id === 'inbClear') { if (!confirm('Remove everything from Saved?')) return; inbox().clips = []; touchLec(inbox()); saveLecRaw(); return render(); }
  if (b.dataset.inb) { if (document.activeElement) document.activeElement.blur(); return moveClip(sideCol(), +b.dataset.inb, lec()); }
  if (b.dataset.insec) { e.stopPropagation(); return secMenu(b.getBoundingClientRect(), {inbox: +b.dataset.insec}); }
  if (b.dataset.tosec) { const L = lec(), end = b.dataset.tosec === 'end', at = end ? undefined : sendToSection(L, +b.dataset.tosec), w = SECPICK; $('#pop').hidden = true; SECPICK = null; if (!w) return;
    S.lastSec = {...(S.lastSec || {}), [L.id]: end ? 'end' : (L.clips[+b.dataset.tosec] || {}).id}; save();
    if (w.inbox != null) return moveClip(sideCol(), w.inbox, L, at);
    if (w.clip) { addClip(w.clip, L, at); return; } return; }
  if (b.dataset.cview) { S.cview = S.cview === b.dataset.cview ? null : b.dataset.cview; return render(); }
  if (b.dataset.cacc) { const c = curList().clips[+b.dataset.cacc], s = srcOf(c); if (!s) return; const old = c.snapshot || {}, x = c.excerpt;
    if (x) { const nx = {}; for (const f of ['ar', 'en']) { if (!Array.isArray(x[f])) { if (f in x) nx[f] = x[f]; continue; } const want = exc(old[f] || '', x[f]).split(' … '), r = want.map(w => { const i = s[f].indexOf(w); return i >= 0 ? [i, i + w.length] : null; }); if (r.every(Boolean)) nx[f] = r; } c.excerpt = Object.keys(nx).length ? nx : undefined; if (!c.excerpt) delete c.excerpt; }
    c.srcHash = tHash(s); c.snapshot = s; S.cview = null; saveLec(); return render(); }
  if (b.dataset.corig) { S.corig = S.corig === b.dataset.corig ? null : b.dataset.corig; return render(); }
  if (b.dataset.cres) { const [i, w] = b.dataset.cres.split(':'), c = curList().clips[+i]; if (w === 'trim') delete c.excerpt; else delete c.edit; saveLec(); return render(); }
  if (b.id === 'lecDel') { if (isInbox(lec())) return; if (!confirm(`Delete “${lec().title}” and its ${lec().clips.length} item(s)? This can't be undone.`)) return; const gone = LEC.list.splice(LEC.cur, 1)[0]; LEC.gone[gone.id] = Date.now(); SYNC.mark('l', gone.id); LEC.cur = LEC.list.findIndex(l => !isInbox(l)); if (LEC.cur < 0) { LEC.list.push({id: newId(), ts: 0, title: 'My lecture', clips: []}); LEC.cur = LEC.list.length - 1; } saveLecRaw(); if (LECPAGE) NAVREP = true; return render(); }
  if ((b.dataset.cs || b.dataset.cedt || b.dataset.cr || b.dataset.cm || b.id === 'lecText' || b.id === 'lecSpace') && document.activeElement && document.activeElement.blur) document.activeElement.blur();
  if (b.dataset.sadd) { const c = STUDY[b.dataset.sadd]; if (c) addClip({...c}); return; }
  if (b.id === 'lecText') { addClip({kind: 'text', s: M ? M.n : 1, a: S.ayah, title: '', body: ''}); return; }
  if (b.id === 'lecSpace') { addClip({kind: 'space', s: M ? M.n : 1, a: S.ayah, lines: 6}); return; }
  if (b.dataset.rgo) return go(+b.dataset.rgo, true);
  if (b.dataset.cs) { const [i, v] = b.dataset.cs.split(':'); curList().clips[+i].show = v; saveLec(); return render(); }
  if (b.dataset.cedt) { const [id, m] = b.dataset.cedt.split(':'); if (S.lecEdit === id && S.lecMode === m) S.lecEdit = null; else { S.lecEdit = id; S.lecMode = m; } return render(); }
  if (b.dataset.cm) { const [i, d] = b.dataset.cm.split(':'), cs = curList().clips; if (d === 'x') cs.splice(+i, 1); else { const j = +i + +d; [cs[i], cs[j]] = [cs[j], cs[i]]; } saveLec(); return render(); }
  if (b.id === 'lecCopy') { copyText(lecMarkdown()).then(ok => toast(ok ? 'Lecture copied as text' : 'Copy failed: your browser blocked it')); return; }
  if (b.id === 'lecPrint') return printLecture();
  if (b.id === 'lecPresent') return present();
  if (b.dataset.pv) return pgo((AUD || PRES).i + +b.dataset.pv);
  if (b.id === 'presX') return endPresent();
  if (b.dataset.pgo) return present(+b.dataset.pgo);
  if (b.id === 'ppAud') return openAudience();
  if (b.id === 'ppSet') { PRES.set = !PRES.set; return drawPres(); }
  if (b.dataset.tm) { if (b.dataset.tm === '0') { PRES.el = 0; PRES.st = PRES.st ? Date.now() : null; } else if (PRES.st) { PRES.el += Date.now() - PRES.st; PRES.st = null; } else PRES.st = Date.now(); return drawPres(); }
  if (b.dataset.so) { const o = sopt(), k = b.dataset.so; o[k] = ['side', 'cite', 'ref'].includes(k) ? b.dataset.v === 'true' : b.dataset.v; saveLec();
    if (PRES) { const ci = PRES.slides[PRES.i].ci; PRES.slides = buildSlides(); const j = PRES.slides.findIndex(s => s.ci === ci); PRES.i = j >= 0 ? j : Math.min(PRES.i, PRES.slides.length - 1); drawPres(); }
    const d = b.closest('details'); render(); if (d && LECPAGE) { const n = $('#view .sopts'); if (n) n.open = true; } return; }
  if (b.dataset.ss !== undefined && PRES) { const c = lec().clips[PRES.slides[PRES.i].ci]; if (c) { c.sshow = b.dataset.ss; saveLec(); const ci = PRES.slides[PRES.i].ci; PRES.slides = buildSlides(); PRES.i = Math.max(0, PRES.slides.findIndex(s => s.ci === ci)); drawPres(); render(); } return; }
  if (b.id === 'lecPptx') { const d = b.closest('details'); if (d) d.open = false; return exportPptx(); }
  if (b.id === 'lecSPdf') { const d = b.closest('details'); if (d) d.open = false; return printSlides(); }
  if (b.id === 'notesCopy') { copyText(allNotesText()).then(ok => toast(ok ? 'All notes copied' : 'Copy failed: your browser blocked it')); return; }
  if (b.id === 'findBtn' || b.id === 'pFind') { const d = $('#findDlg'); d.innerHTML = findPanel(); d.showModal(); $('#findQ').focus(); return; }
  if (b.id === 'fMore') { showMore(); return; }
  if (b.dataset.o === 'fscope') { FIND.scope = b.dataset.v; if (FIND.scope === 'range' && !FIND.range) { drawFind(); const r = $('#findR'); if (r) r.focus(); return; } return findRerun(); }
  if (b.id === 'fAll') { FIND.scope = 'all'; return findRerun(); }
  if (b.dataset.fr) { const r = FIND.res[+b.dataset.fr]; $('#findDlg').close(); OVER = ''; S.flash = {t: r.t, k: r.k}; return nav(ayP(r.s, r.ayat[0]) + '/' + wSlug(r.t)); }
  if (b.id === 'setBtn') { const d = $('#setDlg'); d.innerHTML = settingsPanel(); d.showModal(); offStats(); OVER = 'settings'; NAVREP = true; syncURL(); return; }
  if (b.dataset.fs) { S.fs = Math.min(1.5, Math.max(.8, +(S.fs + (+b.dataset.fs) * .1).toFixed(2))); return render(); }
  if (b.id === 'studyBtn') { S.studyOpen = !S.studyOpen; return render(); }
  if (b.id === 'studyClose') { S.studyOpen = false; return render(); }
  if (b.dataset.st) { S.study = b.dataset.st; S.hadPages = 1; S.refPage = 1; return render(); }
  if (b.dataset.o) { S[b.dataset.o] = ['roots', 'rail', 'lecDock', 'margin', 'simple', 'ppl'].includes(b.dataset.o) ? !!b.dataset.v : b.dataset.v; if (b.dataset.o === 'ppl') $('#pop').hidden = true; if (b.dataset.o === 'layout') $('#rail').dataset.s = ''; return render(); }
  if (b.dataset.trk) { const k = b.dataset.trk, sel = trSel(); S.tr = TRC().map(t => t.key).filter(x => x === k ? !sel.includes(k) : sel.includes(x)); return render(); }
  if (b.dataset.w !== undefined && M) {
    const x = M.ayat[S.ayah - 1].w[+b.dataset.w]; if (!x) return;
    if (S.wv === 'grid' && !(x[4] || x[5])) return;
    const p = $('#pop'); p.innerHTML = wordPop(x, +b.dataset.w); p.hidden = false; p.classList.add('wpop');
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
  if (seg && b.dataset.v) { if (PH() && seg.id === 'mode') S.wsel = true; if (seg.id === 'size') S.fs = Math.min(1.5, Math.max(.8, +(S.fs + (+b.dataset.v) * .1).toFixed(2))); else S[seg.id] = b.dataset.v; return render(); }
  if (b.dataset.t) { S.taf = b.dataset.t; render(); window.scrollTo({top: PH() ? 0 : $('main').offsetTop - 60}); return; }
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
  if (PRES || AUD) { const P = AUD || PRES; if (e.key === 'Escape') { if (PRES && PRES.set) { PRES.set = false; drawPres(); } else if (PRES) endPresent(); return; } if (e.target.closest('select,input,textarea')) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key) && !(e.key === 'Enter' && e.target.closest('button'))) { e.preventDefault(); pgo(P.i + 1); } else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); pgo(P.i - 1); } else if (e.key === 'Home') pgo(0); else if (e.key === 'End') pgo(P.slides.length - 1); else if (AUD && (e.key === 'f' || e.key === 'F')) audFull(); return; }
  if (e.target.closest('input,textarea,select') || S.surah == null) return; if (e.key === 'ArrowLeft') go(S.ayah + 1); if (e.key === 'ArrowRight') go(S.ayah - 1); /* the Arabic page: left is next */ if (e.key === 'Escape') { if (!$('#pop').hidden) $('#pop').hidden = true; else if (S.studyOpen || S.lecOpen) { S.studyOpen = S.lecOpen = false; render(); } } });
document.addEventListener('input', e => { if (e.target.id === 'rfind') { const q = enNorm(e.target.value.trim()); $('#rail').querySelectorAll('li').forEach(li => { const a = li.firstElementChild; li.hidden = !!q && a.dataset.ra !== q && !enNorm(a.textContent).includes(q); }); return; } if (e.target.id === 'sfind') $('#allgrid').innerHTML = allGrid(e.target.value); });
document.addEventListener('change', async e => {
  if (e.target.id === 'ayahSel') return go(+e.target.value);
  if (e.target.id === 'surahSel') return nav(e.target.value ? surP(+e.target.value) : '');
  if (e.target.id === 'ownFile') {
    const f = e.target.files[0], k = e.target.dataset.k; if (!f) return; const msg = t => { const m = $('#ownMsg'); if (m) m.textContent = t; };
    msg('Reading your file…');
    try { const info = surahInfo(M.n); OwnCopy.store(k, M.n, OwnCopy.parse(await OwnCopy.fileLines(f, msg), {n: M.n, name: info.name, ayat: info.ayat})); render(); }
    catch (err) { msg(err.message || 'Could not read that file.'); }
  }
});
$('#setDlg').addEventListener('click', e => { if (e.target.id === 'setDlg') e.target.close(); });
for (const id of ['#setDlg', '#findDlg']) $(id).addEventListener('close', () => { if (OVER && (id === '#setDlg' ? OVER === 'settings' : OVER.startsWith('search/'))) { OVER = ''; NAVREP = true; syncURL(); } });
$('#goto').addEventListener('submit', e => { e.preventDefault(); const n = +$('#gotoIn').value; if (M && n >= 1 && n <= M.ayat.length) { $('#gotoIn').value = ''; go(n); } });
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
  if (e.target.dataset.cn !== undefined) { curList().clips[+e.target.dataset.cn].note = e.target.value; saveLec(); }
  if (e.target.dataset.rw) { const [i, f] = e.target.dataset.rw.split(':'), c = curList().clips[+i]; c.edit = {...(c.edit || {}), [f]: e.target.value}; saveLec(); }
  if (e.target.id === 'lecTarget') { lec().target = +e.target.value || 0; saveLec(); }
  if (e.target.dataset.ct !== undefined) { curList().clips[+e.target.dataset.ct].title = e.target.value; saveLec(); }
  if (e.target.dataset.cb !== undefined) { curList().clips[+e.target.dataset.cb].body = e.target.value; saveLec(); }
  if (e.target.id === 'lecTitle') { lec().title = e.target.value || 'Untitled lecture'; saveLec(); }
  if (e.target.id === 'findQ') FIND.q = e.target.value;
  if (e.target.id === 'findR') FIND.range = e.target.value;
});
document.addEventListener('change', e => {
  if (e.target.id === 'lecSel') { LEC.cur = +e.target.value; saveLecRaw(); render(); }
  if (e.target.id === 'phMerge') { S.phMerge = e.target.checked; return render(); }
  if (e.target.id === 'lecNotes') { LEC.withNotes = e.target.checked; saveLecRaw(); }
  if (e.target.dataset.csp !== undefined) { curList().clips[+e.target.dataset.csp].sp = +e.target.value; saveLec(); }
  if (e.target.dataset.cl !== undefined) { curList().clips[+e.target.dataset.cl].lines = +e.target.value; saveLec(); }
  if (e.target.dataset.cru !== undefined) { curList().clips[+e.target.dataset.cru].ruled = e.target.checked; saveLec(); }
  if (e.target.dataset.lo) { const o = lopt(), k = e.target.dataset.lo; o[k] = e.target.type === 'checkbox' ? e.target.checked : (k === 'margin' ? +e.target.value : e.target.value); saveLec(); }
  if (e.target.id === 'findT') { FIND.taf = e.target.value; return findRerun(); }
  if (e.target.id === 'findL') { FIND.lang = e.target.value; return findRerun(); }
  if (e.target.id === 'findX') { FIND.exact = e.target.checked; return findRerun(); }
  if (e.target.id === 'findR') { FIND.range = e.target.value; return findRerun(); }
  if (e.target.dataset.trim) { const [i, f, a, b] = e.target.dataset.trim.split(':'), c = curList().clips[+i], box = e.target.closest('fieldset');
    const keep = [...box.querySelectorAll('input[data-trim]')].filter(x => x.checked).map(x => x.dataset.trim.split(':').slice(2).map(Number)), all = box.querySelectorAll('input[data-trim]').length;
    const merged = []; keep.forEach(([p, q]) => { const l = merged[merged.length - 1]; if (l && l[1] >= p) l[1] = q; else merged.push([p, q]); });
    const ex = {...(c.excerpt || {})}; if (keep.length === all) delete ex[f]; else ex[f] = keep.length ? merged : false;
    if (Object.keys(ex).length) c.excerpt = ex; else delete c.excerpt; saveLec(); e.target.blur(); return render(); }
  if (e.target.dataset.cmv !== undefined && e.target.value) { const to = LEC.list.find(l => l.id === e.target.value); if (document.activeElement) document.activeElement.blur(); if (to) { moveClip(curList(), +e.target.dataset.cmv, to); toast(`Moved to “${isInbox(to) ? 'Saved' : to.title}”`); } return; }
  if (e.target.id === 'ppJump') { pgo(+e.target.value); const j = $('#ppJump'); if (j) j.focus(); }
});
let tX = null; document.addEventListener('touchstart', e => { tX = (PRES || AUD) && e.touches.length === 1 && !e.target.closest('.ppsheet,.ppnotes,select') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, {passive: true});
document.addEventListener('touchend', e => { if (!tX) return; const t = e.changedTouches[0], dx = t.clientX - tX[0], dy = t.clientY - tX[1]; tX = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) pgo((AUD || PRES).i + (dx < 0 ? 1 : -1)); }, {passive: true});
function audFull() { AUD.hint = false; drawAud(); try { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {} }
document.addEventListener('click', e => { if (AUD && !e.target.closest('button,a')) audFull(); });
document.addEventListener('submit', e => { if (e.target.id === 'findForm') { e.preventDefault(); FIND.q = $('#findQ').value; runFind(); } });
$('#findDlg').addEventListener('click', e => { if (e.target.id === 'findDlg') e.target.close(); });
addEventListener('storage', e => { if (e.key === 'ct-lectures') { LEC = store('ct-lectures') || LEC; LEC.gone ||= {}; render(); } if (e.key === 'ct-notes') { NOTES = store('ct-notes') || {}; NOTE_TS = store('ct-notes-ts') || {}; render(); } });

/* F14: the caveat as one slim banner, once per browser session (not on the visit that shows the first-visit notice) */
function sessionBanner() {
  const b = $('#sban'), F = CAT.site.firstVisit; if (!b) return;
  try { if (sessionStorage.getItem('ct-sban')) return; sessionStorage.setItem('ct-sban', '1'); if (F && localStorage.getItem('ct-notice') !== String(F.version || 1)) return; } catch (e) { return; }
  b.innerHTML = `<p>Research aid: the tafsir English is AI-assisted and not all reviewed. Not a source of religious rulings.</p><button class="lnk" data-notice="1">Details</button><button class="sbx" id="sbanX" aria-label="Dismiss this notice" title="Dismiss">✕</button>`; b.hidden = false;
}
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#sbanX')) { $('#sban').hidden = true; } });
function notice(force) {
  const F = CAT.site.firstVisit; if (!F) return;
  const k = 'ct-notice', v = String(F.version || 1);
  try { if (!force && localStorage.getItem(k) === v) return; } catch (e) {}
  const d = document.createElement('dialog'); d.className = 'firstv'; d.setAttribute('aria-labelledby', 'fvT');
  d.innerHTML = `<h2 id="fvT">${esc(F.title)}</h2><p>${esc(F.lead)}</p><ul>${F.items.map(([b, t]) => `<li><b>${esc(b)}</b> ${esc(t)}</li>`).join('')}</ul><p class="ack">${esc(F.ack)}</p><form method="dialog"><button class="btn">${esc(F.button)}</button></form>`;
  d.addEventListener('close', () => { try { localStorage.setItem(k, v); } catch (e) {} d.remove(); setTimeout(() => { welcomeAuto(); areaAuto(); }, 500); });
  d.addEventListener('cancel', e => { if (!force) e.preventDefault(); });
  document.body.appendChild(d); d.showModal();
}
document.addEventListener('click', e => { if (e.target.closest("[data-notice]")) notice(true); });
document.addEventListener('toggle', e => {
  const tp = e.target.closest && e.target.closest('[data-tps]'); if (tp && tp.open) meta2(+tp.dataset.tps);
  const d = e.target.closest && e.target.closest('[data-qfg]'); if (!d) return;
  if (d.open && S.qfg !== d.dataset.qfg) { S.qfg = d.dataset.qfg; render(); } else if (!d.open && S.qfg === d.dataset.qfg) { S.qfg = null; }
}, true);
document.addEventListener('change', e => {
  
});
getJSON('data/catalog.json').then(c => {
  CAT = c;
  $('#foot').innerHTML = (c.site.notice ? `<p class="fnotice">${esc(c.site.notice)}</p>` : '') + (c.site.footer || []).map(p => `<p>${esc(p)}</p>`).join('') + `<p><button class="lnk" id="footHelp">Help</button> · <button class="lnk" data-notice="1">Scope and limitations</button> · <button class="lnk" id="srcBtn">Sources and licences</button></p>`;
  if (!/^audience/.test(curPath())) { notice(); sessionBanner(); SYNC.ready = SYNC.start(); swStart(); }
  if (!curPath()) {                          // open straight into the only surah, or the last one read
    const av = c.surahs.filter(s => s.available);
    const n = S.surah && av.find(s => s.n === S.surah) ? S.surah : av.length === 1 ? av[0].n : null;
    if (n) { history.replaceState(null, '', hrefOf(ayP(n, S.last[n] || 1))); }
  }
  route(); setTimeout(welcomeAuto, 1600);
}).catch(() => { $('#view').innerHTML = '<p class="loading">The site data could not be loaded. Reload the page to try again.</p>'; });
}
