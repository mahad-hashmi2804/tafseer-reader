#!/usr/bin/env python3
"""Build the static site from config/ and content/ into site/.

    python3 tools/build.py            build everything
    python3 tools/build.py --check    validate only, write nothing
    python3 tools/build.py --strict   treat warnings (untranslated passages) as errors

Every problem is reported with the file and line it comes from. The build
stops on errors; warnings (e.g. a passage with Arabic but no English yet)
are allowed, and those passages show their Arabic with an "in progress" note.
"""
import hashlib, json, os, re, shutil, sys
from urllib.parse import urlparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from search_index import build_index
from help_md import build_help
from lexicon_build import build_lexicons, LIMIT as LEX_LIMIT

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG = os.path.join(ROOT, 'config')
CONTENT = os.path.join(ROOT, 'content', 'surahs')
WEB = os.path.join(ROOT, 'web')
OUT = os.path.join(ROOT, 'site')

errors, warnings = [], []
STATUSES = ['ai', 'checked', 'sampled', 'reviewed', 'revised']
STATUS_LABELS = {'ai': 'AI translation · not yet reviewed', 'checked': 'AI translation · structurally checked', 'sampled': 'AI translation · spot-checked by a person',
                 'reviewed': 'Reviewed by a person', 'revised': 'Revised after review'}
REVIEW = {}
def err(where, msg): errors.append(f'{where}: {msg}')
def warn(where, msg): warnings.append(f'{where}: {msg}')

def load_json(path):
    with open(path, encoding='utf-8') as f:
        d = json.load(f)
    return strip_help(d)

def strip_help(d):
    if isinstance(d, dict):
        return {k: strip_help(v) for k, v in d.items() if not k.startswith('_')}
    if isinstance(d, list):
        return [strip_help(x) for x in d]
    return d

def rel(p): return os.path.relpath(p, ROOT)

# ---------------------------------------------------------------- parsers
def parse_tafsir(path):
    """Text tafsir file.
    ### 1,2          section covering these ayat (as the source groups them)
    > Arabic        one Arabic segment (sentence or clause)
    = English       its close English rendering (may be missing: passage shows as in progress)
    ~ Natural       flowing English for the paragraph just ended (closes a paragraph)
    @ ar | tr | en  glossary entry for the section
    """
    secs, cur, para = [], None, None
    for ln, raw in enumerate(open(path, encoding='utf-8'), 1):
        line = raw.rstrip('\n')
        where = f'{rel(path)}:{ln}'
        if not line.strip() or line.startswith('#!') or line.startswith('// '):
            continue
        tag, _, rest = line.partition(' ')
        rest = rest.strip()
        if tag == '###':
            try:
                ayat = [int(x) for x in rest.split(',')]
            except ValueError:
                err(where, f'bad section header "{line}" (expected e.g. "### 12,13")'); continue
            cur = {'ayat': ayat, 'paras': [], 'gloss': [], '_line': ln}
            secs.append(cur); para = None
        elif cur is None:
            err(where, 'text before the first "### ayat" header')
        elif tag == '>':
            if para is None or para['nat'] is not None:
                para = {'segs': [], 'nat': None}; cur['paras'].append(para)
            para['segs'].append([rest, ''])
        elif tag == '=':
            if para is None or not para['segs']:
                err(where, '"=" English line without an Arabic ">" line before it'); continue
            if para['segs'][-1][1]:
                err(where, 'two "=" lines for one Arabic segment'); continue
            para['segs'][-1][1] = rest
        elif tag == '~':
            if para is None:
                err(where, '"~" natural paragraph without any segments before it'); continue
            para['nat'] = rest
        elif tag == '@':
            parts = [x.strip() for x in rest.split('|')]
            if len(parts) != 3:
                err(where, f'glossary line needs 3 parts "arabic | transliteration | meaning", got {len(parts)}')
            else:
                cur['gloss'].append(parts)
        else:
            err(where, f'unrecognised line (must start with ###, >, =, ~ or @): {line[:60]}')
    for s in secs:
        where = f'{rel(path)}:{s.pop("_line")}'
        missing = sum(1 for p in s['paras'] for a, e in p['segs'] if not e)
        nonat = sum(1 for p in s['paras'] if p['segs'] and not p['nat'])
        if not s['paras']:
            err(where, f'section {s["ayat"]} has no text')
        elif missing or nonat:
            total = sum(len(p['segs']) for p in s['paras'])
            warn(where, f'section {s["ayat"]}: {total-missing}/{total} segments in English'
                 + (f', {nonat} paragraph(s) without "~"' if nonat else '') + ' (shown as in progress)')
            s['pending'] = True
            # pending sections keep only Arabic, one paragraph per source paragraph
            s['paras'] = [{'segs': [[a, e] for a, e in p['segs']], 'nat': p['nat']} for p in s['paras']]
    return secs

