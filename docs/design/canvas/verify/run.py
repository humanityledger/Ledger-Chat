"""Full verification of every board in the Design canvas. Usage: python3 run.py [out.json]"""
import glob, json, os, re, sys, hashlib
from html.parser import HTMLParser
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
P = os.path.abspath(os.environ.get('DESIGN_OUT', os.path.join(HERE, '..', 'boards'))) + '/'
SHIM = open(os.path.join(HERE, 'dcshim.js')).read()
AUDIT = open(os.path.join(HERE, 'audit.js')).read()
VOID = {'meta', 'link', 'input', 'br', 'img', 'hr', 'source', 'path', 'rect', 'circle', 'stop', 'ellipse', 'line', 'polyline', 'polygon', 'col', 'wbr'}
files = sorted(f for f in os.listdir(P) if f.endswith('.dc.html'))
R = {}


def fnd(f, k, m):
    R.setdefault(f, []).append((k, m))


# ── static checks
for f in files:
    s = open(P + f).read()
    body = s[s.index('<x-dc>'):s.index('</x-dc>') + 7]
    st, err = [], []

    class Pp(HTMLParser):
        def handle_starttag(self, t, a):
            if t not in VOID: st.append(t)

        def handle_endtag(self, t):
            if t in VOID: return
            if st and st[-1] == t: st.pop()
            else: err.append(t)
    Pp().feed(body)
    if st or err: fnd(f, 'tags', f'sin cerrar {st[-3:]} / sobran {err[:3]}')
    if '<script src="./support.js"></script>' not in s: fnd(f, 'runtime', 'falta support.js')
    if 'data-dc-script' not in s: fnd(f, 'runtime', 'falta el script del componente')
    m = re.search(r"data-props='([^']*)'", s)
    try: json.loads(m.group(1))
    except Exception: fnd(f, 'props', 'data-props no es JSON')
    for bad in re.findall(r'style="[^"]*"', body):
        if ';;' in bad or re.search(r':\s*;', bad): fnd(f, 'css', bad[:80])
    if re.search(r'#[0-9a-fA-F]{7}\b|#[0-9a-fA-F]{5}\b', body): fnd(f, 'css', 'color hex mal formado')

# ── browser checks
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(reduced_motion='reduce')
    ctx.route('**/support.js', lambda r: r.fulfill(body=SHIM, content_type='text/javascript'))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    texts = {}
    for f in files:
        if f == 'Catalogo.dc.html':
            sizes = [((1440, 900), False)]
        else:
            s = open(P + f).read().replace(' ', '')
            mob = '"width":390' in s
            sizes = [((390, 844), False), ((360, 740), True)] if mob else [((1440, 900), False), ((1280, 800), True)]
        for (w, h), secondary in sizes:
            errs.clear()
            pg.set_viewport_size({'width': w, 'height': h})
            pg.goto('file://' + P + f)
            pg.wait_for_function('window.__dcReady === true', timeout=5000)
            allow_low = secondary or f in ('Catalogo.dc.html',)
            res = pg.evaluate(AUDIT, {'allowLow': allow_low})
            tag = '' if not secondary else f'@{w}'
            for x in res['findings']:
                if secondary and x['k'] not in ('off-x', 'clipped', 'overlap', 'ellipsis'): continue
                fnd(f, x['k'] + tag, x['m'])
            for e in res['errors'] + errs: fnd(f, 'js' + tag, e)
            if not secondary:
                texts[f] = res['text']
                for l in res['links']:
                    if not os.path.exists(P + l.split('#')[0]): fnd(f, 'link', l)
                # interactive: click every bound control, re-audit
                n = pg.evaluate('document.querySelectorAll("[data-dc-click]").length')
                for i in range(min(n, 40)):
                    errs.clear()
                    before = pg.evaluate('document.body.innerHTML.length + ":" + document.body.innerHTML.slice(0, 0)')
                    html0 = pg.evaluate('document.body.innerHTML')
                    try:
                        pg.locator('[data-dc-click]').nth(i).click(timeout=2000, force=True)
                    except Exception as e:
                        fnd(f, 'click', f'control {i}: {str(e)[:80]}'); continue
                    html1 = pg.evaluate('document.body.innerHTML')
                    if html0 == html1: fnd(f, 'click-noop', f'control {i} no cambia nada')
                    res = pg.evaluate(AUDIT, {'allowLow': False})
                    for x in res['findings']: fnd(f, x['k'] + f'#click{i}', x['m'])
                    for e in res['errors'] + errs: fnd(f, 'js#click', e)
                    n = pg.evaluate('document.querySelectorAll("[data-dc-click]").length')
    b.close()

