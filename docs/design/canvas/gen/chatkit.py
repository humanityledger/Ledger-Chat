"""Chat pieces shared by the conversation designs (bubbles, composer, overlays, desktop frame)."""
from common import *

IN = 'align-self: flex-start; max-width: 78%; box-sizing: border-box; background: #ffffff; border: 1px solid #e4e7ec; border-radius: 16px 16px 16px 6px; padding: 8px 12px; font-size: 15px; line-height: 22px'
OUT = 'align-self: flex-end; max-width: 78%; box-sizing: border-box; background: #15171c; color: #ffffff; border-radius: 16px 16px 6px 16px; padding: 8px 12px; font-size: 15px; line-height: 22px'


def meta(t, out=False, state=None):
    c = '#a3a9b4' if out else '#5b606b'
    tick = ''
    if state == 'read':
        tick = svg('<path d="M2 12l5 5L18 6M9 15l2 2L22 6"></path>', '#ffffff' if out else '#15171c', 14, '2.2', 'Leído')
    elif state == 'sent':
        tick = svg('<path d="M5 12l5 5L20 7"></path>', c, 14, '2.2', 'Entregado')
    return f'<span style="display: flex; justify-content: flex-end; align-items: center; gap: 4px; margin-top: 2px; font-size: 12px; line-height: 16px; color: {c}">{t}{tick}</span>'


def bin_(text, t='', name=None):
    n = f'<span style="display: block; font-size: 12.5px; line-height: 17px; font-weight: 600; color: #475061">{name}</span>' if name else ''
    return f'<div style="{IN}">{n}{text}{meta(t) if t else ""}</div>'


def bout(text, t='', state='read', extra=''):
    return f'<div style="{OUT}">{extra}{text}{meta(t, True, state) if t else ""}</div>'


def quote(who, text, out=True):
    bg = 'rgba(255,255,255,0.12)' if out else '#f2f4f7'
    bar = '#ffffff' if out else '#15171c'
    c2 = '#c9ced6' if out else '#475061'
    return f'<div style="margin-bottom: 6px; padding: 6px 10px; border-left: 3px solid {bar}; border-radius: 6px; background: {bg}"><p style="margin: 0; font-size: 12.5px; line-height: 17px; font-weight: 600">{who}</p><p style="margin: 0; font-size: 12.5px; line-height: 17px; color: {c2}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{text}</p></div>'


def reactions(items, align='flex-start'):
    chips = ''.join(f'<span style="display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 8px; border-radius: 12px; background: #ffffff; border: 1px solid #e4e7ec; font-size: 12.5px">{e}<span style="font-weight: 600; color: #475061">{n}</span></span>' for e, n in items)
    return f'<div style="align-self: {align}; display: flex; gap: 4px; margin-top: -4px">{chips}</div>'


def day(t):
    return f'<p class="t3" style="align-self: center; margin: 4px 0">{t}</p>'


def wave(n=28, played=0, color='#15171c', rest='#c9ced6', seed=3):
    bars = ''.join(f'<span style="width: 3px; height: {6 + ((i * 7 + seed) * 13) % 18}px; border-radius: 2px; background: {color if i < played else rest}"></span>' for i in range(n))
    return f'<span style="display: flex; align-items: center; gap: 2px; height: 24px" aria-hidden="true">{bars}</span>'


def chat_header(name, sub, ini='SR', back=True, calls=True):
    calls = (ib('phonecall', 'Llamar') + ib('video', 'Videollamada')) if calls is True else (calls or '')
    b = f'<button type="button" class="ib" aria-label="Volver">{svg(P["back"], size=20, sw="2")}</button>' if back else '<span style="width: 8px"></span>'
    return f'<header class="hdr">{b}{av(ini, 36)}<a href="InfoContacto.dc.html" class="mx" style="margin-left: 8px; text-decoration: none"><h1 class="ttl ell">{name}</h1><p class="sub ell">{sub}</p></a>{calls}</header>'


