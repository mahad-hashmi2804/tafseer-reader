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
def u(p, tour=False):   # ?notour=1 keeps the onboarding tours out of the way, except in the tour tests
    q = '' if tour else '?notour=1'
    return URL + p + q if PATH else URL + q + '#/' + p
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name + (f'  ({info})' if info else ''))
    if not ok: FAILS.append(name)
def here(pg): return pg.url[len(URL):].split('?')[0] if PATH else pg.url.split('#/', 1)[-1] if '#/' in pg.url else ''

QUIET = ''
def go(pg, url, wait=1400):   # open a page and close the first-visit notice if it shows
    pg.goto(url); pg.wait_for_timeout(wait)
    for d in pg.query_selector_all('dialog.firstv[open] form button'): d.click(); pg.wait_for_timeout(150)
def page(b, w=1360, h=900, layout='desk', theme='light', extra='', touch=False):
    ctx = b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True, is_mobile=touch, has_touch=touch)
    ctx.add_init_script("if(!sessionStorage.getItem('t')){sessionStorage.setItem('t','1');" + QUIET +
                        f"localStorage.setItem('tafsir-reader', JSON.stringify({{v:2,layout:'{layout}',theme:'{theme}'}}));" + extra + "}")
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: ERRS.append(f'{layout}/{theme}/{w}: {e}'))
    pg.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and ERRS.append(f'console: {m.text}'))
    return ctx, pg

def urls(b):
    ctx, pg = page(b)
    cases = [('', ''), ('collections', 'collections'), ('collections/saved', 'collections/saved'), ('collections/collected', 'collections/saved'), ('lecture/collected', 'collections/saved'), ('al-kahf/10', 'al-kahf/10'), ('kahf/10', 'al-kahf/10'), ('alkahf/10', 'al-kahf/10'), ('18/10', 'al-kahf/10'),
             ('al-kahf/10-16', 'al-kahf/10-16'), ('al-kahf/10/ibn-kathir', 'al-kahf/10/ibn-kathir'), ('al-kahf/10/kashshaf', 'al-kahf/10/zamakhshari'),
             ('al-kahf/10/compare', 'al-kahf/10/compare'), ('al-kahf/10/compare/tabari,qurtubi', 'al-kahf/10/compare/tabari,qurtubi'),
             ('al-kahf/10/topics', 'al-kahf/10/topics'), ('al-kahf/10/words', 'al-kahf/10/words'), ('baqara/255', 'al-baqarah/255'),
             ('al-i-imran/7', 'al-imran/7'), ('al-nas/1', 'an-nas/1'), ('AL-MULK/2', 'al-mulk/2'), ('root/كهف', 'root/k-h-f'), ('root/k-t-b', 'root/k-t-b'),
             ('topics', 'topics'), ('sources', 'sources'), ('sources/zamakhshari', 'sources/zamakhshari'), ('settings', 'settings'), ('search/Dajjal', 'search/Dajjal')]
    for p, want in cases:
        go(pg, u(p), 1400)
        check(f'URL /{p}', here(pg) == want, f'got /{here(pg)}')
    go(pg, u('nonsense/5'), 1000); check('unknown URL shows not found', 'not found' in pg.title().lower())
    go(pg, (URL + '?notour=1#/67/2/tabari') if not PATH else URL + '#/67/2/tabari', 1500); check('old #/67/2/tabari link', here(pg) == 'al-mulk/2/tabari', here(pg))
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
            go(pg, u('collections/saved'), 1200); check(f'{layout}/{theme} collection page', pg.query_selector('.colp') is not None)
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
    pg.click('#setBtn'); pg.wait_for_timeout(800); more_settings(pg)
    pg.eval_on_selector('#offSave', 'e => e.scrollIntoView()'); pg.click('#offSave'); pg.wait_for_timeout(8000)
    check('save a surah offline', '67' in (pg.evaluate("localStorage.getItem('ct-offline')") or ''))
    pg.keyboard.press('Escape'); ctx.set_offline(True)
    go(pg, u('al-mulk/2/tabari'), 2500)
    check('saved surah opens offline', pg.query_selector('article .row') is not None)
    check('offline badge shows', not pg.eval_on_selector('#offB', 'e => e.hidden'))
    ctx.set_offline(False); go(pg, u('al-mulk/1'), 1500); pg.click('#setBtn'); pg.wait_for_timeout(800); more_settings(pg)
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
    check('Save remembers the last collection', 'Sabr test' in pg.inner_text('#clipbar [data-ca=collect]'))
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

def touch_drag(ctx, pg, pts):   # a real touch gesture (touchstart, moves, touchend) through the DevTools protocol
    cdp = ctx.new_cdp_session(pg)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': pts[0][0], 'y': pts[0][1]}]})
    for x, y in pts[1:]: cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y}]}); pg.wait_for_timeout(15)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
def line(a, b, n=10): return [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1)]
MAIN = ['', 'al-kahf/10', 'al-kahf/10/ibn-kathir', 'al-kahf/10/compare', 'al-kahf/10/topics', 'al-kahf/10-16', 'lecture', 'collections', 'collections/saved',
        'root/k-h-f', 'root', 'sources', 'sources/tabari', 'topics', 'settings', 'search/Dajjal', 'help', 'help/reading-an-ayah']

def phone(b):
    for w, h, layout, theme in [(360, 740, 'desk', 'dark'), (390, 844, 'focus', 'light'), (430, 932, 'folio', 'dark')]:
        ctx, pg = page(b, w, h, layout, theme, touch=True)
        wide = []
        for p in MAIN:
            go(pg, u(p), 1100)
            if pg.evaluate('document.documentElement.scrollWidth > innerWidth + 1'): wide.append(p)
        check(f'phone {w}: no sideways scroll on the main pages', not wide, ', '.join(wide))
        go(pg, u('al-kahf/10'), 1500)
        check(f'phone {w}: top bar and tabs show', pg.is_visible('#ptop') and pg.is_visible('#ptabs') and not pg.is_visible('header .top'))
        pg.tap('[data-ptab=comm]'); pg.wait_for_timeout(700)
        check(f'phone {w}: Commentary tab', here(pg).startswith('al-kahf/10/') and pg.query_selector('article .row') is not None, here(pg))
        pg.tap('#mode [data-v=compare]'); pg.wait_for_timeout(800)
        check(f'phone {w}: compare shows one work at a time', pg.query_selector('.pcone') is not None and pg.query_selector('.ptab') is None and here(pg).startswith('al-kahf/10/compare'), here(pg))
        pg.tap('[data-ptab=read]'); pg.wait_for_timeout(500)
        check(f'phone {w}: Read tab', here(pg) == 'al-kahf/10' and pg.is_visible('#ayahAr'), here(pg))
        pg.tap('#pLoc'); pg.wait_for_timeout(400); pg.fill('#plq', 'mulk'); pg.wait_for_timeout(200); pg.tap('#plList [data-pls]'); pg.wait_for_timeout(300); pg.tap('[data-plgo="67:3"]'); pg.wait_for_timeout(1500)
        check(f'phone {w}: location picker', here(pg) == 'al-mulk/3', here(pg))
        touch_drag(ctx, pg, line((40, 220), (w - 40, 225), 6)); pg.wait_for_timeout(700)
        check(f'phone {w}: swipe to the next ayah', here(pg) == 'al-mulk/4', here(pg))
        pg.tap('[data-ptab=more]'); pg.wait_for_timeout(400)
        check(f'phone {w}: More sheet', pg.is_visible('#psheet .pmore'))
        pg.go_back(); pg.wait_for_timeout(500)
        check(f'phone {w}: back closes a sheet and stays on the page', pg.is_hidden('#psheet') and here(pg) == 'al-mulk/4', here(pg))
        ctx.close()
    ctx, pg = page(b, 390, 844, 'classic', 'light', touch=True)
    go(pg, u('al-kahf/1/ibn-kathir'), 2000)
    for k in (1, 2, 3):
        r = f'article .row[data-k="{k}"]'; pg.eval_on_selector(r, 'e => e.scrollIntoView({block: "center"})'); pg.wait_for_timeout(300); pg.tap(r); pg.wait_for_timeout(400)
        if k == 1: check('phone: tapping a sentence opens the action sheet', pg.evaluate("(() => { const c = document.querySelector('#clipbar'); const r = c.getBoundingClientRect(); return !c.hidden && r.bottom >= innerHeight - 2 && r.width >= document.documentElement.clientWidth - 2 && [...c.querySelectorAll('[data-ca]')].every(x => x.getBoundingClientRect().height >= 44); })()"))
        pg.tap('#clipbar [data-ca=add]'); pg.wait_for_timeout(500)
    pg.tap('[data-ptab=study]'); pg.wait_for_timeout(500)
    check('phone: Study sheet opens', pg.is_visible('#study'))
    pg.go_back(); pg.wait_for_timeout(500)
    check('phone: back closes the Study sheet', pg.is_hidden('#study') and here(pg).startswith('al-kahf/1'), here(pg))
    pg.tap('[data-ptab=lecture]'); pg.wait_for_timeout(1200)
    check('phone: Lecture tab opens the planner', here(pg).startswith('lecture/') and pg.query_selector('.plec') is not None, here(pg))
    segs = lambda: pg.evaluate("(() => { const L = JSON.parse(localStorage.getItem('ct-lectures')); return L.list[L.cur].clips.map(c => c.ref && c.ref.seg); })()")
    before = segs()
    a = pg.eval_on_selector('.pclips > li:nth-child(1) .pdrag', 'e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }')
    z = pg.eval_on_selector('.pclips > li:nth-child(3)', 'e => { const r = e.getBoundingClientRect(); return [r.x + 20, r.y + r.height - 6]; }')
    touch_drag(ctx, pg, line(a, (a[0], z[1]))); pg.wait_for_timeout(900)
    after = segs()
    check('phone: reorder lecture items by touch', after != before and sorted(after) == sorted(before) and after[-1] == before[0], f'{before} -> {after}')
    pg.mouse.click(5, 300); pg.wait_for_timeout(300)   # a neutral click: Chromium drops the first tap after a synthetic touch drag
    pg.tap('#lecPresent'); pg.wait_for_timeout(800)
    n0 = pg.inner_text('#present .ppn') if pg.query_selector('#present .ppn') else ''
    touch_drag(ctx, pg, line((330, 400), (40, 405), 6)); pg.wait_for_timeout(500)
    n1 = pg.inner_text('#present .ppn') if pg.query_selector('#present .ppn') else ''
    check('phone: presenter swipe moves to the next slide', n0.startswith('1 /') and n1.startswith('2 /'), f'{n0} -> {n1}')
    pg.tap('#ppNotes'); pg.wait_for_timeout(300); check('phone: presenter notes toggle', pg.query_selector('#present .ppnotes') is not None)
    pg.tap('#presX'); pg.wait_for_timeout(300)
    ctx.close()

