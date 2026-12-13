"""Shared pieces for the 15 Ledger Chat artboards: one stylesheet, one header, one icon set (the design standard)."""
import os

import os
OUT = os.environ.get('DESIGN_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'boards'))
os.makedirs(OUT, exist_ok=True)

CSS = """body{margin:0}
a{color:#15171c}a:hover{color:#475061}
.scr{width:100%;height:844px;box-sizing:border-box;background:#f7f8fa;font-family:Inter,system-ui,sans-serif;color:#15171c;display:flex;flex-direction:column;overflow:hidden}
.hdr{height:64px;flex:none;box-sizing:border-box;display:flex;align-items:center;gap:4px;padding:0 8px;background:#fff;border-bottom:1px solid #e4e7ec}.hdr.flat{border-bottom:0}
.ib{width:44px;height:44px;flex:none;border:0;background:transparent;border-radius:22px;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
.ttl{margin:0;font-size:17px;line-height:22px;font-weight:600}.sub{margin:0;font-size:12.5px;line-height:16px;color:#5b606b}
.body{flex:1;min-height:0;padding:16px;display:flex;flex-direction:column;gap:12px}
.sec{margin:12px 0 -4px;font-size:12px;line-height:16px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#5b606b}
.card{background:#fff;border:1px solid #e4e7ec;border-radius:16px;overflow:hidden}.pad{padding:16px}
.row{display:flex;align-items:center;gap:12px;min-height:56px;padding:10px 16px;box-sizing:border-box;border-top:1px solid #eceef2;text-decoration:none;color:#15171c}.row:first-child{border-top:0}
.ico{width:40px;height:40px;flex:none;border-radius:12px;background:#f2f4f7;display:flex;align-items:center;justify-content:center}
.av{width:40px;height:40px;flex:none;border-radius:20px;background:#eceef2;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;color:#3d424b}
.t1{margin:0;font-size:15px;line-height:22px;font-weight:500}.t1s{margin:0;font-size:15px;line-height:22px;font-weight:600}
.t2{margin:0;font-size:13px;line-height:19px;color:#475061}.t3{margin:0;font-size:12.5px;line-height:17px;color:#5b606b}
.mx{flex:1;min-width:0}.ell{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cl2{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.note{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;background:#f2f4f7;border-radius:12px;font-size:13px;line-height:19px;color:#475061}.note svg{flex:none;margin-top:2px}
.warn{display:flex;gap:10px;align-items:flex-start;padding:12px 16px;background:#fff7ed;border-bottom:1px solid #fde4c8;font-size:13px;line-height:19px;color:#7c2d12}.warn svg{flex:none;margin-top:1px}
.bp{width:100%;height:48px;border:0;border-radius:10px;background:#15171c;color:#fff;font:inherit;font-size:15px;font-weight:600;cursor:pointer}
.bs{height:40px;padding:0 14px;border:1px solid #d0d5dd;border-radius:10px;background:#fff;color:#15171c;font:inherit;font-size:14px;font-weight:600;cursor:pointer;flex:none}.bc{height:36px;padding:0 12px;font-size:13px}.bd{color:#b42318;border-color:#f1c7c3}
.bt{height:44px;border:0;background:transparent;color:#475061;font:inherit;font-size:14px;font-weight:500;cursor:pointer}
.bar{flex:none;padding:12px 16px 20px;background:#fff;border-top:1px solid #e4e7ec}.help{margin:8px 0 0;font-size:12.5px;line-height:17px;color:#5b606b;text-align:center}
.st{display:inline-flex;align-items:center;gap:6px;font-size:13px;line-height:19px;font-weight:500;flex:none}
.sw{position:relative;width:48px;height:28px;flex:none;border:0;border-radius:14px;padding:3px;box-sizing:border-box;display:flex;cursor:pointer}.sw::after{content:"";position:absolute;inset:-8px -4px}.lk{display:inline-flex;align-items:center;justify-content:center;min-height:44px;font-weight:600;color:#15171c}.sw span{width:22px;height:22px;border-radius:11px;background:#fff;box-shadow:0 1px 2px rgba(16,24,40,.2)}
.ch{width:100%;display:flex;gap:12px;align-items:center;min-height:56px;padding:10px 16px;box-sizing:border-box;border:0;background:#fff;font:inherit;text-align:left;cursor:pointer;color:#15171c}
.rd{width:20px;height:20px;flex:none;border-radius:10px;box-sizing:border-box}
.fld{display:block;width:100%;box-sizing:border-box;height:44px;border:1px solid #d0d5dd;border-radius:10px;padding:0 12px;font:inherit;font-size:15px;background:#fff;color:#15171c}
.lab{display:block;margin:0 0 6px;font-size:13px;line-height:19px;font-weight:600;color:#3d424b}.sr{position:absolute;left:-9999px}
.bar6{height:6px;border-radius:3px;background:#eceef2}.bar6 div{height:6px;border-radius:3px;background:#15171c}
.seg{display:flex;gap:4px;padding:3px;border-radius:10px;background:#f2f4f7;overflow-x:auto;scrollbar-width:none}"""

_L = CSS.split("\n")
CSS = "\n".join("".join(_L[i:i+2]) for i in range(0, len(_L), 2))

FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&amp;display=swap">'


def svg(paths, color='#15171c', size=20, sw='1.9', label=None):
    a11y = f'role="img" aria-label="{label}"' if label else 'aria-hidden="true"'
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="{color}" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round" {a11y}>{paths}</svg>')


P = {
    'back': '<path d="M15 18l-6-6 6-6"></path>',
    'chev': '<path d="M9 18l6-6-6-6"></path>',
    'check': '<path d="M5 12l5 5L20 7"></path>',
    'pause': '<circle cx="12" cy="12" r="9"></circle><path d="M10 9v6M14 9v6"></path>',
    'alert': '<circle cx="12" cy="12" r="9"></circle><path d="M12 8v5M12 16h.01"></path>',
    'x': '<circle cx="12" cy="12" r="9"></circle><path d="M9 9l6 6M15 9l-6 6"></path>',
    'clock': '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>',
    'lock': '<rect x="4" y="11" width="16" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path>',
    'shield': '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"></path>',
    'search': '<circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path>',
    'key': '<circle cx="8" cy="15" r="4"></circle><path d="M11 12l9-9M17 6l3 3M14 9l2 2"></path>',
    'qr': '<rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><path d="M14 14h3v3M21 14v7h-4M14 18v3"></path>',
    'phone': '<rect x="6" y="2" width="12" height="20" rx="2.5"></rect><path d="M11 18h2"></path>',
    'laptop': '<rect x="3" y="4" width="18" height="12" rx="2"></rect><path d="M2 20h20"></path>',
    'tablet': '<rect x="4" y="2" width="16" height="20" rx="2.5"></rect><path d="M11 18h2"></path>',
    'file': '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path><path d="M14 3v5h5"></path>',
    'video': '<rect x="3" y="5" width="13" height="14" rx="2"></rect><path d="M16 10l5-3v10l-5-3"></path>',
    'link': '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"></path>',
    'send': '<path d="M5 12h14M13 6l6 6-6 6"></path>',
    'plus': '<path d="M12 5v14M5 12h14"></path>',
    'offline': '<path d="M2 8.5a16 16 0 0 1 5-2.9M22 8.5a16 16 0 0 0-9.5-3.4M5 12.5a10 10 0 0 1 3-1.6M19 12.5a10 10 0 0 0-3.5-1.8M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M3 3l18 18"></path>',
    'chat': '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>',
    'mega': '<path d="M3 11l15-6v14L3 13zM7 12.5V18a2 2 0 0 0 4 0v-4"></path>',
    'code': '<path d="M8 6l-6 6 6 6M16 6l6 6-6 6"></path>',
    'cal': '<rect x="3" y="4" width="18" height="17" rx="2"></rect><path d="M3 9h18M8 2v4M16 2v4"></path>',
    'archive': '<rect x="3" y="4" width="18" height="5" rx="1"></rect><path d="M5 9v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"></path>',
    'reload': '<path d="M21 12a9 9 0 1 1-3-6.7M21 4v5h-5"></path>',
    'mic': '<rect x="9" y="3" width="6" height="12" rx="3"></rect><path d="M5 11a7 7 0 0 0 14 0M12 18v3"></path>',
    'spk': '<path d="M4 9v6h4l5 4V5L8 9z"></path><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"></path>',
    'hang': '<path d="M3 15c5-5 13-5 18 0l-2.5 2.5-3.5-1.5v-2.5a10 10 0 0 0-6 0V16l-3.5 1.5z"></path>',
    'server': '<rect x="3" y="4" width="18" height="7" rx="1.5"></rect><rect x="3" y="13" width="18" height="7" rx="1.5"></rect><path d="M7 7.5h.01M7 16.5h.01"></path>',
    'users': '<circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"></path>',
    'mail': '<rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="M3 7l9 6 9-6"></path>',
    'help': '<circle cx="12" cy="12" r="9"></circle><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01"></path>',
}

OK, WARN, DANGER, T3 = '#1f7a3d', '#9a3412', '#b42318', '#5b606b'


def status(kind, word):
    """Icon plus word, never a coloured dot alone."""
    color, icon = {'ok': (OK, 'check'), 'warn': (WARN, 'pause'), 'off': (WARN, 'alert'), 'danger': (DANGER, 'x'), 'muted': (T3, 'clock')}[kind]
    return f'<span class="st" style="color: {color}">{svg(P[icon], color, 16, "2.2")}{word}</span>'


def header(title, sub=None, flat=False, right=''):
    t = f'<div class="mx"><h1 class="ttl ell">{title}</h1>' + (f'<p class="sub ell">{sub}</p>' if sub else '') + '</div>'
    return (f'<header class="hdr{" flat" if flat else ""}"><button type="button" class="ib" aria-label="Volver">{svg(P["back"], size=20, sw="2")}</button>'
            f'{t}{right}</header>')


def page(name, title, inner, script='renderVals() { return {}; }', lang='es', preview=(390, 844)):
    html = f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{FONT}
<style>
{CSS}
</style>
</helmet>
{inner}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{preview[0]},"height":{preview[1]}}}}}'>
class Component extends DCLogic {{
{script}
}}
</script>
</body>
</html>
"""
    with open(os.path.join(OUT, name), 'w', encoding='utf-8') as f:
        f.write(html)
    return name


def switch_vals():
    """renderVals helper text for a switch list: each item gets aria, track and side."""
    return ("aria: on ? 'true' : 'false', track: on ? '#15171c' : '#d0d5dd', side: on ? 'flex-end' : 'flex-start'")


# ── Kit for the 40 new artboards (13 Dec 2026) ─────────────────────────────
P.update({
    'user': '<circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path>',
    'at': '<circle cx="12" cy="12" r="4"></circle><path d="M16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1"></path>',
    'bell': '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"></path><path d="M10.3 21a2 2 0 0 0 3.4 0"></path>',
    'eye': '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle>',
    'palette': '<circle cx="12" cy="12" r="9"></circle><circle cx="8" cy="10" r="1.2"></circle><circle cx="12" cy="7.5" r="1.2"></circle><circle cx="16" cy="10" r="1.2"></circle><path d="M12 21a2 2 0 0 1 0-4h2a3 3 0 0 0 3-3"></path>',
    'db': '<ellipse cx="12" cy="5" rx="8" ry="3"></ellipse><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"></path>',
    'globe': '<circle cx="12" cy="12" r="9"></circle><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"></path>',
    'ban': '<circle cx="12" cy="12" r="9"></circle><path d="M5.6 5.6l12.8 12.8"></path>',
    'timer': '<circle cx="12" cy="13" r="8"></circle><path d="M12 9v4l2.5 2M9 2h6"></path>',
    'device': '<rect x="6" y="2" width="12" height="20" rx="2.5"></rect><path d="M11 18h2"></path>',
    'phonecall': '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"></path>',
    'missed': '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"></path><path d="M16 3l5 5M21 3l-5 5"></path>',
    'out': '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"></path><path d="M15 3h6v6M21 3l-6 6"></path>',
    'in': '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"></path><path d="M21 3l-6 6M15 4v5h5"></path>',
    'camoff': '<path d="M3 3l18 18M16 16H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h1M10 6h4a2 2 0 0 1 2 2v3l5-3v9"></path>',
    'screen': '<rect x="3" y="4" width="18" height="12" rx="2"></rect><path d="M12 16v4M8 20h8M12 8v5M9.5 10.5L12 8l2.5 2.5"></path>',
    'flip': '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4"></path>',
    'flag': '<path d="M5 21V4M5 4h11l-2 4 2 4H5"></path>',
    'trash': '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"></path>',
    'edit': '<path d="M4 20h4L19 9l-4-4L4 16z"></path><path d="M13.5 6.5l4 4"></path>',
    'image': '<rect x="3" y="4" width="18" height="16" rx="2"></rect><circle cx="9" cy="10" r="2"></circle><path d="M21 16l-5-5-9 9"></path>',
    'text': '<path d="M5 6V4h14v2M12 4v16M9 20h6"></path>',
    'heart': '<path d="M12 20s-8-4.6-8-10.2A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.8C20 15.4 12 20 12 20z"></path>',
    'crown': '<path d="M3 8l4 4 5-6 5 6 4-4-2 11H5z"></path>',
    'gear': '<circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"></path>',
    'sun': '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path>',
    'moon': '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"></path>',
    'auto': '<circle cx="12" cy="12" r="9"></circle><path d="M12 3v18" stroke-width="1.9"></path><path d="M12 3a9 9 0 0 1 0 18z" fill="#15171c"></path>',
    'calplus': '<rect x="3" y="4" width="18" height="17" rx="2"></rect><path d="M3 9h18M8 2v4M16 2v4M12 12v6M9 15h6"></path>',
    'filter': '<path d="M3 5h18l-7 8v6l-4 2v-8z"></path>',
    'reply': '<path d="M9 14L4 9l5-5"></path><path d="M4 9h10a6 6 0 0 1 6 6v5"></path>',
    'more': '<circle cx="5" cy="12" r="1"></circle><circle cx="12" cy="12" r="1"></circle><circle cx="19" cy="12" r="1"></circle>',
    'scan': '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16"></path>',
})

CHEV = svg(P['chev'], '#727a88', 18, '2')


def row(icon, title, sub=None, right=CHEV, href='#', bold=False, ico_style=''):
    """A list row (56 px min). icon: key in P, an avatar string starting with '<', or None."""
    lead = '' if icon is None else (icon if icon.startswith('<') else f'<div class="ico"{ico_style}>{svg(P[icon])}</div>')
    t = f'<p class="{"t1s" if bold else "t1"}">{title}</p>' + (f'<p class="t3 cl2">{sub}</p>' if sub else '')
    tag = 'a' if href else 'div'
    h = f' href="{href}"' if href else ''
    return f'<{tag}{h} class="row">{lead}<div class="mx">{t}</div>{right}</{tag}>'


def av(ini, size=40, bg='#eceef2', fg='#3d424b'):
    return f'<div class="av" style="width: {size}px; height: {size}px; border-radius: {size // 2}px; font-size: {max(12, size // 3)}px; background: {bg}; color: {fg}">{ini}</div>'


def sw(on, label):
    """A static switch drawn in its state."""
    return (f'<button type="button" role="switch" class="sw" aria-checked="{"true" if on else "false"}" aria-label="{label}" '
            f'style="background: {"#15171c" if on else "#d0d5dd"}; justify-content: {"flex-end" if on else "flex-start"}"><span></span></button>')


def toggle_row(title, sub, on):
    t = f'<p class="t1">{title}</p>' + (f'<p class="t3">{sub}</p>' if sub else '')
    return f'<div class="row"><div class="mx">{t}</div>{sw(on, title)}</div>'


def radio(sel):
    return f'<span class="rd" style="border: {"6px solid #15171c" if sel else "2px solid #a3a9b4"}"></span>'


def radio_row(title, sub, sel):
    t = f'<span class="t1" style="display: block">{title}</span>' + (f'<span class="t3" style="display: block">{sub}</span>' if sub else '')
    return f'<button type="button" role="radio" aria-checked="{"true" if sel else "false"}" class="ch" style="border-top: 1px solid #eceef2">{radio(sel)}<span class="mx">{t}</span></button>'


def radios(items, label):
    """items: [(title, sub, selected)]; the first row has no top border."""
    out = ''.join(radio_row(*it) for it in items).replace('style="border-top: 1px solid #eceef2"', 'style="border-top: 0"', 1)
    return f'<div class="card" role="radiogroup" aria-label="{label}">{out}</div>'


def card(inner, pad=False, style=''):
    return f'<div class="card{" pad" if pad else ""}"{f" style=\"{style}\"" if style else ""}>{inner}</div>'


def sec(text, first=False):
    return f'<p class="sec"{" style=\"margin-top: 0\"" if first else ""}>{text}</p>'


def note(icon, text):
    return f'<div class="note">{svg(P[icon], "#475061", 16, "2")}<span>{text}</span></div>'


def bar(primary, help_text=None, secondary=None):
    if secondary:
        inner = f'<div style="display: flex; gap: 8px"><button type="button" class="bp" style="flex: 1">{primary}</button><button type="button" class="bs" style="height: 48px">{secondary}</button></div>'
    else:
        inner = f'<button type="button" class="bp">{primary}</button>'
    return f'<div class="bar">{inner}{f"<p class=\"help\">{help_text}</p>" if help_text else ""}</div>'


def seg(labels, active=0):
    b = []
    for i, l in enumerate(labels):
        on = i == active
        b.append(f'<button type="button" role="tab" aria-selected="{"true" if on else "false"}" style="flex: 1 0 auto; height: 36px; padding: 0 10px; white-space: nowrap; border: 0; border-radius: 8px; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; background: {"#ffffff" if on else "transparent"}; color: {"#15171c" if on else "#475061"}; box-shadow: {"0 1px 2px rgba(16,24,40,0.08)" if on else "none"}">{l}</button>')
    return f'<div class="seg" role="tablist">{"".join(b)}</div>'


def toolbar(inner):
    return f'<div style="flex: none; padding: 12px 16px; background: #ffffff; border-bottom: 1px solid #e4e7ec; display: flex; flex-direction: column; gap: 12px">{inner}</div>'


def searchbox(fid, placeholder, white=False):
    bg = 'background: #ffffff; border: 1px solid #e4e7ec' if white else 'background: #f2f4f7'
    return (f'<div style="display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 12px; border-radius: 10px; {bg}">{svg(P["search"], "#5b606b", 16, "2")}'
            f'<label for="{fid}" class="sr">{placeholder}</label><input id="{fid}" placeholder="{placeholder}" style="flex: 1; border: 0; background: transparent; font: inherit; font-size: 15px; outline: none"></div>')


def ib(icon, label, color='#15171c'):
    return f'<button type="button" class="ib" aria-label="{label}">{svg(P[icon], color, 20, "2")}</button>'


def screen(name, title, hdr, body, foot='', bg=None, script='renderVals() { return {}; }'):
    style = f' style="background: {bg}"' if bg else ''
    return page(name, title, f'<div class="scr"{style}>\n  {hdr}\n  <div class="body">{body}</div>\n  {foot}\n</div>', script=script)


# ── Motion (13 Dec 2026): only in answer to the person, 150–200 ms, never in a loop, off with reduced motion.
MOTION_CSS = """@keyframes hlRise{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}@keyframes hlPop{0%{opacity:0;transform:scale(.6)}70%{opacity:1;transform:scale(1.08)}100%{transform:scale(1)}}
@keyframes hlSheet{from{transform:translateY(100%)}to{transform:none}}@keyframes hlFade{from{opacity:0}to{opacity:1}}@keyframes hlTick{from{opacity:0;transform:translateX(-4px)}to{opacity:1;transform:none}}
.mRise{animation:hlRise 180ms cubic-bezier(.2,.8,.2,1) both}.mPop{animation:hlPop 200ms cubic-bezier(.2,.8,.2,1) both}.mSheet{animation:hlSheet 200ms cubic-bezier(.2,.8,.2,1) both}.mFade{animation:hlFade 160ms ease-out both}.mTick{animation:hlTick 160ms ease-out both}
button:active{transform:scale(.97)}button{transition:transform 120ms ease-out,background-color 150ms ease-out}
@media (prefers-reduced-motion: reduce){*{animation:none!important;transition:none!important}}"""
CSS = CSS + "\n" + MOTION_CSS