def composer(placeholder='Mensaje', right='mic'):
    r = (f'<button type="button" aria-label="Grabar nota de voz" class="ib" style="background: #f2f4f7">{svg(P["mic"], size=20, sw="2")}</button>' if right == 'mic'
         else f'<button type="button" aria-label="Enviar" style="width: 44px; height: 44px; flex: none; border: 0; border-radius: 22px; background: #15171c; display: flex; align-items: center; justify-content: center; cursor: pointer">{svg(P["send"], "#ffffff", 18, "2")}</button>')
    return (f'<div class="bar" style="padding-top: 8px; display: flex; gap: 8px; align-items: center">'
            f'<a href="Adjuntos.dc.html" class="ib" aria-label="Adjuntar" style="background: #f2f4f7">{svg(P["plus"], size=20, sw="2")}</a>'
            f'<label for="m" class="sr">{placeholder}</label><input id="m" class="fld" placeholder="{placeholder}" style="flex: 1; border-radius: 22px; background: #f7f8fa; border-color: #e4e7ec">'
            f'{r}</div>')


SCRIM = 'position: absolute; inset: 0; background: rgba(21,23,28,0.45)'


def sheet(title, inner, handle=True):
    h = '<div style="width: 36px; height: 4px; border-radius: 2px; background: #c9ced6; margin: 8px auto 4px" aria-hidden="true"></div>' if handle else ''
    return (f'<div role="dialog" aria-label="{title}" style="position: absolute; left: 0; right: 0; bottom: 0; background: #ffffff; border-radius: 16px 16px 0 0; '
            f'padding: 0 16px 24px; box-sizing: border-box">{h}<h2 class="ttl" style="margin: 8px 0 12px">{title}</h2>{inner}</div>')


def overlay_screen(name, title, behind, sheet_html, bg=None):
    """A chat drawn behind, dimmed, with a sheet on top. The h1 lives in the dimmed chat header."""
    style = f' style="background: {bg}"' if bg else ''
    return page(name, title, f'<div class="scr"{style}><div style="position: relative; flex: 1; display: flex; flex-direction: column; min-height: 0">{behind}<div style="{SCRIM}" aria-hidden="true"></div>{sheet_html}</div></div>')


def sample_chat(extra_end=''):
    return f'''{chat_header('Sara Ruiz', 'Persona verificada')}
  <div class="body" style="gap: 8px">
    {day('Hoy')}
    {bin_('¿Te va bien quedar el jueves para revisar el contrato?', '10:40')}
    {bout('Sí, el jueves a las 10 me va bien.', '10:42')}
    {bin_('Perfecto. Te paso el borrador esta noche.', '10:43')}
    {extra_end}
  </div>'''


# ── Desktop frame (1440 × 900, fluid) ───────────────────────────────────────
def rail(active='chats'):
    items = [('chats', 'chat', 'Chats'), ('com', 'users', 'Comunidades'), ('calls', 'phonecall', 'Llamadas'), ('wallet', 'lock', 'Wallet'), ('set', 'gear', 'Ajustes')]
    btns = ''.join(f'<a href="#" aria-label="{l}" aria-current="{"page" if k == active else "false"}" style="width: 48px; height: 48px; border-radius: 12px; display: flex; align-items: center; justify-content: center; background: {"#f2f4f7" if k == active else "transparent"}">{svg(P[i], "#15171c" if k == active else "#5b606b", 22, "1.9")}</a>' for k, i, l in items)
    return f'<nav aria-label="Secciones" style="flex: 0 0 72px; box-sizing: border-box; background: #ffffff; border-right: 1px solid #e4e7ec; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 16px 0">{av("LR", 40)}<div style="height: 8px"></div>{btns}</nav>'


def desktop(name, title, columns, script='renderVals() { return {}; }'):
    """columns: html of the columns after the rail. Root is fluid: it fills the window and wraps on a narrow one."""
    return page(name, title, f'''<div style="width: 100%; min-height: 900px; height: 900px; box-sizing: border-box; background: #f7f8fa; font-family: Inter, system-ui, sans-serif; color: #15171c; display: flex; flex-wrap: wrap; overflow: hidden">
  {columns}
</div>''', script=script, preview=(1440, 900))
