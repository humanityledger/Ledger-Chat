"""Collects the fold frames sent back from the browser (tool results starting with CHUNK:)."""
import json, glob, base64, os
import os as _os
HERE_ = _os.path.dirname(_os.path.abspath(__file__))
REPO_ = _os.path.abspath(_os.path.join(HERE_, '../../..'))
FRAMES_ = _os.environ.get('DUO_FRAMES', '/tmp/duo-frames')  # captures from the mockup generator (unpack.py)
OUT = FRAMES_
got = {}
for f in sorted(glob.glob('/tmp/claude-tool-results/*/*.txt'), key=os.path.getmtime):
    try:
        t = json.load(open(f))[0]['text'].strip()
    except Exception:
        continue
    try:
        if t.startswith('"'):
            t = json.JSONDecoder().raw_decode(t)[0]
        if not t.startswith('CHUNK:'):
            continue
        items = json.loads(t[6:]).items()
    except Exception:
        continue  # a result cut short: fetched again in smaller chunks
    for k, item in items:
        got[k] = item
for k, item in got.items():
    open(f'{OUT}/{k}.webp', 'wb').write(base64.b64decode(item['data']))
    json.dump(item['meta'], open(f'{OUT}/{k}.json', 'w'))
have = sorted(int(k[1:]) for k in got if k[0] == 'd')
print(len(have), 'frames; missing:', [a for a in range(181) if a not in have])
