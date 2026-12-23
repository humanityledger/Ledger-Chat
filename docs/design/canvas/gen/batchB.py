from common import *

def ring(ini, seen=False, size=60, add=False):
    c = '#c9ced6' if seen else '#15171c'
    plus = f'<span style="position: absolute; right: -2px; bottom: -2px; width: 22px; height: 22px; border-radius: 11px; background: #15171c; border: 2px solid #ffffff; display: flex; align-items: center; justify-content: center">{svg(P["plus"], "#ffffff", 12, "3")}</span>' if add else ''
    border = '2px dashed #a3a9b4' if add else f'2px solid {c}'
    return f'<div style="position: relative; width: {size + 8}px; height: {size + 8}px; border-radius: 50%; border: {border}; box-sizing: border-box; display: flex; align-items: center; justify-content: center; flex: none">{av(ini, size - 4)}{plus}</div>'

def story_item(ini, name, seen=False, add=False):
    return f'<a href="#" style="display: flex; flex-direction: column; align-items: center; gap: 6px; width: 68px; text-decoration: none; color: #15171c">{ring(ini, seen, 60, add)}<span class="t3 ell" style="max-width: 68px; color: {"#5b606b" if seen else "#15171c"}">{name}</span></a>'

def chat_row(ini, name, last, time, unread=0):
    n = f'<span style="min-width: 22px; height: 22px; padding: 0 7px; box-sizing: border-box; border-radius: 11px; background: #15171c; color: #ffffff; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center">{unread}</span>' if unread else ''
    return f'<a href="#" class="row" style="min-height: 68px">{av(ini, 48)}<div class="mx"><div style="display: flex; justify-content: space-between; gap: 8px"><span class="t1s ell">{name}</span><span class="t3" style="flex: none">{time}</span></div><div style="display: flex; gap: 8px; align-items: center"><p class="t2 ell mx">{last}</p>{n}</div></div></a>'

# 24 Historias en la lista de chats
screen('HistoriasLista.dc.html', 'Historias en la lista de chats', f'<header class="hdr"><h1 class="ttl mx" style="padding-left: 8px">Chats</h1>{ib("search", "Buscar")}{ib("edit", "Nuevo chat")}</header>', f'''
    <div class="card" style="padding: 12px 8px">
      <div style="display: flex; justify-content: space-between; align-items: baseline; padding: 0 8px 10px"><p class="t1s">Historias</p><a href="HistoriaAudiencia.dc.html" class="lk" style="font-size: 13px; min-height: 36px; margin: -8px 0">Quién ve las tuyas</a></div>
      <div style="display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none">{story_item('LR', 'Tu historia', add=True)}{story_item('SR', 'Sara')}{story_item('MV', 'Marc')}{story_item('BM', 'Builders')}{story_item('IA', 'Irene', seen=True)}</div>
    </div>
    {card(chat_row('SR', 'Sara Ruiz', 'Te paso el borrador esta noche', '21:40', 2) + chat_row('EA', 'Estudio Arce', 'Nuria: planos-finales.zip', '20:12') + chat_row('BM', 'Builders Madrid', 'Lena: ¿alguien va al hackathon?', '20:51', 24) + chat_row('MV', 'Marc Vidal', 'Perfecto, nos vemos', 'Ayer'))}
    {note('lock', 'Las historias se guardan en nuestro servidor y no van cifradas de extremo a extremo. Desaparecen a las 24 horas.')}''')

