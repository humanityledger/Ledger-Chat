"""Films the wallet harness on a virtual clock, frame by frame (30 fps).

  python3 wrender.py stills 1 5 12 ...   # JPEGs at those seconds in stills/
  python3 wrender.py frames 60           # frames/00000.jpg ... for 60 s (FROM=1480 resumes a stopped run)
Every frame: advance the page clock by one frame, let React commit, set every CSS and Web animation to
the clock's time, screenshot at the Duo's density (951 x 669 CSS px at 2.8).
"""
import os, sys, time
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import server

HERE = os.path.dirname(os.path.abspath(__file__))
FPS = 30
DPR = 2.8
SYNC = """(v) => {
  const tr = (window.__anim ||= new Map());
  // An animation first seen now began at the virtual time it was made (animate() records it), or else
  // since the last frame: its own currentTime counts real time, which screenshots stretch.
  const since = window.__lastV ?? v;
  for (const a of document.getAnimations()) {
    if (!tr.has(a)) tr.set(a, a.__v0 ?? since);
    const t = v - tr.get(a);
    const end = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming().endTime : Infinity;
    if (a.playState !== 'finished' && Number.isFinite(end) && t >= end) { try { a.finish(); } catch {} continue; }
    if (a.playState === 'finished') continue;
    a.pause();
    a.currentTime = t;
  }
  window.__lastV = v;
}"""
FLUSH = """() => new Promise((r) => { const ch = new MessageChannel(); let n = 0; ch.port1.onmessage = () => { if (++n < 10) ch.port2.postMessage(0); else r(); }; ch.port2.postMessage(0); })"""
INIT = """
const __animate = Element.prototype.animate;
Element.prototype.animate = function (...args) { const a = __animate.apply(this, args); if (window.__vstart != null) a.__v0 = Date.now() - window.__vstart; return a; };
try { delete HTMLCanvasElement.prototype.transferControlToOffscreen; } catch {}
Object.defineProperty(window, 'matchMedia', { value: (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent() { return false; } }) });
"""


def open_page(p):
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text'])
    ctx = b.new_context(viewport={'width': 951, 'height': 669}, device_scale_factor=DPR, timezone_id='Europe/Madrid', locale='en-US')
    pg = ctx.new_page()
    # The Duo's inner display: the status bar at the top (30 pt) and the home indicator at the bottom.
    cdp = ctx.new_cdp_session(pg)
    try:
        cdp.send('Emulation.setSafeAreaInsetsOverride', {'insets': {'top': 30, 'bottom': 18, 'left': 0, 'right': 0}})
    except Exception as e:
        print('safe area:', e)
    pg.on('console', lambda m: print('console:', m.type, m.text[:200]) if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: print('pageerror:', str(e)[:300]))
    pg.clock.install(time=1796805660)  # 9 Dec 2026, 9:41 in Madrid, as on the status bar
    # Stop the clock from flowing with real time: only run_for moves it, so a slow screenshot cannot
    # move the script ahead of the frame it belongs to.
    pg.clock.pause_at(1796805661)
    pg.add_init_script(INIT)
    pg.goto('http://127.0.0.1:8766/')
    for _ in range(40):
        pg.clock.run_for(50)
        pg.evaluate(FLUSH)
        if pg.evaluate('!!(window.__film && window.__film.start)'):
            break
    pg.evaluate('document.fonts.ready')
    for _ in range(10):
        pg.clock.run_for(50); pg.evaluate(FLUSH)
    pg.evaluate('window.__vstart = Date.now(); window.__film.start()')
    return b, pg


def run(times=None, frames=None):
    s = server.serve()
    os.makedirs(f'{HERE}/stills', exist_ok=True)
    os.makedirs(f'{HERE}/frames', exist_ok=True)
    with sync_playwright() as p:
        b, pg = open_page(p)
        start = pg.evaluate('Date.now()')
        want = sorted(float(t) for t in times) if times else None
        n = int(round(frames * FPS)) if frames else int(round(max(want) * FPS)) + 1
        t0 = time.time()
        for k in range(n):
            target = round(k * 1000 / FPS)
            now = pg.evaluate('Date.now()') - start
            if target > now:
                pg.clock.run_for(target - now)
            pg.evaluate(FLUSH)
            pg.evaluate(SYNC, target)
            sec = k / FPS
            if want is not None:
                if any(abs(sec - w) < 0.5 / FPS for w in want):
                    pg.screenshot(path=f'{HERE}/stills/w{sec:06.2f}.jpg', type='jpeg', quality=92)
                    print('still', round(sec, 2), flush=True)
            elif k >= int(os.environ.get('FROM', '0')):
                pg.screenshot(path=f'{HERE}/frames/{k:05d}.jpg', type='jpeg', quality=95)
                if k % 150 == 0:
                    print('frame', k, round(time.time() - t0), 's', flush=True)
        print('log:', pg.evaluate('window.__film.log'))
        print('panel:', pg.evaluate('document.querySelectorAll(".shadow-2xl").length'))
        b.close()
    s.shutdown()


if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        run(times=sys.argv[2:])
    else:
        run(frames=float(sys.argv[2]))
