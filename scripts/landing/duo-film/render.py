"""Films index.html: render(t) for every frame at 30 fps, one H.264 file per scene, joined at the end.

  python3 render.py stills 2 9 20 ...     # JPEG stills at those seconds, in stills/
  python3 render.py film                  # out/ledger-chat-iphone-duo.mp4
"""
import http.server, os, socketserver, subprocess, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = 8765
FPS = 30


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    handler.log_message = lambda *a: None
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def page_of(p):
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text'])
    pg = b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1)
    pg.on('console', lambda m: print('console:', m.text) if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: print('pageerror:', e))
    pg.goto(f'http://127.0.0.1:{PORT}/index.html')
    pg.evaluate('window.ready')
    return b, pg


def shot(pg, t):
    pg.evaluate(f'window.render({t:.5f})')
    pg.evaluate('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))')
    return pg.screenshot(type='jpeg', quality=92)


def stills(times):
    os.makedirs(f'{ROOT}/stills', exist_ok=True)
    with sync_playwright() as p:
        b, pg = page_of(p)
        for t in times:
            open(f'{ROOT}/stills/t{float(t):06.2f}.jpg', 'wb').write(shot(pg, float(t)))
            print('still', t)
        b.close()


def film(scenes):
    os.makedirs(f'{ROOT}/out/parts', exist_ok=True)
    with sync_playwright() as p:
        b, pg = page_of(p)
        dur = pg.evaluate('window.DURATION')
        cuts = list(range(0, int(dur), 10)) + [dur]
        for i in range(len(cuts) - 1):
            if scenes and i not in scenes:
                continue
            a, z = cuts[i], cuts[i + 1]
            tmp, final = f'{ROOT}/out/parts/s{i:02d}.tmp.mp4', f'{ROOT}/out/parts/s{i:02d}.mp4'
            ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', str(FPS), '-c:v', 'mjpeg', '-i', '-',
                                   '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-r', str(FPS),
                                   '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', tmp], stdin=subprocess.PIPE)
            n = int(round((z - a) * FPS))
            for k in range(n):
                ff.stdin.write(shot(pg, a + k / FPS))
            ff.stdin.close()
            if ff.wait() == 0:
                os.replace(tmp, final)
                print('scene', i, a, z, flush=True)
        b.close()
    parts = sorted(f for f in os.listdir(f'{ROOT}/out/parts') if f.endswith('.mp4') and '.tmp' not in f)
    open(f'{ROOT}/out/list.txt', 'w').write(''.join(f"file 'parts/{f}'\n" for f in parts))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', f'{ROOT}/out/list.txt', '-c', 'copy', '-movflags', '+faststart', f'{ROOT}/out/ledger-chat-iphone-duo.mp4'], check=True)
    print('film written')


if __name__ == '__main__':
    httpd = serve()
    if sys.argv[1] == 'stills':
        stills(sys.argv[2:])
    else:
        film([int(x) for x in sys.argv[2:]])
    httpd.shutdown()
