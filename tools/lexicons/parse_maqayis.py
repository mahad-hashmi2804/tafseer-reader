import re, sys
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from lexlib import RAW, Body, build_entries, finish, load_qroots, letters_only

SRC = RAW + '/maqayis/0395IbnFarisQazwini.MucjamMaqayis.Shamela0021710-ara1'
q = load_qroots(); qset = set(q)
b = Body(SRC)
heads, stops, skip = [], set(), set()
started = False
for i, ln in enumerate(b.lines):
    if not ln.startswith('### '):
        continue
    m = re.match(r'^### \|+\s*\(\s*\[?\s*([^)]*)\)', ln)
    if '[كتاب' in ln or '[باب' in ln or ln.startswith('### $'):
        stops.add(i); started = started or '[كتاب' in ln; continue
    if not started:
        stops.add(i); continue
    if m:
        w = m.group(1).replace('[', '').replace(']', '').strip()
        toks = w.split()
        if len(toks) != 1 or toks[0].startswith('تم'):
            stops.add(i) if 'تم' in w else skip.add(i)
            continue
        hw = toks[0]
        if len(letters_only(hw)) > 4 and hw.startswith('ال'):
            hw = hw[2:]
        heads.append((i, hw, re.sub(r'^### \|+\s*\([^)]*\)\s*:?', '', ln)))
    else:
        skip.add(i)  # unbracketed running heads inserted by Shamela
ents = build_entries(b, heads, stops, skip, qset)
# Ibn Faris treats a weak-final root's waw, ya and (often) hamza forms in one
# entry, e.g. (بروى), (درى) "والحرف المعتل والمهموز", (قري) "وإذا همز هذا الباب".
from lexlib import RAW, base
extra = []
for e in ents:
    s = base(e['head'])
    if len(s) == 2 and s * 2 in qset and s * 2 in base(e['text']):
        extra.append(dict(e, key=s * 2, inq=True))  # زلزل discussed under (زل)
    if len(s) < 3 or s[-1] not in 'اوىي':
        continue
    stem = s[:-2] if len(s) == 4 and s[-2] in 'و' and s[-1] in 'ىي' else s[:-1]
    if len(stem) != 2:
        continue
    alts = [stem + 'و', stem + 'ي'] + ([stem + 'ء'] if 'همز' in e['text'] else [])
    for k in alts:
        if k in qset and k != e['key']:
            extra.append(dict(e, key=k, inq=True))
ents += extra
ents.sort(key=lambda e: e['line'])
finish('maqayis', ents, q, {
    'title': 'Maqayis al-Lugha (Ibn Faris, d. 395/1004)',
    'source': 'https://github.com/OpenITI/0400AH/blob/master/data/0395IbnFarisQazwini/0395IbnFarisQazwini.MucjamMaqayis/0395IbnFarisQazwini.MucjamMaqayis.Shamela0021710-ara1',
    'edition': 'ed. Abd al-Salam Muhammad Harun, Dar al-Fikr 1399/1979, 6 vols (Shamela 21710)',
    'citation': 'vol/page = printed edition (page milestones PageVxxPyyy)'})
