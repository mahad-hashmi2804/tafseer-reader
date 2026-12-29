import re, sys
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from lexlib import RAW, Body, build_entries, finish, load_qroots, base

SRC = RAW + '/umda/0756IbnYusufSaminHalabi.CumdatHuffaz.Sham19Y0017829-ara1'
q = load_qroots(); qset = set(q)
L = 'ءآأؤإئابتثجحخدذرزسشصضطظعغفقكلمنهوىي'
# Fix 1: a root header run onto the end of the line before it ("... مشعب PageV02P273 # ش ع ر:"), as with شعر: put it on its own line.
RUNON = re.compile(r'(?<=\S) (# (?:[' + L + r']{1,2} ){1,3}[' + L + r']{1,2}\s*[:؛،])\s*$', re.M)
b = Body(SRC, pre=lambda t: RUNON.sub(lambda m: '\n' + m.group(1), t))
# Fix 2: headers ending in ؛ or ، instead of a colon ("# ر وح؛" for روح, "# ه ل ك،" for هلك) are headers too.
HEAD = re.compile(r'^# \[?\s*((?:[' + L + r']{1,3} ?){1,5}?)\s*\]?\s*[:؛،]?\s*(?:ms\d+\s*)?()$')
PLAIN = re.compile(r'^# ([' + L + r']{2,5})\s*:\s*(?:ms\d+\s*)?$')


def lname(t):
    t = t[2:] if t.startswith('ال') else t
    return 'ء' if t in ('همزة', 'ألف') else base(t)[:1]


fasl = None
heads, stops, odd = [], set(), []
started = False
for i, ln in enumerate(b.lines):
    if ln.startswith('### '):
        stops.add(i)
        if 'باب' in ln or 'فصل' in ln:
            started = True
        m = re.search(r'فصل (\S+) (?:مع |و)(\S+?)\]?\s*$', ln)
        fasl = (lname(m.group(1)) + lname(m.group(2).lstrip('و'))) if m else None
        continue
    if not started:
        continue
    ln = re.sub(r'\s*\bms\d+\b', '', ln)
    m = HEAD.match(ln)
    if not m or len(m.group(1).split()) < 2:
        p = PLAIN.match(ln)   # unspaced "# أول:" -- accept only if it fits the فصل
        if p and fasl and base(p.group(1))[:2].replace('ا', 'ء') == fasl:
            heads.append((i, p.group(1), ''))
        continue
    toks = m.group(1).split()
    w = ''.join(toks)
    # headers are written with spaced radicals: "أب ب:", "ش ط ر:"; plain words
    # followed by a colon ("قال:") are text, so require at least one space
    if len(toks) < 2 or not (2 <= len(w) <= 5) or any(len(t) > 2 for t in toks):
        continue
    if m.group(2).strip():
        odd.append(ln[:60])
    # Fix 3: the digital text heads the entry for عفو "ع ف ر:" a second time (a misprint): the entry is about العفو.
    if w == 'عفر' and any(h[1] == 'عفر' for h in heads) and 'العفو' in ' '.join(b.lines[i + 1:i + 6]):
        w = 'عفو'
    heads.append((i, w, m.group(2)))
print('headers:', len(heads), 'with text on same line:', len(odd), odd[:5])
ents = build_entries(b, heads, stops, set(), qset)
finish('umda', ents, q, {
    'title': "Umdat al-Huffaz fi Tafsir Ashraf al-Alfaz (al-Samin al-Halabi, d. 756/1355)",
    'source': 'https://github.com/OpenITI/0775AH/blob/master/data/0756IbnYusufSaminHalabi/0756IbnYusufSaminHalabi.CumdatHuffaz/0756IbnYusufSaminHalabi.CumdatHuffaz.Sham19Y0017829-ara1',
    'edition': 'ed. Muhammad Basil Uyun al-Sud, Dar al-Kutub al-Ilmiyya, Beirut, 1st ed. 1417/1996, 4 vols (Shamela 17829; "pagination matches the print")',
    'citation': 'vol/page = printed edition (PageVxxPyyy milestones)'})
