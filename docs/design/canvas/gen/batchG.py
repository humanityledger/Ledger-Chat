from chatkit import *

VOICE_IN = f'<div style="{IN}; display: flex; align-items: center; gap: 10px; width: 260px"><button type="button" aria-label="Reproducir nota de voz" style="width: 36px; height: 36px; flex: none; border: 0; border-radius: 18px; background: #15171c; display: flex; align-items: center; justify-content: center; cursor: pointer">{svg("<path d=\"M8 5v14l11-7z\"></path>", "#ffffff", 16, "2")}</button>{wave(26, 9)}<span class="t3" style="flex: none">0:24</span></div>'
FILE_OUT = f'<div style="display: flex; align-items: center; gap: 10px; margin-bottom: 4px"><div style="width: 36px; height: 36px; border-radius: 10px; background: rgba(255,255,255,0.12); display: flex; align-items: center; justify-content: center; flex: none">{svg(P["file"], "#ffffff", 18)}</div><div><p style="margin: 0; font-size: 14px; font-weight: 500">contrato-v3.pdf</p><p style="margin: 0; font-size: 12px; color: #c9ced6">2,4 MB · cifrado</p></div></div>'

# ── Conversación uno a uno (móvil)
page('Conversacion.dc.html', 'Conversación uno a uno', f'''<div class="scr">
  {chat_header('Sara Ruiz', 'Escribiendo…')}
  <div class="body" style="gap: 8px">
    <div class="note" style="background: #ffffff; border: 1px solid #e4e7ec">{svg(P['lock'], '#475061', 16, '2')}<span>Cifrado de extremo a extremo. <a href="NumerosSeguridad.dc.html" style="font-weight: 600">Comprobar números de seguridad</a></span></div>
    {day('Hoy')}
    {bin_('¿Te va bien quedar el jueves para revisar el contrato?', '10:40')}
    {bout('Sí, el jueves a las 10 me va bien.', '10:42')}
    {reactions([('👍', 1)], 'flex-end')}
    {bout('', '10:44', extra=FILE_OUT)}
    {bin_(quote('Tú', 'contrato-v3.pdf', False) + 'Lo miro esta noche y te digo.', '10:51')}
    {VOICE_IN}
  </div>
  {composer()}
</div>''')

# ── Conversación en escritorio, tres columnas
def drow(ini, name, last, time, unread=0, active=False):
    n = f'<span style="min-width: 20px; height: 20px; padding: 0 6px; box-sizing: border-box; border-radius: 10px; background: #15171c; color: #ffffff; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center">{unread}</span>' if unread else ''
    bg = '#f2f4f7' if active else 'transparent'
    return f'<a href="#" style="display: flex; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 12px; background: {bg}; text-decoration: none; color: #15171c">{av(ini, 44)}<div class="mx"><div style="display: flex; justify-content: space-between; gap: 8px"><span class="t1s ell" style="font-size: 14.5px">{name}</span><span class="t3" style="flex: none">{time}</span></div><div style="display: flex; gap: 8px; align-items: center"><p class="t2 ell mx">{last}</p>{n}</div></div></a>'

LIST = f'''<section aria-label="Chats" style="flex: 1 1 300px; max-width: 360px; box-sizing: border-box; background: #ffffff; border-right: 1px solid #e4e7ec; display: flex; flex-direction: column; min-height: 0">
    <div style="padding: 16px 16px 12px; display: flex; flex-direction: column; gap: 12px"><div style="display: flex; align-items: center"><p class="ttl mx">Chats</p>{ib('edit', 'Nuevo chat')}</div>{searchbox('q', 'Buscar')}{seg(['Todos', 'No leídos', 'Grupos'])}</div>
    <div style="padding: 0 8px; display: flex; flex-direction: column; gap: 2px">
      {drow('SR', 'Sara Ruiz', 'Perfecto, gracias.', '10:53', active=True)}{drow('EA', 'Estudio Arce', 'Nuria: planos-finales.zip', '10:12', 3)}{drow('BM', 'Builders Madrid', 'Lena: ¿alguien va al hackathon?', '09:51', 24)}{drow('MV', 'Marc Vidal', 'Nos vemos el viernes', 'Ayer')}{drow('IA', 'Irene Alonso', 'Nota de voz · 0:41', 'Ayer')}{drow('NP', 'Notas privadas', 'Lista de la obra', 'Lun')}
    </div>
  </section>'''

