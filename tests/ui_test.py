#!/usr/bin/env python3
"""Browser tests for the built site. Builds nothing: serve site/ first, then point this at it.

    python3 tools/build.py
    python3 -m http.server 8000 --directory site          # or any static server
    python3 tests/ui_test.py http://localhost:8000/

    # sites with real paths (Vercel-style rewrites; build with CT_ROUTING=path):
    python3 tests/ui_test.py https://your-site.vercel.app/ --path

Needs: pip install playwright && python3 -m playwright install chromium
Prints one line per check and exits 1 if any check failed. Screenshots go to /tmp/ui-test/.
"""
import json, os, sys, tempfile
from playwright.sync_api import sync_playwright

URL = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8000/').rstrip('/') + '/'
PATH = '--path' in sys.argv
SHOTS = '/tmp/ui-test'; os.makedirs(SHOTS, exist_ok=True)
FAILS, ERRS = [], []
def u(p): return URL + p if PATH else URL + '#/' + p
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name + (f'  ({info})' if info else ''))
    if not ok: FAILS.append(name)
def here(pg): return pg.url[len(URL):] if PATH else pg.url.split('#/', 1)[-1] if '#/' in pg.url else ''

QUIET = ''
def go(pg, url, wait=1400):   # open a page and close the first-visit notice if it shows
    pg.goto(url); pg.wait_for_timeout(wait)
    for d in pg.query_selector_all('dialog.firstv[open] form button'): d.click(); pg.wait_for_timeout(150)
def page(b, w=1360, h=900, layout='desk', theme='light', extra=''):
    ctx = b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True)
    ctx.add_init_script("if(!sessionStorage.getItem('t')){sessionStorage.setItem('t','1');" + QUIET +
                        f"localStorage.setItem('tafsir-reader', JSON.stringify({{v:2,layout:'{layout}',theme:'{theme}'}}));" + extra + "}")
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: ERRS.append(f'{layout}/{theme}/{w}: {e}'))
    pg.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and ERRS.append(f'console: {m.text}'))
    return ctx, pg

def urls(b):
    ctx, pg = page(b)
    cases = [('', ''), ('collections', 'collections'), ('collections/collected', 'collections/collected'), ('lecture/collected', 'collections/collected'), ('al-kahf/10', 'al-kahf/10'), ('kahf/10', 'al-kahf/10'), ('alkahf/10', 'al-kahf/10'), ('18/10', 'al-kahf/10'),
             ('al-kahf/10-16', 'al-kahf/10-16'), ('al-kahf/10/ibn-kathir', 'al-kahf/10/ibn-kathir'), ('al-kahf/10/kashshaf', 'al-kahf/10/zamakhshari'),
             ('al-kahf/10/compare', 'al-kahf/10/compare'), ('al-kahf/10/compare/tabari,qurtubi', 'al-kahf/10/compare/tabari,qurtubi'),
             ('al-kahf/10/topics', 'al-kahf/10/topics'), ('al-kahf/10/words', 'al-kahf/10/words'), ('baqara/255', 'al-baqarah/255'),
             ('al-i-imran/7', 'al-imran/7'), ('al-nas/1', 'an-nas/1'), ('AL-MULK/2', 'al-mulk/2'), ('root/كهف', 'root/k-h-f'), ('root/k-t-b', 'root/k-t-b'),
             ('topics', 'topics'), ('sources', 'sources'), ('sources/zamakhshari', 'sources/zamakhshari'), ('settings', 'settings'), ('search/Dajjal', 'search/Dajjal')]
    for p, want in cases:
        go(pg, u(p), 1400)
        check(f'URL /{p}', here(pg) == want, f'got /{here(pg)}')
    go(pg, u('nonsense/5'), 1000); check('unknown URL shows not found', 'not found' in pg.title().lower())
    go(pg, URL + '#/67/2/tabari', 1500); check('old #/67/2/tabari link', here(pg) == 'al-mulk/2/tabari', here(pg))
    go(pg, u('al-kahf/10'), 1500); check('title per page', pg.title().startswith('Al-Kahf 18:10'), pg.title())
    pg.click('#next'); pg.wait_for_timeout(500); check('next ayah pushes URL', here(pg) == 'al-kahf/11', here(pg))
    pg.click('#mode [data-v=compare]'); pg.wait_for_timeout(600); check('mode pushes URL', here(pg).startswith('al-kahf/11/compare'), here(pg))
    pg.go_back(); pg.wait_for_timeout(700); check('back', here(pg) == 'al-kahf/11', here(pg))
    pg.go_back(); pg.wait_for_timeout(700); check('back again', here(pg) == 'al-kahf/10', here(pg))
    pg.go_forward(); pg.wait_for_timeout(700); check('forward', here(pg) == 'al-kahf/11', here(pg))
    ctx.close()

