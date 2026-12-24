"""irab2txt.py: iʿrab books -> content/surahs/NNN/tafsir/KEY.txt (Arabic only, '### ayat' / '> segment').
   muyassar: QUL JSON {"s:a": {"text": html}} ; durr, darwish: Quranpedia dumps {"ayahs": [{surah, ayah, content:[{text}]}]}"""
import json, re, os, sys, html as H
sys.path.insert(0, '/home/claude/work')
ROOT = '/home/claude/tafsir-reader/content/surahs'
S = [1, 18, 93, 103, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]   # default; --surahs 67,17,… overrides

def norm(t):
    t = t.replace('\r', '\n')
    t = re.sub(r'<span class="hlt"><span class="qpc-hafs">﴿([^﴾]*)﴾</span></span>', r'{\1}', t)   # Muyassar: quoted Qur'an words
    t = re.sub(r'<span class="book-ayah[^"]*">﴿?([^<﴾]*)﴾?</span>', r'{\1}', t)
    t = re.sub(r'﴿([^﴾]{1,400})﴾', r'{\1}', t)
    t = re.sub(r"<table class='poem'>(.*?)</table>", lambda m: '\n' + ' … '.join(re.findall(r'<td>(.*?)</td>', m[1], re.S)) + '\n', t, flags=re.S)
    t = re.sub(r'<(?:br|/p|/div|/tr)\s*/?>', '\n', t); t = re.sub(r'<p[^>]*>', '\n', t)
    t = re.sub(r'<strong>\s*(.*?)\s*</strong>', r'\n\1\n', t, flags=re.S)
    t = re.sub(r'<[^>]+>', '', t); t = H.unescape(t)
    t = re.sub(r'[ \t]+', ' ', t)
    return [p.strip() for p in t.split('\n') if p.strip()]

from importlib import util
spec = util.spec_from_file_location('r2t', '/home/claude/work/raw2txt_lib.py')

def sentences(p):
    parts = re.split(r'(?<=[.؟!])\s+(?=\S)', p); out = []
    for s in parts:
        s = s.strip()
        while len(s) > 480:
            cut = max(s.rfind('، ', 0, 450), s.rfind('؛ ', 0, 450), s.rfind(', ', 0, 450))
            if cut < 200: cut = s.rfind(' ', 0, 420)
            if cut <= 0: break
            out.append(s[:cut + 1].strip()); s = s[cut + 1:].strip()
        if s: out.append(s)
    segs = []
    for s in out:
        if segs and (len(s) < 50 or len(segs[-1]) < 50) and len(segs[-1]) + len(s) < 480: segs[-1] += ' ' + s
        else: segs.append(s)
    return segs

HEAD = re.compile(r'^(?:اللغة|الإعراب|البلاغة|الفوائد|الفائدة|الفوائد البلاغية|إعراب|فائدة|المعنى|التفسير|الصرف)\s*:?$')
JUNKL = re.compile(r'^(?:\(\s*[\d٠-٩]+\s*\)\s*سورة.*|\[سورة.*\]|بِسْمِ اللَّهِ الرَّحْمنِ الرَّحِيمِ)$')
def blocks(lines, kind):
    # join short lines into paragraphs; new paragraph at a heading (Darwish) or at a «قوله» entry (Durr)
    out, cur = [], []
    for l in lines:
        if JUNKL.match(l): continue
        if kind == 'darwish' and HEAD.match(l):
            if cur: out.append(' '.join(cur)); cur = []
            out.append('— ' + l.rstrip(':') + ' —'); continue
        if kind == 'durr' and l.startswith('قوله') and cur: out.append(' '.join(cur)); cur = []
        cur.append(l)
        if kind == 'darwish' and len(' '.join(cur)) > 900: out.append(' '.join(cur)); cur = []
    if cur: out.append(' '.join(cur))
    return out
def paras_of(paras, short_items):
    res, cur = [], []
    for p in paras:
        segs = sentences(p)
        if short_items:                 # Muyassar: one word per paragraph line; group ~4 lines into a paragraph
            cur += segs
            if len(cur) >= 4: res.append(cur); cur = []
        else:
            for i in range(0, len(segs), 5): res.append(segs[i:i + 5])
    if cur: res.append(cur)
    return [r for r in res if r]

def load(kind, path):
    out = {}   # surah -> [(ayah, text)]
    d = json.load(open(path, encoding='utf-8'))
    if kind == 'muyassar':
        for k, v in d.items():
            s, a = map(int, k.split(':'))
            if s in S and isinstance(v, dict) and v.get('text'): out.setdefault(s, []).append((a, v['text']))
    else:
        for x in d['ayahs']:
            if x['surah'] in S:
                t = '\n'.join(c['text'] for c in x['content'] if c.get('text'))
                if t: out.setdefault(x['surah'], []).append((x['ayah'], t))
    return out

def write(key, kind, path, force=False):
    for s, ay in sorted(load(kind, path).items()):
        f = os.path.join(ROOT, f'{s:03d}', 'tafsir', key + '.txt')
        if os.path.exists(f) and not force: print('keep', f); continue
        secs = []
        for a, t in sorted(ay):
            if secs and secs[-1][1] == t: secs[-1][0].append(a); continue
            secs.append([[a], t])
        with open(f, 'w', encoding='utf-8') as o:
            for ayat, t in secs:
                o.write('### ' + ','.join(map(str, ayat)) + '\n')
                for pp in paras_of(norm(t) if kind == 'muyassar' else blocks(norm(t), kind), kind == 'muyassar'):
                    for x in pp: o.write('> ' + x + '\n')
                    o.write('\n')
        print('wrote', f, len(secs), 'sections')

if __name__ == '__main__':
    key, kind, path = sys.argv[1:4]
    for a in sys.argv[4:]:
        if a.startswith('--surahs='): S[:] = [int(x) for x in a.split('=', 1)[1].split(',')]
    write(key, kind, path, '--force' in sys.argv)
