"""Screenshot a design preview: shot.py <out-dir>/index.html <out.png> [WxH] [--dark] [--webkit] [--full] [?query]
Serves the preview over http, with the app's public/ folder for absolute URLs (/worldmap.png ...)."""
import sys, os, threading, functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
html, out = sys.argv[1], sys.argv[2]
args = sys.argv[3:]
size = next((a for a in args if 'x' in a and a[0].isdigit()), '390x844')
q = next((a for a in args if a.startswith('?')), '')
w, h = map(int, size.split('x'))
pdir = os.path.dirname(os.path.abspath(html))
class H(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        rel = path.split('?')[0].lstrip('/')
        p = os.path.join(pdir, rel)
        return p if os.path.exists(p) else os.path.join(ROOT, 'public', rel)
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(('127.0.0.1', 0), H); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    eng = p.webkit if '--webkit' in args else p.chromium
    b = eng.launch(); c = b.new_context(viewport={'width': w, 'height': h}, reduced_motion=('no-preference' if '--motion' in args else 'reduce'), color_scheme='light')
    pg = c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.on('console', lambda m: errs.append('console: ' + m.text[:200]) if m.type == 'error' else None)
    pg.goto(f'http://127.0.0.1:{port}/index.html{q}'); pg.wait_for_timeout(2500)
    if '--dark' in args:
        pg.evaluate("document.documentElement.setAttribute('data-chat-theme','dark')"); pg.wait_for_timeout(200)
    for a in args:
        if a.startswith('click='):
            pg.get_by_text(a[6:], exact=False).first.click(); pg.wait_for_timeout(600)
    if "--text" in args: print(pg.inner_text("body")[:800])
    pg.screenshot(path=out, full_page='--full' in args)
    print(out, 'errors:', [e for e in errs if 'Failed to load resource' not in e][:4]); b.close()
srv.shutdown()
