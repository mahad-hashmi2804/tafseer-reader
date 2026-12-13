/* "Load my copy": reads the reader's own copy of a book (PDF or .txt) in the
   browser and splits it by ayah. Nothing is uploaded; the result is kept in
   this browser's localStorage only. Tuned for the English Tadabbur-e-Quran
   volumes (page headers like "Tadabbur e Quran – Vol.4: al-Kahf (18) 50" and
   ayah markers like ﴾12﴿). */
window.OwnCopy = (() => {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const flat = s => (s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9()]/g, '');
  const ad = s => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

  // surah: {n, name, ayat}  (name as in config, e.g. "al-Kahf")
  function parse(lines, surah) {
    const n = surah.n, nm = flat(surah.name).replace(/^al/, '');
    const head = new RegExp('\\(' + n + '\\)\\d');
    const hdr = s => { const m = flat(s).match(new RegExp('\\(' + n + '\\)(\\d{1,3})')); return m ? +m[1] : null; };
    let st = -1;
    for (let i = 0; i < lines.length; i++) {
      const f = flat(lines[i]);
      if (f.length < 30 && new RegExp('^s.?.?rah(al)?' + nm + '$').test(f)) { st = i; break; }
    }
    if (st < 0) { // fall back to the running page headers "… (N) page"
      const first = lines.findIndex(l => head.test(flat(l)));
      if (first >= 0) {
        st = first;
        const prev = new RegExp('\\(' + (n - 1) + '\\)\\d');
        for (let i = first - 1; i >= 0 && i > first - 400; i--) if (prev.test(flat(lines[i]))) { st = i + 1; break; }
      }
    }
    if (st < 0) throw new Error(`Could not find Surah ${surah.name} in this file. If it is a PDF, try a .txt export of it instead.`);
    const next = new RegExp('\\(' + (n + 1) + '\\)\\d');
    let en = lines.length;
    for (let i = st + 1; i < lines.length; i++) { if (next.test(flat(lines[i]))) { en = i; break; } }
    const items = []; let skip = false;
    for (const raw of lines.slice(st, en)) {
      const ln = raw.replace(/\s+$/, '');
      const pg = head.test(flat(ln)) ? hdr(ln) : null;
      if (pg !== null) { items.push({pg}); skip = false; continue; }
      if (ln.includes('©') || /cannot be uploaded|reading purpose only|All rights of this book/i.test(ln)) { skip = false; continue; }
      const v = ln.match(/﴾\s*([٠-٩0-9]+)\s*﴿|﴿\s*([٠-٩0-9]+)\s*﴾/);
      if (v) { items.push({v: +ad(v[1] || v[2])}); continue; }
      const ar = (ln.match(/[؀-ۿ]/g) || []).length, lat = (ln.match(/[A-Za-z]/g) || []).length;
      if (!(lat >= 12 && lat > ar)) continue;
      if (/^\s*\d{1,3}\.\s+\S/.test(ln)) skip = true;   // footnoted verse translations at the page foot
      if (!skip) items.push({t: ln.trim()});
    }
    const mk = items.map((x, i) => x.v ? i : -1).filter(i => i >= 0);
    const nextNonPg = (i, d) => { let j = i + d; while (items[j] && items[j].pg) j += d; return items[j]; };
    const pgAt = []; { let c = 1; items.forEach((x, i) => { if (x.pg) c = x.pg; pgAt[i] = c; }); }
    const textFrom = i => { const out = []; for (let j = i + 1; j < items.length && !items[j].v; j++) { if (!items[j].pg) out.push(items[j].t); } return {txt: out, pg: pgAt[i]}; };
    const res = {}; let prevMax = 0;
    for (const i of mk) {
      const a = nextNonPg(i, 1), b = nextNonPg(i, -1);
      if (!((a && a.v) || (b && b.v))) { res[items[i].v] = textFrom(i); continue; }
      if (a && a.v) continue;
      let k = i; const run = [];
      while (k >= 0) { if (items[k].pg) { k--; continue; } if (!items[k].v) break; run.push(items[k].v); k--; }
      const gap = textFrom(i), nums = [...gap.txt.join(' ').matchAll(/\((\d{1,3})(?:\s*-\s*(\d{1,3}))?\)/g)].flatMap(m => [+m[1], +(m[2] || m[1])]).filter(x => x <= surah.ayat);
      const lo = Math.min(...run), hi = Math.max(...run, ...nums);
      for (let x = prevMax + 1; x < lo; x++) if (!res[x]) res[x] = {...gap, shared: `${prevMax + 1}–${lo - 1}`};
      prevMax = Math.max(prevMax, hi);
    }
    const join = t => { const ps = []; let cur = ''; t.forEach(l => { cur += (cur ? ' ' : '') + l; if (/[.”"?!)]$/.test(l) && l.length < 75) { ps.push(cur); cur = ''; } }); if (cur) ps.push(cur); return ps; };
    const out = {};
    for (const [k, r] of Object.entries(res)) out[k] = {p: join(r.txt), pg: r.pg, shared: r.shared || null};
    if (Object.keys(out).length < Math.min(20, surah.ayat / 3)) throw new Error(`This file did not look like the volume with Surah ${surah.name}.`);
    return out;
  }

  async function fileLines(f, progress) {
    if (/\.pdf$/i.test(f.name)) {
      if (!window.pdfjsLib) {
        await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }
      const doc = await pdfjsLib.getDocument({data: await f.arrayBuffer()}).promise; const lines = [];
      for (let p = 1; p <= doc.numPages; p++) {
        const c = await doc.getPage(p).then(pg => pg.getTextContent()); const rows = {};
        c.items.forEach(it => { const y = Math.round(it.transform[5]); (rows[y] = rows[y] || []).push(it); });
        Object.keys(rows).map(Number).sort((a, b) => b - a).forEach(y => lines.push(rows[y].sort((a, b) => a.transform[4] - b.transform[4]).map(i => i.str).join(' ').replace(/\s+/g, ' ')));
        if (progress && p % 50 === 0) progress(`Reading page ${p} of ${doc.numPages}…`);
      }
      return lines;
    }
    return (await f.text()).split(/\r?\n/);
  }

  // Arabic in a PDF text layer usually comes out scrambled: show a marker instead
  function text(x) {
    const A = '\\u0600-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB50-\\uFDFF\\uFE70-\\uFEFF\\uE000-\\uF8FF\\uFFFD\\u25A0-\\u25FF';
    const re = new RegExp('[' + A + '][' + A + '\\s\\u200c-\\u200f\\u0640]*', 'g');
    return esc(x).replace(re, m => { const t = m.replace(/\s+$/, ''); return '<span class="garb" title="The Arabic here is scrambled in the PDF text; see the printed page">[Arabic]</span>' + m.slice(t.length); });
  }

  const key = (tafsir, n) => `tafsir-reader:own:${tafsir}:${n}`;
  const load = (tafsir, n) => { try { return JSON.parse(localStorage.getItem(key(tafsir, n)) || 'null'); } catch (e) { return null; } };
  const store = (tafsir, n, v) => { try { v ? localStorage.setItem(key(tafsir, n), JSON.stringify(v)) : localStorage.removeItem(key(tafsir, n)); } catch (e) {} };
  // carry over a copy loaded with the earlier single-surah version
  try { const old = localStorage.getItem('kahf-tadabbur'); if (old && !localStorage.getItem(key('tadabbur', 18))) localStorage.setItem(key('tadabbur', 18), old); } catch (e) {}

  return {parse, fileLines, text, load, store};
})();