def parse_notes(path):
    """Study notes: '### ayat | pages' then '- note' lines."""
    secs, cur = [], None
    for ln, raw in enumerate(open(path, encoding='utf-8'), 1):
        line = raw.rstrip('\n'); where = f'{rel(path)}:{ln}'
        if not line.strip(): continue
        if line.startswith('### '):
            ay, _, pg = line[4:].partition('|')
            try: ayat = [int(x) for x in ay.split(',')]
            except ValueError: err(where, 'bad header (expected "### 12,13 | 45-46")'); continue
            cur = {'ayat': ayat, 'pages': pg.strip(), 'notes': True, 'paras': [{'segs': [], 'nat': None}], 'gloss': []}
            secs.append(cur)
        elif line.startswith('- ') and cur:
            cur['paras'][0]['segs'].append(['', line[2:].strip()])
        else:
            err(where, f'unrecognised line in notes file: {line[:60]}')
    return secs

def parse_ayat(path, n_expected):
    ayat = []
    for ln, raw in enumerate(open(path, encoding='utf-8'), 1):
        line = raw.rstrip('\n')
        if not line.strip() or line.startswith('#'): continue
        parts = line.split('|')
        if len(parts) != 3:
            err(f'{rel(path)}:{ln}', 'expected "number|Arabic|English"'); continue
        ayat.append({'n': int(parts[0]), 'ar': parts[1].strip(), 'en': parts[2].strip()})
    nums = [a['n'] for a in ayat]
    if nums != list(range(1, len(nums) + 1)):
        err(rel(path), 'ayat must be numbered 1, 2, 3 … in order')
    if len(ayat) != n_expected:
        warn(rel(path), f'{len(ayat)} of {n_expected} ayat present')
    return ayat

def parse_wbw(path, ayat):
    if not os.path.exists(path): return
    g = {}
    for ln, raw in enumerate(open(path, encoding='utf-8'), 1):
        line = raw.strip()
        if not line or line.startswith('#'): continue
        n, *rest = line.split('|')
        g[int(n)] = (ln, [r.split(':', 1) for r in rest])
    for a in ayat:
        a['w'] = None
        if a['n'] not in g: continue
        ln, gl = g[a['n']]
        words = [w for w in a['ar'].split(' ') if w]
        if len(gl) != len(words):
            err(f'{rel(path)}:{ln}', f'ayah {a["n"]} has {len(words)} words but {len(gl)} glosses'); continue
        if any(len(x) != 2 for x in gl):
            err(f'{rel(path)}:{ln}', 'each word needs "transliteration:meaning"'); continue
        a['w'] = [[w, t, e] for w, (t, e) in zip(words, gl)]


SHARED = os.path.join(ROOT, 'content', 'shared', 'qul')

def clean_html(h):
    """Keep only simple tags from surah introductions; point internal links at quran.com."""
    h = re.sub(r'\r', '', h)
    h = re.sub(r'<a [^>]*href="(/[^"]*)"[^>]*>', lambda m: f'<a href="https://quran.com{m.group(1)}" target="_blank" rel="noopener">', h)
    h = re.sub(r'<(?!/?(?:h2|h3|p|strong|em|b|i|ul|ol|li|br|a)\b)[^>]+>', '', h)
    h = re.sub(r'<(h2|h3|p|strong|em|b|i|ul|ol|li|br)\b[^>]*>', r'<\1>', h)
    return h.strip()

