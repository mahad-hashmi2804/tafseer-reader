"""Shared helpers for parsing OpenITI lexicon files into {root: [entries]}.

Run parsers with `python3 -I`; they add this directory to sys.path explicitly.
"""
import bisect
import json
import re
import statistics

import os
HERE = os.path.dirname(os.path.abspath(__file__))
QROOTS_PATH = os.environ.get('LEX_QROOTS') or os.path.join(HERE, '..', '..', 'site', 'data', 'roots', 'index.json')
RAW = os.environ.get('LEX_RAW', '/home/claude/work/lexicons/raw')   # the OpenITI downloads (see content/shared/lexicons/README.md)
OUT = os.environ.get('LEX_OUT', '/home/claude/work/lexicons/parsed-fixed')
os.makedirs(OUT, exist_ok=True)

HAMZA = 'ءأإآؤئ'
DIAC = re.compile('[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]')
LETTERS = 'ءاأإآؤئبتثجحخدذرزسشصضطظعغفقكلمنهوىيةـ'
PAGE_RE = re.compile(r'PageV(\d+)P(\d+)')
MS_RE = re.compile(r'\bms\d+\b')


def load_qroots():
    d = json.load(open(QROOTS_PATH, encoding='utf-8'))
    # key: hamza-normalised Arabic root (all hamza = ء); value: display form
    return {k: v[1] for k, v in d['roots'].items()}


def letters_only(s):
    s = DIAC.sub('', s)
    return ''.join(ch for ch in s if ch in LETTERS and ch != 'ـ')


def base(s):
    """Strip diacritics, unify hamza seats to ء, keep ا/ى for later decisions."""
    s = letters_only(s)
    return ''.join('ء' if ch in HAMZA else ch for ch in s).replace('ة', 'ت')


def candidates(head):
    s = base(head)
    if not s:
        return []
    out = []

    def add(x):
        if x and x not in out:
            out.append(x)

    def finals(x):
        # final alif / alif maqsura -> weak radical
        if x.endswith('ا'):
            return [x[:-1] + 'و', x[:-1] + 'ي']
        if x.endswith('ى'):
            return [x[:-1] + 'ي', x[:-1] + 'و']
        return [x]

    def medials(x):
        res = [x]
        for i, ch in enumerate(x[1:-1], 1):
            if ch == 'ا':
                res = [r[:i] + w + r[i + 1:] for r in res for w in 'وي']
        return res

    for f in finals(s):
        for m in medials(f):
            add(m)
    # leading alif (e.g. اسم) -> drop
    if s[0] == 'ا' and len(s) > 3:
        for c in candidates(s[1:]):
            add(c)
    # two-letter headwords: geminate or defective
    if len(s) == 2:
        add(s + s[1])
        add(s + 'و')
        add(s + 'ي')
    if len(s) == 3 and s[1] == 'ا':
        add(s[0] + s[2] + s[2])
    # longer: drop internal weak letters
    if len(s) > 3:
        for i in range(1, len(s) - 1):
            if s[i] in 'اوي':
                t = s[:i] + s[i + 1:]
                for f in finals(t):
                    add(f)
    return out


def resolve(head, qset):
    c = candidates(head)
    if not c:
        return None, False
    for x in c:
        if x in qset:
            return x, True
    return c[0], False


def lis_indices(keys):
    """Indices of a longest non-decreasing subsequence of keys."""
    tails, tails_idx, prev = [], [], [None] * len(keys)
    for i, k in enumerate(keys):
        j = bisect.bisect_right(tails, k)
        if j == len(tails):
            tails.append(k)
            tails_idx.append(i)
        else:
            tails[j] = k
            tails_idx[j] = i
        prev[i] = tails_idx[j - 1] if j > 0 else None
    res, i = [], tails_idx[-1] if tails_idx else None
    while i is not None:
        res.append(i)
        i = prev[i]
    return res[::-1]


