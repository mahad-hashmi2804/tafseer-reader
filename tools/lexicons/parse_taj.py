import re, sys
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from lexlib import RAW, Body, build_entries, finish, load_qroots, base, lis_indices, letters_only

SRC = RAW + '/taj/1205MurtadaZabidi.TajCarus.Shamela0007030-ara1'
q = load_qroots(); qset = set(q)
b = Body(SRC)
WEAK = set('اويىء')
QORDER = str.maketrans({'و': '\u0647', 'ه': '\u0648'})


def letter_of(name):
    toks = re.findall(r'[\u0621-\u064A]+', name)
    toks = [t for t in toks if t not in ('حرف', 'فصل', 'باب')]
    if not toks:
        return None
    t = toks[0]
    if t in ('الهمزة', 'الألف'):
        return 'ء'
    if t.startswith('ال') and len(t) > 2:
        t = t[2:]
    return base(t)[:1] or None


cands, stops, skip, inline = [], set(), set(), []
NOTTEXT = re.compile(r'^(#+ ?\|)|PageV\d+P\d+\s*$')


def splice(i, word):
    """Join the letters of heading line i back into the text: glued to a lone letter before or after it, else spaced."""
    L = b.lines
    p = next((k for k in range(i - 1, max(-1, i - 4), -1) if L[k].strip()), None)
    n = next((k for k in range(i + 1, min(len(L), i + 4)) if L[k].strip()), None)
    if n is not None and NOTTEXT.search(L[n].strip()): n = None
    if p is not None and L[p].startswith('###'): p = None
    left = L[p].rstrip() if p is not None else ''
    glue_l = bool(re.search(r'(?:^|[\s#~{}(])[\u0621-\u064A]$', re.sub(r'\s*\bms\d+\b\s*$', '', left)))
    if glue_l: left = re.sub(r'\s*\bms\d+\b\s*$', '', left)
    text = (left + ('' if glue_l or not left else ' ') + word) if p is not None else '# ' + word
    if n is not None:
        nl = re.sub(r'^(~~|# ?)', '', L[n]).lstrip()
        glue_r = bool(re.match(r'^[\u0621-\u064A](?:[\s،.,:؛)!]|$)', nl))
        text += ('' if glue_r else ' ') + nl; L[n] = ''
    if p is not None: L[p] = text; L[i] = ''
    else: L[i] = text

bab = None
PLAINH = re.compile(r'^# \(?\s*([\u0621-\u064A]{2,5})\s*\)?\s*(?:ms\d+)?\s*$')
plain = []
for i, ln in enumerate(b.lines):
    m = re.match(r'^### \|+ ?(.*)$', ln)
    if not m:
        # A real header the digital text left as an ordinary line: the headword alone ("# أخر", "# كون"),
        # with the entry starting on the next line in the usual way ("# : ( الكون ..."). Recovered when it fits the
        # chapter and the alphabetical order like any other header.
        pm = PLAINH.match(ln)
        if pm and bab and bab != 'alif':
            nxt = next((x for x in b.lines[i + 1:i + 3] if x.strip()), '')
            if re.match(r'^# ?:', nxt):
                cands.append((i, pm.group(1), bab)); plain.append(pm.group(1))
        continue
    t = re.sub(r'\bms\d+\b', '', m.group(1)).strip()
    if t.startswith('(باب'):
        stops.add(i)
        bab = 'weak' if 'الواو والياء' in t else letter_of(t)
        if 'اللينة' in t:
            bab = 'alif'
        continue
    if t.startswith('(فصل') or t.startswith('(المقصد') or t.startswith('(مقدمة') or t.startswith('(بسم'):
        stops.add(i); continue
    if bab is None:
        stops.add(i); continue
    raw = t.strip('():{} ').replace('{', '').replace('}', '').replace('(', '').replace(')', '').strip()
    toks = raw.split()
    spaced = len(toks) > 2 and all(len(x) == 1 for x in toks)   # "ر ك س": spelled-out root letters are always a header
    if len(toks) > 1 and all(len(x) <= 3 for x in toks) and 2 <= len(''.join(toks)) <= 6:
        raw = ''.join(toks)  # spaced root letters: أب ل
    if len(raw) == 2 and bab not in ('alif', 'weak', None) and base(raw)[-1:] == bab:
        raw = raw + raw[-1]   # a doubled root written with two letters ("أم", "ك م", "من", "ه ل" for أمم, كمم, منن, هلل)
    if raw and re.fullmatch(r'[\u0621-\u064A]{2,6}', raw):
        # a running head dropped into the middle of a word: the text before it
        # ends in a lone letter and/or the text after it starts with one
        prv = next((x for x in reversed(b.lines[max(0, i - 3):i]) if x.strip()), '')
        nxt = next((x for x in b.lines[i + 1:i + 4] if x.strip()), '')
        nx = re.sub(r'^[#~ ]+', '', nxt).lstrip('{}( ')
        lone_wa = prv.strip() == '# و' or nxt.strip() == '# و'   # "(بتأ) و (بثأ)": two real headers joined by و
        if not lone_wa and not spaced and (re.search(r'(?:^|\s)[\u0621-\u064A]\s*$', re.sub(r'\bms\d+\b', '', prv)) or re.match(r'^[\u0621-\u064A](?:\s|$)', nx)):
            # Not a header: a word of the text that the digital edition (Shamela) set as a heading, cutting it out of its
            # sentence ("فقال: أ" / "### | خطأ" / "ت، إنما" is "فقال: أخطأت، إنما"). Put the letters back where they were.
            # (The original parser dropped these lines, losing the letters, or kept them as false headers.)
            splice(i, raw); inline.append(raw); continue
        cands.append((i, raw, bab))
    else:
        skip.add(i)