class Shared:
    """Published translations, word-by-word, morphology and related-ayah data (config/translations.json)."""
    def __init__(self):
        cp = os.path.join(CONFIG, 'translations.json')
        self.cfg = load_json(cp) if os.path.exists(cp) else {'translations': []}
        self.tr = {}
        for t in self.cfg['translations']:
            if t.get('builtin'): continue
            f = os.path.join(SHARED, t['file'])
            if not os.path.exists(f): err('config/translations.json', f'missing {t["file"]}'); continue
            d = load_json(f); self.tr[t['key']] = {k: (v['t'] if isinstance(v, dict) else v) for k, v in d.items()}
        def wbw(l):
            wb = self.cfg.get('wordByWord', {}).get(l)
            return load_json(os.path.join(SHARED, wb['file'])) if wb and os.path.exists(os.path.join(SHARED, wb['file'])) else {}
        self.wur, self.wen = wbw('ur'), wbw('en')
        self.info = {}
        for l, si in self.cfg.get('surahInfo', {}).items():
            f = os.path.join(SHARED, si['file'])
            if os.path.exists(f):
                for k, v in load_json(f).items(): self.info.setdefault(int(k), {})[l] = clean_html(v['text'])
        self.lemma, self.root = {}, {}
        self.gram = {}
        self.asbab = {}
        ab = self.cfg.get('asbab')
        if ab and os.path.exists(os.path.join(SHARED, ab['file'])):
            for k, v in load_json(os.path.join(SHARED, ab['file'])).items():
                s_, r = k.split(':'); a_, b_ = r.split('-')
                self.asbab.setdefault(int(s_), []).append([int(a_), int(b_), v['en'], v['ar']])
        gp = os.path.join(ROOT, 'content', 'shared', 'qac', 'quran-morphology.txt')
        if os.path.exists(gp):
            sys.path.insert(0, os.path.dirname(__file__)); import qac_grammar; self.gram = qac_grammar.load(gp)
        mo = self.cfg.get('morphology')
        if mo:
            import sqlite3
            try:
                c = sqlite3.connect(os.path.join(SHARED, mo['lemma']))
                L = dict(c.execute('select id, text from lemmas'))
                for lid, loc in c.execute('select lemma_id, word_location from lemma_words'): self.lemma[loc] = L.get(lid)
                c = sqlite3.connect(os.path.join(SHARED, mo['root']))
                R = {i: re.sub(r'\s+', '', a) for i, a in c.execute('select id, arabic_trilateral from roots')}
                for rid, loc in c.execute('select root_id, word_location from root_words'): self.root[loc] = R.get(rid)
            except Exception as e: err('morphology', str(e))
        rc = self.cfg.get('related', {})
        g = lambda k: load_json(os.path.join(SHARED, rc[k]['file'])) if k in rc and os.path.exists(os.path.join(SHARED, rc[k]['file'])) else {}
        self.sim = g('similar'); self.phr = g('phrases')
        self.phv = load_json(os.path.join(SHARED, rc['phrases']['verses'])) if 'phrases' in rc else {}
        self.script = {k: v['text'] for k, v in g('script').items()} if 'script' in rc else {}
        self.topics = {}
        if 'topics' in rc:
            import sqlite3
            c = sqlite3.connect(os.path.join(SHARED, rc['topics']['file']))
            for tid, name, ayahs in c.execute('select topic_id, name, ayahs from topics'):
                keys = [x.strip() for x in (ayahs or '').split(',') if x.strip()]
                for k in keys: self.topics.setdefault(k, []).append((tid, name, keys))
        self.refs = set()

    def phrase_text(self, pid):
        ph = self.phr.get(str(pid)); src = ph and ph.get('source')
        if not src: return None
        w = self.script.get(src['key'], '').split(' ')
        return ' '.join(w[src['from'] - 1:src['to']])

    def enrich(self, n, ayat):
        for a in ayat:
            k = f'{n}:{a["n"]}'
            a['tr'] = {key: d[k] for key, d in self.tr.items() if k in d}
            if a.get('w'):
                for i, w in enumerate(a['w'], 1):
                    loc = f'{k}:{i}'
                    own = w[2]
                    if self.wen.get(loc): w[2] = self.wen[loc]
                    w += [self.wur.get(loc, ''), self.lemma.get(loc) or '', self.root.get(loc) or '', own, self.gram.get(loc, '')]
            rel = {}
            sim = [[m['matched_ayah_key'], m['score']] for m in self.sim.get(k, [])]
            if sim: rel['sim'] = sim[:12]
            ph = []
            for pid in self.phv.get(k, []):
                p = self.phr.get(str(pid)); t = self.phrase_text(pid)
                if not p or not t: continue
                others = [x for x in p['ayah'] if x != k]
                ph.append([t, others[:40], len(others)])
            if ph: rel['phr'] = ph[:8]
            tp = sorted(self.topics.get(k, []), key=lambda x: len(x[2]))
            seen_t, tops = set(), []
            for _, name, keys in tp:
                others = [x for x in keys if x != k]
                if not others or name.lower() in seen_t: continue
                seen_t.add(name.lower()); tops.append([name, others[:30], len(others)])
            if tops: rel['top'] = tops[:10]
            if rel:
                a['rel'] = rel
                for kk in [x[0] for x in rel.get('sim', [])] + [y for p in rel.get('phr', []) for y in p[1]] + [y for t in rel.get('top', []) for y in t[1]]:
                    self.refs.add(kk)

    def ref_file(self):
        rt = self.cfg.get('related', {}).get('refTranslation', 'sahih')
        d = self.tr.get(rt, {})
        key = lambda x: tuple(int(i) for i in x.split(':'))
        return {k: [self.script.get(k, ''), d.get(k, '')] for k in sorted(self.refs, key=key)}