class Body:
    """Holds the text after the OpenITI header, with line offsets and page markers."""

    def __init__(self, path, pre=None):
        txt = open(path, encoding='utf-8-sig').read()
        if pre: txt = pre(txt)   # a parser's own clean-up of the raw text (e.g. a header run into the line before)
        i = txt.find('#META#Header#End#')
        self.text = txt[i + len('#META#Header#End#'):] if i >= 0 else txt
        self.lines = self.text.split('\n')
        self.offs, o = [], 0
        for ln in self.lines:
            self.offs.append(o)
            o += len(ln) + 1
        self.pmpos, self.pmval = [], []
        for m in PAGE_RE.finditer(self.text):
            self.pmpos.append(m.start())
            self.pmval.append((int(m.group(1)), int(m.group(2))))

    def page_at(self, pos):
        """OpenITI page milestones close a page: text belongs to the next marker."""
        j = bisect.bisect_left(self.pmpos, pos)
        if j < len(self.pmval):
            return self.pmval[j]
        return None


def clean(chunks):
    """chunks: list of raw lines (header rest first). Returns readable text."""
    paras = []
    for ln in chunks:
        ln = ln.rstrip()
        if not ln.strip():
            continue
        cont = ln.startswith('~~')
        ln = re.sub(r'^(~~|#+ ?\$?\|*\s*)', '', ln)
        ln = re.sub(r'^[\u0621-\u064A]?</span>[).]*\s*', '', ln)   # leftover markup from the digital text ("م</span>")
        ln = PAGE_RE.sub(' ', ln)
        ln = MS_RE.sub(' ', ln)
        ln = ln.replace(' # ', ' ')
        ln = re.sub(r'«\d+»', '', ln)
        ln = re.sub(r'\s+', ' ', ln).strip()
        if not ln:
            continue
        if cont and paras:
            paras[-1] += ' ' + ln
        else:
            paras.append(ln)
    return '\n'.join(p.strip() for p in paras if p.strip())


def build_entries(body, heads, stops, skip, qset, strip_paren_notes=False):
    """heads: list of (line_idx, headword, rest_of_line) accepted, in order.
    stops: set of line indices that end an entry (section headers).
    skip: set of line indices to drop (rejected running heads etc.)."""
    bounds = sorted(set([h[0] for h in heads]) | set(stops) | {len(body.lines)})
    out = []
    for li, hw, rest in heads:
        nxt = bounds[bisect.bisect_right(bounds, li)]
        chunk = [rest] + [body.lines[k] for k in range(li + 1, nxt) if k not in skip]
        text = clean(chunk)
        if strip_paren_notes:
            text = re.sub(r'\s*\(\d+\)', '', text)
        a = body.offs[li]
        b = body.offs[nxt - 1] + len(body.lines[nxt - 1]) if nxt - 1 >= li else a
        ps, pe = body.page_at(a), body.page_at(max(a, b - 1))
        keys = resolve_text(hw, text, qset)
        if not keys:
            continue
        prev = [o for o in out if o['line'] == out[-1]['line']] if out else []
        if prev and base(prev[0]['head']) == base(hw) and prev[0]['key'] in keys + candidates(hw):
            for o in prev:   # same headword split in two by a stray header: rejoin
                o['text'] = (o['text'] + '\n' + text).strip()
                o['page_end'], o['vol_end'] = (pe[1], pe[0]) if pe else (o['page_end'], o['vol_end'])
            continue
        for n, key in enumerate(keys):
            out.append({'key': key, 'inq': key in qset, 'head': hw.strip(), 'text': text,
                        'vol': ps[0] if ps else None, 'page': ps[1] if ps else None,
                        'page_end': pe[1] if pe else None,
                        'vol_end': pe[0] if pe else None, 'line': li, 'shared': n > 0})
    return out


def resolve_text(head, text, qset, second_min=3):
    """Like resolve, but when several Qur'anic roots fit a headword (سار: سور/سير),
    pick the one whose letters occur most in the entry text; keep a second one
    as well if it occurs at least second_min times (entry covers both)."""
    c = candidates(head)
    if not c:
        return []
    inq = [x for x in c if x in qset]
    b0 = base(head)
    if len(b0) == 2 and b0 + b0[1] in qset:
        return [b0 + b0[1]]  # biliteral headword = geminate root (أب -> أبب)
    if len(inq) <= 1:
        return [inq[0] if inq else c[0]]
    bt = base(text)
    sc = sorted(((bt.count(x), -i, x) for i, x in enumerate(inq)), reverse=True)
    res = [sc[0][2]]
    res += [x for n, _, x in sc[1:] if n >= second_min]
    return res