CHAT = f'''<main style="flex: 999 1 480px; min-width: 0; display: flex; flex-direction: column; min-height: 0">
    <header class="hdr" style="padding: 0 16px">{av('SR', 40)}<div class="mx" style="margin-left: 10px"><h1 class="ttl">Sara Ruiz</h1><p class="sub">Persona verificada · en línea</p></div>{ib('search', 'Buscar en el chat')}{ib('phonecall', 'Llamar')}{ib('video', 'Videollamada')}</header>
    <div style="flex: 1; min-height: 0; padding: 24px 32px; display: flex; flex-direction: column; gap: 8px; max-width: 760px; width: 100%; box-sizing: border-box; align-self: center">
      {day('Hoy')}
      {bin_('¿Te va bien quedar el jueves para revisar el contrato?', '10:40')}
      {bout('Sí, el jueves a las 10 me va bien.', '10:42')}
      {reactions([('👍', 1)], 'flex-end')}
      {bout('', '10:44', extra=FILE_OUT)}
      {bin_(quote('Tú', 'contrato-v3.pdf', False) + 'Lo miro esta noche y te digo.', '10:51')}
      {VOICE_IN}
      {bout('Perfecto, gracias.', '10:53', 'sent')}
    </div>
    <div style="padding: 12px 32px 20px; display: flex; gap: 8px; align-items: center; max-width: 760px; width: 100%; box-sizing: border-box; align-self: center">
      <button type="button" class="ib" aria-label="Adjuntar" style="background: #ffffff; border: 1px solid #e4e7ec">{svg(P['plus'], size=20, sw='2')}</button>
      <label for="dm" class="sr">Mensaje</label><input id="dm" class="fld" placeholder="Mensaje · Intro para enviar" style="flex: 1; border-radius: 22px">
      <button type="button" class="ib" aria-label="Emoji y stickers" style="background: #ffffff; border: 1px solid #e4e7ec">{svg(P['heart'], size=20, sw='2')}</button>
    </div>
  </main>'''

INFO = f'''<aside aria-label="Información del contacto" style="flex: 1 1 300px; max-width: 360px; box-sizing: border-box; background: #ffffff; border-left: 1px solid #e4e7ec; padding: 24px 16px; display: flex; flex-direction: column; gap: 16px">
    <div style="display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center">{av('SR', 72)}<p class="t1s" style="font-size: 17px; margin-top: 8px">Sara Ruiz</p><p class="t3">@sara.ruiz</p><div style="margin-top: 4px">{status('ok', 'Persona verificada')}</div></div>
    {card(row('lock', 'Números de seguridad', 'Coinciden · comprobados el 2 dic', href='NumerosSeguridad.dc.html') + row('timer', 'Mensajes temporales', 'Desactivados', href='Temporales.dc.html') + row('file', 'Archivos y enlaces', '14 archivos', href='ArchivosChat.dc.html'))}
    {card(toggle_row('Silenciar', None, False))}
    <button type="button" class="bs bd" style="width: 100%">Bloquear a Sara</button>
  </aside>'''

desktop('ConversacionEscritorio.dc.html', 'Conversación en escritorio', rail() + LIST + CHAT + INFO)

# ── Hoja de adjuntos
def tile(icon, label, href='#'):
    return f'<a href="{href}" style="display: flex; flex-direction: column; align-items: center; gap: 8px; text-decoration: none; color: #15171c"><span style="width: 56px; height: 56px; border-radius: 16px; background: #f2f4f7; display: flex; align-items: center; justify-content: center">{svg(P[icon], size=24)}</span><span style="font-size: 13px; font-weight: 500">{label}</span></a>'

