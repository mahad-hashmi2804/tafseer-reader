import re, sys
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from lexlib import RAW, Body, build_entries, finish, load_qroots, base, resolve, lis_indices, letters_only

SRC = RAW + '/mufradat/0502RaghibIsbahani.Mufradat.Masaha003644-ara1'
q = load_qroots(); qset = set(q)
b = Body(SRC)
AR = 'ءآأؤإئابتثجحخدذرزسشصضطظعغفقكلمنهوىي'
SH = RAW + '/mufradat/0502RaghibIsbahani.Mufradat.Shamela0023636-ara1'
shw = set()
for ln in open(SH, encoding='utf-8'):
    m = re.match(r'^(?:### \| )([' + 'ءآأؤإئابتثجحخدذرزسشصضطظعغفقكلمنهوىي' + r']{2,6})\s*$', ln)
    if m:
        shw.add(m.group(1))
STOP = set('أصل إذا أي إلى بل حتى غير قول كل كان لهم ما ماء عرف صوت على من في عن قال ثم لا إن أن هو هي'.split())
cands, stops, book = [], set(), None   # cands: (line, word, bookletter)
for i, ln in enumerate(b.lines):
    m = re.match(r'^### \|+\s*(.*)$', ln)
    if m:
        t = m.group(1).strip()
        if t.startswith('كتاب '):
            book = base(t.split()[1])[2:3] or None  # كتاب الألف -> ا ; الباء -> ب
            stops.add(i); continue
        if 'الفهارس' in t or 'EDITOR' in ln:
            book = None; stops.add(i); continue
        if book and len(t.split()) == 1 and 2 <= len(letters_only(t)) <= 6:
            cands.append((i, t, book, 'lone')); continue
        stops.add(i); continue
    m = re.match(r'^# [\.\-\s«»*]*(?:\(\d+\)\s*)?([' + AR + r']{2,6})[\s\.*]*(?:\(\d+\))?\s*$', ln)
    if m and book:
        cands.append((i, m.group(1), book, 'lone')); continue
    m = re.match(r'^# ([' + AR + r']{2,6}) (.*)$', ln)
    if m and book and m.group(1) in shw and m.group(1) not in STOP:
        cands.append((i, m.group(1), book, 'inline'))


def first_ok(w, bk):
    s = base(w)
    return s[:1] == bk or (bk == 'ا' and s[:1] in 'ءا')


cands = [c for c in cands if first_ok(c[1], c[2])]
# order check within each book on the 2nd radical of the resolved root
heads, skip = [], set()
for bk in dict.fromkeys(c[2] for c in cands):
    grp = [c for c in cands if c[2] == bk]
    def k2(w):
        r = resolve(w, qset)[0] or '  '
        return 'ي' if base(w)[1:2] in 'اويءى' or r[1:2] in 'اويءى' else r[1:2]
    keys = [k2(c[1]) for c in grp]
    keep = set(lis_indices(keys))
    for j, c in enumerate(grp):
        (heads.append((c[0], c[1], '')) if (j in keep or c[3] == 'lone') else skip.add(c[0]))
# a lone headword line followed at once by an inline one with the same word: keep the first
hs = sorted(heads); heads = []
for h in hs:
    if heads and h[1] == heads[-1][1] and all(not b.lines[k].strip() or b.lines[k].strip() in ('# ' + h[1], '#') for k in range(heads[-1][0] + 1, h[0])):
        continue
    heads.append(h)
ents = build_entries(b, sorted(heads), stops, set(), qset, strip_paren_notes=True)
print('rejected headword candidates:', len(skip), [b.lines[k][:20] for k in sorted(skip)])
finish('mufradat', ents, q, {
    'title': 'al-Mufradat fi Gharib al-Quran (al-Raghib al-Isfahani, d. c. 502/1108)',
    'source': 'https://github.com/OpenITI/0525AH/blob/master/data/0502RaghibIsbahani/0502RaghibIsbahani.Mufradat/0502RaghibIsbahani.Mufradat.Masaha003644-ara1',
    'edition': 'ed. Safwan Adnan al-Dawudi, Dar al-Qalam / al-Dar al-Shamiyya, Damascus-Beirut, 1st ed. 1412/1992, 1 vol. (Masaha 3644)',
    'citation': 'page = printed edition (PageV01Pnnn milestones); single volume'})