def help_pages(b):
    ctx, pg = page(b)
    go(pg, u('help'), 1500)
    check('/help loads the contents', pg.query_selector('.helpp .htoc') is not None and here(pg) == 'help', here(pg))
    H = pg.evaluate("fetch('data/help.json').then(r => r.json())")
    T = {t['slug']: t for t in H['topics']}
    check('manual has its 18 topics', len(T) == 18, str(len(T)))
    bad = []
    for slug, t in T.items():
        go(pg, u('help/' + slug), 700)
        h1 = pg.inner_text('.harticle h1') if pg.query_selector('.harticle h1') else ''
        if h1 != t['title'] or here(pg) != 'help/' + slug: bad.append(slug)
    check('every help topic loads by its address', not bad, ', '.join(bad))
    go(pg, u('help'), 1000); pg.fill('#helpQ', 'canva'); pg.wait_for_timeout(300)
    res = pg.inner_text('#helpRes')
    check('help search finds a topic', 'Presenting' in res, res[:60].replace('\n', ' '))
    pg.fill('#helpQ', 'writing space'); pg.wait_for_timeout(300)
    check('help search ranks the right topic', 'Planning a lecture' in pg.inner_text('#helpRes'))
    import re as _re
    broken, site = [], set()
    for slug, t in T.items():
        for r in t['related']:
            if r not in T: broken.append(f'{slug} -> related {r}')
        for href in _re.findall(r'href="/([^"]*)"', t['html']):
            if href.startswith('help/'):
                parts = href.split('/')
                if parts[1] not in T or (len(parts) > 2 and f'id="h-{parts[2]}"' not in T[parts[1]]['html']): broken.append(f'{slug} -> /{href}')
            else: site.add(href)
    for href in sorted(site):
        go(pg, u(href), 900)
        if 'not found' in pg.title().lower(): broken.append('/' + href)
    check('every internal help link resolves', not broken, ', '.join(broken[:6]))
    go(pg, u('help/commentaries'), 1000)
    pg.click('.hbody a[href*="collecting"]'); pg.wait_for_timeout(700)
    check('a link inside a topic opens that topic', here(pg) == 'help/collecting', here(pg))
    go(pg, u('lecture'), 1300); pg.click('.lptop .hq'); pg.wait_for_timeout(800)
    check('contextual ? opens help in a side sheet without leaving the page', pg.is_visible('#helpDlg') and 'Planning' in pg.inner_text('#helpDlg h2') and here(pg).startswith('lecture'), here(pg))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    go(pg, u('al-kahf/10/compare'), 1500); pg.click('.cmphead .hq'); pg.wait_for_timeout(800)
    check('Compare ? opens the Compare section', pg.is_visible('#helpDlg') and here(pg).startswith('al-kahf/10/compare'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    go(pg, u('al-kahf/10'), 1200); pg.keyboard.press('?'); pg.wait_for_timeout(800)
    check('the ? key opens the manual', here(pg) == 'help', here(pg))
    pg.click('#helpBack'); pg.wait_for_timeout(800); check('Back to where you were', here(pg) == 'al-kahf/10', here(pg))
    pg.click('#setBtn'); pg.wait_for_timeout(500); more_settings(pg)
    check('Settings has a Help section', 'Replay the welcome tour' in pg.inner_text('#setDlg'))
    ctx.close()

def run_tour(pg, limit=25):   # press Next until the tour ends; returns the number of steps seen
    n = 0
    while pg.query_selector('#tourL') and n < limit:
        pg.wait_for_function('!document.querySelector("#tourL") || !document.querySelector("#tourL").classList.contains("tour-wait")', timeout=10000)
        if not pg.query_selector('#tourL'): break
        try: pg.click('#tourNext' if pg.is_visible('#tourNext') else '#tourSkipStep', timeout=8000)
        except Exception as e: pg.screenshot(path=f'{SHOTS}/tour-stuck.png'); raise
        pg.wait_for_timeout(450); n += 1
    return n

def tour_wait(pg):
    try: pg.wait_for_function('!document.querySelector("#tourL") || !document.querySelector("#tourL").classList.contains("tour-wait")', timeout=10000)
    except Exception: pass
def tour_title(pg): return pg.inner_text('#tourT') if pg.query_selector('#tourL') else ''
def start_offer(pg):   # the welcome card: tours never start by themselves
    if pg.query_selector('#tourOffer [data-tofs]'): pg.click('#tourOffer [data-tofs]'); pg.wait_for_timeout(900); tour_wait(pg); return True
    return False

def tours(b):
    for layout, w, h, touch in [('desk', 1360, 900, False), ('focus', 1360, 900, False), ('folio', 1360, 900, False), ('classic', 1360, 900, False), ('focus', 390, 844, True), ('desk', 1024, 768, False)]:
        ctx, pg = page(b, w, h, layout, 'dark' if layout == 'folio' else 'light', touch=touch)
        n0 = len(ERRS)
        go(pg, u('al-kahf/10/ibn-kathir', tour=True), 1500); pg.wait_for_timeout(2200)
        offered = pg.query_selector('#tourOffer [data-tofs]') is not None
        check(f'welcome tour is offered, not started ({layout} {w}px)', offered and pg.query_selector('#tourL') is None)
        start_offer(pg); started = pg.query_selector('#tourL') is not None
        n = run_tour(pg)
        check(f'welcome tour runs start to finish ({layout} {w}px)', started and n >= 4 and pg.query_selector('#tourL') is None and len(ERRS) == n0, f'{n} steps')
        check(f'welcome tour stays on the page ({layout} {w}px)', here(pg) == 'al-kahf/10/ibn-kathir', here(pg))
        ctx.close()
    ctx, pg = page(b)
    go(pg, u('al-kahf/10', tour=True), 1500); pg.wait_for_timeout(2200)
    if pg.query_selector('#tourOffer [data-tofx]'): pg.click('#tourOffer [data-tofx]'); pg.wait_for_timeout(400)
    check('"Not now" closes the welcome card', pg.query_selector('#tourOffer') is None and pg.query_selector('#tourL') is None)
    pg.reload(); pg.wait_for_timeout(2800)
    check('the welcome card does not come back after reload', pg.query_selector('#tourOffer') is None and 'declined' in (pg.evaluate("localStorage.getItem('ct-tours')") or ''))
    pg.click('#setBtn'); pg.wait_for_timeout(500); more_settings(pg); pg.click('#setDlg [data-tour=welcome]'); pg.wait_for_timeout(1500)
    check('Settings › Help › Replay starts the welcome tour', pg.query_selector('#tourL') is not None)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(500); check('Esc ends a tour', pg.query_selector('#tourL') is None)
    go(pg, u('sources', tour=True), 1200); pg.wait_for_timeout(1000)
    check('the welcome tour never moves you to another page', here(pg) == 'sources')
    ctx.close()
    for touch, w, h in [(False, 1360, 900), (True, 390, 844)]:
        c2, p2 = page(b, w, h, 'desk', 'light', touch=touch, extra="localStorage.setItem('ct-tours', JSON.stringify({seen: {welcome: 'done'}}));")
        go(p2, u('al-kahf/1/ibn-kathir'), 1500)   # something in the lecture, so the presenter tour has slides
        tap_row(p2, 'article .row[data-k="1"]')
        if p2.query_selector('#clipbar [data-ca=add]') and p2.is_visible('#clipbar [data-ca=add]'): p2.click('#clipbar [data-ca=add]'); p2.wait_for_timeout(400)
        for name in ['compare', 'planner', 'collections', 'presenter', 'root']:
            go(p2, u('sources'), 1000); p2.goto(u('tour/' + name, tour=True)); p2.wait_for_timeout(2500); tour_wait(p2)
            gate = p2.query_selector('#tourL') is not None and p2.inner_text('#tourNext') == 'Open it'
            n = run_tour(p2)
            check(f'{name} tour asks before opening its area, then runs ({w}px)', gate and n >= 3 and p2.query_selector('#tourL') is None, f'{n} steps')
            check(f'{name} tour returns you where you were ({w}px)', here(p2) == ('' if PATH else 'sources') and p2.query_selector('#present .pp') is None, here(p2))
        c2.close()
    c3, p3 = page(b, extra="localStorage.setItem('ct-tours', JSON.stringify({seen: {welcome: 'done'}}));")
    go(p3, u('al-kahf/10/compare', tour=True), 1500); p3.wait_for_timeout(1500)
    chip = p3.query_selector('#tourOffer [data-tofs=compare]') is not None
    check('an area offers its tour with a "Show me how" chip, and does not start it', chip and p3.query_selector('#tourL') is None)
    if chip: p3.click('#tourOffer [data-tofs=compare]'); p3.wait_for_timeout(1200); tour_wait(p3)
    check('the chip starts the area tour', p3.query_selector('#tourL') is not None and 'Choose the tafsirs' in tour_title(p3), tour_title(p3))
    if p3.query_selector('#tourOff'): p3.check('#tourOff'); p3.click('#tourSkip'); p3.wait_for_timeout(400)
    go(p3, u('lecture', tour=True), 1500); p3.wait_for_timeout(1500)
    check('"Don\'t show tips" stops the chips', p3.query_selector('#tourOffer') is None and p3.query_selector('#tourL') is None)
    lec = p3.evaluate("localStorage.getItem('ct-lectures')")
    p3.goto(u('tour/planner', tour=True)); p3.wait_for_timeout(2500); run_tour(p3)
    check('a tour leaves lectures and collections unchanged', p3.evaluate("localStorage.getItem('ct-lectures')") == lec)
    c3.close()
    c4, p4 = page(b)
    go(p4, u('al-kahf/10'), 1500); p4.wait_for_timeout(2000)
    check('?notour=1 keeps tours and offers away', p4.query_selector('#tourL') is None and p4.query_selector('#tourOffer') is None)
    c4.close()

def lists_ids(pg): return pg.evaluate("(() => { const L = JSON.parse(localStorage.getItem('ct-lectures') || '{\"list\":[]}'); return L.list.map(l => l.id + ':' + l.clips.map(c => c.id).join(',')).sort(); })()")
def hole_ok(pg, sel):   # the spotlit element gets the click: no tour panel over its middle
    return pg.evaluate("""s => { const el = document.querySelector(s); if (!el) return false; const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y); return !!hit && (el === hit || el.contains(hit)) && !hit.closest('#tourL'); }""", sel)
def bubble_clear(pg, sel):   # the bubble does not cover the element it asks you to use
    return pg.evaluate("""s => { const el = document.querySelector(s), b = document.querySelector('#tourL .tour-bub'); if (!el || !b) return false; const r = el.getBoundingClientRect(), q = b.getBoundingClientRect(); return q.bottom <= r.top || q.top >= r.bottom || q.right <= r.left || q.left >= r.right; }""", sel)

def tours_interactive(b):
    # desktop: try-it steps advance on the real action; clicks reach the element; practice items are removed
    ctx, pg = page(b, extra="localStorage.setItem('ct-tours', JSON.stringify({seen: {welcome: 'done'}}));")
    go(pg, u('al-kahf/1/ibn-kathir'), 1800)
    before_l, before_n = lists_ids(pg), pg.evaluate("localStorage.getItem('ct-notes')")
    pg.goto(u('tour/welcome', tour=True)); pg.wait_for_timeout(2500); tour_wait(pg)
    seen, n = [], 0
    while pg.query_selector('#tourL') and n < 12:
        tour_wait(pg); pg.wait_for_timeout(450); t = tour_title(pg); seen.append(t); n += 1   # let the bubble settle
        if t == 'Notes on any words':
            check('tour: the ayah is usable inside the spotlight', hole_ok(pg, '#ayahAr [data-w="1"]') and bubble_clear(pg, '#ayahAr'))
            select_words(pg, 0, 2); pg.wait_for_timeout(1600)
            check('tour: a "try it" step moves on when you do it (highlight words)', tour_title(pg) != t, tour_title(pg))
        elif t == 'Every sentence has actions':
            sel = '#view article[data-sec] .row[data-k]'
            check('tour: a sentence can be clicked through the spotlight', hole_ok(pg, sel))
            pg.click(sel); pg.wait_for_timeout(500)
            pg.wait_for_timeout(1800)
            check('tour: tapping a sentence moves the tour on', tour_title(pg) != t, tour_title(pg))
        elif t == 'Study':
            check('tour: the Study button is clickable in the spotlight', hole_ok(pg, '#studyBtn') and bubble_clear(pg, '#studyBtn'))
            pg.click('#studyBtn'); pg.wait_for_timeout(400); opened = pg.is_visible('#study'); pg.wait_for_timeout(2000)
            check('tour: opening the drawer moves the tour on', opened and tour_title(pg) != t, tour_title(pg))
        else: pg.click('#tourNext' if pg.is_visible('#tourNext') else '#tourSkipStep'); pg.wait_for_timeout(500)
    check('tour: the welcome tour has its try-it steps', all(x in seen for x in ['Notes on any words', 'Every sentence has actions', 'Study']), ', '.join(seen))
    pg.wait_for_timeout(600)
    check('tour: no practice items left in lectures or collections', lists_ids(pg) == before_l, f'{before_l} -> {lists_ids(pg)}')
    check('tour: notes unchanged', pg.evaluate("localStorage.getItem('ct-notes')") == before_n)
    # wandering off pauses the tour, Resume brings it back
    pg.goto(u('tour/welcome', tour=True)); pg.wait_for_timeout(2500); tour_wait(pg)
    while pg.query_selector('#tourL') and tour_title(pg) != 'Study': pg.click('#tourNext' if pg.is_visible('#tourNext') else '#tourSkipStep'); pg.wait_for_timeout(500); tour_wait(pg)
    pg.evaluate("history.pushState(null, '', location.href.replace(/al-kahf\\/1\\b/, 'al-kahf/2')); dispatchEvent(new PopStateEvent('popstate'))"); pg.wait_for_timeout(1800)
    paused = pg.query_selector('#tourChip') is not None and pg.is_visible('#tourChip')
    check('tour: wandering off pauses it with "Resume tour"', paused)
    if paused: pg.click('#tourResume'); pg.wait_for_timeout(2000); tour_wait(pg)
    check('tour: Resume picks the step up again', pg.query_selector('#tourL') is not None and tour_title(pg) == 'Study' and not pg.is_visible('#tourChip'), tour_title(pg))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    # planner: + Text is a practice item, removed on Esc
    go(pg, u('lecture'), 1500); before = lists_ids(pg)
    pg.goto(u('tour/planner', tour=True)); pg.wait_for_timeout(2500); tour_wait(pg)
    while pg.query_selector('#tourL') and tour_title(pg) != 'Your own words': pg.click('#tourNext' if pg.is_visible('#tourNext') else '#tourSkipStep'); pg.wait_for_timeout(500); tour_wait(pg)
    pg.click('#lecText'); pg.wait_for_timeout(500)
    added = len(lists_ids(pg)) and lists_ids(pg) != before
    pg.wait_for_timeout(1200); pg.keyboard.press('Escape'); pg.wait_for_timeout(800)
    check('tour: a practice item is removed when the tour ends with Esc', added and lists_ids(pg) == before, f'{before} -> {lists_ids(pg)}')
    ctx.close()
    # phone: the tour follows a sheet that opens
    ctx, pg = page(b, 390, 844, 'focus', 'light', touch=True, extra="localStorage.setItem('ct-tours', JSON.stringify({seen: {welcome: 'done'}}));")
    go(pg, u('lecture'), 1500); before = lists_ids(pg)
    pg.goto(u('tour/planner', tour=True)); pg.wait_for_timeout(2500); tour_wait(pg)
    while pg.query_selector('#tourL') and tour_title(pg) != 'Add': pg.click('#tourNext' if pg.is_visible('#tourNext') else '#tourSkipStep'); pg.wait_for_timeout(500); tour_wait(pg)
    check('phone tour: + Add is tappable in the spotlight', hole_ok(pg, '#plAdd'))
    pg.tap('#plAdd'); pg.wait_for_timeout(1800); tour_wait(pg)
    follows = tour_title(pg) == 'Add something' and pg.evaluate("(() => { const a = document.querySelector('#psheet .padd').getBoundingClientRect(), s = document.querySelector('#tourL .tour-spot').getBoundingClientRect(); return Math.abs(a.top - s.top) < 12 && Math.abs(a.height - s.height) < 24; })()")
    check('phone tour: the tour follows the sheet that opened', follows, tour_title(pg))
    pg.tap('#psheet #lecText'); pg.wait_for_timeout(1500)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(800)
    check('phone tour: no practice items left', lists_ids(pg) == before, f'{before} -> {lists_ids(pg)}')
    ctx.close()

SEL_JS = """([a, b, sel]) => { const ws = document.querySelectorAll(sel); const t = w => { const x = w.querySelector('.wa') || w; return x.firstChild; };
  const r = document.createRange(); r.setStart(t(ws[a]), 1); r.setEnd(t(ws[b]), 2); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  document.dispatchEvent(new Event('selectionchange')); }"""
def select_words(pg, a, b, sel='#ayahAr [data-w]'):   # a real selection range across words (0-based), as a user's highlight makes
    pg.evaluate(SEL_JS, [a, b, sel]); pg.wait_for_timeout(500)
def psel(pg): return pg.eval_on_selector_all('#ayahAr .psel', 'e => e.map(x => +x.dataset.w + 1)')
def notes(pg): return pg.evaluate("JSON.parse(localStorage.getItem('ct-notes') || '{}')")
def phrase_keys(pg, ref): return sorted(k for k in notes(pg) if k.startswith(ref + ':') and k.count(':') == 3 and '-' in k)
def write_phrase_note(pg, text, title=''):
    pg.click('#clipbar [data-ca=pnote]'); pg.wait_for_timeout(700)
    ta = pg.query_selector_all('#study textarea[data-pnk]:focus') or [x for x in pg.query_selector_all('#study .phn textarea[data-pnk]') if not x.input_value()]
    ta[-1].fill(text)
    if title: k = ta[-1].get_attribute('data-pnk'); pg.fill(f'#study input[data-pht="{k}"]', title)
    pg.wait_for_timeout(400)

def phrase_notes(b):
    for wv in ['tap', 'off', 'grid']:
        ctx, pg = page(b, extra=f"localStorage.setItem('tafsir-reader', JSON.stringify({{v:2,layout:'desk',theme:'light',wv:'{wv}'}}));")
        go(pg, u('al-kahf/10'), 1800)
        select_words(pg, 1, 3)
        check(f'phrase ({wv}): a highlight snaps to whole words and shows the bar', psel(pg) == [2, 3, 4] and pg.is_visible('#clipbar [data-ca=pnote]'), str(psel(pg)))
        pg.mouse.click(5, 600); pg.wait_for_timeout(300)
        a = pg.eval_on_selector('#ayahAr [data-w="5"]', 'e => { const r = e.getBoundingClientRect(); return [r.right - 3, r.y + r.height / 2]; }')
        c = pg.eval_on_selector('#ayahAr [data-w="7"]', 'e => { const r = e.getBoundingClientRect(); return [r.x + 3, r.y + r.height / 2]; }')
        pg.mouse.move(*a); pg.mouse.down(); pg.mouse.move(*c, steps=8); pg.mouse.up(); pg.wait_for_timeout(700)
        check(f'phrase ({wv}): a mouse drag across words selects them', psel(pg) == [6, 7, 8] and pg.is_visible('#clipbar'), str(psel(pg)))
        pg.mouse.click(5, 600); pg.wait_for_timeout(300)
        if wv != 'off':
            pg.click('#ayahAr [data-w="4"]'); pg.wait_for_timeout(400)
            check(f'phrase ({wv}): a single tap opens the word pop-up, not the phrase bar', pg.is_visible('#pop') and not pg.is_visible('#clipbar'))
        ctx.close()
    ctx, pg = page(b)
    go(pg, u('al-kahf/10'), 1800)
    select_words(pg, 0, 2)
    pg.evaluate("document.execCommand('copy')")
    clip = pg.evaluate("(() => { let t = ''; const h = e => { t = e.clipboardData.getData('text/plain'); }; document.addEventListener('copy', h); const d = new DataTransfer(); const ev = new ClipboardEvent('copy', {clipboardData: d, bubbles: true, cancelable: true}); document.dispatchEvent(ev); document.removeEventListener('copy', h); return d.getData('text/plain'); })()")
    words = pg.evaluate("[...document.querySelectorAll('#ayahAr [data-w]')].slice(0, 3).map(e => e.textContent).join(' ')")
    check('phrase: copying highlighted Arabic gives the words only', clip == words, repr(clip)[:60])
    pg.click('#ayahAr [data-w="0"]'); pg.click('#ayahAr [data-w="2"]', modifiers=['Shift']); pg.wait_for_timeout(400)
    check('phrase: click then shift-click selects a range too', psel(pg) == [1, 2, 3], str(psel(pg)))
    # notes: two on words 1-3, one on word 2, one on 3-5 (overlapping)
    write_phrase_note(pg, 'First note on 1-3', 'Opening')
    select_words(pg, 0, 2)
    check('phrase: words that have a note offer "Add another note"', 'Add another note' in pg.inner_text('#clipbar'))
    write_phrase_note(pg, 'Second note on 1-3')
    select_words(pg, 1, 1); write_phrase_note(pg, 'A note on word 2')
    select_words(pg, 2, 4); write_phrase_note(pg, 'Overlapping 3-5')
    ks = phrase_keys(pg, '18:10')
    rngs = sorted(k.split(':')[2] for k in ks)
    check('phrase: several notes on the same words, and overlapping ones, are kept apart', rngs == ['1-3', '1-3', '2-2', '3-5'], str(rngs))
    pg.reload(); pg.wait_for_timeout(2500)
    marks = pg.eval_on_selector_all('#ayahAr .pmk', "e => e.map(x => (+x.dataset.w + 1) + ':' + x.dataset.pmk)")
    check('phrase: notes persist after reload and the words are marked with how many notes cover them', marks == ['1:2', '2:3', '3:3', '4:1', '5:1'], str(marks))
    pg.click('#ayahAr [data-w="1"]'); pg.wait_for_timeout(400)
    pop = pg.inner_text('#pop') if pg.is_visible('#pop') else ''
    check('phrase: a word covered by three notes lists all three', pop.count('Your note') == 0 and all(x in pop for x in ['First note on 1-3', 'Second note on 1-3', 'A note on word 2']), pop[:120].replace('\n', ' '))
    pg.mouse.click(5, 600); pg.click('#studyBtn'); pg.wait_for_timeout(400); pg.click('#study [data-st=notes]'); pg.wait_for_timeout(500)
    order = pg.eval_on_selector_all('#study .phn textarea[data-pnk]', 'e => e.map(x => x.value)')
    check('phrase: Study › Notes lists them by start word, end word, then the order written', order == ['First note on 1-3', 'Second note on 1-3', 'A note on word 2', 'Overlapping 3-5'], str(order))
    heads = pg.eval_on_selector_all('#study .phg .phgh .phar', 'e => e.map(x => x.textContent)')
    check('phrase: notes on the same words share one heading with the Arabic words', len(heads) == 3, str(heads))
    k2 = pg.eval_on_selector_all('#study .phn', 'e => e.map(x => x.dataset.phk)')[1]
    pg.click(f'#study [data-phup="{k2}"]'); pg.wait_for_timeout(400)
    order2 = pg.eval_on_selector_all('#study .phn textarea[data-pnk]', 'e => e.map(x => x.value)')
    check('phrase: a note moves up within its group', order2[:2] == ['Second note on 1-3', 'First note on 1-3'], str(order2))
    # change the words of a note, keeping its text
    kw = pg.eval_on_selector_all('#study .phn', 'e => e.map(x => x.dataset.phk)')[2]
    pg.click(f'#study [data-phre="{kw}"]'); pg.wait_for_timeout(500)
    select_words(pg, 5, 6)
    if pg.query_selector('#clipbar [data-ca=pmove]'): pg.click('#clipbar [data-ca=pmove]'); pg.wait_for_timeout(500)
    nn = notes(pg)
    moved = [k for k in nn if k.split(':')[2] == '6-7' and 'A note on word 2' in nn[k]]
    check('phrase: "Change the words" moves a note and keeps its text', len(moved) == 1 and kw not in nn, str(moved))
    # export and import round-trip
    with pg.expect_download() as dl:
        pg.click('#setBtn'); pg.wait_for_timeout(500); more_settings(pg); pg.click('#expBtn')
    path = os.path.join(tempfile.gettempdir(), 'ui-notes.json'); dl.value.save_as(path); pg.keyboard.press('Escape')
    c2, p2 = page(b); go(p2, u('al-kahf/10'), 1500); p2.click('#setBtn'); p2.wait_for_timeout(400)
    p2.set_input_files('#impFile', path); p2.wait_for_timeout(1000)
    check('phrase: export and import carry every phrase note', sorted(phrase_keys(p2, '18:10')) == sorted(phrase_keys(pg, '18:10')) and len(phrase_keys(p2, '18:10')) == 4, str(phrase_keys(p2, '18:10')))
    c2.close()
    # copy all notes: the Arabic words head each phrase group
    txt = pg.evaluate("(() => { let t = ''; const o = navigator.clipboard.writeText; navigator.clipboard.writeText = x => { t = x; return Promise.resolve(); }; return new Promise(r => { document.querySelector('#notesCopy').click(); setTimeout(() => { navigator.clipboard.writeText = o; r(t); }, 200); }); })()") if pg.query_selector('#notesCopy') else ''
    w1 = pg.evaluate("document.querySelector('#ayahAr [data-w=\"0\"]').textContent")
    check('phrase: "Copy all notes" heads phrase notes with their Arabic words', w1 in txt and '### ' in txt, txt[:80].replace('\n', ' '))
    # a phrase as a lecture item and in a collection; backlinks
    pg.keyboard.press('Escape'); pg.click('#studyClose') if pg.is_visible('#studyClose') else None
    select_words(pg, 0, 2); pg.click('#clipbar [data-ca=collect]'); pg.wait_for_timeout(400)
    select_words(pg, 0, 2); pg.click('#clipbar [data-ca=add]'); pg.wait_for_timeout(400)
    L = pg.evaluate("JSON.parse(localStorage.getItem('ct-lectures'))")['list']
    ph = [c for l in L for c in l['clips'] if c.get('kind') == 'phrase']
    check('phrase: Save and Add to lecture store a phrase reference', len(ph) == 2 and all(c['ref'].get('w1') == 1 and c['ref'].get('w2') == 3 and 'en' not in c for c in ph), json.dumps([c.get('ref') for c in ph]))
    go(pg, u('collections/saved'), 1500)
    item = pg.inner_text('.colitems') if pg.query_selector('.colitems') else ''
    check('phrase: the saved phrase shows its Arabic words, word-by-word English and translation', w1 in item and 'When' in item and 'youths' in item, item[:100].replace('\n', ' '))
    check('phrase: the item shows the notes on its words', 'Opening' in item or 'First note on 1-3' in item)
    go(pg, u('al-kahf/10'), 1500); pg.click('#studyBtn'); pg.wait_for_timeout(400); pg.click('#study [data-st=notes]'); pg.wait_for_timeout(500)
    check('phrase: backlinks show where the phrase is used', 'Used in' in pg.inner_text('#study .phlist'))
    # delete one note: the others stay
    first = pg.eval_on_selector_all('#study .phn', 'e => e.map(x => x.dataset.phk)')[0]
    pg.once('dialog', lambda d: d.accept()); pg.click(f'#study [data-phdel="{first}"]'); pg.wait_for_timeout(500)
    check('phrase: deleting one note leaves the others', len(phrase_keys(pg, '18:10')) == 3 and first not in notes(pg))
    go(pg, u('lecture'), 1500); pg.click('#lecPresent'); pg.wait_for_timeout(800)
    for _ in range(4):
        if 'First note on 1-3' in (pg.inner_text('.ppnotes') if pg.query_selector('.ppnotes') else ''): break
        pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(250)
    check('phrase: notes on the words become speaker notes in the presenter', 'First note on 1-3' in (pg.inner_text('.ppnotes') if pg.query_selector('.ppnotes') else ''))
    pg.keyboard.press('Escape'); ctx.close()

def phrase_phone(b):
    ctx, pg = page(b, 390, 844, 'focus', 'light', touch=True)
    go(pg, u('al-kahf/10'), 1800)
    for sel, name in [('#ayahAr [data-w]', 'ayah'), ('.pwl [data-w]', 'word cards')]:
        pg.evaluate(SEL_JS, [1, 3, sel]); pg.evaluate("document.dispatchEvent(new TouchEvent('touchend', {bubbles: true}))"); pg.wait_for_timeout(700)
        ok = pg.is_visible('#clipbar [data-ca=pnote]')
        check(f'phone phrase: highlighting words in the {name} opens the action sheet', ok and psel(pg) == [2, 3, 4], str(psel(pg)))
        if ok: pg.tap('#clipbar [data-cbx]'); pg.wait_for_timeout(400)
        pg.evaluate("getSelection().removeAllRanges()")
    pg.tap('.pwl [data-w="0"]'); pg.wait_for_timeout(400)
    check('phone phrase: a tap on a word card opens its pop-up, not the sheet', pg.is_visible('#pop') and not pg.is_visible('#clipbar'))
    pg.go_back(); pg.wait_for_timeout(300)
    pg.evaluate(SEL_JS, [0, 1, '#ayahAr [data-w]']); pg.wait_for_timeout(700)
    pg.tap('#clipbar [data-ca=pnote]'); pg.wait_for_timeout(900)
    ta = pg.query_selector('#study .phn textarea[data-pnk]')
    if ta: ta.fill('Phone phrase note'); pg.wait_for_timeout(400)
    check('phone phrase: the note opens in the Study sheet and saves', ta is not None and any('Phone phrase note' in v for v in notes(pg).values()))
    pg.tap('#studyClose'); pg.wait_for_timeout(600)
    check('phone phrase: noted words are marked', len(pg.query_selector_all('#ayahAr .pmk')) == 2)
    check('phone phrase: no sideways scroll', pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
    ctx.close()

FAKE_SB = """(() => { const U = {id: 'UID'}; const q = (t) => { const o = {since: '1970', select() { return o; }, gt(_, v) { o.since = v; return o; }, order() { return o; },
  limit() { return fetch('/mock/pull?uid=' + U.id + '&t=' + t + '&since=' + encodeURIComponent(o.since)).then(r => r.json()).then(data => ({data, error: null})); }}; return o; };
  window.supabase = {createClient: () => ({auth: {onAuthStateChange() {}, getSession: async () => ({data: {session: {user: U}}}), signOut: async () => ({})},
    rpc: (n, p) => fetch('/mock/' + (n === 'sync_push' ? 'push' : n), {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({uid: U.id, ...p})}).then(() => ({error: null})),
    from: t => q(t)})}; })();"""

def root_tabs(b):   # the root page: compact header, Occurrences | Meaning & lexicons tabs with their own addresses, Lane's jump list
    ctx, pg = page(b)
    tab = lambda: pg.evaluate("[...document.querySelectorAll('#rootTabs [role=tab]')].filter(t => t.getAttribute('aria-selected') === 'true').map(t => t.dataset.rtab).join()")
    go(pg, u('root/D-r-b'), 2000)
    check('root: header shows the letters, count and lexicons', pg.query_selector('.rthead .rta') is not None and 'in the Qur' in pg.inner_text('.rthead .rmeta') and 'Lane' in pg.inner_text('.rthead .rmeta'))
    check('root: two real tabs, Occurrences first', pg.evaluate("[...document.querySelectorAll('#rootTabs button[role=tab]')].map(t => t.dataset.rtab).join()") == 'occ,lex' and tab() == 'occ'
          and pg.query_selector('#rootLex') is None and pg.query_selector('#rootOcc .rsur') is not None)
    check('root: plain address keeps its URL', here(pg) == 'root/D-r-b' and 'Occurrences' in pg.title(), f'{here(pg)} {pg.title()}')
    pg.click('#rootTabs [data-rtab=lex]'); pg.wait_for_timeout(1500)
    check('root: lexicon tab has its own address and title', here(pg) == 'root/D-r-b/lexicon' and tab() == 'lex' and 'Meaning & lexicons' in pg.title(), f'{here(pg)} {pg.title()}')
    check('root: lexicon panel shows Lane and the other lexicons', pg.query_selector('#rootLex .lane .lent') is not None and len(pg.query_selector_all('#rootLex .lxcard')) >= 6 and pg.query_selector('#rootOcc') is None)
    check('root: a long Lane entry has a jump list of verb forms', pg.query_selector('#rootLex .ljump') is not None and 'Verb forms' in pg.text_content('#rootLex .ljump'))
    pg.click('#rootLex .ljump [data-lnj="0-20"]'); pg.wait_for_timeout(2500)
    check('root: jumping lands just under the sticky tab bar', pg.evaluate("(() => { const t = document.querySelector('#rootTabs').getBoundingClientRect(), e = document.getElementById('ln-0-20').getBoundingClientRect(); return e.top >= t.bottom - 1 && e.top < t.bottom + 40; })()"))
    pg.go_back(); pg.wait_for_timeout(800)
    check('root: Back returns to the occurrences tab', here(pg) == 'root/D-r-b/occurrences', here(pg))
    check('root: Back shows the occurrences', tab() == 'occ' and pg.query_selector('#rootOcc') is not None)
    pg.go_forward(); pg.wait_for_timeout(800); check('root: Forward returns to the lexicon tab', here(pg) == 'root/D-r-b/lexicon' and tab() == 'lex', here(pg))
    go(pg, u('root/D-r-b'), 1500); check('root: the last-used tab is remembered per root', here(pg) == 'root/D-r-b/lexicon' and tab() == 'lex', here(pg))
    go(pg, u('root/k-t-b'), 1500); check('root: another root still opens on Occurrences', tab() == 'occ', here(pg))
    go(pg, u('root/k-t-b/lexicon'), 1500); pg.focus('#rootTabs [data-rtab=lex]'); pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(800)
    check('root: arrow keys move between tabs', here(pg) == 'root/k-t-b/occurrences' and tab() == 'occ', here(pg))
    go(pg, u('root/كهف/lexicon'), 1500); check('root: Arabic address with a tab', here(pg) == 'root/k-h-f/lexicon' and tab() == 'lex', here(pg))
    go(pg, u('al-kahf/10'), 1800); found = False
    for i in range(len(pg.query_selector_all('#ayahAr [data-w]'))):
        pg.click(f'#ayahAr [data-w="{i}"]'); pg.wait_for_timeout(300)
        if pg.query_selector('#pop:not([hidden]) .prl'): found = True; break
    if found: pg.click('#pop .prl'); pg.wait_for_timeout(1500)
    check('root: the word pop-up root link opens the root page', found and here(pg).startswith('root/') and tab() in ('occ', 'lex'), here(pg))
    ctx.close()
    wide = []
    for w, h, layout, theme, touch in [(1360, 900, 'desk', 'light', False), (1360, 900, 'focus', 'dark', False), (1360, 900, 'folio', 'light', False), (1360, 900, 'classic', 'dark', False), (390, 844, 'focus', 'light', True), (390, 844, 'desk', 'dark', True)]:
        ctx, pg = page(b, w, h, layout, theme, touch=touch)
        for t in ('occurrences', 'lexicon'):
            go(pg, u('root/D-r-b/' + t), 1600)
            if pg.evaluate('document.documentElement.scrollWidth > innerWidth + 1'): wide.append(f'{layout}/{theme}/{w}/{t}')
        pg.screenshot(path=f'{SHOTS}/root-{layout}-{theme}-{w}.png')
        if touch:
            check(f'root: phone tabs are a full-width switch ({layout}/{theme})', pg.evaluate("(() => { const s = document.querySelector('#rootTabs .seg').getBoundingClientRect(), bs = [...document.querySelectorAll('#rootTabs [role=tab]')].map(x => x.getBoundingClientRect()); return s.width >= innerWidth - 40 && bs.every(r => r.height >= 44 && Math.abs(r.top - bs[0].top) < 2); })()"))
            pg.tap('#rootTabs [data-rtab=occ]'); pg.wait_for_timeout(1000)
            check(f'root: tapping a tab on a phone ({layout}/{theme})', here(pg) == 'root/D-r-b/occurrences', here(pg))
        ctx.close()
    check('root: no sideways scroll in any layout or theme', not wide, ', '.join(wide))

def lexicons(b):   # the five classical Arabic lexicons beside Lane on the root page
    import subprocess, glob
    LXK = ['maqayis', 'mufradat', 'umda', 'lisan', 'taj']
    # build-time limit: no root file over 300 KB (checked by the build too), and an index of which lexicon has which root
    site = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'site')
    if os.path.isdir(os.path.join(site, 'data', 'lex')):
        big = max(((os.path.getsize(f), f) for f in glob.glob(os.path.join(site, 'data', 'lex', '*', '*.json'))), default=(0, ''))
        idx = json.load(open(os.path.join(site, 'data', 'lex', 'index.json'), encoding='utf-8'))
        check('lexicons: every root file is under 300 KB', 0 < big[0] <= 300 * 1024, f'largest {big[0] // 1024} KB {os.path.basename(big[1])}')
        check('lexicons: the index lists each lexicon’s roots', all(sum(1 for r in idx['roots'].values() if r[i]) > 1400 for i in range(5)) and idx['keys'] == LXK)
    ctx, pg = page(b)
    stub = "(() => { window.__clip = ''; navigator.clipboard.writeText = x => { window.__clip = x; return Promise.resolve(); }; })()"
    for slug in ('r-H-m', 'k-t-b', 'q-w-l'):
        go(pg, u(f'root/{slug}/lexicon'), 3000)
        got = pg.evaluate("""(keys) => keys.map(k => { const c = document.getElementById('lx-' + k); if (!c) return k + ': no card';
          const tags = c.querySelectorAll('.lxtag').length, tip = (c.querySelector('.lxtip') || {}).textContent || '', cite = (c.querySelector('.lcite') || {}).textContent || '', prev = c.querySelectorAll('.lxp').length;
          return tags >= 2 && tip.length > 30 && /p{1,2}\\. \\d/.test(cite) && (k === 'mufradat' || /vol\\. \\d+/.test(cite)) && prev > 0 ? '' : `${k}: tags ${tags} tip ${tip.length} cite "${cite.slice(0, 60)}" paragraphs ${prev}`; }).filter(Boolean)""", LXK)
        check(f'lexicons: each card renders for {slug} (tags, tip, volume/page, preview)', not got and pg.query_selector('#lx-lane .lane') is not None, '; '.join(got))
    go(pg, u('root/r-H-m/lexicon'), 3000)
    check('lexicons: a guide on choosing, with Maqāyīs first for the core meaning', 'Maqāyīs' in pg.inner_text('.lxguide') and pg.query_selector('.lxguide[open]') is not None)
    check('lexicons: every card, Lane’s too, has Copy with citation, Save and Add to lecture', pg.evaluate("[...document.querySelectorAll('.lxcard')].every(c => ['copy', 'save', 'add'].every(a => c.querySelector(`[data-lxa=${a}]`)))"))
    check('lexicons: cards in order, easiest first', pg.eval_on_selector_all('.lxcard', 'els => els.map(e => e.dataset.lx).join()') == 'maqayis,mufradat,umda,lane,lisan,taj')
    check('lexicons: cards say the entry length and that English is not yet available', all(x in pg.inner_text('#lx-lisan .lxmeta') for x in ('words', 'min to read', 'English not yet available')))
    check('lexicons: the Maqāyīs citation has volume and page', 'vol. 2, p. 498' in pg.inner_text('#lx-maqayis .lcite'), pg.inner_text('#lx-maqayis .lcite'))
    check('lexicons: Qurʾan quotations are marked ﴿…﴾ with their reference', pg.query_selector('#lx-mufradat q.lq[data-a="7:156"]') is not None)
    check('lexicons: poetry is set as verse', pg.query_selector('#lx-maqayis .lxv .hm + .hm') is not None)
    # the switcher: chips for the lexicons that have the root, sticky under the tabs; a jump lands under it and stays
    check('lexicons: switcher chips with word counts', pg.eval_on_selector_all('#lxSw [data-lxgo]', 'els => els.length') == 6 and ' w' in pg.inner_text('#lxSw [data-lxgo=lisan]'))
    pg.click('#lxSw [data-lxgo=umda]'); pg.wait_for_timeout(1200)
    pos = lambda: pg.evaluate("(() => { const c = document.getElementById('lx-umda').getBoundingClientRect(), t = document.getElementById('rootTabs').getBoundingClientRect(); return [Math.round(c.top - t.bottom), Math.round(t.top)]; })()")
    p1 = pos(); pg.wait_for_timeout(2500); p2 = pos()
    check('lexicons: a chip scrolls to its card, just under the sticky bar', 0 <= p1[0] <= 30, str(p1))
    check('lexicons: the card stays put', abs(p1[0] - p2[0]) <= 2 and p1[1] == p2[1] and pg.get_attribute('#lxSw [data-lxgo=umda]', 'aria-current') == 'true', f'{p1} {p2}')
    # long entries: a preview, "Show the whole entry", a jump list
    n0 = len(pg.query_selector_all('#lx-lisan .lxpw')); pg.click('#lx-lisan .lxmore'); pg.wait_for_timeout(500); n1 = len(pg.query_selector_all('#lx-lisan .lxpw'))
    check('lexicons: "Show the whole entry" opens a long entry', 0 < n0 < n1 and 'Show less' in pg.inner_text('#lx-lisan .lxmore'), f'{n0} → {n1}')
    pg.click('#lx-lisan .lxmore'); pg.wait_for_timeout(400)
    check('lexicons: very long entries have a jump list', pg.query_selector('#lx-taj .lxjump') is not None and 'ومن المجاز' in pg.inner_text('#lx-taj .lxjump'))
    pg.click('#lx-taj .lxjump [data-lxj]:has-text("ومن المجاز")'); pg.wait_for_timeout(900)
    j = pg.evaluate("(() => { const t = document.getElementById('rootTabs').getBoundingClientRect(), e = document.querySelector('#lx-taj .lxpw.flash'); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.top - t.bottom), e.textContent.slice(0, 20)]; })()")
    check('lexicons: the jump list opens the entry and lands on the place, under the bar', j is not None and -2 <= j[0] <= 40 and 'المجاز' in j[1], str(j))
    # Copy with citation, Save, Add to lecture: references, with backlinks
    pg.evaluate(stub); pg.click('#lx-maqayis [data-lxa=copy]'); pg.wait_for_timeout(400); txt = pg.evaluate('window.__clip')
    check('lexicons: Copy with citation gives the Arabic and the citation with volume and page', 'الراء والحاء والميم' in txt and 'Ibn Fāris, Maqāyīs al-Lugha' in txt and 'vol. 2, p. 498' in txt and 'CC BY-NC-SA' in txt, txt[-160:])
    pg.click('#lx-lisan .lxpw[data-lxp$=":1"]'); pg.wait_for_timeout(300)
    check('lexicons: tapping a paragraph chooses it', len(pg.query_selector_all('#lx-lisan .lxpw.on')) == 1 and '1 paragraph chosen' in pg.inner_text('#lx-lisan .lxact'))
    pg.click('#lx-lisan [data-lxa=save]'); pg.wait_for_timeout(500)
    it = [c for l in lists(pg) for c in l['clips'] if c.get('kind') == 'lex']
    check('lexicons: Save stores a reference (no copy of the text as the item)', len(it) == 1 and it[0]['ref'] == {'lx': 'lisan', 'r': 'رحم', 'e': 0, 'p0': 1, 'p1': 1} and 'ar' not in it[0], json.dumps(it[0]['ref'] if it else None, ensure_ascii=False))
    pg.click('#lx-maqayis [data-lxa=add]'); pg.wait_for_timeout(500)
    if pg.query_selector('#pop:not([hidden]) [data-tosec=end]'): pg.click('#pop [data-tosec=end]'); pg.wait_for_timeout(400)
    check('lexicons: Add to lecture puts it in the lecture', any(c.get('kind') == 'lex' and c['ref']['lx'] == 'maqayis' for l in lists(pg) if l['id'] != 'collected' and not str(l['id']).startswith('col-') for c in l['clips']))
    pg.wait_for_timeout(300)
    check('lexicons: backlinks show where a lexicon passage is used', 'Used in' in pg.inner_text('#lx-lisan .lxact') and 'Used in' in pg.inner_text('#lx-maqayis .lxact'))
    go(pg, u('collections/saved'), 2500)
    t = pg.inner_text('.colp') if pg.query_selector('.colp') else ''
    check('lexicons: the saved passage shows in the collection, read from its source', 'Lisān · root ر ح م' in t and 'paragraph 2' in t and pg.query_selector('.colp .clip.lx .car') is not None, t[:200])
    # guide remembered when closed
    go(pg, u('root/r-H-m/lexicon'), 2500); pg.click('.lxguide [data-lxguide="0"]'); pg.wait_for_timeout(300)
    go(pg, u('root/r-H-m/lexicon'), 2500)
    check('lexicons: the guide stays closed once hidden', pg.query_selector('.lxguide') is None and pg.query_selector('[data-lxguide="1"]') is not None)
    # missing roots and borrowed (via) entries are labelled
    go(pg, u('root/E-w-n/lexicon'), 2500)
    check('lexicons: a missing root is listed, with the reason when known', 'Not in this lexicon' in pg.inner_text('.lxnot') and 'Maqāyīs' in pg.inner_text('.lxnot') and 'Hārūn' in pg.inner_text('.lxnot'), pg.inner_text('.lxnot') if pg.query_selector('.lxnot') else '')
    go(pg, u('root/r-D-w/lexicon'), 2500)
    check('lexicons: a borrowed entry says where it is printed', pg.query_selector('#lx-lisan .lxvia') is not None and 'printed under' in pg.inner_text('#lx-lisan .lxvia') and 'ر ض ي' in pg.inner_text('#lx-lisan .lxvia'))
    # sources
    go(pg, u('sources/lisan'), 2000)
    check('lexicons: About this lexicon page (edition, licence)', 'Lisān al-ʿArab' in pg.inner_text('.xpage h1') and 'Dār Ṣādir' in pg.inner_text('.xpage') and 'CC BY-NC-SA 4.0' in pg.inner_text('.xpage'))
    go(pg, u('sources'), 2000)
    check('lexicons: listed on the Sources page, with the licence of translations', 'Classical lexicons' in pg.inner_text('.xpage') and 'same licence' in pg.inner_text('.xpage'))
    # the word pop-up names the lexicons that have the root
    go(pg, u('al-kahf/10'), 2000); names = ''
    for i in range(len(pg.query_selector_all('#ayahAr [data-w]'))):
        pg.click(f'#ayahAr [data-w="{i}"]'); pg.wait_for_timeout(500)
        if pg.query_selector('#pop:not([hidden]) .prl'): pg.wait_for_timeout(800); names = pg.inner_text('#pop .prl'); break
    check('lexicons: the word pop-up says which lexicons have the root', any(x in names for x in ('Maqāyīs', 'Mufradāt', 'Lisān', 'Lane')), names)
    ctx.close()
    # English: one tiny test file (tests/fixtures, not shipped), built by the real build code and served in place of the real file
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    fx = os.path.join(root, 'tests', 'fixtures', 'lexicons', 'maqayis', 'en', 'رحم.txt')
    body = subprocess.run([sys.executable, os.path.join(root, 'tools', 'lexicon_build.py'), 'shard', 'maqayis', 'رحم', fx], capture_output=True, text=True).stdout
    ctx, pg = page(b)
    pg.route('**/data/lex/maqayis/63162d645.json', lambda r: r.fulfill(status=200, content_type='application/json', body=body))
    go(pg, u('root/r-H-m/lexicon'), 3000)
    check('lexicons: English shows when a translation file exists, with its status label', pg.query_selector('#lx-maqayis .lxen') is not None and 'Rāʾ, ḥāʾ and mīm' in pg.inner_text('#lx-maqayis') and 'AI translation' in pg.inner_text('#lx-maqayis .lxmeta'))
    check('lexicons: a paragraph without English says so', 'No English for this paragraph yet' in pg.inner_text('#lx-maqayis'))
    pg.click('#lx-maqayis [data-lxlang="maqayis:ar"]'); pg.wait_for_timeout(400)
    check('lexicons: the English/Arabic switch', pg.query_selector('#lx-maqayis .lxen') is None and pg.query_selector('#lx-maqayis .lxp') is not None and 'English not yet available' in pg.inner_text('#lx-lisan .lxmeta'))
    ctx.close()
    # phone: cards stack, the switcher is a sideways row, the guide is a tip; nothing wider than the screen
    for layout, theme in (('focus', 'light'), ('desk', 'dark')):
        ctx, pg = page(b, 390, 844, layout, theme, touch=True)
        go(pg, u('root/r-H-m/lexicon'), 3000)
        ok = pg.evaluate("(() => { const s = document.getElementById('lxSw'); return !!s && getComputedStyle(s).flexWrap === 'nowrap' && s.scrollWidth > s.clientWidth; })()")
        check(f'lexicons phone ({layout}/{theme}): the switcher is a sideways chip row', ok)
        check(f'lexicons phone ({layout}/{theme}): the guide is a dismissible tip', pg.query_selector('.lxtipbox [data-lxguide="0"]') is not None)
        pg.tap('#lxSw [data-lxgo=taj]'); pg.wait_for_timeout(1200); pg.tap('#lx-taj .lxmore'); pg.wait_for_timeout(600)
        check(f'lexicons phone ({layout}/{theme}): no sideways scroll', pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
        pg.screenshot(path=f'{SHOTS}/lexicons-phone-{layout}-{theme}.png'); ctx.close()


# and add root_tabs to the tuple of tests in the main loop (after backlinks)

def phrase_sync(b):
    if PATH or 'localhost' not in URL: print('SKIP phrase_sync (needs the local mock server)'); return
    uid = 'u%d' % int(__import__('time').time() * 1000)
    def dev():
        ctx, pg = page(b, extra="localStorage.setItem('ct-sync-user', '%s');" % uid)
        ctx.route('**/api/config', lambda r: r.fulfill(status=200, content_type='application/json', body='{"supabaseUrl": "https://mock.supabase.co", "supabaseAnonKey": "anon"}'))
        ctx.add_init_script(FAKE_SB.replace('UID', uid)); return ctx, pg
    ca, a = dev(); go(a, u('al-kahf/10'), 2000)
    if a.evaluate("fetch('/mock/dump').then(r => r.ok)") is not True: print('SKIP phrase_sync (no mock sync endpoints)'); ca.close(); return
    for i in range(3): select_words(a, 0, 2); write_phrase_note(a, f'Synced note {i + 1}')
    a.wait_for_timeout(3500)
    cb, bb = dev(); go(bb, u('al-kahf/10'), 4000)
    got = sorted(v for k, v in notes(bb).items() if k.startswith('18:10:1-3:'))
    check('sync: three notes on the same words reach another device', len(got) == 3, str(len(got)))
    if not a.is_visible('#study'): a.click('#studyBtn'); a.wait_for_timeout(300)
    a.click('#study [data-st=notes]'); a.wait_for_timeout(400)
    k = a.eval_on_selector_all('#study .phn', 'e => e.map(x => x.dataset.phk)')[1]
    a.once('dialog', lambda d: d.accept()); a.click(f'#study [data-phdel="{k}"]'); a.wait_for_timeout(3500)
    bb.reload(); bb.wait_for_timeout(4000)
    left = notes(bb)
    check('sync: deleting one note removes only that note on the other device', k not in left and len([x for x in left if x.startswith('18:10:1-3:')]) == 2, str(sorted(left)))
    ca.close(); cb.close()

# usability fixes (ids from the usability review: F01-F37)
def more_settings(pg):   # Settings shows the common settings first; the rest are under More settings
    pg.evaluate("(() => { const d = document.querySelector('#setMore'); if (d) d.open = true; })()"); pg.wait_for_timeout(150)

def ux_search(b):   # F02, F10, F11: Enter searches, filters re-run, All surahs by default, grouped pages of 25, a way out of zero results
    for w, h, touch, layout in ((1360, 900, False, 'desk'), (390, 844, True, 'focus')):
        ctx, pg = page(b, w=w, h=h, touch=touch, layout=layout)
        go(pg, u('al-mulk/1'), 1800); dev = 'phone' if touch else 'desktop'
        pg.keyboard.press('/') if not touch else pg.evaluate("document.querySelector('#pFind').click()"); pg.wait_for_timeout(400)
        check(f'search ({dev}): opens, scope defaults to All surahs', pg.is_visible('#findQ') and pg.get_attribute('[data-o=fscope][data-v=all]', 'aria-pressed') == 'true')
        pg.fill('#findQ', 'Dajjal'); pg.press('#findQ', 'Enter'); pg.wait_for_timeout(2500)
        n = len(pg.query_selector_all('.fres2 button'))
        check(f'search ({dev}): Enter runs the search', n > 0, str(n))
        check(f'search ({dev}): results are grouped by surah:ayah and named by tafsir', len(pg.query_selector_all('.fgh')) > 0 and ':' in pg.inner_text('.fgh') and len(pg.inner_text('.fres2 .fh')) > 2)
        fs = pg.eval_on_selector('.fres .fx', 'e => parseFloat(getComputedStyle(e).fontSize)')
        check(f'search ({dev}): snippets are body size', fs >= 16, str(fs))
        pg.click('[data-o=fscope][data-v=surah]'); pg.wait_for_timeout(2500)
        check(f'search ({dev}): changing the scope runs it again', 'scope=surah' in pg.url and pg.query_selector('.fnone') is not None, pg.url)
        check(f'search ({dev}): no results here offers all surahs', pg.query_selector('#fAll') is not None and 'in all surahs' in pg.inner_text('.fwide'), pg.inner_text('.fbody')[:120])
        pg.click('#fAll'); pg.wait_for_timeout(2500)
        check(f'search ({dev}): "show" searches every surah', len(pg.query_selector_all('.fres2 button')) > 0 and 'scope=' not in pg.url, pg.url)
        if not touch:
            pg.fill('#findQ', 'the cave'); pg.press('#findQ', 'Enter'); pg.wait_for_timeout(3000)
            n = len(pg.query_selector_all('.fres2 button'))
            check('search: results come in pages of 25', n == 25 and pg.query_selector('#fMore') is not None, str(n))
            check('search: the common-word note shows without Exact phrase', 'Very common words' in pg.inner_text('.fbody'))
            pg.check('#findX'); pg.wait_for_timeout(4000)
            check('search: Exact phrase re-runs and hides the common-word note', 'Very common words' not in pg.inner_text('.fbody') and 'exact=1' in pg.url, pg.url)
        check(f'search ({dev}): no sideways scroll', pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
        ctx.close()

def ux_reading(b):   # F03 (open at the part on this ayah), F12 (direction), F07 (scroll), F29 (keyboard), F14, F34
    for w, h, touch, layout in ((1440, 900, False, 'desk'), (390, 844, True, 'focus')):
        ctx, pg = page(b, w=w, h=h, touch=touch, layout=layout); dev = 'phone' if touch else 'desktop'
        go(pg, u('al-kahf/10/ibn-kathir'), 3000)
        note = pg.inner_text('.covnote') if pg.query_selector('.covnote') else ''
        check(f'covers 9–12 ({dev}): a note with jump links', 'covers ayat 9–12' in note and 'Jump to ayah 10' in note and pg.query_selector('.covnote [data-ja="11"]') is not None, note)
        top = "(() => { const r = [...document.querySelectorAll('article .row[data-k]')].find(x => x.getBoundingClientRect().bottom > 140); return r ? +r.dataset.k : -1; })()"
        k10, k10j = pg.evaluate(top), pg.eval_on_selector('.covnote [data-ja="10"]', 'e => +e.dataset.jk')
        check(f'covers 9–12 ({dev}): opens at the first sentence quoting ayah 10', k10 == k10j and k10 > 0 and pg.evaluate('scrollY') > 800, f'{k10} {k10j} y={pg.evaluate("scrollY")}')
        pg.click('.covnote [data-ja="11"]'); pg.wait_for_timeout(300)
        check(f'covers 9–12 ({dev}): the jump highlights the sentence', pg.query_selector('article .row.flash') is not None)
        pg.wait_for_timeout(1200)
        check(f'covers 9–12 ({dev}): jump link goes to where ayah 11 is quoted', pg.evaluate(top) == pg.eval_on_selector('.covnote [data-ja="11"]', 'e => +e.dataset.jk'), str(pg.evaluate(top)))
        go(pg, u('al-baqarah/153/qurtubi'), 2500)
        check(f'covers 152–153 ({dev}): no anchor, says so', "doesn't mark where ayah 153 starts" in (pg.inner_text('.covnote') if pg.query_selector('.covnote') else ''))
        check(f'disclaimer ({dev}): no per-page banner or sticky footer bar', pg.query_selector('#strip') is None and pg.eval_on_selector('#pbanner', 'e => e.hidden'))
        foot = pg.inner_text('#foot') if pg.query_selector('#foot') else pg.evaluate("document.getElementById('foot').textContent")
        check(f'footer ({dev}): published translations credited to their translators', 'Ayah translations, word-by-word glosses and tafsir translations were produced' not in foot and 'named translators' in foot)
        ctx.close()
    ctx, pg = page(b, w=1440, h=900)
    go(pg, u('al-kahf/10'), 2000)
    px, nx = pg.eval_on_selector('#prev', 'e => e.getBoundingClientRect().x'), pg.eval_on_selector('#next', 'e => e.getBoundingClientRect().x')
    check('arrows: Arabic direction, ‹ Next on the left, › Previous on the right', nx < px and '›' in pg.inner_text('#prev') and '‹' in pg.inner_text('#next'), f'{px} {nx}')
    pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(500); a1 = here(pg)
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(500); a2 = here(pg)
    check('keys: ← is the next ayah, → the previous', a1 == 'al-kahf/11' and a2 == 'al-kahf/10', f'{a1} {a2}')
    go(pg, u('al-kahf/10/ibn-kathir'), 2500); y0 = pg.evaluate('scrollY')
    pg.evaluate("nav('lecture')"); pg.wait_for_timeout(1200)
    check('a new page opens at the top', pg.evaluate('scrollY') == 0 and here(pg).startswith('lecture'), f'{here(pg)} {pg.evaluate("scrollY")}')
    pg.go_back(); pg.wait_for_timeout(2500)
    check('Back returns to where you were', abs(pg.evaluate('scrollY') - y0) < 60 and y0 > 500, f'{y0} -> {pg.evaluate("scrollY")}')
    # keyboard (F29)
    go(pg, u('al-kahf/10/ibn-kathir'), 2500); pg.evaluate('window.scrollTo(0, 0); document.activeElement.blur()')
    pg.keyboard.press('Tab'); pg.wait_for_timeout(150)
    check('keyboard: the first Tab stop is "Skip to reading"', pg.evaluate("document.activeElement.id") == 'skipLink' and pg.is_visible('#skipLink'))
    pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    check('keyboard: Skip to reading lands on the first tafsir sentence', pg.evaluate("document.activeElement.matches('article .row[data-k]')"))
    pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    check('keyboard: Enter on a sentence opens its actions', not pg.eval_on_selector('#clipbar', 'e => e.hidden') and pg.evaluate("!!document.activeElement.closest('#clipbar')"))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    check('keyboard: the ayah list is one tab stop', pg.evaluate("[...document.querySelectorAll('#rail a[data-ra]')].filter(a => a.tabIndex === 0).length") == 1)
    ctx.close()
    ctx, pg = page(b, w=1360, h=900, extra="localStorage.setItem('ct-notice', '1');")
    go(pg, u('al-kahf/10'), 1800)
    check('caveat: one slim banner per session', pg.is_visible('#sban') and 'religious rulings' in pg.inner_text('#sban'))
    pg.click('#sbanX'); pg.wait_for_timeout(200); pg.reload(); pg.wait_for_timeout(1800)
    check('caveat: dismissed, it stays away this session', not pg.is_visible('#sban'))
    pg.evaluate("localStorage.removeItem('ct-notice')"); pg.reload(); pg.wait_for_timeout(1500)
    fv = pg.inner_text('dialog.firstv:not(.srcdlg)') if pg.query_selector('dialog.firstv:not(.srcdlg)') else ''
    check('first-visit notice welcomes readers with little Arabic', 'even if yours is limited' in fv and 'Foundational knowledge' not in fv)
    ctx.close()

def ux_layout(b):   # F01, F04, F05, F21, F26, F27, F32, F33, F35
    ctx, pg = page(b, w=1280, h=800)
    go(pg, u('al-kahf/10/ibn-kathir'), 2000)
    st = lambda: pg.evaluate("[!document.getElementById('rail').hidden, document.body.classList.contains('has-dock')]")
    check('desk 1280: ayah list collapsed and lecture panel waits until asked', st() == [False, False], str(st()))
    check("who's who names don't share the presenter's class", pg.query_selector('article .wname') is not None and pg.query_selector('article button.pp') is None)
    go(pg, u('al-kahf/10/compare'), 2500); check('Compare: the table gets the whole width', st() == [False, False])
    go(pg, u('al-mulk/2/compare'), 3000)
    check('Compare: a long General remarks cell is capped with Show more', len(pg.query_selector_all('.pcap.capped')) > 0 and pg.query_selector('.pcapb') is not None)
    pg.click('.pcapb'); check('Compare: Show more opens the cell', pg.query_selector('.pcap.open') is not None)
    check('Compare (1280): no sideways page scroll', pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
    pg.click('#setBtn'); pg.wait_for_timeout(500)
    first = pg.eval_on_selector_all('#setDlg > section:first-of-type .slab', 'e => e.map(x => x.firstChild.textContent.trim())')
    check('Settings: five common settings first, the rest under More settings', first == ['Theme', 'Text size', 'Translations', 'Reading mode', 'Tafsir text'] and not pg.eval_on_selector('#setMore', 'e => e.open'), str(first))
    pg.keyboard.press('Escape'); ctx.close()
    ctx, pg = page(b, w=1440, h=900)
    go(pg, u('al-kahf/10/ibn-kathir'), 2000)
    check('desk 1440: the ayah list shows', not pg.eval_on_selector('#rail', 'e => e.hidden'))
    pg.click('#mode [data-v=compare]'); pg.wait_for_timeout(1500); c = pg.eval_on_selector('#rail', 'e => e.hidden')
    pg.click('#mode [data-v=read]'); pg.wait_for_timeout(800)
    check('Compare hides the ayah list and Read one brings it back', c and not pg.eval_on_selector('#rail', 'e => e.hidden'))
    pg.click('#studyBtn'); pg.wait_for_timeout(400)
    check('Study opens on Notes (or the last tab used)', pg.get_attribute('#study [data-st][aria-selected=true]', 'data-st') == 'notes')
    ctx.close()
    ctx, pg = page(b, w=1280, h=800, extra="localStorage.setItem('ct-lectures', JSON.stringify({cur: 0, list: [{id: 'l1', ts: 1, title: 'Talk', clips: [{id: 'x1', kind: 'text', v: 2, title: 'Hi', body: 'Hello'}]}], gone: {}}));")
    go(pg, u('al-kahf/10/topics'), 2500)
    check('desk 1280: the lecture panel opens once the lecture has an item', pg.evaluate("document.body.classList.contains('has-dock')"))
    pg.evaluate("(() => { const s = JSON.parse(localStorage.getItem('tafsir-reader')); s.rail = true; localStorage.setItem('tafsir-reader', JSON.stringify(s)); })()"); pg.reload(); pg.wait_for_timeout(2500)
    cols = pg.eval_on_selector('.topics', 'e => getComputedStyle(e).gridTemplateColumns.split(" ").length')
    tw = pg.eval_on_selector('.topics article h2', 'e => e.getBoundingClientRect().width')
    check('Topics: list stacks above the detail when the reading area is narrow', cols == 1 and tw > 300, f'{cols} cols, title {tw}px')
    pg.click('#lecPresent'); pg.wait_for_timeout(800)
    pg.hover('#present .ppbar [data-pv="1"]'); pg.wait_for_timeout(200)
    bg = pg.eval_on_selector('#present .pp', 'e => getComputedStyle(e).backgroundColor')
    check('presenter keeps its dark background on hover and focus', bg == 'rgb(17, 21, 31)', bg)
    check('presenter: ‹ Previous left, Next › right', 'Next ›' in pg.inner_text('#present .ppbar'))
    pg.keyboard.press('Escape'); ctx.close()
    ctx, pg = page(b, w=1440, h=900)
    go(pg, u(''), 1800)
    order = pg.evaluate("(() => { const y = s => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top + scrollY : -1; }; return [y('#homeGo'), y('.cards'), y('#allgrid'), y('.habout')]; })()")
    check('home: Go to… and the surah cards first, About this project after', 0 <= order[0] < order[1] < order[2] < order[3], str(order))
    check('home: the badges are explained', 'every ayah has its tafsirs' in pg.inner_text('.hlegend'))
    pg.fill('#homeGoQ', '18:10'); pg.press('#homeGoQ', 'Enter'); pg.wait_for_timeout(1500)
    check('home: Go to… accepts 18:10', here(pg) == 'al-kahf/10', here(pg))
    go(pg, u('root/r-sh-d'), 3500)
    txt = pg.inner_text('#view')
    check('Lane: no raw -b2- markers', not __import__('re').search(r'\s-[Ab]\d+-\s', txt) and ('Lane' in txt))
    ctx.close()

def ux_lecture(b):   # F17, F18, F19, F30, F31, F36, F37, F35
    ctx, pg = page(b, w=1360, h=900)
    go(pg, u('lecture'), 1500)
    check('empty lecture: Present, Print and Copy are hidden', pg.query_selector('#lecPresent') is None and pg.query_selector('#lecPrint') is None)
    go(pg, u('al-baqarah/153/ibn-kathir'), 2000)
    pg.click('#lecBtn'); pg.wait_for_timeout(400); pg.click('#lecNew'); pg.wait_for_timeout(400); pg.click('#tplDlg [data-tpl=khutbah]'); pg.wait_for_timeout(600)
    if pg.query_selector('#tplDlg[open]'): pg.keyboard.press('Escape')
    L = [l for l in lists(pg) if l['title'].startswith('Khutbah')]
    cl = L[-1]['clips'] if L else []
    ia = next((i for i, c in enumerate(cl) if c.get('title') == 'The ayah'), -1)
    check('template on an ayah: the ayah goes into "The ayah"', ia >= 0 and ia + 1 < len(cl) and cl[ia + 1].get('kind') == 'ayah' and cl[ia + 1].get('a') == 153, json.dumps([c.get('kind') for c in cl]))
    check('template: named after the ayah', bool(L) and '2:153' in L[-1]['title'], L[-1]['title'] if L else '')
    check('sections are not counted as items', pg.inner_text('#lecCnt') == '1', pg.inner_text('#lecCnt'))
    tap_row(pg, 'article .row[data-k="1"]')
    check('Send to section… is gone from the actions', pg.query_selector('#clipbar [data-ca=sec]') is None)
    pg.click('#clipbar [data-ca=add]'); pg.wait_for_timeout(300)
    check('Add to lecture asks which section', pg.is_visible('.secm') and 'End of the lecture' in pg.inner_text('.secm'))
    pg.click('.secm [data-tosec]:has-text("Points")'); pg.wait_for_timeout(500)
    cl = [l for l in lists(pg) if l['title'].startswith('Khutbah')][-1]['clips']
    ip = next(i for i, c in enumerate(cl) if c.get('title') == 'Points')
    check('the passage lands in the chosen section', cl[ip + 1].get('kind') not in ('text', None) or bool(cl[ip + 1].get('ref')), json.dumps(cl[ip + 1])[:80])
    tap_row(pg, 'article .row[data-k="2"]'); pg.click('#clipbar [data-ca=add]'); pg.wait_for_timeout(300)
    check('the section picker remembers the last choice', 'Points' in (pg.inner_text('.secm [aria-current=true]') if pg.query_selector('.secm [aria-current=true]') else ''))
    pg.keyboard.press('Escape'); pg.evaluate("document.getElementById('pop').hidden = true")
    go(pg, u('lecture'), 1500)
    check('planner: sections are slim headings with a ⋯ menu', len(pg.query_selector_all('.lpmain .clip.tsec.slim .cmore')) >= 6 and pg.query_selector('.lpmain .clip.tsec.slim .cmv') is not None and not pg.is_visible('.lpmain .clip.tsec.slim .cmv'))
    h = pg.eval_on_selector('.lpmain .clip.tsec.slim', 'e => e.getBoundingClientRect().height')
    check('planner: a section heading is slim', h < 110, f'{h}px')
    check('planner: Present shows once there is content', pg.query_selector('#lecPresent') is not None)
    ctx.close()
    ctx, pg = page(b, w=390, h=844, touch=True, layout='focus', extra="localStorage.setItem('ct-lectures', JSON.stringify({cur: 1, list: [{id: 'collected', ts: 1, title: 'Saved', clips: [{id: 'c1', kind: 'ayah', v: 2, s: 18, a: 10, ref: {s: 18, a: 10, tr: 'sahih'}, note: ''}, {id: 'c2', kind: 'ayah', v: 2, s: 18, a: 11, ref: {s: 18, a: 11, tr: 'sahih'}, note: ''}]}, {id: 'l1', ts: 0, title: 'My lecture', clips: []}], gone: {}}));")
    go(pg, u('collections/saved'), 2000)
    check('phone collection: item tools in a ⋯ menu', len(pg.query_selector_all('.colp .clip .cmore')) == 2)
    pg.tap('.colp .clip:first-of-type .cmore summary'); pg.wait_for_timeout(300)
    hh = pg.eval_on_selector('.colp .clip:first-of-type .cmorep [data-cm$=":x"]', 'e => e.getBoundingClientRect().height')
    check('phone collection: 44 px targets', hh >= 44, str(hh))
    pg.tap('.colp .clip:first-of-type .cmorep [data-cm$=":x"]'); pg.wait_for_timeout(400)
    n1 = len(pg.query_selector_all('.colp .clip')); pg.tap('.toast .tundo'); pg.wait_for_timeout(400)
    check('phone collection: Undo brings a removed item back', n1 == 1 and len(pg.query_selector_all('.colp .clip')) == 2, f'{n1}')
    check('phone: the Study tab is never disabled', pg.query_selector('.ptabs [data-ptab=study][aria-disabled=true]') is None)
    pg.tap('.ptabs [data-ptab=study]'); pg.wait_for_timeout(1500)
    check('phone: Study away from an ayah opens the last ayah read', here(pg).startswith('al-kahf/') or here(pg).startswith('al-'), here(pg))
    pg.evaluate("document.getElementById('pLoc').click()"); pg.wait_for_timeout(500)
    check('picker: the dot is explained', 'has tafsirs' in pg.inner_text('.pllg'))
    pg.tap('[data-pls="18"]'); pg.wait_for_timeout(300)
    check('picker: Arabic name isolated with <bdi>', pg.query_selector('#psheet .sub bdi') is not None)
    check('phone: no sideways scroll', pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
    ctx.close()
    ctx, pg = page(b, w=1360, h=900)
    go(pg, u('al-kahf/11/ibn-kathir'), 2500); ctx.set_offline(True)
    pg.click('.tlist [data-t=razi]'); pg.wait_for_timeout(1500)
    t = pg.inner_text('article')
    check('offline: a tafsir that is not saved says so, with Save surahs for offline', 'offline' in t and pg.query_selector('article [data-offhint]') is not None, t[:120])
    ctx.set_offline(False); pg.click('[data-tafretry]'); pg.wait_for_timeout(2500)
    check('offline: Try again loads it once back online', pg.query_selector('.covnote') is not None)
    ctx.close()


with sync_playwright() as p:
    b = p.chromium.launch()
    ONLY = [a[7:] for a in sys.argv if a.startswith('--only=')]
    for t in (urls, layouts, lecture_flow, overview_gone, collections_flow, passage_note, backlinks, root_tabs, lexicons, phone, help_pages, tours, tours_interactive, phrase_notes, phrase_phone, phrase_sync, offline, ux_search, ux_reading, ux_layout, ux_lecture):
        if ONLY and t.__name__ not in ONLY: continue
        try: t(b)
        except Exception as e: check(t.__name__ + ' ran', False, str(e)[:160])
    b.close()
check('no page errors', not ERRS, '; '.join(ERRS[:5]))
print(f'\n{len(FAILS)} failed' if FAILS else '\nall passed')
sys.exit(1 if FAILS else 0)