GRID = f'''<div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px 8px">
    {tile('image', 'Galería')}{tile('video', 'Cámara')}{tile('file', 'Archivo')}{tile('user', 'Contacto')}
    {tile('lock', 'Pago')}{tile('calplus', 'Reunión')}{tile('mic', 'Nota de voz', 'NotaVoz.dc.html')}{tile('text', 'Artículo')}
  </div>
  <div class="note" style="margin-top: 16px">{svg(P['lock'], '#475061', 16, '2')}<span>Todo se cifra en tu teléfono antes de salir. Las fotos se envían sin la ubicación ni los datos de la cámara.</span></div>'''
overlay_screen('Adjuntos.dc.html', 'Hoja de adjuntos', sample_chat(), sheet('Adjuntar', GRID))

# ── Menú de un mensaje
def hide_bubble(html, text):
    i = html.index(text); j = html.rfind('<div style="', 0, i) + len('<div style="')
    return html[:j] + 'visibility: hidden; ' + html[j:]
REACT = ''.join(f'<button type="button" aria-label="Reaccionar con {e}" style="width: 44px; height: 44px; border: 0; border-radius: 22px; background: transparent; font-size: 22px; cursor: pointer">{e}</button>' for e in ['👍', '❤️', '😂', '😮', '🙏'])
REACT += f'<button type="button" aria-label="Más reacciones" style="width: 44px; height: 44px; border: 0; border-radius: 22px; background: #f2f4f7; display: flex; align-items: center; justify-content: center; cursor: pointer">{svg(P["plus"], size=18, sw="2")}</button>'
def act(icon, label, danger=False):
    c = '#b42318' if danger else '#15171c'
    return f'<button type="button" class="ch" style="border-top: 1px solid #eceef2; min-height: 48px; color: {c}">{svg(P[icon], c, 20)}<span class="mx" style="font-size: 15px">{label}</span></button>'
MENU_ITEMS = (act('reply', 'Responder') + act('send', 'Reenviar') + act('file', 'Copiar') + act('mega', 'Fijar en el chat') + act('archive', 'Guardar') + act('alert', 'Información de entrega') + act('edit', 'Editar') + act('trash', 'Borrar', True)).replace('border-top: 1px solid #eceef2', 'border-top: 0', 1)
page('MenuMensaje.dc.html', 'Menú de un mensaje', f'''<div class="scr"><div style="position: relative; flex: 1; display: flex; flex-direction: column; min-height: 0">{hide_bubble(sample_chat(), 'Sí, el jueves a las 10 me va bien.')}<div style="{SCRIM}" aria-hidden="true"></div>
  <div role="dialog" aria-label="Acciones del mensaje" style="position: absolute; left: 16px; right: 16px; top: 96px; display: flex; flex-direction: column; gap: 8px">
    <div style="align-self: flex-end; display: flex; gap: 2px; padding: 4px; border-radius: 26px; background: #ffffff; box-shadow: 0 1px 2px rgba(16,24,40,0.08)">{REACT}</div>
    <div style="{OUT}; max-width: 78%">Sí, el jueves a las 10 me va bien.{meta('10:42', True, 'read')}</div>
    <div class="card" style="align-self: flex-end; width: 250px">{MENU_ITEMS}<p class="t3" style="padding: 10px 16px; border-top: 1px solid #eceef2">Puedes editarlo durante 24 horas.</p></div>
  </div></div></div>''')

