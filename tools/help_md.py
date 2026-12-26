"""Builds data/help.json from content/help/NN-topic.md (the user manual). One file, loaded only when the manual is opened.

Each file starts with a small header:
    ---
    title: Planning a lecture
    tour: planner              (optional: the guided tour behind the topic's "Show me" button)
    related: collecting, presenting
    ---
then Markdown: ## and ### headings, paragraphs, - and 1. lists, | tables |, > notes, **bold**, *italic*, `code`,
[[Key]] for a keyboard key, and [text](link). Links: /help/<topic> or /help/<topic>#<heading> (checked by the build),
any other /path on the site, or https://… for outside sites.
"""
import html, os, re

TOURS = {'welcome', 'compare', 'planner', 'collections', 'presenter', 'root'}
def slugify(t): return re.sub(r'[^a-z0-9]+', '-', re.sub(r'<[^>]+>', '', t).lower()).strip('-')

def inline(s):
    s = html.escape(s, quote=False)
    s = re.sub(r'`([^`]+)`', lambda m: '<code>' + m.group(1) + '</code>', s)
    s = re.sub(r'\[\[([^\]]+)\]\]', r'<kbd>\1</kbd>', s)
    s = re.sub(r'\*\*([^*]+)\*\*', r'<b>\1</b>', s)
    s = re.sub(r'(?<![\w*])\*([^*\s][^*]*?)\*(?![\w*])', r'<i>\1</i>', s)
    def link(m):
        text, href = m.group(1), m.group(2)
        if href.startswith('http'): return f'<a href="{html.escape(href)}" target="_blank" rel="noopener">{text} ↗</a>'
        if href.startswith('/help/') and '#' in href: href = href.replace('#', '/')
        return f'<a href="{html.escape(href)}" data-site="1">{text}</a>'
    return re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', link, s)

def md(src):
    out, heads, lines, i = [], [], src.split('\n'), 0
    while i < len(lines):
        l = lines[i]
        if not l.strip(): i += 1; continue
        m = re.match(r'(#{2,3}) (.+)', l)
        if m:
            lvl, t = len(m.group(1)), m.group(2).strip(); hid = slugify(t); heads.append([hid, t, lvl])
            out.append(f'<h{lvl} id="h-{hid}">{inline(t)}</h{lvl}>'); i += 1; continue
        if l.startswith('|'):
            rows = []
            while i < len(lines) and lines[i].startswith('|'):
                cells = [c.strip() for c in lines[i].strip().strip('|').split('|')]
                if not all(re.fullmatch(r':?-{2,}:?', c) for c in cells): rows.append(cells)
                i += 1
            h, body = rows[0], rows[1:]
            out.append('<div class="htab"><table><thead><tr>' + ''.join(f'<th scope="col">{inline(c)}</th>' for c in h) + '</tr></thead><tbody>' +
                       ''.join('<tr>' + ''.join(f'<td>{inline(c)}</td>' for c in r) + '</tr>' for r in body) + '</tbody></table></div>'); continue
        if l.startswith('> '):
            buf = []
            while i < len(lines) and lines[i].startswith('>'): buf.append(lines[i][1:].strip()); i += 1
            out.append('<aside class="hnote"><p>' + inline(' '.join(buf)) + '</p></aside>'); continue
        if re.match(r'(- |\d+\. )', l):
            ordered = not l.startswith('- '); items = []
            while i < len(lines) and re.match(r'(- |\d+\. |   +\S)', lines[i]):
                if re.match(r'(- |\d+\. )', lines[i]): items.append(re.sub(r'^(- |\d+\. )', '', lines[i]))
                else: items[-1] += ' ' + lines[i].strip()
                i += 1
            tag = 'ol' if ordered else 'ul'
            out.append(f'<{tag}>' + ''.join(f'<li>{inline(x)}</li>' for x in items) + f'</{tag}>'); continue
        buf = []
        while i < len(lines) and lines[i].strip() and not re.match(r'(#{2,3} |\||> |- |\d+\. )', lines[i]): buf.append(lines[i].strip()); i += 1
        out.append('<p>' + inline(' '.join(buf)) + '</p>')
    return '\n'.join(out), heads

def plain(h): return html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', h))).strip()

def build_help(folder, err):
    if not os.path.isdir(folder): return None
    topics = []
    for f in sorted(os.listdir(folder)):
        m = re.match(r'(\d\d)-([a-z0-9-]+)\.md$', f)
        if not m: continue
        src = open(os.path.join(folder, f), encoding='utf-8').read()
        hm = re.match(r'---\n(.*?)\n---\n', src, re.S)
        if not hm: err(f'content/help/{f}', 'missing the --- header'); continue
        meta = dict(re.findall(r'^(\w+):\s*(.*)$', hm.group(1), re.M))
        body, heads = md(src[hm.end():])
        t = {'slug': m.group(2), 'n': int(m.group(1)), 'title': meta.get('title', m.group(2)), 'html': body, 'heads': heads,
             'related': [x.strip() for x in meta.get('related', '').split(',') if x.strip()], 'text': plain(body)}
        if meta.get('tour'):
            if meta['tour'] not in TOURS: err(f'content/help/{f}', f'unknown tour "{meta["tour"]}"')
            t['tour'] = meta['tour']
        topics.append(t)
    known = {t['slug']: {h[0] for h in t['heads']} for t in topics}
    for t in topics:   # every link inside the manual must lead somewhere
        for r in t['related']:
            if r not in known: err(f'content/help ({t["slug"]})', f'related topic "{r}" does not exist')
        for href in re.findall(r'href="/help/([^"]*)"', t['html']):
            parts = href.split('/')
            if parts[0] not in known: err(f'content/help ({t["slug"]})', f'link to missing topic /help/{href}')
            elif len(parts) > 1 and parts[1] not in known[parts[0]]: err(f'content/help ({t["slug"]})', f'link to missing heading /help/{href}')
    return {'topics': topics}
