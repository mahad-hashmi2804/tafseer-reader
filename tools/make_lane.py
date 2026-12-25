#!/usr/bin/env python3
"""Convert Lane's Arabic-English Lexicon (Perseus TEI XML, as corrected by the laneslexicon project:
https://github.com/laneslexicon/xml) into small per-root JSON shards the site can load.

    git clone --depth 1 https://github.com/laneslexicon/xml /tmp/lanexml
    python3 tools/make_lane.py /tmp/lanexml

Writes content/shared/lane/index.json and content/shared/lane/s/NN.json. build.py copies them to data/lane/.
The text is Lane's own; nothing is summarised or generated. Licence: Perseus Digital Library terms (credit Perseus,
keep the availability statement, offer them any modifications), see content/shared/lane/LICENSE.txt.
"""
import html, json, os, re, sys, glob
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'content', 'shared', 'lane')
NSHARD = 40

# Perseus transliteration (Buckwalter with a few extras) to Arabic script
MULTI = [('A^', 'أ'), ('A_', 'إ'), ('A=', 'آ'), ('A@', 'ٱ'), ('w^', 'ؤ'), ('y^', 'ئ'), ('Y^', 'ئ')]
ONE = {"'": 'ء', '|': 'آ', '>': 'أ', '<': 'إ', '&': 'ؤ', '}': 'ئ', '{': 'ٱ', 'A': 'ا', 'b': 'ب', 'p': 'ة', 't': 'ت', 'v': 'ث', 'j': 'ج', 'H': 'ح', 'x': 'خ',
       'd': 'د', '*': 'ذ', 'r': 'ر', 'z': 'ز', 's': 'س', '$': 'ش', 'S': 'ص', 'D': 'ض', 'T': 'ط', 'Z': 'ظ', 'E': 'ع', 'g': 'غ', 'f': 'ف', 'q': 'ق',
       'k': 'ك', 'l': 'ل', 'm': 'م', 'n': 'ن', 'h': 'ه', 'w': 'و', 'y': 'ي', 'Y': 'ى', 'a': '\u064e', 'u': '\u064f', 'i': '\u0650', 'o': '\u0652',
       '~': '\u0651', 'N': '\u064c', 'F': '\u064b', 'K': '\u064d', '`': '\u0670', '_': 'ـ', '^': 'ء', '=': 'آ', '@': 'ٱ', 'P': 'پ', 'G': 'گ', 'J': 'چ'}
def ar(s):
    out, i = [], 0
    while i < len(s):
        two = s[i:i + 2]
        m = next((v for k, v in MULTI if two == k), None)
        if m: out.append(m); i += 2; continue
        c = s[i]; out.append(ONE.get(c, c)); i += 1
    return ''.join(out)

def norm_root(r):   # same rule as the site: every hamza form and alif -> ء, alif maqsura -> ي
    r = re.sub(r'[\u064b-\u065f\u0670ـ]', '', r)
    return re.sub('[اأإآٱءؤئ]', 'ء', r).replace('ى', 'ي')

# Lane's own source key (only the abbreviations we are sure of; others are shown as Lane wrote them)
ABBR = {'S': 'al-Jawharī, al-Ṣiḥāḥ', 'K': 'al-Fīrūzābādī, al-Qāmūs al-Muḥīṭ', 'TA': 'al-Zabīdī, Tāj al-ʿArūs', 'T': 'al-Azharī, Tahdhīb al-Lugha',
        'M': 'Ibn Sīda, al-Muḥkam', 'Msb': 'al-Fayyūmī, al-Miṣbāḥ al-Munīr', 'Mgh': 'al-Muṭarrizī, al-Mughrib', 'L': 'Ibn Manẓūr, Lisān al-ʿArab',
        'A': 'al-Zamakhsharī, Asās al-Balāgha', 'O': 'al-Ṣaghānī, al-ʿUbāb', 'IAar': 'Ibn al-Aʿrābī', 'ISk': 'Ibn al-Sikkīt', 'AZ': 'Abū Zayd',
        'As': 'al-Aṣmaʿī', 'AO': 'Abū ʿUbayda', 'Lth': 'al-Layth', 'IDrd': 'Ibn Durayd', 'Fr': 'al-Farrāʾ', 'Sb': 'Sībawayh', 'Ksh': 'al-Zamakhsharī, al-Kashshāf',
        'Bd': 'al-Bayḍāwī, Anwār al-Tanzīl', 'Jel': 'Tafsīr al-Jalālayn', 'IAth': 'Ibn al-Athīr, al-Nihāya', 'Ham': 'al-Ḥamāsa', 'Har': 'al-Ḥarīrī, Maqāmāt'}
ABBR_RE = re.compile(r'\b(' + '|'.join(sorted(map(re.escape, ABBR), key=len, reverse=True)) + r')\b(?=[,.;)\s])')