# ── Emoji, stickers y GIF
EMO = '😀 😃 😄 😁 😆 🥹 😅 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 🤔 🤨 😐 😑 😶 🙄 😏 😬 😌 😔 😴 🤒 🤯 🥳 😎 🤓 🧐 😕 😟 😮 😲 🥺 😢 😭 😤 😡 👍 👎 👏 🙏'.split()
EGRID = ''.join(f'<button type="button" aria-label="{e}" style="aspect-ratio: 1 / 1; border: 0; background: transparent; font-size: 26px; cursor: pointer; padding: 0">{e}</button>' for e in EMO)
PANEL = f'''<div style="flex: none; background: #ffffff; border-top: 1px solid #e4e7ec; padding: 12px 16px 20px; display: flex; flex-direction: column; gap: 12px">
    {seg(['Emoji', 'Stickers', 'GIF'])}
    {searchbox('es', 'Buscar emoji')}
    <p class="sec" style="margin: 0">Recientes y todos</p>
    <div style="display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 2px">{EGRID}</div>
    <p class="t3">Usa los emoji de tu sistema. Los stickers son de Ledger Chat. Lo que buscas en GIF pasa por nuestro servidor.</p>
  </div>'''
page('Expresiones.dc.html', 'Emoji, stickers y GIF', f'''<div class="scr">
  {chat_header('Sara Ruiz', 'Persona verificada')}
  <div class="body" style="gap: 8px; justify-content: flex-end">{bin_('Perfecto. Te paso el borrador esta noche.', '10:43')}</div>
  <div style="flex: none; padding: 8px 16px; background: #ffffff; border-top: 1px solid #e4e7ec; display: flex; gap: 8px; align-items: center"><label for="m" class="sr">Mensaje</label><input id="m" class="fld" value="Genial " style="flex: 1; border-radius: 22px; background: #f7f8fa; border-color: #15171c"><button type="button" aria-label="Enviar" style="width: 44px; height: 44px; flex: none; border: 0; border-radius: 22px; background: #15171c; display: flex; align-items: center; justify-content: center; cursor: pointer">{svg(P['send'], '#ffffff', 18, '2')}</button></div>
  {PANEL}
</div>''')

# ── Nota de voz: grabar y escuchar
REC = f'''<div class="bar" style="padding-top: 12px">
    <div style="display: flex; align-items: center; gap: 12px"><span class="st" style="color: #b42318">{svg('<circle cx="12" cy="12" r="5"></circle>', '#b42318', 16, '2')}Grabando</span><span style="font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums">0:12</span><span class="mx">{wave(30, 30, '#15171c', '#15171c', 5)}</span></div>
    <div style="margin-top: 12px; display: flex; gap: 8px"><button type="button" class="bs bd" style="height: 48px; flex: none" aria-label="Descartar la grabación">{svg(P['trash'], '#b42318', 20)}</button><button type="button" class="bs" style="height: 48px; flex: 1">Pausar</button><button type="button" class="bp" style="flex: 1">Enviar</button></div>
    <p class="help">Se cifra en el teléfono antes de enviarse. Puedes escucharla antes de enviarla.</p>
  </div>'''
page('NotaVoz.dc.html', 'Nota de voz', f'''<div class="scr">
  {chat_header('Sara Ruiz', 'Persona verificada')}
  <div class="body" style="gap: 8px">
    {day('Hoy')}
    {VOICE_IN}
    <div style="align-self: flex-start"><button type="button" class="bs bc" aria-label="Velocidad de reproducción">1×</button></div>
    {bout('Escuchada, ahora te respondo.', '11:02')}
  </div>
  {REC}
</div>''')