def link_fallbacks(entries, qset):
    """For Qur'anic roots with no entry of their own, borrow the entry where the
    lexicon actually treats them: the other weak radical (رضي for رضو), the
    hamzated/weak twin (فتأ <-> فتي), the geminate for a reduplicated
    quadriliteral (زلل for زلزل), or the root without the medial hamza (طمن).
    Only done when the borrowed entry's text contains the root's letters in order."""
    have = {}
    for e in entries:
        have.setdefault(e['key'], []).append(e)
    extra = []
    for k in sorted(qset - set(have)):
        alts = []
        if len(k) == 3 and k[2] in 'ويء':
            alts += [k[:2] + x for x in 'ويء' if x != k[2]]
        if len(k) == 4 and k[:2] == k[2:]:
            alts.append(k[:2] + k[1])
        if 'ء' in k[1:-1]:
            alts.append(k.replace('ء', ''))
        for a in alts:
            if a in have:
                for e in have[a]:
                    bt = base(e['text'])
                    probe = k if len(k) == 4 and k[:2] == k[2:] else k[:2]
                    if probe in bt:
                        extra.append(dict(e, key=k, inq=True, shared=True, via=a))
                break
    return entries + extra


def finish(name, entries, qroots, meta):
    qset = set(qroots)
    entries = link_fallbacks(entries, qset)
    allkeys = {e['key'] for e in entries}
    qkeys = {e['key'] for e in entries if e['key'] in qset}
    res = {}
    for e in entries:
        if e['key'] in qset:
            res.setdefault(e['key'], []).append(
                dict({k: e[k] for k in ('head', 'vol', 'page', 'vol_end', 'page_end', 'text')},
                     **({'via': e['via']} if e.get('via') else {})))
    lens = [len(e['text']) for e in entries]
    qlens = [len(x['text']) for v in res.values() for x in v]
    stats = {
        'entries': len(entries), 'distinct_roots': len(allkeys),
        'quran_roots_total': len(qset), 'quran_roots_covered': len(qkeys),
        'coverage_pct': round(100 * len(qkeys) / len(qset), 1),
        'median_len': int(statistics.median(lens)) if lens else 0,
        'max_len': max(lens) if lens else 0,
        'median_len_qentries': int(statistics.median(qlens)) if qlens else 0,
        'quran_chars_total': sum(qlens),
        'quran_chars_unique': sum({e['line']: len(e['text']) for e in entries if e['key'] in qset}.values()),
        'entries_with_page': sum(1 for e in entries if e['page'] is not None),
        'empty_entries': sum(1 for e in entries if len(e['text']) < 5),
    }
    doc = {'meta': meta, 'stats': stats,
           'missing_quran_roots': sorted(qroots[k] for k in qset - qkeys),
           'roots': {k: {'ar': qroots[k], 'entries': v} for k, v in sorted(res.items())}}
    json.dump(doc, open(f'{OUT}/{name}.json', 'w', encoding='utf-8'), ensure_ascii=False)
    # sample: 5 Qur'anic roots, spread through the alphabet
    ks = sorted(res)
    pick = [ks[int(i * (len(ks) - 1) / 4)] for i in range(5)] if len(ks) >= 5 else ks
    with open(f'{OUT}/{name}.sample.txt', 'w', encoding='utf-8') as f:
        f.write(f'{meta["title"]} - sample entries\n\n')
        for k in pick:
            for x in res[k]:
                end = '' if (x['vol_end'], x['page_end']) == (x['vol'], x['page']) or x['page_end'] is None \
                    else (f'-{x["page_end"]}' if x['vol_end'] == x['vol'] else f' - vol {x["vol_end"]}, p. {x["page_end"]}')
                f.write(f'=== {qroots[k]}  (headword: {x["head"]}; vol {x["vol"]}, p. {x["page"]}{end})\n')
                t = x['text']
                f.write((t[:3000] + ' [...]' if len(t) > 3000 else t) + '\n\n')
    print(name, json.dumps(stats, ensure_ascii=False))
    return doc
