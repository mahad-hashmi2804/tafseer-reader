#!/usr/bin/env python3
"""Create the folder and starter files for a new surah.

    python3 tools/new_surah.py 19

Creates content/surahs/019/ with surah.json, an ayat.txt with one
numbered line per ayah to fill in, and empty tafsir/ and notes/ folders.
Nothing is published until ayat.txt has the ayah text; tafsir files can be
added one at a time (Arabic first; English can follow later).
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def main():
    if len(sys.argv) != 2 or not sys.argv[1].isdigit():
        sys.exit(__doc__)
    n = int(sys.argv[1])
    surahs = json.load(open(os.path.join(ROOT, 'config', 'surahs.json'), encoding='utf-8'))
    s = next((x for x in surahs if x['n'] == n), None)
    if not s: sys.exit('Surah number must be 1–114.')
    d = os.path.join(ROOT, 'content', 'surahs', f'{n:03d}')
    if os.path.exists(d): sys.exit(f'{d} already exists.')
    os.makedirs(os.path.join(d, 'tafsir')); os.makedirs(os.path.join(d, 'notes'))
    json.dump({'number': n, 'ruku': [], 'notes': ''}, open(os.path.join(d, 'surah.json'), 'w', encoding='utf-8'), indent=2)
    with open(os.path.join(d, 'ayat.txt'), 'w', encoding='utf-8') as f:
        f.write('# n | Arabic (Uthmani) | English translation\n')
        for i in range(1, s['ayat'] + 1): f.write(f'{i}||\n')
    open(os.path.join(d, 'topics.txt'), 'w').close()
    print(f'Created {os.path.relpath(d, ROOT)} for {s["name"]} ({s["ayat"]} ayat).')
    print('Next: fill in ayat.txt, add rukuʿ ends to surah.json, then add tafsir/KEY.txt files.')

main()