# ── Visor de fotos y vídeos
page('VisorMedia.dc.html', 'Visor de fotos y vídeos', f'''<div class="scr" style="background: #15171c">
  <header class="hdr" style="background: #15171c; border-bottom-color: #2b2f38"><button type="button" class="ib" aria-label="Cerrar">{svg('<path d="M6 6l12 12M18 6L6 18"></path>', '#ffffff', 20, '2')}</button><div class="mx"><h1 class="ttl" style="color: #ffffff">Nuria Úbeda</h1><p class="sub" style="color: #a3a9b4">Estudio Arce · 11 dic, 18:04 · 3 de 14</p></div>{ib('more', 'Más opciones', '#ffffff')}</header>
  <div style="flex: 1; display: flex; align-items: center; justify-content: center; padding: 16px">
    <div role="img" aria-label="Foto recibida" style="width: 100%; aspect-ratio: 3 / 4; border-radius: 12px; background: #2b2f38; color: #a3a9b4; display: flex; align-items: center; justify-content: center; font-size: 13px">Foto recibida</div>
  </div>
  <p class="t2" style="color: #f2f4f7; padding: 0 16px 12px">Planta baja, antes de pintar.</p>
  <div style="flex: none; display: flex; justify-content: space-around; padding: 12px 16px 28px; border-top: 1px solid #2b2f38">
    {''.join(f'<button type="button" style="display: flex; flex-direction: column; align-items: center; gap: 6px; border: 0; background: transparent; color: #f2f4f7; font: inherit; font-size: 12.5px; cursor: pointer; min-width: 64px">{svg(P[i], "#f2f4f7", 22)}{l}</button>' for i, l in [('reply', 'Responder'), ('send', 'Reenviar'), ('archive', 'Guardar'), ('trash', 'Borrar')])}
  </div>
</div>''')

# ── Reenviar a…
def pick(ini, name, sub, on):
    box = f'<span style="width: 22px; height: 22px; flex: none; border-radius: 11px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; background: {"#15171c" if on else "#ffffff"}; border: {"0" if on else "2px solid #a3a9b4"}">{svg(P["check"], "#ffffff", 14, "3") if on else ""}</span>'
    return f'<button type="button" role="checkbox" aria-checked="{"true" if on else "false"}" class="ch" style="border-top: 1px solid #eceef2">{av(ini)}<span class="mx"><span class="t1" style="display: block">{name}</span><span class="t3" style="display: block">{sub}</span></span>{box}</button>'
screen('Reenviar.dc.html', 'Reenviar a', header('Reenviar a…', '2 elegidos'), f'''
    {searchbox('q', 'Buscar chats', white=True)}
    <div class="card pad" style="display: flex; gap: 10px; align-items: center">{svg(P['file'], '#475061', 18)}<p class="t2 mx ell">contrato-v3.pdf · 2,4 MB</p></div>
    {sec('Recientes')}
    <div class="card">{(pick('EA', 'Estudio Arce', '4 miembros', True) + pick('MV', 'Marc Vidal', 'Persona verificada', True) + pick('IA', 'Irene Alonso', 'Persona verificada', False) + pick('NP', 'Notas privadas', 'Solo tú', False) + pick('BM', 'Builders Madrid · General', '1.284 miembros', False)).replace('border-top: 1px solid #eceef2', 'border-top: 0', 1)}</div>
    {note('send', 'Aparecerá como «Reenviado». No se dice de qué chat viene.')}''', bar('Enviar a 2 chats'))

# ── Mensajes guardados
def saved(src, when, text):
    return f'<div class="card pad"><div style="display: flex; justify-content: space-between; gap: 8px"><span class="t3" style="font-weight: 600; color: #475061">{src}</span><span class="t3">{when}</span></div><p class="t1" style="margin-top: 4px; font-weight: 400">{text}</p></div>'
screen('Guardados.dc.html', 'Mensajes guardados', header('Mensajes guardados', '12 mensajes'), f'''
    {searchbox('q', 'Buscar en guardados', white=True)}
    {saved('Sara Ruiz', '10:42', 'Sí, el jueves a las 10 me va bien.')}
    {saved('Builders Madrid · Noir y contratos', 'Ayer', 'El error venía del orden de las notas. Si las insertas antes de nullificar, falla la prueba.')}
    {saved('Estudio Arce', '11 dic', 'Dirección del estudio: calle Mayor 12, 2.º B.')}
    {note('lock', 'Los guardados están solo en tus dispositivos. Si el mensaje original se borra, aquí se mantiene.')}''')

