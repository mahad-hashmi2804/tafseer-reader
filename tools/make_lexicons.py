#!/usr/bin/env python3
"""Copy the parsed classical lexicons into content/shared/lexicons/<key>/entries.json (Qurʾanic roots only).

    python3 tools/lexicons/parse_<key>.py     # optional: re-parse from the OpenITI files (see tools/lexicons/)
    python3 tools/make_lexicons.py [parsed-dir]

The parsed files come from tools/lexicons/parse_*.py (default folder: $LEX_OUT or
/home/claude/work/lexicons/parsed-fixed). This step only tidies them:
  * entries with no text are dropped, and so are scraps under 40 characters when the root has a real entry;
  * every root keeps its entries in book order, each with headword, volume/page (start and end) and `via`
    when the text is the entry of another root (e.g. رضو is treated under رضي);
  * the file is written one root per line, so changes show up as small diffs.
The build (tools/lexicon_build.py) turns these into the per-root files the site loads.
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = next((a for a in sys.argv[1:] if not a.startswith('-')), os.environ.get('LEX_OUT', '/home/claude/work/lexicons/parsed-fixed'))
DST = os.path.join(ROOT, 'content', 'shared', 'lexicons')
KEYS = ['maqayis', 'mufradat', 'umda', 'lisan', 'taj']


def main():
    for key in KEYS:
        d = json.load(open(os.path.join(SRC, key + '.json'), encoding='utf-8'))
        out, dropped = {}, 0
        for root, v in sorted(d['roots'].items()):
            es = [e for e in v['entries'] if len(e['text'].strip()) >= 5]
            if any(len(e['text']) >= 40 for e in es):
                es = [e for e in es if len(e['text']) >= 40]
            dropped += len(v['entries']) - len(es)
            if es:
                out[root] = [{k: e[k] for k in ('head', 'vol', 'page', 'vol_end', 'page_end', 'text', 'via') if k in e} for e in es]
        os.makedirs(os.path.join(DST, key), exist_ok=True)
        with open(os.path.join(DST, key, 'entries.json'), 'w', encoding='utf-8') as f:
            f.write('{\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) + ': ' + json.dumps(es, ensure_ascii=False) for r, es in out.items()) + '\n}\n')
        meta = {'parsed': d['meta'], 'stats': d['stats'], 'missing_quran_roots': d['missing_quran_roots']}
        with open(os.path.join(DST, key, 'parsed-meta.json'), 'w', encoding='utf-8') as f:
            json.dump(meta, f, ensure_ascii=False, indent=1)
        n = sum(len(x) for x in out.values()); c = sum(len(e['text']) for x in out.values() for e in x)
        print(f'{key}: {len(out)} roots, {n} entries, {c:,} characters ({dropped} empty or scrap entries dropped)')


if __name__ == '__main__':
    main()
