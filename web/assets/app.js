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
           taf: 'ibnkathir', cmp: ['ibnkathir', 'qurtubi', 'kashshaf', 'ibnashur'], last: {}};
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
  if (!list.length) return '<div class="empty">No tafaseer have been added for this surah yet.</div>';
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
    <div class="shead"><h2>${esc(cur.name)}</h2><span class="arname">${esc(cur.ar)}</span></div>${about(cur)}${main}</article></div>`;
}
function cmpView() {
  const list = here();
  const pick = list.map(t => `<button data-c="${t.key}" aria-pressed="${S.cmp.includes(t.key)}">${esc(t.name)}</button>`).join('');
  const cols = S.cmp.map(REG).filter(t => t && M.index[t.key]).map(t => {
    const secs = taf(M.n, t.key), s = secFor(secs, S.ayah);
    return `<section class="col" data-sec="${t.key}"><h3>${esc(t.name)}</h3><div class="arname">${esc(t.ar)}</div>${about(t)}${secs ? meta(t, s) : ''}
      <div class="${showCls()}">${!secs ? loading(t.name) : s ? body(t, s, true) : '<div class="empty">No separate comment on this ayah at the source.</div>'}</div></section>`;
  }).join('');
  return strip() + `<div class="cmp-pick">${pick}<span>Pick the tafaseer to set side by side.</span></div>
    <p class="cmpnote">Side by side for comparison only. These works differ in period, method, school and scholarly standing, and placing them together does not imply they carry equal authority. Open “About this tafsir” on each column for its background.</p>
    <div class="cols">${cols || '<div class="empty">Pick at least one tafsir above.</div>'}</div>${extLinks(false)}`;
}
const held = p => [...new Set(p.refs.filter(r => r[0] === 'h').map(r => r[1]))];
const reported = p => [...new Set(p.refs.map(r => r[1]))].filter(k => !held(p).includes(k));
const lvl = n => n >= 4 ? ['g', 'Broad agreement'] : n >= 2 ? ['a', 'Shared by some'] : n === 1 ? ['r', 'Single voice'] : ['n', 'Reported, not adopted'];
function topicView() {
  const ts = M.topics.filter(t => t.ayat.includes(S.ayah));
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
  const av = CAT.surahs.filter(s => s.available);
  const cards = av.map(s => `<a class="card" href="#/${s.n}"><div class="h"><b>${s.n}. ${esc(s.name)}</b><span class="sar">${esc(s.ar)}</span></div>
    <p>${s.ayat} ayat · ${s.tafsirs.length} tafaseer${s.topics ? ` · ${s.topics} topics` : ''}</p><span class="done ${s.complete ? '' : 'part'}">${s.complete ? 'Complete' : 'In progress'}</span></a>`).join('');
  const I = CAT.site.intro || {};
  const intro = I.heading ? `<section class="intro"><h2>${esc(I.heading)}</h2>${(I.paragraphs || []).map(p => `<p>${esc(p)}</p>`).join('')}${I.closing ? `<p class="motto">${esc(I.closing)}</p>` : ''}
    ${(I.howTo || []).length ? `<h3>How to use it</h3><ol>${I.howTo.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}<p><button class="lnk" data-notice="1">Read the notes on scope and limitations</button></p></section>` : '';
  const works = CAT.tafsirs.filter(t => t.about).map(t => `<details class="about"><summary><b>${esc(t.name)}</b> <span class="arname">${esc(t.ar)}</span> <small>${esc(t.about.period)}</small>${t.about.caution ? ' <span class="cflag">Context note</span>' : ''}</summary><dl>
    <div><dt>Work</dt><dd>${esc(t.about.title)}</dd></div><div><dt>Author</dt><dd>${esc(t.about.author)}</dd></div><div><dt>School</dt><dd>${esc(t.about.affiliation)}</dd></div><div><dt>Method</dt><dd>${esc(t.about.method)}</dd></div></dl>
    ${t.about.caution ? `<p class="caution"><b>Context:</b> ${esc(t.about.caution)}</p>` : ''}<p class="srcnote"><b>Source:</b> ${esc(t.about.source)}</p><p class="srcnote">${trLabel(t)}</p></details>`).join('');
  return `<div class="home">${intro}<h3>Available now</h3><div class="cards">${cards || '<div class="empty">No surahs yet.</div>'}</div>
    <h3>All surahs</h3><p><input class="search" id="sfind" type="search" placeholder="Find a surah by name or number" aria-label="Find a surah"></p>
    <div class="allgrid" id="allgrid">${allGrid('')}</div>
    ${works ? `<h3>The tafaseer</h3><p class="sub">The works below differ in period, method, school and scholarly standing. They are listed for comparison, not ranked or presented as equivalent.</p><div class="works">${works}</div>` : ''}</div>`;
}
function allGrid(q) {
  const f = q.trim().toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  return CAT.surahs.filter(s => !f || String(s.n) === f || s.name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').includes(f) || s.ar.includes(q.trim()))
    .map(s => s.available ? `<a href="#/${s.n}"><i>${s.n}</i>${esc(s.name)}<em>${esc(s.ar)}</em></a>` : `<span title="Not added yet"><i>${s.n}</i>${esc(s.name)}<em>${esc(s.ar)}</em></span>`).join('');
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
  if (home || !M || M.n !== S.surah) return;
  const info = surahInfo(M.n), A = M.ayat[S.ayah - 1];
  $('#stitle').innerHTML = `Sūrat ${esc(info.name)} <span class="sar">${esc(info.ar)}</span> <small>${M.n} · ${info.ayat} ayat</small>`;
  const asel = $('#ayahSel');
  if (asel.dataset.s !== String(M.n)) {
    const R = M.ruku && M.ruku.length ? M.ruku : Array.from({length: Math.ceil(M.ayat.length / 10)}, (_, i) => Math.min((i + 1) * 10, M.ayat.length));
    const lab = M.ruku && M.ruku.length ? 'Rukuʿ ' : 'Ayat ';
    asel.innerHTML = R.map((end, i) => { const st = i ? R[i - 1] + 1 : 1; return `<optgroup label="${lab}${M.ruku && M.ruku.length ? (i + 1) + ' · ayat ' : ''}${st}–${end}">${M.ayat.filter(a => a.n >= st && a.n <= end).map(a => `<option value="${a.n}">${a.n} · ${esc(a.en.replace(/\s+/g, ' ').slice(0, 70))}${a.en.length > 70 ? '…' : ''}</option>`).join('')}</optgroup>`; }).join('');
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
  const sOpen = !!S.studyOpen && !!tabs.length; $('#study').hidden = !sOpen; document.body.classList.toggle('sd', sOpen || !!S.lecOpen);
  $('#studyBtn').classList.toggle('dot', !!(NOTES[noteKey()] || '').trim());
  $('#lect').hidden = !S.lecOpen; if (S.lecOpen && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('#lect textarea,#lect input'))) { const lb = $('#lect .sbody'), top = lb ? lb.scrollTop : 0; $('#lect').innerHTML = lecPanel(); if ($('#lect .sbody')) $('#lect .sbody').scrollTop = top; }
  if (sOpen && !(document.activeElement && document.activeElement.id === 'noteBox' && $('#noteBox').dataset.nk === noteKey())) { const sb = $('#study .sbody'), top = sb ? sb.scrollTop : 0, same = $('#study').dataset.k === M.n + ':' + A.n + S.study; $('#study').innerHTML = studyPanel(A, tabs); $('#study').dataset.k = M.n + ':' + A.n + S.study; if (same && $('#study .sbody')) $('#study .sbody').scrollTop = top; }
  if ($('#setDlg').open) $('#setDlg').innerHTML = settingsPanel();
  $('#prev').disabled = S.ayah <= 1; $('#next').disabled = S.ayah >= M.ayat.length;
  for (const [id, k] of [['#mode', 'mode'], ['#style', 'style'], ['#show', 'show']])
    document.querySelectorAll(id + ' button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S[k]));
}
function render() {
  if (!CAT) return;
  document.documentElement.style.setProperty('--fs', S.fs);
  if (S.theme === 'light' || S.theme === 'dark') document.documentElement.dataset.theme = S.theme; else delete document.documentElement.dataset.theme;
  if (S.surah != null && (!M || M.n !== S.surah)) { header(); $('#view').innerHTML = loading('the surah'); return; }
  header();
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
  return `<div class="sethead"><h2>Settings</h2><form method="dialog"><button class="sx" aria-label="Close">✕</button></form></div>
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
    ${row('Theme', `<div class="opts">${opt('theme', 'auto', 'Match device', S.theme)}${opt('theme', 'light', 'Light', S.theme)}${opt('theme', 'dark', 'Dark', S.theme)}</div>`)}
  </section>
  <p class="sfoot">Saved in this browser. <button class="lnk" id="srcBtn">Sources and licences</button></p>`;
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
let REFS = null, refsP = null;
function refs() { if (REFS) return REFS; refsP ||= getJSON('data/refs.json').then(d => { REFS = d; render(); }).catch(() => { REFS = {}; render(); }); return null; }
function refLink(k) {
  const [s, a] = k.split(':').map(Number), on = CAT.surahs.find(x => x.n === s && x.available);
  const href = on ? `#/${s}/${a}` : `https://quran.com/${s}/${a}`;
  return `<a href="${href}"${on ? '' : ' target="_blank" rel="noopener"'}>${esc(k)}</a>`;
}
function refItem(k) {
  const R = refs(), r = R && R[k];
  return `<li>${refLink(k)}${r ? ` <span class="rar" lang="ar" dir="rtl">${esc(r[0])}</span> <span class="ren">${esc(r[1])}</span>` : ''}</li>`;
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
  out.unshift((items.length ? items.map(h => `<div class="hd"><p class="hd-h"><a href="${esc(h.url)}" target="_blank" rel="noopener">${esc(h.collection)} ${esc(h.number)}</a>${h.grade ? ` <span class="grade">${esc(h.grade)}</span>` : ''}${h.chapter ? ` · <span class="hd-c">${esc(h.chapter)}</span>` : ''}</p><p class="hd-en">${esc(h.en)}</p>${h.ar ? `<details class="hd-ard"><summary>Arabic</summary><p class="hd-ar" lang="ar" dir="rtl">${esc(h.ar)}</p></details>` : ''}</div>`).join('') : '<p>No ahadith are linked to this ayah yet.</p>'));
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
  return (items.length ? items.map(x => `<div class="hd"><p class="hd-h"><span class="grade">${esc(x.type)}</span> ${esc(x.author)}${x.verified ? ' <span title="Verified author">✓</span>' : ''} · ${esc(x.date)} · <a href="${esc(x.url)}" target="_blank" rel="noopener">open</a></p><p class="hd-en"${x.lang === 'Urdu' ? ' lang="ur" dir="rtl"' : ''}>${esc(x.body.length > 900 ? x.body.slice(0, 900) + '…' : x.body)}</p></div>`).join('') : '<p>No reviewed posts on this ayah yet.</p>') +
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
let NOTES = store('ct-notes') || {};
const noteKey = () => M ? `${M.n}:${S.ayah}` : '';
const asbParas = t => t.split(/(?<=[".”]\s?"?)\s+(?=[A-Z‘'][^.]{0,140}?(?:informed us|reported that|related that|related to us|reported from|narrated|informed me))/).filter(Boolean);
function asbabBlock(A) {
  const C = (CAT.translations || {}).asbab || {}, E = (M.asbab || []).filter(e => A.n >= e[0] && A.n <= e[1]);
  const ref = e => `${M.n}:${e[0]}${e[1] > e[0] ? '–' + e[1] : ''}`;
  const others = (M.asbab || []).filter(e => !E.includes(e)).map(e => `<a href="#/${M.n}/${e[0]}">${ref(e)}</a>`).join(', ');
  const body = E.length ? E.map(e => `<div class="hd"><p class="hd-h">On ${ref(e)}</p>${e[2] ? asbParas(e[2]).map(x => `<p class="hd-en ap">${esc(x)}</p>`).join('') : '<p class="hd-en"><i>No English for this entry.</i></p>'}${e[3] ? `<details class="hd-ard"${e[2] ? '' : ' open'}><summary>al-Wāḥidī’s Arabic</summary><p class="hd-ar" lang="ar" dir="rtl">${esc(e[3])}</p></details>` : ''}</div>`).join('')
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
function ayahTrText(A) { const k = trSel()[0], t = TRC().find(x => x.key === k); if (!t) return A.en; return (t.builtin ? A.en : (A.tr || {})[k]) || A.en; }
function citeLine(c) {
  const t = REG(c.t);
  if (!t) return `${sName(c.s)} ${c.s}:${c.a}`;
  const tl = t.about && t.about.title ? `, ${t.about.title}` : '';
  return `${t.author || t.name}${tl}, on ${sName(c.s)} ${c.s}:${c.a}` + (c.en && t.kind !== 'notes' ? '. English: Comparative Tafseer (AI-assisted, unverified)' : '');
}
function clipText(c, md) {
  const q = md ? '> ' : '';
  if (c.kind === 'ayah') return `${q}${c.ayar}\n${q}${c.aytr}\n— ${sName(c.s)} ${c.s}:${c.a}`;
  return [c.ar && q + c.ar, c.en && `${q}“${c.en}”`, `— ${citeLine(c)}${md ? '' : '\n' + siteURL(c.s, c.a, c.t)}`].filter(Boolean).join('\n');
}
function clipBar(clip, rect) {
  const b = $('#clipbar'); CLIP = clip; if (!clip) { b.hidden = true; return; }
  b.innerHTML = `<button data-ca="copy">Copy with citation</button><button data-ca="add">Add to lecture</button>`; b.hidden = false;
  const top = rect.top - b.offsetHeight - 8 < 60 ? rect.bottom + 8 : rect.top - b.offsetHeight - 8;
  b.style.top = top + 'px'; b.style.left = Math.max(8, Math.min(innerWidth - b.offsetWidth - 8, rect.left + rect.width / 2 - b.offsetWidth / 2)) + 'px';
}
let CLIP = null;

/* ---------- lectures ---------- */
let LEC = store('ct-lectures') || {cur: 0, list: [{title: 'My lecture', clips: []}]};
const lec = () => LEC.list[LEC.cur] || (LEC.cur = 0, LEC.list[0] ||= {title: 'My lecture', clips: []});
const saveLec = () => store('ct-lectures', LEC);
function addClip(c) { lec().clips.push({...c, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), note: ''}); saveLec(); render(); toast(`Added to “${lec().title}” (${lec().clips.length})`); }
function lecPanel() {
  const L = lec(), cs = L.clips;
  const pick = LEC.list.length > 1 ? `<select id="lecSel" aria-label="Choose lecture">${LEC.list.map((l, i) => `<option value="${i}"${i === LEC.cur ? ' selected' : ''}>${esc(l.title)} (${l.clips.length})</option>`).join('')}</select>` : '';
  const items = cs.map((c, i) => {
    const t = REG(c.t), head = c.kind === 'ayah' ? `Ayah · ${esc(sName(c.s))} ${c.s}:${c.a}` : `${esc(t ? t.name : c.t)} · ${esc(sName(c.s))} ${c.s}:${c.a}`;
    return `<li class="clip${c.kind === 'ayah' ? ' ay' : ''}"><div class="ch"><a href="#/${c.s}/${c.a}${c.t ? '/' + c.t : ''}">${head}</a><span><button data-cm="${i}:-1" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button data-cm="${i}:1" aria-label="Move down"${i < cs.length - 1 ? '' : ' disabled'}>↓</button><button data-cm="${i}:x" aria-label="Remove">✕</button></span></div>
      ${c.kind === 'ayah' ? `<p class="car">${esc(c.ayar)}</p><p class="cen">${esc(c.aytr)}</p>` : `${c.ar ? `<p class="car sm">${esc(c.ar)}</p>` : ''}${c.en ? `<p class="cen">${esc(c.en)}</p>` : ''}`}
      <textarea class="cnote" data-cn="${i}" rows="2" placeholder="Your point here (optional)">${esc(c.note || '')}</textarea></li>`;
  }).join('');
  return `<div class="stop"><div class="sttl">Lecture</div><button class="sclose" id="lecClose" aria-label="Close">✕</button></div>
  <div class="lbar">${pick}<input id="lecTitle" value="${esc(L.title)}" aria-label="Lecture title"><div class="lacts">
    <button class="tool2" id="lecPresent">Present</button><button class="tool2" id="lecPrint"${cs.length ? '' : ' disabled'}>Print handout</button><button class="tool2" id="lecCopy"${cs.length ? '' : ' disabled'}>Copy as text</button>
    <button class="tool2 q" id="lecAyah">+ This ayah</button><button class="tool2 q" id="lecNew">New lecture</button>${LEC.list.length > 1 || cs.length ? `<button class="tool2 q" id="lecDel">Delete</button>` : ''}</div>
    ${Object.values(NOTES).some(x => x && x.trim()) ? `<label class="chk2"><input type="checkbox" id="lecNotes"${LEC.withNotes ? ' checked' : ''}> Include my ayah notes in the handout</label>` : ''}</div>
  <div class="sbody">${cs.length ? `<ol class="clips">${items}</ol>` : `<div class="lempty"><p><b>Nothing collected yet.</b></p><p>In any tafsir, tap a sentence or select some words, then choose <b>Add to lecture</b>. Use <b>+ This ayah</b> to add the ayah itself as a heading slide.</p><p>When you're ready, print a handout or present it full screen.</p></div>`}</div>`;
}
function lecMarkdown() {
  const L = lec(), out = [`# ${L.title}`, ''], seen = new Set();
  for (const c of L.clips) {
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
  $('#printArea').innerHTML = `<h1>${esc(L.title)}</h1>` + L.clips.map(c => {
    const k = `${c.s}:${c.a}`, nt = LEC.withNotes && !seen.has(k) && NOTES[k] && NOTES[k].trim() ? (seen.add(k), `<div class="pnote"><b>My notes on ${k}:</b> ${esc(NOTES[k].trim())}</div>`) : '';
    if (c.kind === 'ayah') return `<section class="pay"><h2>${esc(sName(c.s))} ${k}</h2><p class="par">${esc(c.ayar)}</p><p class="pen">${esc(c.aytr)}</p>${c.note ? `<p class="pmy">${esc(c.note)}</p>` : ''}${nt}</section>`;
    return `<section class="pclip">${c.ar ? `<p class="par sm">${esc(c.ar)}</p>` : ''}${c.en ? `<p class="pen">“${esc(c.en)}”</p>` : ''}<p class="pcite">— ${esc(citeLine(c))}</p>${c.note ? `<p class="pmy">${esc(c.note)}</p>` : ''}${nt}</section>`;
  }).join('') + `<p class="pfoot">Prepared with Comparative Tafseer. Tafsir English is AI-assisted and unverified; check it against the Arabic.</p>`;
  window.print();
}

/* ---------- presentation mode ---------- */
let PRES = null;
function present() {
  const L = lec(), A = M && M.ayat[S.ayah - 1];
  const slides = L.clips.length ? [{kind: 'title', title: L.title}, ...L.clips] : A ? [{kind: 'ayah', s: M.n, a: A.n, ayar: A.ar, aytr: ayahTrText(A)}] : [];
  if (!slides.length) return;
  PRES = {slides, i: 0}; $('#present').hidden = false; drawSlide();
  try { $('#present').requestFullscreen && $('#present').requestFullscreen().catch(() => {}); } catch (e) {}
}
function drawSlide() {
  const {slides, i} = PRES, c = slides[i];
  let h;
  if (c.kind === 'title') h = `<div class="pt">${esc(c.title)}</div>`;
  else if (c.kind === 'ayah') h = `<div class="pref">${esc(sName(c.s))} ${c.s}:${c.a}</div><div class="pa">${esc(c.ayar)}</div><div class="pe">${esc(c.aytr)}</div>`;
  else { const t = REG(c.t), big = (c.en || '').length < 260 && (c.ar || '').length < 260;
    h = `<div class="pref">${esc(t ? t.name : '')} · ${esc(sName(c.s))} ${c.s}:${c.a}</div>${c.ar ? `<div class="pa sm${big ? '' : ' xs'}">${esc(c.ar)}</div>` : ''}${c.en ? `<div class="pe${big ? '' : ' xs'}">“${esc(c.en)}”</div>` : ''}<div class="pc">— ${esc(t ? (t.author || t.name) : '')}</div>`; }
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
  if (FIND.busy) res = `<p class="loading">Searching… ${FIND.done} of ${FIND.total} texts</p>`;
  else if (FIND.res) res = FIND.res.length ? `<p class="fcount">${FIND.res.length >= 300 ? 'First 300' : FIND.res.length} result${FIND.res.length === 1 ? '' : 's'}</p><ol class="fres">${FIND.res.map((r, i) => `<li><button data-fr="${i}"><span class="fh">${esc(REG(r.t).name)} · ${esc(sName(r.s))} ${r.s}:${r.ayat[0]}${r.ayat.length > 1 ? '–' + r.ayat[r.ayat.length - 1] : ''}</span><span class="fx${r.ar ? ' ar' : ''}"${r.ar ? ' dir="rtl" lang="ar"' : ''}>${r.snip}</span></button></li>`).join('')}</ol>` : `<p class="fcount">No matches.</p>`;
  return `<div class="sethead"><h2>Search the tafaseer</h2><form method="dialog"><button class="sx" aria-label="Close">✕</button></form></div>
  <form class="fform" id="findForm"><input id="findQ" type="search" value="${esc(FIND.q)}" placeholder="English or Arabic, e.g. rashad, Dajjal, الرقيم" aria-label="Search text" autocomplete="off">
  <div class="frow"><div class="opts">${opt('fscope', 'surah', M ? 'This surah' : 'This surah', FIND.scope)}${opt('fscope', 'all', 'All surahs', FIND.scope)}</div><select id="findT" aria-label="Which tafsir"><option value="">All tafaseer</option>${opts}</select><button class="tool2" type="submit">Search</button></div></form>
  <div class="fbody">${res}<p class="srcnote">Arabic search ignores vowel marks and hamza forms. English search ignores accents.</p></div>`;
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
async function runFind() {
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

/* ---------- routing ---------- */
function parseHash() {
  const h = location.hash;
  let m = h.match(/^#ayah-(\d+)$/);                       // links from the single-surah version
  if (m) return {surah: 18, ayah: +m[1]};
  m = h.match(/^#\/(\d{1,3})(?:[\/:](\d{1,3}))?(?:\/([a-z_0-9]+))?/);
  if (m) return {surah: +m[1], ayah: m[2] ? +m[2] : null, taf: m[3] || null};
  return {surah: null};
}
async function route() {
  const r = parseHash();
  if (r.surah == null) { S.surah = null; M = null; return render(); }
  const info = surahInfo(r.surah);
  if (!info || !info.available) { location.replace('#/'); return; }
  S.surah = r.surah;
  if (r.taf && REG(r.taf)) { S.taf = r.taf; S.mode = 'read'; }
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
  if (b.id === 'lecBtn') { S.lecOpen = !S.lecOpen; if (S.lecOpen) S.studyOpen = false; return render(); }
  if (b.id === 'lecClose') { S.lecOpen = false; return render(); }
  if (b.id === 'lecAyah' && M) { const A = M.ayat[S.ayah - 1]; return addClip({kind: 'ayah', s: M.n, a: A.n, ayar: A.ar, aytr: ayahTrText(A)}); }
  if (b.id === 'lecNew') { LEC.list.push({title: 'Lecture ' + (LEC.list.length + 1), clips: []}); LEC.cur = LEC.list.length - 1; saveLec(); render(); const t = $('#lecTitle'); if (t) { t.focus(); t.select(); } return; }
  if (b.id === 'lecDel') { if (!confirm(`Delete “${lec().title}” and its ${lec().clips.length} item(s)? This can't be undone.`)) return; LEC.list.splice(LEC.cur, 1); LEC.cur = 0; if (!LEC.list.length) LEC.list.push({title: 'My lecture', clips: []}); saveLec(); return render(); }
  if (b.dataset.cm) { const [i, d] = b.dataset.cm.split(':'), cs = lec().clips; if (d === 'x') cs.splice(+i, 1); else { const j = +i + +d; [cs[i], cs[j]] = [cs[j], cs[i]]; } saveLec(); return render(); }
  if (b.id === 'lecCopy') { copyText(lecMarkdown()).then(ok => toast(ok ? 'Lecture copied as text' : 'Copy failed: your browser blocked it')); return; }
  if (b.id === 'lecPrint') return printLecture();
  if (b.id === 'lecPresent') return present();
  if (b.dataset.pv) { PRES.i = Math.max(0, Math.min(PRES.slides.length - 1, PRES.i + +b.dataset.pv)); return drawSlide(); }
  if (b.id === 'presX') return endPresent();
  if (b.id === 'notesCopy') { copyText(allNotesText()).then(ok => toast(ok ? 'All notes copied' : 'Copy failed: your browser blocked it')); return; }
  if (b.id === 'findBtn') { const d = $('#findDlg'); d.innerHTML = findPanel(); d.showModal(); $('#findQ').focus(); return; }
  if (b.dataset.o === 'fscope') { FIND.scope = b.dataset.v; return drawFind(); }
  if (b.dataset.fr) { const r = FIND.res[+b.dataset.fr]; $('#findDlg').close(); S.mode = 'read'; S.taf = r.t; S.flash = {t: r.t, k: r.k}; const h = `#/${r.s}/${r.ayat[0]}`; if (location.hash === h) render(); else location.hash = h; return; }
  if (b.id === 'setBtn') { const d = $('#setDlg'); d.innerHTML = settingsPanel(); d.showModal(); return; }
  if (b.dataset.fs) { S.fs = Math.min(1.5, Math.max(.8, +(S.fs + (+b.dataset.fs) * .1).toFixed(2))); return render(); }
  if (b.id === 'studyBtn') { S.studyOpen = !S.studyOpen; return render(); }
  if (b.id === 'studyClose') { S.studyOpen = false; return render(); }
  if (b.dataset.st) { S.study = b.dataset.st; S.hadPages = 1; S.refPage = 1; return render(); }
  if (b.dataset.o) { S[b.dataset.o] = b.dataset.o === 'roots' ? !!b.dataset.v : b.dataset.v; return render(); }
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
  if (b.dataset.topic !== undefined) { S.topic = +b.dataset.topic; S.mode = 'topics'; render(); window.scrollTo({top: $('main').offsetTop - 60}); return; }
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
document.addEventListener('input', e => { if (e.target.id === 'sfind') $('#allgrid').innerHTML = allGrid(e.target.value); });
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
addEventListener('scroll', () => { $('#pop').hidden = true; $('#clipbar').hidden = true; }, {passive: true});
let selT = null;
document.addEventListener('selectionchange', () => { clearTimeout(selT); selT = setTimeout(() => {
  const sel = window.getSelection(); if (!sel || sel.isCollapsed) return; const txt = sel.toString().trim(); if (txt.length < 3) return;
  const n = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement), row = n && n.closest('.row');
  if (!row || !row.closest('#view') || !row.contains(sel.focusNode)) return;
  const c = rowClip(row, txt.replace(/\s+/g, ' ')); if (c) clipBar(c, sel.getRangeAt(0).getBoundingClientRect());
}, 350); });
document.addEventListener('input', e => {
  if (e.target.id === 'noteBox') { const k = e.target.dataset.nk; NOTES[k] = e.target.value; if (!NOTES[k].trim()) delete NOTES[k]; store('ct-notes', NOTES); const sv = $('#noteStat'); if (sv) sv.innerHTML = noteStat(true); $('#studyBtn').classList.toggle('dot', !!(NOTES[noteKey()] || '').trim()); }
  if (e.target.dataset.cn !== undefined) { lec().clips[+e.target.dataset.cn].note = e.target.value; saveLec(); }
  if (e.target.id === 'lecTitle') { lec().title = e.target.value || 'Untitled lecture'; saveLec(); }
  if (e.target.id === 'findQ') FIND.q = e.target.value;
});
document.addEventListener('change', e => {
  if (e.target.id === 'lecSel') { LEC.cur = +e.target.value; saveLec(); render(); }
  if (e.target.id === 'lecNotes') { LEC.withNotes = e.target.checked; saveLec(); }
  if (e.target.id === 'findT') FIND.taf = e.target.value;
});
document.addEventListener('submit', e => { if (e.target.id === 'findForm') { e.preventDefault(); FIND.q = $('#findQ').value; runFind(); } });
$('#findDlg').addEventListener('click', e => { if (e.target.id === 'findDlg') e.target.close(); });
addEventListener('storage', e => { if (e.key === 'ct-lectures') { LEC = store('ct-lectures') || LEC; render(); } if (e.key === 'ct-notes') { NOTES = store('ct-notes') || {}; render(); } });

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
  notice();
  if (!location.hash) {                          // open straight into the only surah, or the last one read
    const av = c.surahs.filter(s => s.available);
    const n = S.surah && av.find(s => s.n === S.surah) ? S.surah : av.length === 1 ? av[0].n : null;
    if (n) { history.replaceState(null, '', `#/${n}/${S.last[n] || 1}`); }
  }
  route();
}).catch(() => { $('#view').innerHTML = '<p class="loading">The site data could not be loaded. Reload the page to try again.</p>'; });
}
