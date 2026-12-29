#!/usr/bin/env python3
"""The classical lexicons on root pages: content/shared/lexicons/ → site/data/lex/.

Called by tools/build.py. Writes
  data/lex/index.json            which lexicon has which root (word counts), the lexicons' descriptions, the guide
  data/lex/<key>/<hex>.json      one file per lexicon and root (<hex>: each letter's code point, 3 hex digits)
and checks that no root file is larger than LIMIT bytes.

Each entry becomes paragraphs of simple HTML, made here once so the page does no parsing:
  <q class="lq" data-a="s:a">﴿…﴾</q>   a Qurʾan quotation (matched against the Qurʾan text; braces in the source kept)
  <b class="qm">…</b>                  Tāj: the words of al-Qāmūs (the parentheses of the printed edition)
  paragraph type "v"                   a line of poetry (hemistichs split at " ... ")
and, for long entries, a jump list: sub-headwords, “wa-min al-majāz”, additions, poetry, hadith and Qurʾan quotations.

English, when there is any, comes from content/shared/lexicons/<key>/en/<root>.txt, in the site's segment format:
    #! status: ai            optional; one of the site's translation statuses (default ai)
    ### 2                    optional; the entry number when a root has several (default 1)
    > Arabic paragraph       optional, for the translator; paragraphs are matched in order
    = English paragraph
so a translation can be dropped in with no code changes.

Test helper (used by tests/ui_test.py, ships nothing):
    python3 tools/lexicon_build.py shard <key> <root> [english.txt]   → prints that root's file as JSON
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LEXDIR = os.path.join(ROOT, 'content', 'shared', 'lexicons')
KEYS = ['maqayis', 'mufradat', 'umda', 'lisan', 'taj']
LIMIT = 300 * 1024          # bytes per root file (Lisān and Tāj are the largest)
LONG = 5000                 # characters: entries longer than this get a jump list
STATUSES = ['ai', 'checked', 'sampled', 'reviewed', 'revised']

QD = re.compile(r'[\u064b-\u065f\u0670\u0640\u06d6-\u06ed]')
def rasm(w):   # same loose spelling key as build.py: no vowels, long-vowel letters or hamza seats
    w = QD.sub('', w); w = re.sub('[اأإآٱىيوؤئءٰ]', '', w).replace('ة', 'ه'); return re.sub(r'[^\u0621-\u064a]', '', w)
TOK = re.compile(r'[\u0621-\u064A\u0671][\u0621-\u064A\u0671\u064B-\u065F\u0670\u0640]*')
def hexkey(r): return ''.join('%03x' % ord(c) for c in r)
def esc(s): return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')
def norm(s): return re.sub('[أإآؤئٱ]', 'ء', QD.sub('', s)).replace('ى', 'ي')


# ------------------------------------------------------------------ the Qurʾan, for spotting quotations
class Quran:
    def __init__(self, ayat):   # ayat: [(s, a, text)] in mushaf order
        self.w, self.loc, self.tri = [], [], {}
        for s, a, t in ayat:
            for x in t.split():
                r = rasm(x)
                if r: self.w.append(r); self.loc.append((s, a))
        with open(os.path.join(ROOT, 'config', 'surahs.json'), encoding='utf-8') as f:
            for x in json.load(f): self.NAMES[x['ar']] = self.NAMES[norm(x['ar'])] = x['n']
        self.NAMES.update({'عم': 78, 'الدهر': 76, 'بني إسرائيل': 17, 'الملائكة': 35, 'تبارك': 67, 'المؤمن': 40, 'حم السجدة': 41, 'السجدة': 32})
        for i in range(len(self.w) - 2):
            self.tri.setdefault((self.w[i], self.w[i + 1], self.w[i + 2]), []).append(i)

    NAMES = {}

    def surah(self, name):
        name = re.sub(r'\s+', ' ', name).strip()
        return self.NAMES.get(name) or self.NAMES.get(norm(name))

    MARK = re.compile(r'(تعالى|قوله|وجل|التنزيل|سبحانه|وقرئ|وقرأ|قرأ|قراءة|الآية)\W*$')

    def spans(self, text):
        """(start, end, 's:a' or '') for each run of >= 4 words (3 after “qawluhu taʿālā” and the like) matching the Qurʾan."""
        toks = [(rasm(m.group()), m.start(), m.end()) for m in TOK.finditer(text)]
        toks = [t for t in toks if t[0]]
        out, i = [], 0
        while i < len(toks) - 2:
            c = self.tri.get((toks[i][0], toks[i + 1][0], toks[i + 2][0]))
            if not c: i += 1; continue
            best, at = 0, []
            for j in c:
                k = 3
                while i + k < len(toks) and j + k < len(self.w) and toks[i + k][0] == self.w[j + k]: k += 1
                if k > best: best, at = k, [j]
                elif k == best: at.append(j)
            marked = bool(self.MARK.search(text[max(0, toks[i][1] - 30):toks[i][1]]))
            ref = ''
            if len({self.loc[j] for j in at}) == 1:
                s, a = self.loc[at[0]]; s2, a2 = self.loc[at[0] + best - 1]
                ref = f'{s}:{a}' + (f'-{a2}' if (s2, a2) != (s, a) and s2 == s else '')
            # a phrase found in several places is only taken as a quotation when introduced as one, or when long
            if best >= (3 if marked else 4) and (ref or marked or best >= 5):
                out.append((toks[i][1], toks[i + best - 1][2], ref)); i += best
            else: i += 1
        return out


# ------------------------------------------------------------------ one entry → paragraphs
VERSE = re.compile(r'\s\.\.\.\s?|\s?\.\.\.\s')
REF = re.compile(r'\[\s*([^\]\[/:\d]{2,20}?)\s*[/:]\s*(\d{1,3})\s*\]')
HADITH = re.compile(r'(?:^|\s)(?:و?في\s+)?(?:ال)?حديث|(?:^|\s)وفي الحديث|قال رسول الله|قال النبي|صلى الله عليه')


def qopen(ref): return '<q class="lq"' + (f' data-a="{ref}"' if ref else '') + '>﴿'


def paragraphs(text):
    """Split into paragraphs; mend breaks the digital text put inside a sentence (a line starting “؛ أي …”)."""
    out = []
    for p in text.split('\n'):
        p = p.strip()
        if not p or p in ('[]', '[', ']'): continue
        p = re.sub(r'\s*\*$', '', p)
        p = re.sub(r'(?<=[\u0621-\u064A»)])\*', '', p)   # the asterisk the printed editions put after a quotation found in several places
        if out and re.match(r'^[؛،:.)\]]', p) or out and out[-1].endswith('['): out[-1] = out[-1].rstrip('*').rstrip() + ' ' + p; continue
        out.append(p)
    out = [re.sub(r'\s*\*\s*$', '', p) for p in out]
    # an empty pair of brackets inside a sentence is the ﷺ sign, lost in the digital text ("قوله [ ] ذاكرا عن ربه")
    return [re.sub(r'(?<=[\u0621-\u064A])\s*\[\s*\]\s*(?=[\u0621-\u064A])', ' ﷺ ', p) for p in out]


def has_root(word, root):
    w = norm(word); w = re.sub(r'^و?(?:ال)?', '', w) if len(w) > 4 else w
    strong = [c for c in norm(root) if c not in 'وي']
    if len(strong) < 2: return False
    i = 0
    for ch in w:
        if i < len(strong) and ch == strong[i]: i += 1
    return i == len(strong)


def render(key, root, text, Q):
    """→ (paragraphs [[type, html]], jump list [[i, kind, label]], words, chars)"""
    P, J, seen = [], [], set()
    paras = paragraphs(text)
    long = len(text) > LONG
    for i, p in enumerate(paras):
        kind = 'p'
        raw = p
        # poetry: a short paragraph with the hemistich mark " ... " (Tāj wraps verse lines in parentheses, ʿUmda numbers them)
        if (VERSE.search(p) and len(p) < 320) or (key == 'umda' and re.match(r'^\d{1,4}\s*-\s', p) and len(p) < 320):
            kind = 'v'
            raw = re.sub(r'^\d{1,4}\s*-\s*', '', p)
            if key == 'taj' and raw.startswith('(') and raw.rstrip(' .').endswith(')'): raw = raw.strip(' .')[1:-1].strip()
        spans = []   # (start, end, open, close)
        # Qurʾan quotations already marked by the source with braces ({…}; ʿUmda often has them reversed: }…{)
        br = raw
        if key == 'umda' and br.find('}') != -1 and (br.find('{') == -1 or br.find('}') < br.find('{')):
            br = br.translate(str.maketrans('{}', '}{'))
        marked = []
        for m in re.finditer(r'\{([^{}]{2,400})\}', br):
            marked.append((m.start(), m.end()))
        if marked:
            raw = br
        qs = [[a, b, '', 1] for a, b in marked]
        for a, b, ref in Q.spans(raw) if Q else []:
            if not any(x[0] <= a < x[1] or x[0] < b <= x[1] for x in qs): qs.append([a, b, ref, 0])
        for x in qs:
            if x[3] and Q:
                sp = Q.spans(raw[x[0] + 1:x[1] - 1])
                if sp and sp[0][2]: x[2] = sp[0][2]
        # an explicit reference after a quotation, as al-Rāghib and al-Samīn give them: “… [الكهف/ 81]”, “… [البقرة: 198]”
        for m in REF.finditer(raw):
            n = Q.surah(m.group(1)) if Q else None
            if not n: continue
            ref = f'{n}:{m.group(2)}'
            near = [x for x in qs if 0 <= m.start() - x[1] <= 4]
            if near: near[0][2] = ref; continue
            back = raw[max(0, m.start() - 250):m.start()]
            k = max(back.rfind(':'), back.rfind('«'), back.rfind('تعالى') + 4 if 'تعالى' in back else -1, back.rfind('نحو') + 2 if 'نحو' in back else -1)
            if k < 0: continue
            a = m.start() - len(back) + k + 1
            while a < m.start() and raw[a] in ' :«': a += 1
            b = m.start()
            while b > a and raw[b - 1] in ' ،,»': b -= 1
            if len(TOK.findall(raw[a:b])) >= 1 and not any(x[0] < b and a < x[1] for x in qs): qs.append([a, b, ref, 0])
        for a, b, ref, strip in qs:
            spans.append((a, b, qopen(ref), '﴾</q>', 1) if strip else (a, b, qopen(ref), '﴾</q>'))
        if key == 'taj':   # the words of al-Qāmūs, in parentheses in the printed text
            for m in re.finditer(r'\(([^()]{1,300})\)', raw):
                if not any(x[0] < m.end() and m.start() < x[1] for x in spans):
                    spans.append((m.start(), m.end(), '<b class="qm">', '</b>', 1))
        spans.sort()
        h, at = [], 0
        for sp in spans:
            s, e, o, c = sp[:4]; strip = len(sp) > 4
            if s < at: continue
            h.append(esc(raw[at:s])); h.append(o + esc(raw[s + strip:e - strip] if strip else raw[s:e]).strip() + c); at = e
        h.append(esc(raw[at:]))
        html = ''.join(h)
        if kind == 'v':
            html = '<span class="hm">' + re.sub(r'\s*\.\.\.\s*', '</span><span class="hm">', html.strip()) + '</span>'
        P.append([kind, html])
        if not long: continue
        # jump list
        if key == 'taj' and re.match(r'^\(?\s*(?:و\)?\s*)?(?:\(?و\)?\s*)?من المجاز', p): J.append([i, 'm', 'ومن المجاز'])
        elif key == 'taj' and re.search(r'^\W{0,3}(?:و)?مما يستدرك عليه', p): J.append([i, 'x', 'ومما يستدرك عليه'])
        elif kind == 'v': J.append([i, 'v', ''])
        else:
            m = re.match(r'^\(?\s*(?:\(?و\)\s*)?(و?[\u0621-\u064A]{2,12})\s*[:،)]', p)
            if m and has_root(m.group(1), root):
                w = m.group(1); w = w[1:] if w.startswith('و') and has_root(w[1:], root) else w
                if norm(w) not in seen and len(seen) < 40: seen.add(norm(w)); J.append([i, 'h', w])
            if HADITH.search(p): J.append([i, 'd', ''])
        for s, e, o, c, *_ in spans:
            m = re.search(r'data-a="([^"]+)"', o)
            if m: J.append([i, 'q', m.group(1)])
    words = len(TOK.findall(text))
    return P, J, words, len(text)


# ------------------------------------------------------------------ English
def parse_en(path, n_entries, paras_of, warn):
    """{entry index: (status, [english or None per paragraph])}"""
    st, cur, out, ar = 'ai', 0, {}, None
    for ln, line in enumerate(open(path, encoding='utf-8'), 1):
        line = line.rstrip('\n')
        m = re.match(r'^#!\s*status:\s*(\w+)', line)
        if m:
            st = m.group(1) if m.group(1) in STATUSES else (warn(f'{path}:{ln}: unknown status "{m.group(1)}"') or 'ai'); continue
        if not line.strip() or line.startswith('#!') or line.startswith('// '): continue
        m = re.match(r'^###\s*(\d+)', line)
        if m: cur = int(m.group(1)) - 1; continue
        if line.startswith('>'): ar = line[1:].strip(); continue
        if line.startswith('='):
            if cur >= n_entries: warn(f'{path}:{ln}: entry {cur + 1} does not exist'); continue
            ps = paras_of(cur); lst = out.setdefault(cur, (st, [None] * len(ps)))[1]
            k = next((j for j, x in enumerate(lst) if x is None), None)
            if k is None: warn(f'{path}:{ln}: more English lines than Arabic paragraphs'); continue
            if ar and re.sub(r'\W', '', ar)[:20] != re.sub(r'\W', '', ps[k])[:20]:
                warn(f'{path}:{ln}: the Arabic does not match paragraph {k + 1} of the entry (matched by order)')
            lst[k] = line[1:].strip(); ar = None
    return out


# ------------------------------------------------------------------ the whole step
def load_meta():
    with open(os.path.join(LEXDIR, 'lexicons.json'), encoding='utf-8') as f:
        d = json.load(f)
    return {k: v for k, v in d.items() if not k.startswith('_')}


def load_entries(key):
    with open(os.path.join(LEXDIR, key, 'entries.json'), encoding='utf-8') as f:
        return json.load(f)


def shard(key, root, es, Q, en_path=None, warn=print):
    out = {'k': key, 'r': root, 'e': []}
    rend = []
    for e in es:
        P, J, w, n = render(key, root, e['text'], Q)
        rend.append(P)
        x = {'h': e['head'], 'v': e['vol'], 'p': e['page'], 've': e['vol_end'], 'pe': e['page_end'], 'w': w, 'n': n, 'P': P}
        if e.get('via'): x['via'] = e['via']
        if J: x['J'] = J
        out['e'].append(x)
    if en_path and os.path.exists(en_path):
        tr = parse_en(en_path, len(es), lambda i: [re.sub('<[^>]+>', '', h) for _, h in rend[i]], warn)
        for i, (st, lst) in tr.items():
            out['e'][i]['en'] = lst; out['e'][i]['st'] = st
    return out


def build_lexicons(ayat, err=print, warn=print, qroots=None):
    """ayat: [(s, a, text)]. Returns (index, {path: bytes} of the root files, report). Nothing is written here."""
    meta = load_meta(); Q = Quran(ayat)
    idx = {'v': 1, 'order': meta['order'], 'keys': KEYS, 'guide': meta['guide'], 'openiti': meta['openiti'], 'lex': {}, 'roots': {}, 'en': {}}
    report, files = {}, {}
    for ki, key in enumerate(KEYS):
        E = load_entries(key); m = dict(meta['lexicons'][key]); m['source'] = meta['sources'][key]
        biggest, total, nfiles = (0, ''), 0, 0
        endir = os.path.join(LEXDIR, key, 'en')
        for root, es in E.items():
            if qroots is not None and root not in qroots: continue
            enp = os.path.join(endir, root + '.txt')
            sh = shard(key, root, es, Q, enp if os.path.isdir(endir) else None, warn)
            b = json.dumps(sh, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
            if len(b) > LIMIT: err(f'data/lex/{key}/{hexkey(root)}.json ({root}): {len(b):,} bytes, over the {LIMIT:,}-byte limit')
            if len(b) > biggest[0]: biggest = (len(b), root)
            total += len(b); nfiles += 1
            w = sum(x['w'] for x in sh['e'])
            row = idx['roots'].setdefault(root, [0] * len(KEYS))
            row[ki] = -w if all(x.get('via') for x in sh['e']) else w
            if any('en' in x for x in sh['e']): idx['en'].setdefault(key, []).append(root)
            files[f'data/lex/{key}/{hexkey(root)}.json'] = b
        m['n'] = nfiles
        idx['lex'][key] = m
        report[key] = {'files': nfiles, 'bytes': total, 'largest': biggest}
    idx['lex']['lane'] = meta['lexicons']['lane']
    return idx, files, report


def quran_from_site():
    ay = []
    for n in range(1, 115):
        p = os.path.join(ROOT, 'site', 'data', f'{n:03d}', 'meta.json')
        if os.path.exists(p):
            for a in json.load(open(p, encoding='utf-8'))['ayat']: ay.append((n, a['n'], a['ar']))
    return ay


if __name__ == '__main__':
    if len(sys.argv) >= 4 and sys.argv[1] == 'shard':
        key, root = sys.argv[2], sys.argv[3]
        E = load_entries(key)
        sh = shard(key, root, E[root], Quran(quran_from_site()), sys.argv[4] if len(sys.argv) > 4 else None, lambda m: print('warning:', m, file=sys.stderr))
        print(json.dumps(sh, ensure_ascii=False, separators=(',', ':')))
    else:
        print(__doc__)