def layouts(b):
    for layout in ['desk', 'focus', 'folio', 'classic']:
        for theme in ['light', 'dark']:
            ctx, pg = page(b, layout=layout, theme=theme)
            go(pg, u('al-kahf/10/ibn-kathir'), 1800)
            check(f'{layout}/{theme} reads', pg.query_selector('article .row') is not None)
            pg.screenshot(path=f'{SHOTS}/{layout}-{theme}.png')
            tap_row(pg, 'article .row[data-k="1"]'); pg.click('#clipbar [data-ca=note]'); pg.wait_for_timeout(300)
            check(f'{layout}/{theme} passage note editor', pg.query_selector('article textarea[data-pnk]') is not None)
            go(pg, u('collections/collected'), 1200); check(f'{layout}/{theme} collection page', pg.query_selector('.colp') is not None)
            pg.screenshot(path=f'{SHOTS}/{layout}-{theme}-collection.png'); ctx.close()
    ctx, pg = page(b, w=390, h=844, layout='focus', theme='dark')
    go(pg, u('al-kahf/10/ibn-kathir'), 1800)
    check('phone width: no sideways scroll', pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
    pg.screenshot(path=f'{SHOTS}/phone.png')
    go(pg, u('collections'), 1200); check('phone: collections page fits', pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
    pg.screenshot(path=f'{SHOTS}/phone-collections.png'); ctx.close()

def lecture_flow(b):
    ctx, pg = page(b)
    go(pg, u('al-kahf/1/ibn-kathir'), 2000)
    row = 'article .row[data-k="1"]'
    pg.eval_on_selector(row, 'e => e.scrollIntoView({block: "center"})'); pg.wait_for_timeout(400); pg.click(row); pg.wait_for_timeout(300)
    pg.click('#clipbar [data-ca=collect]'); pg.wait_for_timeout(300)
    lec = pg.evaluate("JSON.parse(localStorage.getItem('ct-lectures'))")
    ib = next((l for l in lec['list'] if l['id'] == 'collected'), {'clips': []})
    c = ib['clips'][-1] if ib['clips'] else {}
    check('collect stores a reference, not a copy', bool(c.get('ref', {}).get('t')) and 'en' not in c and bool(c.get('srcHash')), json.dumps(c.get('ref')))
    pg.click('#lecBtn'); pg.wait_for_timeout(300)
    go(pg, u('lecture'), 1500)
    if pg.query_selector('[data-inb]'): pg.click('[data-inb]'); pg.wait_for_timeout(500)
    lec = pg.evaluate("JSON.parse(localStorage.getItem('ct-lectures'))")
    cur = lec['list'][lec['cur']]
    check('item moved from Collected into the lecture', any(x.get('ref') == c.get('ref') for x in cur['clips']))
    pg.click('#lecPresent'); pg.wait_for_timeout(800)
    txt = pg.inner_text('#present') if pg.query_selector('#present .pp') else ''
    check('presenter opens and reads the item through its reference', '/ ' in txt and len(txt) > 40)
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(200); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    check('Esc leaves the presenter', pg.eval_on_selector('#present', 'e => e.hidden'))
    pg.click('.xmenu summary')
    try:
        with pg.expect_download(timeout=40000) as dl: pg.click('#lecPptx')
        f = os.path.join(tempfile.gettempdir(), 'ui-test.pptx'); dl.value.save_as(f)
        check('PowerPoint export produces a file', os.path.getsize(f) > 10000, f'{os.path.getsize(f)} bytes')
    except Exception as e: check('PowerPoint export produces a file', False, str(e)[:80])
    ctx.close()

def offline(b):
    if not (URL.startswith('https:') or '//localhost' in URL or '//127.0.0.1' in URL):
        print('SKIP offline (service workers need https or localhost)'); return
    ctx, pg = page(b)
    go(pg, u('al-mulk/1'), 2500); pg.reload(); pg.wait_for_timeout(2000)
    if not pg.evaluate('!!navigator.serviceWorker && !!navigator.serviceWorker.controller'): print('SKIP offline (no service worker here)'); ctx.close(); return
    pg.click('#setBtn'); pg.wait_for_timeout(800)
    pg.eval_on_selector('#offSave', 'e => e.scrollIntoView()'); pg.click('#offSave'); pg.wait_for_timeout(8000)
    check('save a surah offline', '67' in (pg.evaluate("localStorage.getItem('ct-offline')") or ''))
    pg.keyboard.press('Escape'); ctx.set_offline(True)
    go(pg, u('al-mulk/2/tabari'), 2500)
    check('saved surah opens offline', pg.query_selector('article .row') is not None)
    check('offline badge shows', not pg.eval_on_selector('#offB', 'e => e.hidden'))
    ctx.set_offline(False); go(pg, u('al-mulk/1'), 1500); pg.click('#setBtn'); pg.wait_for_timeout(800)
    pg.click('[data-offrm="67"]'); pg.wait_for_timeout(800)
    check('remove a saved surah', '67' not in (pg.evaluate("localStorage.getItem('ct-offline')") or ''))
    ctx.close()

def tap_row(pg, sel):   # tap a tafsir sentence so the clip bar opens
    pg.eval_on_selector(sel, 'e => e.scrollIntoView({block: "center"})'); pg.wait_for_timeout(400); pg.click(sel); pg.wait_for_timeout(300)
    if pg.eval_on_selector('#clipbar', 'e => e.hidden'): pg.click(sel); pg.wait_for_timeout(300)

def lists(pg): return pg.evaluate("JSON.parse(localStorage.getItem('ct-lectures'))")['list']

def overview_gone(b):
    ctx, pg = page(b)
    go(pg, u('al-mulk/2'), 1800); pg.click('#studyBtn'); pg.wait_for_timeout(500)
    tabs = pg.eval_on_selector_all('#study [data-st]', 'e => e.map(x => x.dataset.st + " " + x.textContent)')
    check('no "agree and differ" overview tab', not any('overview' in x.lower() for x in tabs), ', '.join(tabs))
    cat = pg.evaluate("fetch('data/catalog.json').then(r => r.json())")
    check('catalog has no overview flag', not any(s.get('overview') for s in cat['surahs']))
    check('no overview data file', pg.evaluate("fetch('data/067/overview.json').then(r => r.status)") == 404)
    check('no overview text on the page', 'agree and differ' not in pg.content().lower())
    ctx.close()

def collections_flow(b):
    ctx, pg = page(b)
    go(pg, u('collections'), 1500)
    check('/collections page', pg.query_selector('#colNew') is not None and here(pg) == 'collections', here(pg))
    pg.fill('#colNewName', 'Sabr test'); pg.click('#colNew button'); pg.wait_for_timeout(800)
    check('create a collection opens /collections/<slug>', here(pg) == 'collections/sabr-test', here(pg))
    go(pg, u('al-kahf/1/ibn-kathir'), 2000)
    tap_row(pg, 'article .row[data-k="1"]')
    pg.click('#clipbar [data-ca=colpick]'); pg.wait_for_timeout(300)
    pg.click('#pop button:has-text("Sabr test")'); pg.wait_for_timeout(400)
    col = next((l for l in lists(pg) if l['title'] == 'Sabr test'), {'clips': []})
    c = col['clips'][0] if col['clips'] else {}
    check('collect into a named collection stores a reference', bool(c.get('ref', {}).get('t')) and 'en' not in c, json.dumps(c.get('ref')))
    tap_row(pg, 'article .row[data-k="2"]')
    check('Collect remembers the last collection', 'Sabr test' in pg.inner_text('#clipbar [data-ca=collect]'))
    pg.click('#clipbar [data-ca=collect]'); pg.wait_for_timeout(400)
    go(pg, u('collections/sabr-test'), 1800)
    check('/collections/<slug> shows the items', len(pg.query_selector_all('.colitems > .clip')) == 2)
    pg.select_option('select[data-ccp="0"]', 'collected'); pg.wait_for_timeout(500)
    inb = next(l for l in lists(pg) if l['id'] == 'collected')
    check('copy to another collection (still a reference)', any(x.get('ref') == c.get('ref') for x in inb['clips']) and len(next(l for l in lists(pg) if l['title'] == 'Sabr test')['clips']) == 2)
    pg.select_option('select[data-cmv="1"]', 'collected'); pg.wait_for_timeout(500)
    check('move to another collection', len(next(l for l in lists(pg) if l['title'] == 'Sabr test')['clips']) == 1)
    pg.fill('#colTitle', 'Patience'); pg.wait_for_timeout(400)
    check('rename a collection (URL follows)', any(l['title'] == 'Patience' for l in lists(pg)) and here(pg) == 'collections/patience', here(pg))
    go(pg, u('collections/patience'), 1500); check('renamed collection URL loads', 'Patience' in pg.title(), pg.title())
    ctx.close()

def passage_note(b):
    ctx, pg = page(b)
    go(pg, u('al-kahf/1/ibn-kathir'), 2000)
    tap_row(pg, 'article .row[data-k="3"]')
    pg.click('#clipbar [data-ca=note]'); pg.wait_for_timeout(400)
    pg.fill('article textarea[data-pnk]', 'My test note on this passage'); pg.wait_for_timeout(300)
    pg.reload(); pg.wait_for_timeout(2500)
    check('passage note persists after reload (marker on the row)', pg.query_selector('article .row[data-k="3"] .pnm') is not None)
    pg.click('#studyBtn'); pg.wait_for_timeout(400); pg.click('#study [data-st=notes]'); pg.wait_for_timeout(500)
    vals = pg.eval_on_selector_all('#study textarea[data-pnk]', 'e => e.map(x => x.value)')
    check('passage note shows in Study > My notes', 'My test note on this passage' in vals, str(vals))
    ctx.close()

def backlinks(b):
    ctx, pg = page(b)
    go(pg, u('al-kahf/1/ibn-kathir'), 2000)
    tap_row(pg, 'article .row[data-k="4"]')
    pg.click('#clipbar [data-ca=add]'); pg.wait_for_timeout(600)
    line = pg.inner_text('article .row[data-k="4"] .usedin') if pg.query_selector('article .row[data-k="4"] .usedin') else ''
    check('backlink "Used in" appears on the row', 'Used in' in line, line)
    if pg.query_selector('article .row[data-k="4"] .usedin .bl'):
        pg.click('article .row[data-k="4"] .usedin .bl'); pg.wait_for_timeout(1500)
        check('backlink opens the lecture', here(pg).startswith('lecture/'), here(pg))
    ctx.close()

with sync_playwright() as p:
    b = p.chromium.launch()
    for t in (urls, layouts, lecture_flow, overview_gone, collections_flow, passage_note, backlinks, offline):
        try: t(b)
        except Exception as e: check(t.__name__ + ' ran', False, str(e)[:160])
    b.close()
check('no page errors', not ERRS, '; '.join(ERRS[:5]))
print(f'\n{len(FAILS)} failed' if FAILS else '\nall passed')
sys.exit(1 if FAILS else 0)