# ── Programar un mensaje
SCHED = f'''{radios([('Hoy, 20:00', None, False), ('Mañana, 9:00', None, True), ('Lunes, 9:00', None, False), ('Elegir día y hora', None, False)], 'Cuándo enviarlo')}
  <div class="note" style="margin-top: 12px">{svg(P['device'], '#475061', 16, '2')}<span>Se guarda cifrado en este dispositivo y se envía desde él a esa hora, no desde un servidor.</span></div>
  <button type="button" class="bp" style="margin-top: 16px">Programar para mañana, 9:00</button>'''
overlay_screen('ProgramarMensaje.dc.html', 'Programar un mensaje', sample_chat(bout('Recuerda traer el contrato firmado.', '', 'sent').replace(meta('', True, 'sent'), '')), sheet('Programar el envío', SCHED))

# ── Mensajes temporales del chat
TEMP = f'''{radios([('Desactivados', None, False), ('5 segundos', None, False), ('1 minuto', None, False), ('5 minutos', None, False), ('1 hora', None, True), ('1 día', None, False)], 'Duración de los mensajes')}
  <p class="t3" style="margin-top: 10px">Cuentan desde que se leen. Se borran en todos los dispositivos de este chat. Alguien puede hacer una captura antes.</p>
  <button type="button" class="bp" style="margin-top: 16px">Guardar</button>'''
overlay_screen('Temporales.dc.html', 'Mensajes temporales del chat', sample_chat(), sheet('Mensajes temporales', TEMP))

# ── Números de seguridad
DIGITS = ['40712', '29681', '88134', '57190', '02247', '61385', '93024', '15776', '30459', '84612', '27093', '66508']
DGRID = ''.join(f'<span style="font-size: 17px; line-height: 24px; font-weight: 600; letter-spacing: 0.06em; font-variant-numeric: tabular-nums; text-align: center">{d}</span>' for d in DIGITS)
screen('NumerosSeguridad.dc.html', 'Números de seguridad', header('Números de seguridad', 'Tú y Sara Ruiz'), f'''
    <div class="card pad" style="display: flex; flex-direction: column; align-items: center; gap: 16px">
      <div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px 16px; width: 100%">{DGRID}</div>
      <div style="padding: 10px; border: 1px solid #e4e7ec; border-radius: 12px">{svg('<rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 19h2M19 14h2"></path>', '#15171c', 120, '1.4', 'Código para escanear')}</div>
    </div>
    {status('ok', 'Coinciden · comprobados el 2 dic')}
    <p class="t2">Comparadlos en persona o en una llamada: si son iguales, nadie se ha puesto en medio. Cambian cuando uno de los dos añade o quita un dispositivo, y entonces conviene comprobarlos otra vez.</p>''',
       bar('Escanear el código de Sara', secondary='Marcar'))

# ── Información del contacto
screen('InfoContacto.dc.html', 'Información del contacto', header('Información'), f'''
    <div style="display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center">{av('SR', 88)}<p class="t1s" style="font-size: 20px; line-height: 26px; margin-top: 8px">Sara Ruiz</p><p class="t3">@sara.ruiz · contacto desde el 18 nov</p><div style="margin-top: 4px">{status('ok', 'Persona verificada')}</div></div>
    <div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px">{''.join(f'<a href="#" class="card" style="display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px 4px; text-decoration: none; color: #15171c">{svg(P[i], size=20)}<span style="font-size: 12.5px; font-weight: 500">{l}</span></a>' for i, l in [('phonecall', 'Llamar'), ('video', 'Vídeo'), ('search', 'Buscar'), ('lock', 'Pagar')])}</div>
    {card(row('lock', 'Números de seguridad', 'Coinciden', href='NumerosSeguridad.dc.html') + row('timer', 'Mensajes temporales', 'Desactivados', href='Temporales.dc.html') + row('file', 'Archivos y enlaces', '14 archivos · 3 enlaces', href='ArchivosChat.dc.html') + row('users', 'Comunidades en común', 'Builders Madrid'))}
    {card(toggle_row('Silenciar', None, False))}
    <div style="display: flex; gap: 8px"><button type="button" class="bs bd" style="flex: 1">Bloquear</button><button type="button" class="bs bd" style="flex: 1">Denunciar</button></div>''')

