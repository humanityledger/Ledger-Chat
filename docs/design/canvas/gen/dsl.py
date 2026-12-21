"""A compact way to write the remaining designs with the same pieces as the rest of the canvas."""
from chatkit import *
from catalog import flat

BY_NUM = {i: it for i, it in enumerate(flat(), 1)}
BUILT = []

X = '<path d="M6 6l12 12M18 6L6 18"></path>'
TONE = {'ink': ('#15171c', '#ffffff'), 'ok': ('#e7f4ec', '#1f7a3d'), 'warn': ('#fff7ed', '#9a3412'), 'danger': ('#fdecec', '#b42318'), 'subtle': ('#f2f4f7', '#15171c')}


def R(icon, title, sub=None, right=None, href='#'):
    return row(icon, title, sub, right=CHEV if right is None else right, href=href)

def RS(title, value):
    """A row with a plain value on the right."""
    return row(None, title, None, right=f'<span class="t2" style="flex: none; text-align: right">{value}</span>', href=None)

def RST(title, kind, word, sub=None):
    return row(None, title, sub, right=status(kind, word), href=None)

def T(title, sub=None, on=False):
    return toggle_row(title, sub, on)

def C(*rows_):
    return card(''.join(rows_))

def CP(html):
    return card(html, pad=True)

def N(icon, text):
    return note(icon, text)

def SEC(t, first=False):
    return sec(t, first)

def TXT(t, cls='t2'):
    return f'<p class="{cls}">{t}</p>'

def RG(label, *items):
    """items: ('Título', 'pista' or None, seleccionado)."""
    return radios(list(items), label)

def BTN(label, kind='bs', href=None):
    if href:
        return f'<a href="{href}" class="{kind}" style="height: 48px; display: flex; align-items: center; justify-content: center; text-decoration: none">{label}</a>'
    return f'<button type="button" class="{kind}" style="{"width: 100%; height: 48px" if kind != "bp" else ""}">{label}</button>'

def FIELD(fid, label, value='', placeholder='', kind='input'):
    if kind == 'area':
        return f'<div><label for="{fid}" class="lab">{label}</label><textarea id="{fid}" rows="3" class="fld" style="height: auto; padding: 10px 12px; resize: none" placeholder="{placeholder}">{value}</textarea></div>'
    return f'<div><label for="{fid}" class="lab">{label}</label><input id="{fid}" class="fld" value="{value}" placeholder="{placeholder}"></div>'

def HERO(icon, title, text, tone='subtle', h1=False):
    bg, fg = TONE[tone]
    tag = 'h1' if h1 else 'p'
    style = 'margin: 8px 0 0; font-size: 24px; line-height: 30px; font-weight: 600' if h1 else 'margin: 8px 0 0; font-size: 20px; line-height: 26px; font-weight: 600'
    return (f'<div style="display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; padding: 16px 8px">'
            f'<span style="width: 64px; height: 64px; border-radius: 32px; background: {bg}; display: flex; align-items: center; justify-content: center">{svg(P[icon], fg, 28, "2")}</span>'
            f'<{tag} style="{style}">{title}</{tag}><p class="t2" style="font-size: 15px; line-height: 22px">{text}</p></div>')

def BAR2(secondary, primary, danger=False):
    return (f'<div class="bar" style="display: flex; gap: 8px"><button type="button" class="bs" style="flex: 1; height: 48px">{secondary}</button>'
            f'<button type="button" class="{"bs bd" if danger else "bp"}" style="flex: 1; height: 48px">{primary}</button></div>')

def DIALOG(title, text, cancel, confirm, danger=True, extra=''):
    """A centred confirmation over the dimmed screen."""
    btn = 'bs bd' if danger else 'bp'
    return (f'<div style="position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 24px">'
            f'<div role="alertdialog" aria-label="{title}" class="card pad" style="width: 100%; box-shadow: 0 1px 2px rgba(16,24,40,0.08)">'
            f'<h2 class="ttl">{title}</h2><p class="t2" style="margin-top: 6px">{text}</p>{extra}'
            f'<div style="margin-top: 16px; display: flex; gap: 8px"><button type="button" class="bs" style="flex: 1">{cancel}</button><button type="button" class="{btn}" style="flex: 1">{confirm}</button></div></div></div>')


def _name(num):
    it = BY_NUM[num]
    return it['file'], it['name'], it['fmt']


def M(num, hdr, *blocks, bar_html='', bg=None, back=True):
    """A mobile design. hdr: 'Título', ('Título', 'subtítulo'), or None for a full screen whose h1 is in a HERO."""
    file, name, fmt = _name(num)
    assert fmt == 'M', (num, fmt)
    if hdr is None:
        h = ''
    elif isinstance(hdr, tuple):
        h = header(*hdr)
    else:
        h = header(hdr)
    screen(file + '.dc.html', name, h, ''.join(blocks), bar_html, bg=bg)
    BUILT.append(num)


def OVER(num, behind_title, dialog_html, sheet_mode=False):
    """A confirmation over a dimmed chat or screen."""
    file, name, fmt = _name(num)
    behind = sample_chat() if behind_title == 'chat' else f'{header(behind_title)}<div class="body"></div>'
    overlay_screen(file + '.dc.html', name, behind, dialog_html)
    BUILT.append(num)


# community topics have no calls: a search button instead
CALLS_OVERRIDE = {n: ib('search', 'Buscar en el canal') for n in (137, 140, 144)}


def CHAT(num, title, sub, items, foot=None, ini='SR', top='', calls=True):
    calls = CALLS_OVERRIDE.get(num, calls)
    """A conversation design. items: html of bubbles and notes, in order."""
    file, name, fmt = _name(num)
    page(file + '.dc.html', name, f'''<div class="scr">
  {chat_header(title, sub, ini, calls=calls)}
  {top}
  <div class="body" style="gap: 8px; justify-content: flex-end">{''.join(items)}</div>
  {composer() if foot is None else foot}
</div>''')
    BUILT.append(num)


def D(num, active, h1, *blocks, width=880):
    """A desktop design: the rail and one centred column."""
    file, name, fmt = _name(num)
    assert fmt == 'E', (num, fmt)
    desktop(file + '.dc.html', name, rail(active) + f'''<main style="flex: 999 1 480px; padding: 40px 32px; display: flex; justify-content: center; min-width: 0">
    <div style="width: 100%; max-width: {width}px; display: flex; flex-direction: column; gap: 16px">
      <h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">{h1}</h1>
      {''.join(blocks)}
    </div>
  </main>''')
    BUILT.append(num)


def DRAW(num, columns):
    """A desktop design with free columns after the rail."""
    file, name, fmt = _name(num)
    desktop(file + '.dc.html', name, columns)
    BUILT.append(num)
