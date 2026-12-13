from common import *

def mini_chat(bg, bubble_in, bubble_out, text_in, text_out, line):
    return f'''<div style="border-radius: 12px; background: {bg}; padding: 10px; display: flex; flex-direction: column; gap: 6px; border: 1px solid {line}">
      <span style="align-self: flex-start; width: 70%; height: 14px; border-radius: 7px; background: {bubble_in}; border: 1px solid {line}"></span>
      <span style="align-self: flex-end; width: 55%; height: 14px; border-radius: 7px; background: {bubble_out}"></span>
      <span style="align-self: flex-start; width: 45%; height: 14px; border-radius: 7px; background: {bubble_in}; border: 1px solid {line}"></span></div>'''

LIGHT = mini_chat('#f7f8fa', '#ffffff', '#15171c', '', '', '#e4e7ec')
DARK = mini_chat('#15171c', '#2b2f38', '#f2f4f7', '', '', '#2b2f38')
AUTO = f'<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border-radius: 12px; overflow: hidden; border: 1px solid #e4e7ec"><div style="background: #f7f8fa; height: 78px"></div><div style="background: #15171c; height: 78px"></div></div>'

# 50 Apariencia (tema)
page('Apariencia.dc.html', 'Apariencia', f'''<div class="scr">
  {header('Apariencia')}
  <div class="body">
    {sec('Tema', True)}
    <div class="card pad" role="radiogroup" aria-label="Tema" style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px">
      <sc-for list="{{{{themes}}}}" as="t" hint-placeholder-count="3">
        <button type="button" role="radio" aria-checked="{{{{t.aria}}}}" onClick="{{{{t.pick}}}}" style="border: 0; background: transparent; padding: 0; font: inherit; color: #15171c; cursor: pointer; display: flex; flex-direction: column; gap: 8px; align-items: center">
          <div style="width: 100%; border-radius: 14px; padding: 3px; box-sizing: border-box; border: {{{{t.ring}}}}"><div style="height: 78px; border-radius: 11px; background: {{{{t.bg}}}}; border: 1px solid #e4e7ec; display: flex; flex-direction: column; gap: 6px; padding: 10px; box-sizing: border-box"><span style="width: 70%; height: 12px; border-radius: 6px; background: {{{{t.inb}}}}"></span><span style="align-self: flex-end; width: 55%; height: 12px; border-radius: 6px; background: {{{{t.outb}}}}"></span><span style="width: 45%; height: 12px; border-radius: 6px; background: {{{{t.inb}}}}"></span></div></div>
          <span style="display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600">{{{{t.label}}}}</span>
        </button>
      </sc-for>
    </div>
    <p class="t3">{{{{hint}}}}</p>
    {sec('Más')}
    {card(row('text', 'Tamaño del texto', 'Normal', href='AparienciaTexto.dc.html') + row('image', 'Fondo de los chats', 'Liso', href='AparienciaFondo.dc.html') + row('chat', 'Burbujas y densidad', 'Cómoda', href='AparienciaDensidad.dc.html') + row('device', 'Icono de la app', 'Claro', href='AparienciaIcono.dc.html'))}
    {card(toggle_row('Reducir movimiento', 'Sin transiciones al abrir chats', False) + toggle_row('Más contraste', 'Bordes y textos secundarios más oscuros', False))}
  </div>
</div>''', script='''  constructor(p) { super(p); this.state = { theme: 'light' }; }
  renderVals() {
    const t = this.state.theme;
    const defs = [['light', 'Claro', '#f7f8fa', '#ffffff', '#15171c'], ['dark', 'Oscuro', '#15171c', '#2b2f38', '#f2f4f7'], ['system', 'Sistema', '#eceef2', '#ffffff', '#3d424b']];
    const hints = { light: 'El tema por defecto de Ledger Chat.', dark: 'Opcional. Cambia solo cómo lo ves tú.', system: 'Sigue el modo claro u oscuro de tu teléfono.' };
    return {
      hint: hints[t],
      themes: defs.map(([id, label, bg, inb, outb]) => ({ label, bg, inb, outb, aria: t === id ? 'true' : 'false', ring: t === id ? '2px solid #15171c' : '2px solid transparent', pick: () => this.setState({ theme: id }) })),
    };
  }''')

