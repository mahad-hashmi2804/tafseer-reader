#!/usr/bin/env python3
"""Build the static site from config/ and content/ into site/.

    python3 tools/build.py            build everything
    python3 tools/build.py --check    validate only, write nothing
    python3 tools/build.py --strict   treat warnings (untranslated passages) as errors

Every problem is reported with the file and line it comes from. The build
stops on errors; warnings (e.g. a passage with Arabic but no English yet)
are allowed, and those passages show their Arabic with an "in progress" note.
"""
import json, os, re, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG = os.path.join(ROOT, 'config')
CONTENT = os.path.join(ROOT, 'content', 'surahs')
WEB = os.path.join(ROOT, 'web')
OUT = os.path.join(ROOT, 'site')

errors, warnings = [], []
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
    for s in surahs:
        n = s['n']; d = os.path.join(CONTENT, f'{n:03d}')
        entry = dict(s, available=False)
        catalog_surahs.append(entry)
        if not os.path.isdir(d): continue
        meta_path = os.path.join(d, 'surah.json')
        sm = load_json(meta_path) if os.path.exists(meta_path) else {}
        if not os.path.exists(os.path.join(d, 'ayat.txt')):
            warn(rel(d), 'no ayat.txt yet, surah not published'); continue
        ayat = parse_ayat(os.path.join(d, 'ayat.txt'), s['ayat'])
        parse_wbw(os.path.join(d, 'wbw.txt'), ayat)
        ruku = sm.get('ruku')
        if ruku and (ruku[-1] != s['ayat'] or ruku != sorted(ruku)):
            err(rel(meta_path), f'ruku must be increasing and end at {s["ayat"]}')

        index, seccount, present = {}, {}, []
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
            out_files[f'data/{n:03d}/{t["key"]}.json'] = {'key': t['key'], 'surah': n, 'secs': secs}

        topics = []
        tp = os.path.join(d, 'topics.txt')
        if os.path.exists(tp):
            topics = parse_topics(tp, seccount, set(keys), set(keys) - set(present))
        out_files[f'data/{n:03d}/meta.json'] = {'n': n, 'ruku': ruku, 'ayat': ayat, 'topics': topics, 'index': index,
                                               'ownCopy': sm.get('ownCopy', {}), 'notes': sm.get('notes', '')}
        entry.update(available=True, tafsirs=present, topics=len(topics),
                     complete=bool(present) and len(ayat) == s['ayat'] and all(index[k]['translated'] == index[k]['total'] for k in present))

    catalog = {'site': site, 'tafsirs': enabled, 'external': external, 'surahs': catalog_surahs}
    out_files['data/catalog.json'] = catalog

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
    open(ip, 'w', encoding='utf-8').write(html)
    for name, obj in out_files.items():
        p = os.path.join(OUT, name); os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, 'w', encoding='utf-8') as f:
            json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))
    return out_files, site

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
