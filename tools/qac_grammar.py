"""Plain-English grammar for each Quran word, from the Quranic Arabic Corpus morphology
(v0.4, GPL; fork github.com/mustafa0x/quran-morphology). Returns {"s:a:w": "…"}."""
from collections import OrderedDict

NOUNISH = {'N': 'noun', 'PN': 'proper noun', 'ADJ': 'adjective', 'PRON': 'pronoun', 'DEM': 'demonstrative pronoun',
           'REL': 'relative pronoun', 'T': 'time adverb', 'LOC': 'place adverb', 'IMPN': 'imperative verbal noun', 'NV': 'verbal noun of command'}
PART = {'P': 'preposition', 'EMPH': 'emphatic lām', 'IMPV': 'lām of command', 'PRP': 'lām of purpose', 'CONJ': 'conjunction',
        'SUB': 'subordinating particle', 'ACC': 'particle of emphasis', 'AMD': 'amendment particle', 'ANS': 'answer particle',
        'AVR': 'aversion particle', 'CAUS': 'particle of cause', 'CERT': 'particle of certainty (qad)', 'CIRC': 'circumstantial wāw',
        'COM': 'wāw of accompaniment', 'COND': 'conditional particle', 'EQ': 'particle of equalisation', 'EXH': 'exhortation particle',
        'EXL': 'explanation particle', 'EXP': 'exceptive particle', 'FUT': 'future particle (sa/sawfa)', 'INC': 'inceptive particle',
        'INT': 'particle of interpretation', 'INTG': 'interrogative particle', 'NEG': 'negative particle', 'PREV': 'preventive particle (mā)',
        'PRO': 'prohibition particle', 'REM': 'resumption particle', 'RES': 'restriction particle', 'RET': 'retraction particle',
        'RSLT': 'particle of result', 'SUP': 'supplemental particle', 'SUR': 'particle of surprise', 'VOC': 'vocative particle',
        'INL': 'disjointed letters (muqaṭṭaʿāt)', 'DET': 'definite article (al-)', 'ATT': 'attention particle (hā)',
        'ADDR': 'suffix of address', 'DIST': 'lām of distance'}
FORMS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
CASE = {'NOM': 'nominative', 'ACC': 'accusative', 'GEN': 'genitive'}
MOOD = {'IND': 'indicative', 'SUBJ': 'subjunctive', 'JUS': 'jussive'}

def pgn(t):
    if not t or any(c not in '123MFSDP' for c in t) or t in ('P',): return None
    per = {'1': '1st person', '2': '2nd person', '3': '3rd person'}.get(t[0]) if t[0].isdigit() else None
    r = t[1:] if t[0].isdigit() else t
    gen = {'M': 'masculine', 'F': 'feminine'}.get(r[:1]) if r[:1] in 'MF' else None
    num = {'S': 'singular', 'D': 'dual', 'P': 'plural'}.get(r[-1:]) if r[-1:] in 'SDP' and (len(r) > 1 or r in 'SD' or per) else None
    out = [x for x in (per, gen, num) if x]
    return ' '.join(out) if out else None

def segment(pos, feats):
    f = feats.split('|'); kv = {x.split(':', 1)[0]: x.split(':', 1)[1] for x in f if ':' in x}; tags = [x for x in f if ':' not in x]
    pref, suff = 'PREF' in tags, 'SUFF' in tags
    tags = [t for t in tags if t not in ('PREF', 'SUFF')]
    lem = kv.get('LEM', '')
    if pos == 'V':
        bits = ['verb' + (f" (form {FORMS[int(kv['VF'])]})" if kv.get('VF', '').isdigit() and int(kv['VF']) < len(FORMS) else '')]
        if 'PERF' in tags: bits.append('perfect')
        if 'IMPF' in tags: bits.append('imperfect')
        if 'IMPV' in tags: bits.append('imperative')
        if 'PASS' in tags: bits.append('passive')
        if kv.get('MOOD') in MOOD: bits.append(MOOD[kv['MOOD']])
        p = next((pgn(t) for t in tags if pgn(t)), None)
        if p: bits.append(p)
        if kv.get('FAM'): bits.append(f"of the family of {kv['FAM']}")
        return ', '.join(bits)
    if pos == 'N':
        kind = next((NOUNISH[t] for t in tags if t in NOUNISH), 'noun')
        if 'ACT_PCPL' in tags: kind = 'active participle'
        if 'PASS_PCPL' in tags: kind = 'passive participle'
        if 'VN' in tags: kind = 'verbal noun'
        if 'PRON' in tags and suff: kind = 'attached pronoun'
        bits = [kind]
        if 'ADJ' in tags and kind != 'adjective': bits[0] += ' (adjective)'
        if kv.get('VF', '').isdigit() and int(kv['VF']) > 1 and kind in ('active participle', 'passive participle', 'verbal noun'): bits[0] += f" (form {FORMS[int(kv['VF'])]})"
        p = next((pgn(t) for t in tags if pgn(t)), None)
        if p: bits.append(p)
        c = next((CASE[t] for t in tags if t in CASE), None)
        if c: bits.append(c)
        if 'INDEF' in tags: bits.append('indefinite')
        return ', '.join(bits)
    # particle
    kind = next((PART[t] for t in tags if t in PART), 'particle')
    if kv.get('FAM'): kind += f" ({kv['FAM']} and its sisters)"
    return kind

def load(path):
    words = OrderedDict()
    for line in open(path, encoding='utf-8'):
        p = line.rstrip('\n').split('\t')
        if len(p) < 4 or not p[0][0].isdigit(): continue
        s, a, w, _ = p[0].split(':')
        words.setdefault(f'{s}:{a}:{w}', []).append((p[2], p[3]))
    out = {}
    for k, segs in words.items():
        parts = [segment(pos, f) for pos, f in segs]
        # put the stem first, prefixes and suffixes around it, e.g. "conjunction + verb (…) + attached pronoun"
        out[k] = ' + '.join(x for x in parts if x)
    return out

if __name__ == '__main__':
    import sys
    g = load(sys.argv[1])
    for k in sys.argv[2:]: print(k, '→', g.get(k))