# 51 Tamaño del texto
page('AparienciaTexto.dc.html', 'Tamaño del texto', f'''<div class="scr">
  {header('Tamaño del texto')}
  <div class="body">
    <div class="card pad" style="display: flex; flex-direction: column; gap: 8px; background: #f7f8fa">
      <div style="align-self: flex-start; max-width: 80%; background: #ffffff; border: 1px solid #e4e7ec; border-radius: 16px 16px 16px 6px; padding: 10px 14px; font-size: {{{{px}}}}; line-height: 1.45">¿Te va bien el jueves a las 10?</div>
      <div style="align-self: flex-end; max-width: 80%; background: #15171c; color: #ffffff; border-radius: 16px 16px 6px 16px; padding: 10px 14px; font-size: {{{{px}}}}; line-height: 1.45">Sí, perfecto. Llevo los planos.</div>
    </div>
    <div class="card pad">
      <div style="display: flex; align-items: center; gap: 12px"><span style="font-size: 13px; font-weight: 600" aria-hidden="true">A</span>
        <div style="flex: 1; display: flex; justify-content: space-between; align-items: center; position: relative; height: 44px">
          <span style="position: absolute; left: 0; right: 0; top: 21px; height: 2px; background: #e4e7ec" aria-hidden="true"></span>
          <sc-for list="{{{{steps}}}}" as="s" hint-placeholder-count="5"><button type="button" aria-label="{{{{s.label}}}}" aria-pressed="{{{{s.aria}}}}" onClick="{{{{s.pick}}}}" style="position: relative; width: 44px; height: 44px; border: 0; background: transparent; display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0"><span style="width: {{{{s.size}}}}; height: {{{{s.size}}}}; border-radius: 50%; background: {{{{s.color}}}}"></span></button></sc-for>
        </div>
        <span style="font-size: 20px; font-weight: 600" aria-hidden="true">A</span></div>
      <p class="t2" style="margin-top: 8px; text-align: center">{{{{name}}}}</p>
    </div>
    {card(toggle_row('Usar el tamaño del sistema', 'Sigue el ajuste de accesibilidad del teléfono', False))}
    {note('text', 'Cambia el texto de los chats y de los menús. Las pantallas se reordenan para que nada quede cortado.')}
  </div>
</div>''', script='''  constructor(p) { super(p); this.state = { i: 2 }; }
  renderVals() {
    const i = this.state.i;
    const sizes = [13, 14, 15, 17, 19];
    const names = ['Muy pequeño', 'Pequeño', 'Normal', 'Grande', 'Muy grande'];
    return {
      px: sizes[i] + 'px', name: names[i] + ' · ' + sizes[i] + ' px',
      steps: sizes.map((s, k) => ({ label: names[k], aria: k === i ? 'true' : 'false', size: k === i ? '22px' : '10px', color: k <= i ? '#15171c' : '#c9ced6', pick: () => this.setState({ i: k }) })),
    };
  }''')

# 52 Fondo de los chats
def wall(label, bg, sel):
    border = '2px solid #15171c' if sel else '2px solid transparent'
    return f'<button type="button" role="radio" aria-checked="{"true" if sel else "false"}" style="border: 0; background: transparent; padding: 0; font: inherit; color: #15171c; cursor: pointer; display: flex; flex-direction: column; gap: 6px; align-items: center"><div style="width: 100%; border-radius: 14px; padding: 3px; box-sizing: border-box; border: {border}"><div style="height: 120px; border-radius: 11px; background: {bg}; border: 1px solid #e4e7ec"></div></div><span style="font-size: 13px; font-weight: 500">{label}</span></button>'