QMARK = re.compile(r'^[\u06D6-\u06ED\u0610-\u061A]+$')
def qul_words(text):
    """Split Uthmani text into words. Pause marks (ۖ ۚ ۗ …) are separate tokens in this
    text; they stay visible, joined to the word before them. ۞ joins the word after it."""
    out, pre = [], ''
    for x in text.split(' '):
        if not x: continue
        if QMARK.match(x):
            if out and x != '۞': out[-1] += ' ' + x
            else: pre += x + ' '
        else: out.append(pre + x); pre = ''
    return out

def qul_ayat(SH, n, count):
    """A surah with no folder of its own: Arabic and word by word from the whole-Qur'an data.
    No site translation ('en' empty: the page falls back to a published one) and no transliteration."""
    ayat = []
    for a in range(1, count + 1):
        k = f'{n}:{a}'
        if k not in SH.script: err(f'surah {n}', f'whole-Qur\'an text has no {k}'); return None
        ws = qul_words(SH.script[k])
        ayat.append({'n': a, 'ar': ' '.join(ws), 'en': '', 'w': [[w, '', SH.wen.get(f'{k}:{i}', '')] for i, w in enumerate(ws, 1)]})
    return ayat

def parse_topics(path, seccount, known, off=()):
    # refs to tafaseer in `off` (switched off, or no file for this surah) are skipped;
    # a position left with no refs is dropped, and a topic left with no positions too
    """## ayat | title / ? question / + label | note | h:key@sec:a-b,c r:key@sec:a"""
    topics, cur = [], None
    for ln, raw in enumerate(open(path, encoding='utf-8'), 1):
        line = raw.rstrip('\n'); where = f'{rel(path)}:{ln}'
        if not line.strip(): continue
        if line.startswith('## '):
            ay, _, title = line[3:].partition('|')
            cur = {'ayat': [int(x) for x in ay.split(',')], 'title': title.strip(), 'q': '', 'pos': []}
            topics.append(cur)
        elif line.startswith('? ') and cur: cur['q'] = line[2:].strip()
        elif line.startswith('+ ') and cur:
            parts = [x.strip() for x in line[2:].split('|')]
            if len(parts) != 3:
                err(where, 'position needs "label | note | refs"'); continue
            label, note, refs = parts
            R = []
            for tok in refs.split():
                try:
                    role, ref = tok.split(':', 1); key, rest = ref.split('@')
                except ValueError:
                    err(where, f'bad reference "{tok}" (expected h:key@sec:a-b)'); continue
                if role not in ('h', 'r'): err(where, f'role must be h (holds) or r (reports): {tok}')
                if key not in known: err(where, f'unknown tafsir "{key}" in {tok}'); continue
                if key in off: continue
                cursec = None
                for part in rest.split(','):
                    if ':' in part:
                        cursec, rng = part.split(':'); cursec = int(cursec)
                    else:
                        rng = part
                    a, _, b = rng.partition('-'); a = int(a); b = int(b) if b else a
                    n = seccount.get((key, cursec))
                    if n is None: err(where, f'{key} has no section starting at ayah {cursec} ({tok})'); continue
                    if b >= n: err(where, f'{tok}: segment {b} out of range ({key}@{cursec} has {n})'); continue
                    R.append([role, key, cursec, a, b])
            if R: cur['pos'].append({'label': label, 'note': note, 'refs': R})
        else:
            err(where, f'unrecognised line: {line[:60]}')
    return [t for t in topics if t['pos']]