# 25 Visor de historia
screen('HistoriaVisor.dc.html', 'Visor de historia', '', f'''
    <h1 class="sr">Historia de Sara Ruiz</h1>
    <div style="display: flex; gap: 4px" aria-hidden="true"><span style="flex: 1; height: 3px; border-radius: 2px; background: #ffffff"></span><span style="flex: 1; height: 3px; border-radius: 2px; background: rgba(255,255,255,0.6)"></span><span style="flex: 1; height: 3px; border-radius: 2px; background: rgba(255,255,255,0.25)"></span></div>
    <div style="display: flex; align-items: center; gap: 10px">{av('SR', 36, '#3d424b', '#ffffff')}<div class="mx"><p class="t1s" style="color: #ffffff">Sara Ruiz</p><p class="t3" style="color: #c9ced6">Hace 2 h</p></div><button type="button" class="ib" aria-label="Más opciones">{svg(P['more'], '#ffffff', 20, '2')}</button><button type="button" class="ib" aria-label="Cerrar">{svg('<path d="M6 6l12 12M18 6L6 18"></path>', '#ffffff', 20, '2')}</button></div>
    <div style="flex: 1; border-radius: 16px; background: #2b2f38; display: flex; align-items: center; justify-content: center; padding: 32px; box-sizing: border-box">
      <p style="margin: 0; font-size: 28px; line-height: 36px; font-weight: 600; color: #ffffff; text-align: center">Primer día en la obra nueva. Mañana os enseño los planos.</p>
    </div>
    <div style="display: flex; gap: 8px; align-items: center">
      <label for="r" class="sr">Responder a Sara</label>
      <input id="r" placeholder="Responder a Sara" style="flex: 1; height: 44px; border: 1px solid rgba(255,255,255,0.3); border-radius: 22px; padding: 0 16px; font: inherit; font-size: 15px; background: transparent; color: #ffffff">
      <button type="button" class="ib" aria-label="Me gusta" style="border: 1px solid rgba(255,255,255,0.3)">{svg(P['heart'], '#ffffff', 20, '2')}</button>
    </div>
    <p class="t3" style="color: #c9ced6; text-align: center">La respuesta llega a Sara en vuestro chat privado.</p>''', bg='#15171c')

# 26 Crear historia
TOOL = 'width: 48px; height: 48px; border: 0; border-radius: 24px; background: rgba(255,255,255,0.14); display: flex; align-items: center; justify-content: center; cursor: pointer'
screen('HistoriaCrear.dc.html', 'Crear una historia', f'''<header class="hdr flat" style="background: #15171c"><button type="button" class="ib" aria-label="Cerrar">{svg('<path d="M6 6l12 12M18 6L6 18"></path>', '#ffffff', 20, '2')}</button><h1 class="ttl mx" style="color: #ffffff">Nueva historia</h1></header>''', f'''
    <div style="flex: 1; border-radius: 16px; background: #3d424b; display: flex; align-items: center; justify-content: center; padding: 32px; box-sizing: border-box">
      <label for="s" class="sr">Texto de la historia</label>
      <textarea id="s" rows="3" placeholder="Escribe algo" style="width: 100%; border: 0; background: transparent; resize: none; font: inherit; font-size: 28px; line-height: 36px; font-weight: 600; color: #ffffff; text-align: center; outline: none"></textarea>
    </div>
    <div style="display: flex; justify-content: center; gap: 12px">
      <button type="button" aria-label="Texto" style="{TOOL}; background: #ffffff">{svg(P['text'], '#15171c', 20, '2')}</button>
      <button type="button" aria-label="Foto o vídeo" style="{TOOL}">{svg(P['image'], '#ffffff', 20, '2')}</button>
      <button type="button" aria-label="Fondo" style="{TOOL}">{svg(P['palette'], '#ffffff', 20, '2')}</button>
    </div>
    <a href="HistoriaAudiencia.dc.html" style="display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 12px; background: rgba(255,255,255,0.08); text-decoration: none">{svg(P['eye'], '#ffffff', 18, '2')}<span class="mx" style="font-size: 14px; color: #ffffff">La verán: Mis contactos, salvo 2</span>{svg(P['chev'], '#c9ced6', 18, '2')}</a>''',
       foot=f'<div class="bar" style="background: #15171c; border-top: 1px solid #2b2f38"><button type="button" class="bp" style="background: #ffffff; color: #15171c">Publicar 24 horas</button></div>', bg='#15171c')

# 27 Quién ve tu historia
screen('HistoriaAudiencia.dc.html', 'Quién ve tu historia', header('Quién ve tu historia'), f'''
    {radios([('Mis contactos', 'Todas las personas con las que tienes un chat', False), ('Mis contactos, salvo…', '2 personas excluidas', True), ('Solo compartir con…', 'Una lista que eliges', False)], 'Quién ve tu historia')}
    {sec('Excluidas')}
    {card(row(av('AT'), '@a.torres', right='<button type="button" class="bs bc">Quitar</button>', href=None) + row(av('MV'), 'Marc Vidal', right='<button type="button" class="bs bc">Quitar</button>', href=None) + row('plus', 'Excluir a alguien'))}
    {sec('Opciones')}
    {card(toggle_row('Permitir respuestas', 'Llegan a tu chat privado', True) + toggle_row('Avisar si alguien hace una captura', 'Cuando el sistema lo permite', False))}''', bar('Guardar'))