screen('AparienciaFondo.dc.html', 'Fondo de los chats', header('Fondo de los chats'), f'''
    <div class="card pad" role="radiogroup" aria-label="Fondo" style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px">
      {wall('Liso', '#f7f8fa', True)}{wall('Blanco', '#ffffff', False)}{wall('Gris', '#e4e7ec', False)}
      {wall('Cuadrícula', 'repeating-linear-gradient(0deg, transparent 0 15px, #eceef2 15px 16px), repeating-linear-gradient(90deg, transparent 0 15px, #eceef2 15px 16px), #f7f8fa', False)}{wall('Papel', '#faf8f3', False)}{wall('Tinta', '#2b2f38', False)}
    </div>
    {card(row('image', 'Usar una foto tuya', 'Se queda en este dispositivo') + toggle_row('Mismo fondo en todos los chats', 'Si lo quitas, eliges uno por chat', True))}
    {note('palette', 'Los fondos son lisos o con trama suave para que el texto se lea siempre igual de bien.')}''')

# 53 Burbujas y densidad
def dens(label, sub, pad, gap, sel):
    b = f'<div style="display: flex; flex-direction: column; gap: {gap}px; padding: 10px; border-radius: 10px; background: #f7f8fa"><span style="align-self: flex-start; width: 70%; height: {pad}px; border-radius: 8px; background: #ffffff; border: 1px solid #e4e7ec"></span><span style="align-self: flex-end; width: 55%; height: {pad}px; border-radius: 8px; background: #15171c"></span></div>'
    return f'<button type="button" role="radio" aria-checked="{"true" if sel else "false"}" class="ch" style="border-top: 1px solid #eceef2; align-items: center">{radio(sel)}<span class="mx"><span class="t1" style="display: block">{label}</span><span class="t3" style="display: block">{sub}</span></span><span style="width: 120px; flex: none">{b}</span></button>'

screen('AparienciaDensidad.dc.html', 'Burbujas y densidad', header('Burbujas y densidad'), f'''
    {sec('Densidad', True)}
    <div class="card" role="radiogroup" aria-label="Densidad">{(dens('Cómoda', 'Por defecto', 22, 8, True) + dens('Compacta', 'Más mensajes a la vista', 16, 4, False)).replace('border-top: 1px solid #eceef2', 'border-top: 0', 1)}</div>
    {sec('Burbujas')}
    {card(toggle_row('Agrupar mensajes seguidos', 'Una sola cabecera si escribe la misma persona', True) + toggle_row('Mostrar la hora en cada mensaje', 'Si lo quitas, aparece al tocarlo', True) + toggle_row('Fotos de perfil en grupos', None, True))}''')

# 54 Icono de la app
BACK = 'M27.0 14.5 H51.0 A12 12 0 0 1 63.0 26.5 V40.5 A12 12 0 0 1 51.0 52.5 H39.5 L26.27 62.20 Q24.5 63.5 25.25 61.43 L28.5 52.5 H27.0 A12 12 0 0 1 15.0 40.5 V26.5 A12 12 0 0 1 27.0 14.5 Z'
FRONT = 'M49.0 36.5 H73.0 A12 12 0 0 1 85.0 48.5 V62.5 A12 12 0 0 1 73.0 74.5 H71.5 L74.75 83.43 Q75.5 85.5 73.73 84.20 L60.5 74.5 H49.0 A12 12 0 0 1 37.0 62.5 V48.5 A12 12 0 0 1 49.0 36.5 Z'

