"""Builds content/shared/asbab/wahidi.json from
   - Quranpedia dump asbab-book-2919 (al-Wahidi, Arabic)            -> 'ar'
   - Guezzou's English (archive.org plain text of the 2008 edition) -> 'en'
Run: python3 tools/make_asbab.py QURANPEDIA.json GUEZZOU.txt"""
import json, re, sys, os
qp, gz = sys.argv[1], sys.argv[2]
OUT = os.path.join(os.path.dirname(__file__), '..', 'content', 'shared', 'asbab', 'wahidi.json')

def clean_ar(t):
    t = re.sub(r'<br\s*/?>', '\n', t); t = re.sub(r'<[^>]+>', '', t)
    t = re.sub(r'[ \t\r]+', ' ', t); t = re.sub(r'\n\s*', '\n', t)
    return t.strip()
ar = {}
for a in json.load(open(qp, encoding='utf-8'))['ayahs']:
    for c in a['content']:
        ar.setdefault(a['surah'], []).append((a['ayah'], clean_ar(c['text'])))

def clean_en(lines):
    t = ' '.join(x.strip() for x in lines)
    t = re.sub(r'\s{2,}\d{1,3}\s{2,}', ' ', t)          # page numbers
    t = re.sub(r'\s*\((?:Al-|An-|Al |Surat )?[A-Z][\w\'\- ]{2,25}\)\s*\d*\s*$', '', t)  # next surah's heading at the end
    t = re.sub(r'(?<=[\s\'"‘“])0 (?=[A-Za-z])', 'O ', t)   # OCR: "0 Messenger" -> "O Messenger"
    t = t.replace('Tkrimah', "'Ikrimah").replace('7\\bd', "'Abd").replace('\\bd', "'Abd")
    t = re.sub(r'\s+', ' ', t)
    return t.strip()
# headings the OCR got wrong (the quoted ayah belongs elsewhere): '[18:90]' is really 17:90
OCR_BAD = {'18:90-90'}
hd = re.compile(r'^\s*\[(\d+):(\d+)(?:-(\d+))?\]\s*$')
ents, cur = [], None
for ln in open(gz, encoding='utf-8').read().split('\n'):
    m = hd.match(ln)
    if m: cur = [int(m[1]), int(m[2]), int(m[3] or m[2]), []]; ents.append(cur); continue
    if cur: cur[3].append(ln)
out = {}
for s, a, b, lines in ents:
    en = clean_en(lines)
    # the entry must quote its own ayah reference; OCR sometimes mislabels the heading (e.g. 17:90 as 18:90)
    arabic, seen = [], set()
    for (x, t) in ar.get(s, []):
        if a <= x <= b and t not in seen: seen.add(t); arabic.append(t)
    if f'{s}:{a}-{b}' in OCR_BAD: continue
    if not arabic and s == 114: arabic = [t for (x, t) in ar.get(113, [])][:1]   # al-Wahidi tells the story of al-Mu'awwidhatayn once, under 113
    out[f'{s}:{a}-{b}'] = {'en': en, 'ar': '\n\n'.join(arabic)}
# Arabic entries with no English entry
for s, lst in ar.items():
    for x, t in lst:
        if not any(int(k.split(':')[0]) == s and int(k.split(':')[1].split('-')[0]) <= x <= int(k.split('-')[1]) for k in out):
            k = f'{s}:{x}-{x}'
            if k in out: 
                if t not in out[k]['ar']: out[k]['ar'] += '\n\n' + t
            else: out[k] = {'en': '', 'ar': t}
json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(len(out), 'entries,', sum(1 for v in out.values() if v['en']), 'with English')
