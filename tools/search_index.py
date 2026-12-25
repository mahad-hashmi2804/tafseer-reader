"""Search index for the site, written at build time (data/sidx/).

The browser looks a word up in one small shard file instead of downloading
every tafsir. Normalisation matches assets/app.js (arNorm / enNorm) exactly:
Arabic ignores vowel marks, tatweel and hamza/alif forms; English ignores
accents, ʿ ʾ marks and case.

  files.json   [[surah, tafsirKey, firstDocId, [segments per section], [first ayah per section]], ...],
               plus "common": words too frequent to index (ignored in queries)
  s/N.json     {word: [doc ids, delta-encoded]}; N (0–127) is a hash of the
               word's first two characters, so words sharing a prefix share a file

A doc is one segment (one Arabic sentence and its English). Doc ids run in
surah order, then tafsir order, then section and segment order.
"""
import json, os, re, unicodedata

AR_MARKS = re.compile('[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]')
AR_TOK = re.compile('[\u0621-\u064A]+')
EN_TOK = re.compile('[a-z0-9]+')
COMMON_LIMIT = 0.3          # a word in more than 30% of all segments is not indexed

def ar_norm(s):
    s = AR_MARKS.sub('', s)
    return s.translate(str.maketrans({'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي'}))

def en_norm(s):
    s = unicodedata.normalize('NFKD', s)
    s = re.sub('[\u0300-\u036f]', '', s)
    s = re.sub("[ʿʾ‘’'`]", '', s)
    return s.lower()

def ar_stem(t):
    """The word without a leading wa-/fa- and the article (al-, bi-l-, li-l-, ka-l-).
    Only this form is indexed, and queries are reduced the same way, so وَالرَّقِيم,
    الرقيم and رقيم all find each other. Words built on Allah keep their article."""
    if len(t) > 3 and t[0] in 'وف': t = t[1:]
    if t.startswith('الله') or t.startswith('لله'): return t
    for p in ('بال', 'كال', 'فال', 'وال', 'لل', 'ال'):
        if t.startswith(p) and len(t) - len(p) >= 2: return t[len(p):]
    return t

def tokens(ar, en):
    out = set()
    for t in AR_TOK.findall(ar_norm(ar or '')):
        st = ar_stem(t)
        if len(st) >= 2: out.add(st)
    for t in EN_TOK.findall(en_norm(en or '')):
        if len(t) >= 2: out.add(t)
    return out

SHARDS = 48
def shard_name(tok):
    """Bucket by the first two characters, so every word sharing a prefix is in one file."""
    h = 0
    for c in tok[:2]: h = (h * 31 + ord(c)) % 1000003
    return str(h % SHARDS)

def build_index(tafsir_files):
    """tafsir_files: [(surah, key, secs)] in display order. Returns {path: object}."""
    files, post, doc = [], {}, 0
    for n, key, secs in tafsir_files:
        counts = []
        base = doc
        for s in secs:
            c = 0
            for p in s['paras']:
                for x in p['segs']:
                    for t in tokens(x[0], x[1]): post.setdefault(t, []).append(doc)
                    doc += 1; c += 1
            counts.append(c)
        files.append([n, key, base, counts, [s['ayat'][0] for s in secs]])
    limit = max(1000, int(doc * COMMON_LIMIT))
    common = sorted(t for t, ids in post.items() if len(ids) > limit)
    shards = {}
    for t, ids in post.items():
        if len(ids) > limit: continue
        d, prev = [], 0
        for i in ids: d.append(i - prev); prev = i
        shards.setdefault(shard_name(t), {})[t] = d
    out = {'data/sidx/files.json': {'v': 1, 'shards': SHARDS, 'docs': doc, 'files': files, 'common': common}}
    for name, obj in shards.items(): out[f'data/sidx/s/{name}.json'] = obj
    return out