def appicon(key, label, bg, ink, sel):
    border = '2px solid #15171c' if sel else '2px solid transparent'
    mark = (f'<svg width="56" height="56" viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="c{key}"><path d="{BACK}"></path></clipPath></defs>'
            f'<path d="{BACK}" fill="{ink}"></path><path d="{FRONT}" fill="{bg}"></path><path d="{FRONT}" fill="#ddab3d" clip-path="url(#c{key})"></path>'
            f'<path d="{FRONT}" fill="none" stroke="{ink}" stroke-width="5" stroke-linejoin="round"></path></svg>')
    return (f'<button type="button" role="radio" aria-checked="{"true" if sel else "false"}" style="border: 0; background: transparent; padding: 0; font: inherit; color: #15171c; cursor: pointer; display: flex; flex-direction: column; gap: 8px; align-items: center">'
            f'<div style="border-radius: 22px; padding: 3px; border: {border}"><div style="width: 72px; height: 72px; border-radius: 18px; background: {bg}; box-shadow: 0 0 0 1px rgba(16,24,40,0.08); display: flex; align-items: center; justify-content: center">{mark}</div></div>'
            f'<span style="font-size: 13px; font-weight: 500">{label}</span></button>')

screen('AparienciaIcono.dc.html', 'Icono de la app', header('Icono de la app'), f'''
    <div class="card pad" role="radiogroup" aria-label="Icono de la app" style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px 8px">
      {appicon('a', 'Claro', '#f2f3f5', '#15171c', True)}{appicon('b', 'Tinta', '#15171c', '#f2f3f5', False)}{appicon('c', 'Blanco', '#ffffff', '#15171c', False)}
    </div>
    {note('alert', 'El cambio de icono funciona en la app instalada. En el navegador se mantiene el icono claro.')}
    {note('shield', 'No hay iconos de disimulo: un icono que imitara otra app podría confundir a quien lo ve.')}''')

# 55 Modo oscuro (vista)
D_IN = 'align-self: flex-start; max-width: 78%; background: #2b2f38; color: #f2f4f7; border-radius: 16px 16px 16px 6px; padding: 10px 14px; font-size: 15px; line-height: 22px'
D_OUT = 'align-self: flex-end; max-width: 78%; background: #f2f4f7; color: #15171c; border-radius: 16px 16px 6px 16px; padding: 10px 14px; font-size: 15px; line-height: 22px'
screen('AparienciaOscuro.dc.html', 'Vista del tema oscuro', f'''<header class="hdr" style="background: #1d2026; border-bottom-color: #2b2f38"><button type="button" class="ib" aria-label="Volver">{svg(P['back'], '#f2f4f7', 20, '2')}</button>{av('SR', 36, '#2b2f38', '#f2f4f7')}<div class="mx" style="margin-left: 8px"><h1 class="ttl" style="color: #f2f4f7">Sara Ruiz</h1><p class="sub" style="color: #a3a9b4">Tema oscuro · opcional</p></div></header>''', f'''
    <p class="t3" style="align-self: center; color: #a3a9b4">Hoy</p>
    <div style="{D_IN}">¿Te va bien quedar el jueves para revisar el contrato?</div>
    <div style="{D_OUT}">Sí, el jueves a las 10 me va bien.</div>
    <div style="{D_IN}">Perfecto. Llevo los planos impresos.</div>
    <div style="flex: 1"></div>
    <div class="note" style="background: #1d2026; color: #c9ced6">{svg(P['moon'], '#c9ced6', 16, '2')}<span>Mismos componentes y mismo contraste mínimo que el tema claro. El claro sigue siendo el de por defecto.</span></div>''',
       f'''<div class="bar" style="background: #1d2026; border-top-color: #2b2f38; padding-top: 8px; display: flex; gap: 8px"><label for="m" class="sr">Mensaje</label><input id="m" class="fld" placeholder="Mensaje" style="flex: 1; border-radius: 22px; background: #15171c; border-color: #2b2f38; color: #f2f4f7"><button type="button" aria-label="Enviar" style="width: 44px; height: 44px; flex: none; border: 0; border-radius: 22px; background: #f2f4f7; display: flex; align-items: center; justify-content: center; cursor: pointer">{svg(P['send'], '#15171c', 18, '2')}</button></div>''', bg='#15171c')
print('F ok')
