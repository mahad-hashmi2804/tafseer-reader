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
const S = {surah: null, ayah: 1, wbw: true, wl: 'en', tr: null, relOpen: false, topic: null, mode: 'read', style: 'close', show: 'both', fs: 1,
           taf: 'ibnkathir', cmp: ['ibnkathir', 'qurtubi', 'kashshaf', 'ibnashur'], last: {}};
try {
  const old = localStorage.getItem('kahf-reader');
  Object.assign(S, JSON.parse(localStorage.getItem('tafsir-reader') || old || '{}'));
} catch (e) {}
const save = () => { try { localStorage.setItem('tafsir-reader', JSON.stringify(S)); } catch (e) {} };  // storage key kept so readers keep their place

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
  const home = S.surah == null;
  $('#homeHead').hidden = !home; $('#surahHead').hidden = home; $('#bar').hidden = home;
  const sel = $('#surahSel'), av = CAT.surahs.filter(s => s.available);
  sel.hidden = !av.length;
  sel.innerHTML = `<option value="">All surahs</option>` + av.map(s => `<option value="${s.n}">${s.n}. ${esc(s.name)}</option>`).join('');
  sel.value = home ? '' : String(S.surah);
  document.title = home ? CAT.site.title : `${surahInfo(S.surah).name} ${S.surah}:${S.ayah} · ${CAT.site.title}`;
  if (home || !M) return;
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
  $('#ayahAr').textContent = A.ar + ' ﴿' + A.n.toLocaleString('ar-EG') + '﴾';
  const si = M.info || {}, sl = si[S.si] ? S.si : (si.en ? 'en' : 'ur'), SI = (CAT.translations.surahInfo || {})[sl];
  $('#sinfo').hidden = !si.en && !si.ur;
  if ($('#sinfoBody').dataset.k !== M.n + sl) { $('#sinfoBody').innerHTML = si[sl] || ''; $('#sinfoBody').dataset.k = M.n + sl; $('#sinfoBody').dir = sl === 'ur' ? 'rtl' : 'ltr'; $('#sinfoBody').lang = sl;
    $('#sinfoSrc').innerHTML = SI ? `${esc(SI.name)} · ${esc(SI.licence)} · <a href="${esc(SI.source)}" target="_blank" rel="noopener">source</a>` : ''; }
  document.querySelectorAll('[data-si]').forEach(b => b.setAttribute('aria-pressed', b.dataset.si === sl));
  $('#ayahTr').innerHTML = trBlock(A);
  $('#wbw').hidden = !S.wbw || !A.w; $('#wtog').hidden = $('#wsep').hidden = !A.w; $('#wtog').textContent = S.wbw ? 'Hide word by word' : 'Show word by word';
  $('#wlang').hidden = !S.wbw || !A.w || !A.w.some(x => x[3]); $('#wlang').textContent = {en: 'English', ur: 'اردو', both: 'English + اردو', own: 'Our AI glosses'}[S.wl] || 'English';
  $('#wbw').innerHTML = S.wbw && A.w ? A.w.map(x => `<div title="${esc([x[4] && 'Lemma: ' + x[4], x[5] && 'Root: ' + [...x[5]].join(' ')].filter(Boolean).join(' · '))}"><span class="wa">${esc(x[0])}</span><span class="wt">${esc(x[1])}</span>${S.wl === 'own' ? `<span class="we">${esc(x[6] || x[2])}</span>` : S.wl !== 'ur' ? `<span class="we">${esc(x[2])}</span>` : ''}${(S.wl === 'ur' || S.wl === 'both') && x[3] ? `<span class="wu" lang="ur" dir="rtl">${esc(x[3])}</span>` : ''}${x[5] ? `<span class="wr" lang="ar">${esc([...x[5]].join(' '))}</span>` : ''}</div>`).join('') : '';
  $('#trPick').hidden = !S.trOpen; $('#trBtn').setAttribute('aria-expanded', !!S.trOpen); if (S.trOpen) $('#trPick').innerHTML = trPicker();
  const relay = CAT.site.qfRelay; document.querySelectorAll('.qfb').forEach(e => e.hidden = !relay);
  $('#hadBtn').setAttribute('aria-expanded', S.qf === 'had'); $('#refBtn').setAttribute('aria-expanded', S.qf === 'ref');
  $('#qfPanel').hidden = !relay || !S.qf; if (relay && S.qf) $('#qfPanel').innerHTML = S.qf === 'had' ? hadBlock(M.n + ':' + A.n) : refBlock(M.n + ':' + A.n);
  $('#relBtn').hidden = !A.rel && !relay;
  $('#rel').hidden = !S.relOpen || (!A.rel && !relay); $('#relBtn').setAttribute('aria-expanded', !!S.relOpen); if (S.relOpen && (A.rel || relay)) $('#rel').innerHTML = relBlock(A);
  $('#ayahRef').textContent = `${info.name} ${M.n}:${A.n}`;
  $('#prev').disabled = S.ayah <= 1; $('#next').disabled = S.ayah >= M.ayat.length;
  for (const [id, k] of [['#mode', 'mode'], ['#style', 'style'], ['#show', 'show']])
    document.querySelectorAll(id + ' button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === S[k]));
}
function render() {
  if (!CAT) return;
  document.documentElement.style.setProperty('--fs', S.fs);
  if (S.surah != null && (!M || M.n !== S.surah)) { header(); $('#view').innerHTML = loading('the surah'); return; }
  header();
  $('#view').innerHTML = S.surah == null ? homeView() : S.mode === 'read' ? readView() : S.mode === 'compare' ? cmpView() : topicView();
  save();
}