def text_html(s):
    s = html.escape(s, quote=False)
    def sub_par(m):   # only inside a parenthesised source list like "(IAar, K.)"
        return ABBR_RE.sub(lambda a: f'<abbr>{a.group(1)}</abbr>', m.group(0))
    return re.sub(r'\([^()]{1,120}\)', sub_par, s)

def render(el, page):
    """TEI -> small, safe HTML: italics (Lane's meanings), Arabic in Arabic script, quotes, form numbers."""
    out = []
    def walk(e):
        tag = e.tag
        if tag == 'pb': page[0] = e.get('n') or page[0]; out.append(text_html(e.tail or '')); return
        inner_start = len(out)
        if tag in ('foreign', 'orth'):
            if (e.get('lang') or '') == 'ar' and (e.text or '').strip() not in ('*', ''):
                out.append(f'<ar>{html.escape(ar((e.text or "").strip()))}</ar>')
            elif (e.text or '').strip() not in ('*', ''): out.append(f'<i>{html.escape(e.text or "")}</i>')
            out.append(text_html(e.tail or '')); return
        if tag == 'itype': out.append(f'<b class="lf">{html.escape((e.text or "").strip())}</b> '); out.append(text_html(e.tail or '')); return
        open_, close = {'hi': ('<i>', '</i>'), 'quote': ('<q>', '</q>'), 'L': ('<span class="lv">', '</span>')}.get(tag, ('', ''))
        out.append(open_); out.append(text_html(e.text or ''))
        for c in e: walk(c)
        out.append(close); out.append(text_html(e.tail or ''))
    out.append(text_html(el.text or ''))
    for c in el: walk(c)
    h = re.sub(r'\s+', ' ', ''.join(out)).strip()
    return re.sub(r'<b class="lf">(\d+)</b>', r'<b class="lf">\1</b>', h)

def main(src):
    roots, idx = {}, {}
    files = sorted(glob.glob(os.path.join(src, '*.xml')))
    if not files: sys.exit(f'no XML files in {src}')
    for f in files:
        txt = open(f, encoding='utf-8').read()
        txt = re.sub(r'<!DOCTYPE[^>]*>', '', txt)
        try: tree = ET.fromstring(txt.encode('utf-8'))
        except ET.ParseError as e: print('skip', f, e); continue
        page = [None]
        for div in tree.iter():
            if div.tag == 'pb': page[0] = div.get('n') or page[0]
            if div.tag != 'div2' or div.get('type') != 'root': continue
            n = div.get('n') or ''
            ents, pages = [], set()
            for e in div:
                if e.tag == 'pb': page[0] = e.get('n'); continue
                if e.tag != 'entryFree': continue
                p = [page[0]]; h = render(e, p)
                for x in e.iter('pb'): pages.add(x.get('n'))
                if page[0]: pages.add(page[0])
                key = e.get('key'); it = e.find('form/itype')
                ents.append({'k': ar(key) if key else '', 'f': (it.text or '').strip() if it is not None else '', 'h': h, 'p': p[0]})
                if p[0] != page[0]: page[0] = p[0]
            head_note = re.sub(r'\s+', ' ', ''.join(div.itertext()) if not ents else '').strip()
            names = [x for x in re.split(r'\s+(?:and|or|&)\s+|\s+', n.replace('Quasi ', '')) if x and re.match(r"^[A-Za-z$*^_=@'`]+$", x)]
            rec = {'n': n, 'r': ' '.join(ar(x) for x in names), 'pages': sorted({x for x in pages if x}, key=lambda x: int(x) if x.isdigit() else 0), 'e': ents}
            if not ents: rec['see'] = head_note[len(n):].strip()[:200] if head_note.startswith(n) else head_note[:200]
            for x in names:
                k = norm_root(ar(x).replace('أ', 'ء'))
                if not k: continue
                roots.setdefault(k, []).append(rec)
    os.makedirs(os.path.join(OUT, 's'), exist_ok=True)
    shards = {}
    for k, recs in roots.items():
        h = sum(ord(c) * (31 ** i) for i, c in enumerate(k)) % NSHARD
        shards.setdefault(h, {})[k] = recs
        idx[k] = [h, sum(len(r['e']) for r in recs)]
    for h, d in shards.items():
        json.dump(d, open(os.path.join(OUT, 's', f'{h}.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    json.dump({'shards': NSHARD, 'roots': idx, 'abbr': ABBR,
               'credit': 'Edward William Lane, An Arabic-English Lexicon (London: Williams and Norgate, 1863–93). Text provided by Perseus Digital Library, with funding from The U.S. Department of Education and The Max Planck Society; corrections by the Lane\'s Lexicon project (github.com/laneslexicon/xml).'},
              open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'{len(idx)} roots, {sum(v[1] for v in idx.values())} entries, {len(shards)} shards')

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '/tmp/lanexml')