def fits(c):
    w = base(c[1]); bab = c[2]
    if bab == 'alif':
        return True
    if bab == 'weak':
        return w[-1:] in WEAK
    if bab == 'ء':
        return w[-1:] in 'ءا'
    return w[-1:] == bab


heads = []
for bb in dict.fromkeys(c[2] for c in cands):
    grp = [c for c in cands if c[2] == bb]
    ok = []
    for c in grp:
        (ok if fits(c) else []).append(c)
        if not fits(c):
            skip.add(c[0])
    keys = [base(c[1])[:-1] for c in ok]   # first + middle letters
    keys = [k.replace('ا', 'ء', 1) if k[:1] == 'ا' else k for k in keys]
    keys = [k.translate(QORDER) for k in keys]  # Qamus order: ... ن و ه ي
    lis = set(lis_indices(keys))
    from collections import Counter
    cnt = Counter(base(c[1]) for c in ok)
    for j, c in enumerate(ok):
        # running heads repeat a real headword of the same bab; only those need
        # the order test. A headword seen once is kept.
        if j in lis or cnt[base(c[1])] == 1:
            heads.append((c[0], c[1], ''))
        else:
            skip.add(c[0])
heads.sort()
print('headings that were words of the text, put back inline:', len(inline), inline[:15]); print('plain-line headers recovered as candidates:', len(plain), plain[:20]); print('candidates:', len(cands), 'accepted:', len(heads), 'dropped as running heads/out of order:', len(cands) - len(heads))
ents = build_entries(b, heads, stops, skip, qset)
for e in ents:  # Shamela marks derived headwords with {...}; drop the markers
    e['text'] = re.sub(r'^(?:[\u0621-\u064A] ){2,4}[\u0621-\u064A]\n', '', e['text'])   # the header repeated as the first line ("ب ي ع")
    e['text'] = re.sub(r' ?[{}] ?', lambda m: ' ' if m.group(0).strip() != m.group(0) else '', e['text']).replace('  ', ' ')
finish('taj', ents, q, {
    'title': "Taj al-Arus min Jawahir al-Qamus (al-Zabidi, d. 1205/1790)",
    'source': 'https://github.com/OpenITI/1225AH/blob/master/data/1205MurtadaZabidi/1205MurtadaZabidi.TajCarus/1205MurtadaZabidi.TajCarus.Shamela0007030-ara1',
    'edition': 'Kuwait edition (various editors, "majmuat min al-muhaqqiqin"), Dar al-Hidaya, 40 vols (Shamela 7030)',
    'citation': 'vol/page = Dar al-Hidaya/Kuwait printed edition (PageVxxPyyy milestones)'})