# ---------------------------------------------------------------- build
LANE_MARK = re.compile(r'(?<=[\s>\u2015(])-[Ab]\d+-(?:\s(?=\S))?')
def strip_lane_markers(d):
    """Lane's sense-break markers (-b2-, -A3- ...) left by the conversion are not meant to be read: drop them (F27)."""
    for root_, _, fs in os.walk(d):
        for f in fs:
            if not f.endswith('.json'): continue
            p = os.path.join(root_, f); t = open(p, encoding='utf-8').read(); u = LANE_MARK.sub('', t)
            if u != t:
                with open(p, 'w', encoding='utf-8') as fh: fh.write(u)

def build(write=True):
    site = load_json(os.path.join(CONFIG, 'site.json'))
    reg = [t for t in load_json(os.path.join(CONFIG, 'tafsirs.json'))['tafsirs']]
    keys = [t['key'] for t in reg]
    if len(set(keys)) != len(keys): err('config/tafsirs.json', 'duplicate tafsir keys')
    enabled = [t for t in reg if t.get('enabled', True)]
    surahs = load_json(os.path.join(CONFIG, 'surahs.json'))
    external = load_json(os.path.join(CONFIG, 'external.json'))['links']

    out_files = {}
    catalog_surahs = []
    SH = Shared()
    for s in surahs:
        n = s['n']; d = os.path.join(CONTENT, f'{n:03d}')
        entry = dict(s, available=False)
        catalog_surahs.append(entry)
        meta_path = os.path.join(d, 'surah.json')
        sm = load_json(meta_path) if os.path.exists(meta_path) else {}
        if os.path.exists(os.path.join(d, 'ayat.txt')):
            ayat = parse_ayat(os.path.join(d, 'ayat.txt'), s['ayat'])
            parse_wbw(os.path.join(d, 'wbw.txt'), ayat)
        else:   # no folder of its own yet: readable from the whole-Qur'an data, without commentaries
            ayat = qul_ayat(SH, n, s['ayat'])
            if not ayat: continue
        SH.enrich(n, ayat)
        ruku = sm.get('ruku')
        if ruku and (ruku[-1] != s['ayat'] or ruku != sorted(ruku)):
            err(rel(meta_path), f'ruku must be increasing and end at {s["ayat"]}')

        index, seccount, present = {}, {}, []
        rp = os.path.join(d, 'review.json')
        review = load_json(rp) if os.path.exists(rp) else {}
        for t in enabled:
            sub = 'notes' if t.get('kind') == 'notes' else 'tafsir'
            p = os.path.join(d, sub, t['key'] + '.txt')
            if not os.path.exists(p): continue
            secs = parse_notes(p) if sub == 'notes' else parse_tafsir(p)
            seen = {}
            for sec in secs:
                for a in sec['ayat']:
                    if not 1 <= a <= s['ayat']: err(rel(p), f'ayah {a} is outside 1–{s["ayat"]}')
                    if a in seen: err(rel(p), f'ayah {a} appears in two sections ({seen[a]} and {sec["ayat"][0]})')
                    seen[a] = sec['ayat'][0]
                seccount[(t['key'], sec['ayat'][0])] = sum(len(pp['segs']) for pp in sec['paras'])
            secs.sort(key=lambda x: x['ayat'][0])
            done = sum(1 for x in secs if not x.get('pending'))
            index[t['key']] = {'secs': [x['ayat'] for x in secs], 'pending': [x['ayat'][0] for x in secs if x.get('pending')],
                               'covered': len(seen), 'translated': done, 'total': len(secs)}
            present.append(t['key'])
            rv = review.get(t['key'], {})
            nseg = sum(len(pp['segs']) for x in secs for pp in x['paras'])
            stat = {}
            for sk, v in rv.items():
                st = v.get('status') if isinstance(v, dict) else v
                if st not in STATUSES: err(rel(os.path.join(d, 'review.json')), f'{t["key"]} {sk}: unknown status "{st}" (use {", ".join(STATUSES)})'); continue
                stat[st] = stat.get(st, 0) + 1
            stat['checked'] = stat.get('checked', 0) + nseg - sum(stat.values())
            for st, c in stat.items(): REVIEW.setdefault(t['key'], {}).setdefault(st, 0); REVIEW[t['key']][st] += c
            index[t['key']]['status'] = stat
            out_files[f'data/{n:03d}/{t["key"]}.json'] = {'key': t['key'], 'surah': n, 'secs': secs, **({'rv': {k: (v if isinstance(v, dict) else {'status': v}) for k, v in rv.items()}} if rv else {})}

        topics = []
        tp = os.path.join(d, 'topics.txt')
        if os.path.exists(tp):
            topics = parse_topics(tp, seccount, set(keys), set(keys) - set(present))
        out_files[f'data/{n:03d}/meta.json'] = {'n': n, 'ruku': ruku, 'ayat': ayat, 'topics': topics, 'index': index, 'info': SH.info.get(n, {}), 'asbab': sorted(SH.asbab.get(n, [])),
                                               'ownCopy': sm.get('ownCopy', {}), 'notes': sm.get('notes', '')}
        entry.update(available=True, tafsirs=present, topics=len(topics),
                     complete=bool(present) and len(ayat) == s['ayat'] and all(index[k]['translated'] == index[k]['total'] for k in present))

    tcfg = {k: v for k, v in SH.cfg.items() if not k.startswith('_')}
    catalog = {'site': site, 'tafsirs': enabled, 'external': external, 'surahs': catalog_surahs, 'translations': tcfg}
    out_files['data/refs.json'] = SH.ref_file()
    out_files.update(build_index([(v['surah'], v['key'], v['secs']) for k, v in out_files.items() if re.match(r'data/\d{3}/(?!meta)', k)]))
    out_files['data/catalog.json'] = catalog
    hp = build_help(os.path.join(ROOT, 'content', 'help'), err)   # the user manual: one file, loaded only when it is opened
    if hp: out_files['data/help.json'] = hp
    build_roots(out_files)
    nx = build_xref(out_files)
    for name in list(out_files):   # cross-references ride inside each surah's meta.json (fewer files to serve)
        m = re.match(r'data/(\d{3})/xref\.json$', name)
        if m:
            e = next((s for s in catalog_surahs if s['n'] == int(m.group(1))), None)
            mk = f'data/{m.group(1)}/meta.json'
            if mk in out_files: out_files[mk]['xref'] = out_files.pop(name)
            if e: e['xref'] = True
    pp = os.path.join(ROOT, 'content', 'shared', 'people.json')
    if os.path.exists(pp): out_files['data/people.json'] = load_json(pp)
    sp = os.path.join(ROOT, 'content', 'shared', 'sources.json')
    if os.path.exists(sp):
        works = load_json(sp).get('works', {})
        for k, w in works.items():
            w['coverage'] = [s['n'] for s in catalog_surahs if k in s.get('tafsirs', [])]
            w['status'] = REVIEW.get(k, {})
        out_files['data/sources.json'] = {'works': works, 'statuses': STATUS_LABELS}

    # the classical lexicons on root pages: one file per lexicon and root, plus an index (tools/lexicon_build.py)
    LEXFILES = {}
    if os.path.exists(os.path.join(ROOT, 'content', 'shared', 'lexicons', 'lexicons.json')):
        ay = [(m['n'], a['n'], a['ar']) for k, m in sorted(out_files.items()) if re.match(r'data/\d{3}/meta\.json$', k) for a in m['ayat']]
        lidx, LEXFILES, rep = build_lexicons(ay, err=lambda m: err('lexicons', m), warn=lambda m: warn('lexicons', m))
        out_files['data/lex/index.json'] = lidx
        for k, r in rep.items():
            print(f"lexicon {k}: {r['files']} roots, {r['bytes'] / 1048576:.1f} MB, largest {r['largest'][1]} {r['largest'][0] / 1024:.0f} KB (limit {LEX_LIMIT // 1024} KB)")
    if errors or not write:
        return out_files, site
    # write
    if os.path.isdir(OUT): shutil.rmtree(OUT)
    os.makedirs(OUT)
    for name in os.listdir(WEB):
        src = os.path.join(WEB, name)
        if os.path.isdir(src): shutil.copytree(src, os.path.join(OUT, name))
        else: shutil.copy(src, OUT)
    # fill the page template
    ip = os.path.join(OUT, 'index.html')
    html = open(ip, encoding='utf-8').read()
    for k in ('title', 'tagline', 'description', 'baseUrl'):
        html = html.replace('{{' + k + '}}', esc(site.get(k, '')))
    # readable URLs: real paths only where the host serves index.html for every path (Vercel, see vercel.json)
    routing = os.environ.get('CT_ROUTING') or ('path' if os.environ.get('VERCEL') else site.get('routing', 'hash'))
    html = html.replace('{{routing}}', 'path' if routing == 'path' else 'hash').replace('{{basetag}}', '<base href="/">\n' if routing == 'path' else '')
    open(ip, 'w', encoding='utf-8').write(html)
    # GitHub Pages: an unknown path (e.g. /repo/al-kahf/10) lands on 404.html, which sends it to /repo/#/al-kahf/10
    base = urlparse(site.get('baseUrl') or '').path.rstrip('/') + '/' if site.get('baseUrl') else ''
    open(os.path.join(OUT, '404.html'), 'w', encoding='utf-8').write(NOTFOUND.replace('{{base}}', json.dumps(base)))
    # the service worker: a version from the contents, so each changed build refreshes the cached app
    h = hashlib.sha1()
    for root_, _, fs in sorted(os.walk(WEB)):
        for f in sorted(fs): h.update(open(os.path.join(root_, f), 'rb').read())
    for name in ('data/catalog.json', 'data/refs.json', 'data/sources.json', 'data/sidx/files.json', 'data/lex/index.json'):
        if name in out_files: h.update(json.dumps(out_files[name], sort_keys=True, ensure_ascii=False).encode())
    ver = h.hexdigest()[:12]
    # stamp the app's own code and styles with the version, so a new build can never run with an old cached copy of either
    ip = os.path.join(OUT, 'index.html')
    if os.path.exists(ip):
        ix = open(ip, encoding='utf-8').read()
        for a in ('assets/app.js', 'assets/style.css'):
            ix = re.sub(re.escape(a) + r'(\?v=[0-9a-f]*)?(?=["\'])', a + '?v=' + ver, ix)
        with open(ip, 'w', encoding='utf-8') as f: f.write(ix)
    swp = os.path.join(OUT, 'sw.js')
    if os.path.exists(swp):
        sw = open(swp, encoding='utf-8').read().replace('{{version}}', ver)
        with open(swp, 'w', encoding='utf-8') as f: f.write(sw)
    lane = os.path.join(ROOT, 'content', 'shared', 'lane')
    if os.path.isdir(lane):
        shutil.copytree(lane, os.path.join(OUT, 'data', 'lane'))
        strip_lane_markers(os.path.join(OUT, 'data', 'lane'))
    for name, b in LEXFILES.items():
        p = os.path.join(OUT, name); os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, 'wb') as f: f.write(b)
    for name, obj in out_files.items():
        p = os.path.join(OUT, name); os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, 'w', encoding='utf-8') as f:
            json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))
    return out_files, site

