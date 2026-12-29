import re, sys
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from lexlib import RAW, Body, build_entries, finish, load_qroots, base, lis_indices, letters_only

SRC = RAW + '/lisan/0711IbnManzurIfriqi.LisanCarab.Shamela0001687-ara1.mARkdown'
q = load_qroots(); qset = set(q)
b = Body(SRC)
WEAK = set('اويىء')
QORDER = str.maketrans({'و': '\u0647', 'ه': '\u0648'})


def letter_of(name):
    """'فصل الباء الموحدة' -> ب ; 'حرف الهمزة' -> ء ; 'ب' -> ب"""
    toks = [t for t in letters_only(name.replace('-', ' ')).split()] if False else re.findall(r'[\u0621-\u064A]+', name)
    toks = [t for t in toks if t not in ('حرف', 'فصل', 'باب')]
    if not toks:
        return None
    t = toks[0]
    if t in ('الهمزة', 'الألف', 'همزة'):
        return 'ء'
    if t.startswith('ال') and len(t) > 2:
        t = t[2:]
    return base(t)[:1] or None


cands, stops = [], set()   # (line, word, rest, tagged, bab, fasl)
bab = fasl = None
started = False
for i, ln in enumerate(b.lines):
    m = re.match(r'^### (\|+) ?(.*)$', ln)
    if m:
        lvl, t = len(m.group(1)), m.group(2).strip()
        stops.add(i)
        if lvl == 1:
            if t.startswith('حرف') or len(letters_only(t)) <= 1 or t.startswith('و-') or t.startswith('فصل'):
                started = True
                bab = 'weak' if (t.startswith('و-') or t == '') else letter_of(t)
                if t == '':
                    bab = 'alif'
                fasl = letter_of(t) if t.startswith('فصل') else None
                if t.startswith('فصل'):  # mislabeled 'فصل الثاء' marks حرف الثاء
                    bab, fasl = letter_of(t), None
        elif lvl == 2 and t.startswith('فصل'):
            fasl = letter_of(t)
        elif lvl == 2 and bab == 'alif':
            w = t.split(':')[0].strip()
            if w:
                cands.append((i, w, t.split(':', 1)[1] if ':' in t else '', True, bab, None))
                stops.discard(i)
        continue
    if not started:
        continue
    m = re.match(r'^### \$ *([^:]{1,30}?)\s*:(.*)$', ln) or re.match(r'^### \$ *(\S+)\s*(.*)$', ln)
    if m:
        w = letters_only(m.group(1).split()[0] if m.group(1).split() else '')
        if w:
            cands.append((i, w, m.group(2), True, bab, fasl))
        continue
    m = re.match(r'^# [.،\s]*([\u0621-\u064A]{2,5}):(.*)$', ln)
    if m and bab not in (None, 'alif'):
        cands.append((i, m.group(1), m.group(2), False, bab, fasl))


def fits(c):
    w = base(c[1]); bab, fasl = c[4], c[5]
    if bab in (None, 'alif'):
        return True
    if fasl and w[:1] != fasl and not (fasl == 'ء' and w[:1] in 'ءا'):
        return False
    if bab == 'weak':
        return w[-1:] in WEAK
    if bab == 'ء':
        return w[-1:] in 'ءا'
    return w[-1:] == bab


kept, rej_tag, rej_untag = [], 0, 0
groups = {}
for c in cands:
    groups.setdefault((c[4], c[5]), []).append(c)
for g, grp in groups.items():
    ok = [c for c in grp if fits(c) or c[3]]
    rej_untag += sum(1 for c in grp if not c[3] and not fits(c))
    keys = [base(c[1])[1:-1] for c in ok]
    keys = [k.translate(QORDER) for k in keys]  # Qamus order: ... ن و ه ي
    lis = set(lis_indices(keys))
    for j, c in enumerate(ok):
        if c[3] or (j in lis):
            kept.append(c)
        else:
            rej_untag += 1
kept.sort()
heads = [(c[0], c[1], c[2]) for c in kept]
untagged_added = sum(1 for c in kept if not c[3])
print('tagged heads:', sum(1 for c in cands if c[3]), 'untagged candidates:', sum(1 for c in cands if not c[3]),
      'untagged accepted:', untagged_added, 'tagged not fitting bab/fasl:', sum(1 for c in kept if c[3] and not fits(c)))
ents = build_entries(b, heads, stops, set(), qset)
finish('lisan', ents, q, {
    'title': 'Lisan al-Arab (Ibn Manzur, d. 711/1311)',
    'source': 'https://github.com/OpenITI/0725AH/blob/master/data/0711IbnManzurIfriqi/0711IbnManzurIfriqi.LisanCarab/0711IbnManzurIfriqi.LisanCarab.Shamela0001687-ara1.mARkdown',
    'edition': 'Dar Sadir, Beirut, 3rd ed. 1414/1993-4, 15 vols (Shamela 1687; pagination checked by OpenITI against the 1st Dar Sadir ed.)',
    'citation': 'vol/page = Dar Sadir printed edition (PageVxxPyyy milestones)'})