# ── content checks on rendered text
FORBID = [(r'\baudita(do|da|dos|das)\b', 'afirma auditoría'), (r'100 ?%( de)? segur', 'promesa absoluta'), (r'imposible de (hackear|romper)', 'promesa absoluta'),
          (r'\bgarantizad[oa]', 'garantía'), (r'lorem|ipsum|\bTODO\b|FIXME|\bXXX\b', 'relleno'), (r'\s[,.;:!?](?!\.)', 'espacio antes de puntuación'), (r'  +', 'doble espacio'),
          (r'\.\.(?!\.)', 'dos puntos seguidos'), (r'\bque que\b|\bde de\b|\bla la\b|\bel el\b|\ben en\b', 'palabra repetida')]
for f, t in texts.items():
    for rx, why in FORBID:
        for m in re.finditer(rx, t, re.I if why != 'relleno' else 0):
            ctx = t[max(0, m.start() - 30):m.end() + 30]
            if why == 'afirma auditoría' and re.search(r'sin auditor|no hay|todavía|cuando haya|ninguna', ctx, re.I): continue
            if why == 'espacio antes de puntuación' and re.search(r'\d\s[,.]|\s[:]\s?\d|[A-Z]\s:', ctx): continue
            fnd(f, 'texto', f'{why}: «{ctx}»')
    for o, c in (('¿', '?'), ('¡', '!'), ('(', ')'), ('«', '»')):
        if t.count(o) != t.count(c) and o in '(«': fnd(f, 'texto', f'{o}{c} desparejados ({t.count(o)}/{t.count(c)})')
    for m in re.finditer(r'¿[^?]{0,160}(?=[.!]|$)', t):
        if '?' not in m.group(0): fnd(f, 'texto', f'¿ sin cerrar: «{m.group(0)[:60]}»')
# identical boards
seen = {}
for f, t in texts.items():
    h = hashlib.sha1(t.encode()).hexdigest()
    if h in seen: fnd(f, 'duplicado', f'mismo texto que {seen[h]}')
    seen[h] = f

# ── canvas
d = json.load(open(os.path.join(HERE, '..', 'canvas.json')))
rects = [(k, v) for k, v in d['boards'].items()]
for i, (a, ra) in enumerate(rects):
    if not os.path.exists(P + a): fnd('canvas.json', 'board', f'falta {a}')
    for b2, rb in rects[i + 1:]:
        if ra['x'] < rb['x'] + rb['w'] and rb['x'] < ra['x'] + ra['w'] and ra['y'] < rb['y'] + rb['h'] and rb['y'] < ra['y'] + ra['h']:
            fnd('canvas.json', 'solape', f'{a} y {b2}')
for f in files:
    if f not in d['boards']: fnd('canvas.json', 'board', f'{f} no está en el lienzo')
nums = sorted(int(v['title'].split(' ')[0]) for v in d['boards'].values() if re.match(r'^\d{3} · ', v.get('title', '')))
if nums != list(range(1, 301)): fnd('canvas.json', 'numeración', f'{len(nums)} numerados; faltan {sorted(set(range(1,301))-set(nums))[:10]} repetidos {[n for n in set(nums) if nums.count(n)>1][:10]}')
for k, v in d['notes'].items():
    for a, ra in rects:
        nx, ny = v['x'], v['y']
        if ra['x'] <= nx < ra['x'] + ra['w'] and ra['y'] <= ny < ra['y'] + ra['h']: fnd('canvas.json', 'nota', f'nota {k} encima de {a}')

out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'report.json')
json.dump(R, open(out, 'w'), ensure_ascii=False, indent=1)
from collections import Counter
c = Counter(k.split('@')[0].split('#')[0] for v in R.values() for k, _ in v)
print('boards with findings:', len(R), '| total:', sum(c.values()))
print(dict(c.most_common()))

allow = json.load(open(os.path.join(HERE, 'allow.json')))['rules']
unexpected = [(f, k, m) for f, v in R.items() for k, m in v
              if not any(k.split('@')[0].split('#')[0] == a and (b == '*' or b == f) for a, b, _ in allow)]
print('sin explicar:', len(unexpected))
sys.exit(1 if unexpected else 0)
for u in unexpected[:40]: print('  ', *u)