NOTFOUND = '''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Comparative Tafseer</title><script>
// GitHub Pages has no rewrites: send /repo/al-kahf/10 to /repo/#/al-kahf/10, which the app understands
(function () { var base = {{base}}, p = location.pathname;
  if (!base) { var seg = p.split('/'); base = /\\.github\\.io$/.test(location.hostname) && seg.length > 2 ? '/' + seg[1] + '/' : '/'; }
  var rest = p.indexOf(base) === 0 ? p.slice(base.length) : p.replace(/^\\//, '');
  location.replace(base + (rest ? '#/' + rest + location.search : '') + (rest ? '' : location.hash)); })();
</script></head><body><p>Redirecting…</p></body></html>'''

# ---------------------------------------------------------------- roots, cross-references, lexicon
ARD = re.compile(r'[\u064b-\u065f\u0670\u0640\u06d6-\u06ed]')
def norm_root(r):   # same as the page: every hamza form and alif -> ء, alif maqsura -> ي
    return re.sub('[اأإآٱءؤئ]', 'ء', ARD.sub('', r)).replace('ى', 'ي')
def rshard(k, n): return sum(ord(c) * (31 ** i) for i, c in enumerate(k)) % n   # same as the page

def build_roots(out_files):
    """Every occurrence of each root in the Qurʾan (Quranic Arabic Corpus morphology): data/roots/index.json + shards."""
    gp = os.path.join(ROOT, 'content', 'shared', 'qac', 'quran-morphology.txt')
    if not os.path.exists(gp): return
    R = {}
    for line in open(gp, encoding='utf-8'):
        parts = line.rstrip('\n').split('\t')
        if len(parts) < 4 or 'ROOT:' not in parts[3]: continue
        s, a, w, _ = parts[0].split(':'); f = dict(x.split(':', 1) for x in parts[3].split('|') if ':' in x)
        k = norm_root(f['ROOT']); r = R.setdefault(k, {'r': f['ROOT'], 'lem': [], 'occ': []})
        lem = f.get('LEM', '')
        if lem not in r['lem']: r['lem'].append(lem)
        loc = [int(s), int(a), int(w), r['lem'].index(lem)]
        if not r['occ'] or r['occ'][-1][:3] != loc[:3]: r['occ'].append(loc)
    N = 16; idx = {}
    for k, r in R.items():
        out_files.setdefault(f'data/roots/s/{rshard(k, N)}.json', {})[k] = r
        idx[k] = [len(r['occ']), r['r']]
    out_files['data/roots/index.json'] = {'shards': N, 'roots': idx, 'source': 'Quranic Arabic Corpus v0.4 (corrected edition), GNU GPL'}