/* ---------- published translations, related ayaat ---------- */
const TRC = () => (CAT.translations && CAT.translations.translations) || [];
function trSel() { if (!Array.isArray(S.tr)) S.tr = TRC().filter(t => t.default).map(t => t.key); return S.tr; }
function trBlock(A) {
  const sel = trSel(), out = [];
  for (const t of TRC()) {
    if (!sel.includes(t.key)) continue;
    if (t.builtin) { out.push(`<div class="tr"><p class="ayah-en">${esc(A.en)}</p><p class="ayah-tl">${esc(t.name)} · Unverified</p></div>`); continue; }
    const tx = A.tr && A.tr[t.key]; if (!tx) continue;
    out.push(`<div class="tr"><p class="ayah-en${t.lang === 'ur' ? ' ur' : ''}"${t.lang === 'ur' ? ' lang="ur" dir="rtl"' : ''}>${esc(tx)}</p><p class="ayah-tl">${esc(t.name)}</p></div>`);
  }
  return out.join('') || `<p class="ayah-tl">No translation selected. Choose one under “Translations”.</p>`;
}
function trPicker() {
  const sel = trSel(), g = l => TRC().filter(t => t.lang === l).map(t => `<label><input type="checkbox" data-tr="${esc(t.key)}"${sel.includes(t.key) ? ' checked' : ''}> ${esc(t.name)} <small>${esc(t.licence || '')}</small></label>`).join('');
  return `<div><h4>English</h4>${g('en')}</div><div><h4>Urdu · اردو</h4>${g('ur')}</div><p class="srcnote">Published translations come from the Quranic Universal Library (Tarteel), used under each translator’s licence. See “Sources and licences” at the bottom of the page.</p>`;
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
  parts.push(`<p class="srcnote">Matches are computed from the Arabic wording and a topic index (QUL, CC BY 4.0). Related wording is not the same as related meaning. English of other ayat: ${esc((TRC().find(t => t.key === C.refTranslation) || {}).name || '')}.</p>`);
  return parts.join('');
}
function sources() {
  const C = CAT.translations || {}, li = (n, l, u) => `<li>${esc(n)} — ${esc(l || '')}${u ? ` · <a href="${esc(u)}" target="_blank" rel="noopener">source</a>` : ''}</li>`;
  const r = C.related || {}, m = C.morphology, w = (C.wordByWord || {}).ur;
  return `<h3>Sources and licences</h3><h4>Ayah translations</h4><ul>${(C.translations || []).map(t => li(t.name, t.licence, t.source)).join('')}</ul>` +
    `<h4>Word by word</h4><ul>${(C.wordByWord || {}).en ? li(C.wordByWord.en.name, C.wordByWord.en.licence, C.wordByWord.en.source) : ''}<li>Alternative English: the site’s own AI-assisted glosses (unverified)</li>${w ? li(w.name, w.licence, w.source) : ''}${m ? li('Lemmas and roots: ' + m.credit, m.licence, m.source) : ''}</ul>` +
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
  out.unshift(`<h4>Ahadith linked to this ayah</h4>` + (items.length ? items.map(h => `<div class="hd"><p class="hd-h"><a href="${esc(h.url)}" target="_blank" rel="noopener">${esc(h.collection)} ${esc(h.number)}</a>${h.grade ? ` <span class="grade">${esc(h.grade)}</span>` : ''}${h.chapter ? ` · <span class="hd-c">${esc(h.chapter)}</span>` : ''}</p>${h.ar ? `<p class="hd-ar" lang="ar" dir="rtl">${esc(h.ar)}</p>` : ''}<p class="hd-en">${esc(h.en)}</p></div>`).join('') : '<p>No ahadith are linked to this ayah yet.</p>'));
  const last = pages[pages.length - 1];
  if (last.more) out.push(`<button class="wtog" id="hadMore">Show more</button>`);
  out.push(`<p class="srcnote">Hadith texts and grades from Sunnah.com, matched to ayat by Quran.com (Quran Foundation API), loaded live. Grades are as Sunnah.com gives them; a link to an ayah is not a claim about its tafsir.</p>`);
  return out.join('');
}
function refBlock(key) {
  const p = S.refPage || 1, d = qf(`/reflect?key=${key}&page=${p}`);
  if (!d) return '<p class="loading">Loading lessons and reflections…</p>';
  if (d.error) return qfFail('lessons and reflections');
  const items = d.items || [];
  return `<h4>Lessons &amp; reflections (QuranReflect)</h4>` + (items.length ? items.map(x => `<div class="hd"><p class="hd-h"><span class="grade">${esc(x.type)}</span> ${esc(x.author)}${x.verified ? ' <span title="Verified author">✓</span>' : ''} · ${esc(x.date)} · <a href="${esc(x.url)}" target="_blank" rel="noopener">open</a></p><p class="hd-en"${x.lang === 'Urdu' ? ' lang="ur" dir="rtl"' : ''}>${esc(x.body.length > 900 ? x.body.slice(0, 900) + '…' : x.body)}</p></div>`).join('') : '<p>No reviewed posts on this ayah yet.</p>') +
    `<p class="refnav">${p > 1 ? '<button class="wtog" data-rp="-1">Newer</button> ' : ''}${d.pages > p ? '<button class="wtog" data-rp="1">More</button>' : ''} <small>${d.total || 0} posts</small></p>` +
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

/* ---------- routing ---------- */
function parseHash() {
  const h = location.hash;
  let m = h.match(/^#ayah-(\d+)$/);                       // links from the single-surah version
  if (m) return {surah: 18, ayah: +m[1]};
  m = h.match(/^#\/(\d{1,3})(?:[\/:](\d{1,3}))?/);
  if (m) return {surah: +m[1], ayah: m[2] ? +m[2] : null};
  return {surah: null};
}
async function route() {
  const r = parseHash();
  if (r.surah == null) { S.surah = null; M = null; return render(); }
  const info = surahInfo(r.surah);
  if (!info || !info.available) { location.replace('#/'); return; }
  S.surah = r.surah;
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
const go = n => { if (!M || n < 1 || n > M.ayat.length) return; location.hash = `#/${M.n}/${n}`; };

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button,.row'); if (!b) { $('#pop').hidden = true; return; }
  if (b.id === 'wtog') { S.wbw = !S.wbw; return render(); }
  if (b.id === 'wlang') { S.wl = {en: 'ur', ur: 'both', both: 'own', own: 'en'}[S.wl] || 'ur'; return render(); }
  if (b.dataset.si) { S.si = b.dataset.si; return render(); }
  if (b.id === 'hadBtn') { S.qf = S.qf === 'had' ? null : 'had'; S.hadPages = 1; return render(); }
  if (b.id === 'refBtn') { S.qf = S.qf === 'ref' ? null : 'ref'; S.refPage = 1; return render(); }
  if (b.id === 'hadMore') { S.hadPages = (S.hadPages || 1) + 1; return render(); }
  if (b.dataset.rp) { S.refPage = Math.max(1, (S.refPage || 1) + +b.dataset.rp); return render(); }
  if (b.id === 'trBtn') { S.trOpen = !S.trOpen; return render(); }
  if (b.id === 'relBtn') { S.relOpen = !S.relOpen; return render(); }
  if (b.id === 'srcBtn') { const d = $('#srcDlg'); d.querySelector('.body').innerHTML = sources(); d.showModal(); return; }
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
    const p = $('#pop'); p.innerHTML = `<span class="w">${esc(g[0])}</span><i>${esc(g[1])}</i><br>${esc(g[2])}`; p.hidden = false;
    const r = b.getBoundingClientRect(); p.style.left = Math.max(8, Math.min(innerWidth - 310, r.left)) + 'px'; p.style.top = (r.bottom + 8 + p.offsetHeight > innerHeight ? r.top - p.offsetHeight - 8 : r.bottom + 8) + 'px';
    e.stopPropagation(); return;
  }
  if (b.classList.contains('row')) { $('#pop').hidden = true; const was = b.classList.contains('on'); document.querySelectorAll('.row.on').forEach(r => r.classList.remove('on')); if (!was) b.classList.add('on'); }
});
document.addEventListener('keydown', e => { if (e.target.closest('input,textarea,select') || S.surah == null) return; if (e.key === 'ArrowLeft') go(S.ayah + 1); if (e.key === 'ArrowRight') go(S.ayah - 1); if (e.key === 'Escape') $('#pop').hidden = true; });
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
$('#goto').addEventListener('submit', e => { e.preventDefault(); const n = +$('#gotoIn').value; if (M && n >= 1 && n <= M.ayat.length) { $('#gotoIn').value = ''; go(n); } });
addEventListener('hashchange', route);
addEventListener('scroll', () => { $('#pop').hidden = true; }, {passive: true});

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
  const c = e.target.closest('[data-tr]'); if (!c) return;
  const sel = trSel().filter(k => k !== c.dataset.tr); if (c.checked) sel.push(c.dataset.tr);
  S.tr = TRC().map(t => t.key).filter(k => sel.includes(k)); render();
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