# ── Búsqueda dentro del chat
def hit(when, text, who='Sara'):
    return f'<a href="#" class="row" style="align-items: flex-start; padding: 12px 16px"><div class="mx"><div style="display: flex; justify-content: space-between"><span class="t3" style="font-weight: 600; color: #475061">{who}</span><span class="t3">{when}</span></div><p class="t2" style="margin-top: 2px; color: #15171c">{text}</p></div></a>'
screen('BuscarEnChat.dc.html', 'Búsqueda dentro del chat', f'<header class="hdr"><button type="button" class="ib" aria-label="Volver">{svg(P["back"], size=20, sw="2")}</button><h1 class="sr">Buscar en el chat con Sara Ruiz</h1><div class="mx" style="padding-right: 8px">{searchbox("q", "Buscar en este chat").replace("placeholder=\"Buscar en este chat\"", "placeholder=\"Buscar en este chat\" value=\"contrato\"")}</div></header>', f'''
    <div style="display: flex; gap: 8px"><button type="button" class="bs bc" style="background: #15171c; color: #ffffff; border-color: #15171c">Mensajes</button><button type="button" class="bs bc">Archivos</button><button type="button" class="bs bc">Enlaces</button></div>
    <p class="t3">3 resultados · buscados en este dispositivo</p>
    {card(hit('Hoy, 10:40', '¿Te va bien quedar el jueves para revisar el <mark style="background: #fbf3df; color: inherit">contrato</mark>?') + hit('Hoy, 10:44', '<mark style="background: #fbf3df; color: inherit">contrato</mark>-v3.pdf · 2,4 MB', 'Tú') + hit('2 dic', 'Te mando el <mark style="background: #fbf3df; color: inherit">contrato</mark> anterior para comparar.'))}
    {note('lock', 'La búsqueda se hace en tu teléfono. Nada de lo que escribes aquí sale del dispositivo.')}''')

# ── Notas privadas
def nitem(text, done):
    box = f'<span style="width: 22px; height: 22px; flex: none; border-radius: 6px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; background: {"#15171c" if done else "#ffffff"}; border: {"0" if done else "2px solid #a3a9b4"}">{svg(P["check"], "#ffffff", 14, "3") if done else ""}</span>'
    style = 'text-decoration: line-through; color: #5b606b' if done else ''
    return f'<button type="button" role="checkbox" aria-checked="{"true" if done else "false"}" class="ch" style="border-top: 1px solid #eceef2; min-height: 48px">{box}<span class="mx" style="font-size: 15px; {style}">{text}</span></button>'
screen('NotasPrivadas.dc.html', 'Notas privadas', header('Notas privadas', 'Solo en este dispositivo'), f'''
    {note('lock', 'Se cifra en este dispositivo y solo llega a tus otros dispositivos. Nadie más puede leerlo, tampoco nosotros.')}
    <div class="card pad"><p class="t3">Hoy, 08:12</p><p class="t1" style="margin-top: 4px; font-weight: 400">Preguntar a Sara por la cláusula de penalización antes del jueves.</p></div>
    <div class="card"><p class="sec" style="margin: 0; padding: 14px 16px 6px">Lista de la obra</p>{nitem('Pedir presupuesto de pintura', True)}{nitem('Revisar planos-finales.zip', False)}{nitem('Confirmar fecha con el estudio', False)}</div>
    <div class="card pad" style="display: flex; gap: 10px; align-items: center">{svg(P['mic'], '#475061', 18)}<span class="mx t2">Nota de voz · 0:38</span><span class="t3">Ayer</span></div>''', composer('Escribe una nota', 'send'))
print('G ok')
