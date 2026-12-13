import sys
from playwright.sync_api import sync_playwright
import os
HERE=os.path.dirname(os.path.abspath(__file__))
SHIM=open(os.path.join(HERE,'dcshim.js')).read()
P=os.path.abspath(os.environ.get('DESIGN_OUT', os.path.join(HERE,'..','boards')))+'/'
# args: name[:clickIndex][@WxH] ...
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(reduced_motion='reduce')
    c.route('**/support.js', lambda r: r.fulfill(body=SHIM, content_type='text/javascript'))
    c.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
    pg=c.new_page(); outs=[]
    for a in sys.argv[1:]:
        size='390x844'
        if '@' in a: a,size=a.split('@')
        clk=None
        if ':' in a: a,clk=a.split(':'); clk=int(clk)
        w,h=map(int,size.split('x')); pg.set_viewport_size({'width':w,'height':h})
        pg.goto('file://'+P+a+'.dc.html'); pg.wait_for_function('window.__dcReady===true')
        if clk is not None: pg.locator('[data-dc-click]').nth(clk).click(force=True); pg.wait_for_timeout(100)
        o=f'/tmp/s_{a}_{clk}_{w}.png'; pg.screenshot(path=o); outs.append(o)
    from PIL import Image
    ims=[Image.open(o) for o in outs]; H=max(i.height for i in ims); Wt=sum(i.width for i in ims)+10*(len(ims)-1)
    s=Image.new('RGB',(Wt,H),'#888'); x=0
    for i in ims: s.paste(i,(x,0)); x+=i.width+10
    s.save('/tmp/sheet.png'); print('/tmp/sheet.png', s.size)