# 28 Vistas de mi historia
screen('HistoriaVistas.dc.html', 'Vistas de tu historia', header('Tu historia', 'Publicada hace 3 h · quedan 21 h'), f'''
    <div class="card pad" style="display: flex; gap: 14px; align-items: center"><div style="width: 64px; height: 96px; flex: none; border-radius: 10px; background: #3d424b; display: flex; align-items: center; justify-content: center; padding: 6px; box-sizing: border-box"><span aria-hidden="true" style="display: flex; flex-direction: column; gap: 4px; width: 100%"><span style="height: 4px; border-radius: 2px; background: rgba(255,255,255,0.7)"></span><span style="height: 4px; width: 70%; border-radius: 2px; background: rgba(255,255,255,0.7)"></span></span></div><div class="mx"><p class="t1s">«Domingo de lectura»</p><p class="t2">Vista por 14 personas</p><p class="t2" style="margin-top: 2px">Solo tú ves esta lista.</p></div></div>
    {sec('Vistas · 14')}
    {card(row(av('SR'), 'Sara Ruiz', 'Hace 12 min', right=svg(P['heart'], '#b42318', 18, '2', 'Le ha gustado'), href=None) + row(av('MV'), 'Marc Vidal', 'Hace 40 min', right='', href=None) + row(av('IA'), 'Irene Alonso', 'Hace 1 h', right='', href=None) + row(None, 'Ver las 11 restantes', href='#'))}
    {note('eye', 'Solo tú ves quién ha visto tu historia.')}''',
       f'<div class="bar" style="display: flex; gap: 8px"><button type="button" class="bs" style="flex: 1; height: 48px">Guardar</button><button type="button" class="bs bd" style="flex: 1; height: 48px">Borrar historia</button></div>')

# 29 Respuesta a una historia en el chat
B_IN = 'align-self: flex-start; max-width: 80%; background: #ffffff; border: 1px solid #e4e7ec; border-radius: 16px 16px 16px 6px; padding: 10px 14px; font-size: 15px; line-height: 22px'
B_OUT = 'align-self: flex-end; max-width: 80%; background: #15171c; color: #ffffff; border-radius: 16px 16px 6px 16px; padding: 10px 14px; font-size: 15px; line-height: 22px'
QUOTE = f'<div style="display: flex; gap: 10px; align-items: center; padding: 8px; margin-bottom: 8px; border-radius: 10px; background: rgba(255,255,255,0.12)"><div style="width: 36px; height: 54px; border-radius: 6px; background: #3d424b; flex: none"></div><div><p style="margin: 0; font-size: 12.5px; font-weight: 600">Historia de Sara</p><p style="margin: 0; font-size: 12.5px; color: #c9ced6">Primer día en la obra nueva…</p></div></div>'
screen('HistoriaResponder.dc.html', 'Respuesta a una historia', header('Sara Ruiz', '@sara.ruiz'), f'''
    <p class="t3" style="align-self: center">Hoy</p>
    <div style="{B_OUT}">{QUOTE}Qué bien. ¿Es la de la calle Mayor?</div>
    <div style="{B_IN}">Esa misma. Te paso los planos mañana.</div>
    <div style="flex: 1"></div>
    {note('timer', 'La historia desaparece a las 24 horas. Tu respuesta se queda en este chat como cualquier otro mensaje, con una cita breve de la historia.')}''',
       f'''<div class="bar" style="padding-top: 8px; display: flex; gap: 8px"><label for="m" class="sr">Mensaje</label><input id="m" class="fld" placeholder="Mensaje" style="flex: 1; border-radius: 22px; background: #f7f8fa; border-color: #e4e7ec"><button type="button" aria-label="Enviar" style="width: 44px; height: 44px; flex: none; border: 0; border-radius: 22px; background: #15171c; display: flex; align-items: center; justify-content: center; cursor: pointer">{svg(P['send'], '#ffffff', 18, '2')}</button></div>''')
print('B ok')