QD = re.compile(r'[\u064b-\u065f\u0670\u0640\u06d6-\u06ed]')
def rasm(w):   # loose spelling key so Uthmani and ordinary spelling meet: no vowels, no long-vowel letters or hamza seats
    w = QD.sub('', w); w = re.sub('[اأإآٱىيوؤئءٰ]', '', w).replace('ة', 'ه'); return re.sub(r'[^\u0621-\u064a]', '', w)

def build_xref(out_files):
    """Find Qurʾan quotations ({…} in the tafsir Arabic), match them to one ayah (>= 3 words, unambiguous only)."""
    ay, tri = {}, {}
    for name, m in out_files.items():
        if not re.match(r'data/\d{3}/meta\.json$', name): continue
        for a in m['ayat']: ay[(m['n'], a['n'])] = [x for x in map(rasm, a['ar'].split()) if x]
    for k, ws in ay.items():
        for i in range(len(ws) - 2): tri.setdefault(tuple(ws[i:i + 3]), set()).add((k, i))
    X, cited, n_ok = {}, {}, 0
    for name, d in list(out_files.items()):
        m = re.match(r'data/(\d{3})/([a-z_0-9]+)\.json$', name)
        if not m or m.group(2) == 'meta' or 'secs' not in d: continue
        n, key = int(m.group(1)), m.group(2)
        for s in d['secs']:
            k = 0
            for p in s['paras']:
                for x in p['segs']:
                    hits = []
                    for q in re.findall(r'\{([^}]*)\}', x[0] or ''):
                        ws = [y for y in map(rasm, q.split()) if y]
                        if len(ws) < 3: continue
                        c = {kk for kk, i in tri.get(tuple(ws[:3]), ()) if ay[kk][i:i + len(ws)] == ws}
                        if len(c) != 1: continue
                        (ts, ta), = c
                        if ts == n and ta in s['ayat']: continue   # the ayah under comment itself
                        hits.append([ts, ta]); n_ok += 1
                        cited.setdefault(ts, {}).setdefault(ta, []).append([n, s['ayat'][0], key, k])
                    if hits: X.setdefault(n, {}).setdefault(key, {})[f"{s['ayat'][0]}:{k}"] = hits
                    k += 1
    for n in set(X) | set(cited):
        out_files[f'data/{n:03d}/xref.json'] = {'q': X.get(n, {}), 'cited': {str(a): v[:60] for a, v in cited.get(n, {}).items()}}
    return n_ok

def esc(s): return str(s).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')

if __name__ == '__main__':
    check = '--check' in sys.argv; strict = '--strict' in sys.argv
    files, site = build(write=not check)
    for w in warnings: print('warning:', w)
    for e in errors: print('ERROR:', e)
    if strict and warnings: errors.append('warnings treated as errors (--strict)')
    if errors:
        print(f'\n{len(errors)} error(s). Nothing was written.' if not check else f'\n{len(errors)} error(s).'); sys.exit(1)
    av = [s for s in files['data/catalog.json']['surahs'] if s['available']]
    for s in av:
        print(f"surah {s['n']:3d} {s['name']}: {len(s['tafsirs'])} tafaseer, {s['topics']} topics{' (complete)' if s['complete'] else ''}")
    size = sum(len(json.dumps(v, ensure_ascii=False).encode()) for v in files.values())
    print(('checked' if check else 'built site/') + f' · {len(files)} data files · {size/1048576:.1f} MB · {len(warnings)} warning(s)')
