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

def touch_drag(ctx, pg, pts):   # a real touch gesture (touchstart, moves, touchend) through the DevTools protocol
    cdp = ctx.new_cdp_session(pg)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': pts[0][0], 'y': pts[0][1]}]})
    for x, y in pts[1:]: cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y}]}); pg.wait_for_timeout(15)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
def line(a, b, n=10): return [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1)]
MAIN = ['', 'al-kahf/10', 'al-kahf/10/ibn-kathir', 'al-kahf/10/compare', 'al-kahf/10/topics', 'al-kahf/10-16', 'lecture', 'collections', 'collections/collected',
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
        touch_drag(ctx, pg, line((w - 40, 220), (40, 225), 6)); pg.wait_for_timeout(700)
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
    pg.click('#setBtn'); pg.wait_for_timeout(500)
    check('Settings has a Help section', 'Replay the welcome tour' in pg.inner_text('#setDlg'))
    ctx.close()

def run_tour(pg, limit=25):   # press Next until the tour ends; returns the number of steps seen
    n = 0
    while pg.query_selector('#tourL') and n < limit:
        pg.wait_for_function('!document.querySelector("#tourL") || !document.querySelector("#tourL").classList.contains("tour-wait")', timeout=10000)
        if not pg.query_selector('#tourL'): break
        pg.click('#tourNext'); pg.wait_for_timeout(450); n += 1
    return n

def tours(b):
    for layout, w, h, touch in [('desk', 1360, 900, False), ('focus', 1360, 900, False), ('folio', 1360, 900, False), ('classic', 1360, 900, False), ('focus', 390, 844, True), ('desk', 1024, 768, False)]:
        ctx, pg = page(b, w, h, layout, 'dark' if layout == 'folio' else 'light', touch=touch)
        n0 = len(ERRS)
        go(pg, u('al-kahf/10/ibn-kathir', tour=True), 1500); pg.wait_for_timeout(1500)
        started = pg.query_selector('#tourL') is not None
        n = run_tour(pg)
        check(f'welcome tour runs start to finish ({layout} {w}px)', started and n >= 9 and pg.query_selector('#tourL') is None and len(ERRS) == n0, f'{n} steps')
        check(f'welcome tour returns to the page ({layout} {w}px)', here(pg) == 'al-kahf/10/ibn-kathir', here(pg))
        ctx.close()
    ctx, pg = page(b)
    go(pg, u('al-kahf/10', tour=True), 1500); pg.wait_for_timeout(1500)
    if pg.query_selector('#tourL'): pg.click('#tourSkip'); pg.wait_for_timeout(500)
    check('Skip ends the tour', pg.query_selector('#tourL') is None)
    pg.reload(); pg.wait_for_timeout(2800)
    check('the tour does not restart after reload', pg.query_selector('#tourL') is None and 'skipped' in (pg.evaluate("localStorage.getItem('ct-tours')") or ''))
    pg.click('#setBtn'); pg.wait_for_timeout(500); pg.click('#setDlg [data-tour=welcome]'); pg.wait_for_timeout(1500)
    check('Settings › Help › Replay starts the welcome tour', pg.query_selector('#tourL') is not None)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(500); check('Esc skips a tour', pg.query_selector('#tourL') is None)
    for touch, w, h in [(False, 1360, 900), (True, 390, 844)]:
        c2, p2 = page(b, w, h, 'desk', 'light', touch=touch, extra="localStorage.setItem('ct-tours', JSON.stringify({seen: {welcome: 'done'}}));")
        for name in ['compare', 'planner', 'collections', 'presenter', 'root']:
            go(p2, u('sources'), 1000); p2.goto(u('tour/' + name, tour=True)); p2.wait_for_timeout(2500)
            started = p2.query_selector('#tourL') is not None; n = run_tour(p2)
            check(f'{name} tour runs ({w}px)', started and n >= 3 and p2.query_selector('#tourL') is None, f'{n} steps')
            # with real paths, opening /tour/<name> loads a fresh page, so there is no earlier page to return to
            check(f'{name} tour returns you where you were ({w}px)', here(p2) == ('' if PATH else 'sources') and p2.query_selector('#present .pp') is None, here(p2))
        c2.close()
    c3, p3 = page(b, extra="localStorage.setItem('ct-tours', JSON.stringify({seen: {welcome: 'done'}}));")
    go(p3, u('al-kahf/10/compare', tour=True), 1500)
    try: p3.wait_for_function("document.querySelector('#tourT') && document.querySelector('#tourT').textContent", timeout=6000)
    except Exception: pass
    check('an area tour starts the first time the area opens', p3.query_selector('#tourL') is not None and 'Choose the works' in p3.inner_text('#tourT'))
    if p3.query_selector('#tourOff'): p3.check('#tourOff'); p3.click('#tourSkip'); p3.wait_for_timeout(400)
    go(p3, u('lecture', tour=True), 1500); p3.wait_for_timeout(1500)
    check('"Don\'t show tips" stops the area tours', p3.query_selector('#tourL') is None)
    lec = p3.evaluate("localStorage.getItem('ct-lectures')")
    p3.goto(u('tour/planner', tour=True)); p3.wait_for_timeout(2500); run_tour(p3)
    check('a tour leaves lectures and collections unchanged', p3.evaluate("localStorage.getItem('ct-lectures')") == lec)
    c3.close()
    c4, p4 = page(b)
    go(p4, u('al-kahf/10'), 1500); p4.wait_for_timeout(2000)
    check('?notour=1 keeps tours from starting', p4.query_selector('#tourL') is None)
    c4.close()

with sync_playwright() as p:
    b = p.chromium.launch()
    for t in (urls, layouts, lecture_flow, overview_gone, collections_flow, passage_note, backlinks, phone, help_pages, tours, offline):
        try: t(b)
        except Exception as e: check(t.__name__ + ' ran', False, str(e)[:160])
    b.close()
check('no page errors', not ERRS, '; '.join(ERRS[:5]))
print(f'\n{len(FAILS)} failed' if FAILS else '\nall passed')
sys.exit(1 if FAILS else 0)
