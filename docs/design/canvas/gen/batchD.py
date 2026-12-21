from common import *

TOP = lambda t, right='': f'<header class="hdr"><h1 class="ttl mx" style="padding-left: 8px">{t}</h1>{right}</header>'
CB = 'width: 60px; height: 60px; flex: none; border: 0; border-radius: 30px; display: flex; align-items: center; justify-content: center; cursor: pointer'

def cbtn(icon, label, bg='#f2f4f7', color='#15171c', text=None):
    b = f'<button type="button" aria-label="{label}" style="{CB}; background: {bg}">{svg(P[icon], color, 24, "2")}</button>'
    if text is None:
        return b
    return f'<div style="display: flex; flex-direction: column; align-items: center; gap: 8px">{b}<span class="t3" style="color: inherit">{text}</span></div>'

def call(ini, name, icon, color, what, when):
    tone = "#b42318" if icon == "missed" else "#15171c"
    return (f'<div class="row">{av(ini)}<a href="InfoContacto.dc.html" class="mx" style="text-decoration: none; color: inherit"><p class="t1" style="color: {tone}">{name}</p>'
            f'<p class="t3" style="display: flex; align-items: center; gap: 4px">{svg(P[icon], color, 14, "2")}{what}</p></a>'
            f'<span class="t3" style="flex: none">{when}</span><button type="button" class="ib" aria-label="Llamar a {name}">{svg(P["phonecall"], "#15171c", 20)}</button></div>')

# 37 Historial de llamadas
screen('LlamadasHistorial.dc.html', 'Historial de llamadas', TOP('Llamadas', ib('calplus', 'Programar una llamada')), f'''
    {seg(['Todas', 'Perdidas'])}
    {sec('Hoy')}
    {card(call('SR', 'Sara Ruiz', 'out', '#475061', 'Saliente · 12:48', '21:02') + call('MV', 'Marc Vidal', 'missed', '#b42318', 'Perdida', '18:15') + call('EA', 'Estudio Arce', 'in', '#475061', 'Grupo · 4 personas · 32:10', '11:30'))}
    {sec('Esta semana')}
    {card(call('IA', 'Irene Alonso', 'in', '#475061', 'Entrante · 4:05', 'Jue') + call('SR', 'Sara Ruiz', 'missed', '#b42318', 'No conectó', 'Mar'))}
    {note('lock', 'Las llamadas se cifran de extremo a extremo y no se graban. Este historial solo está en tus dispositivos.')}''')

# 38 Llamada entrante
screen('LlamadaEntrante.dc.html', 'Llamada entrante', '', f'''
    <div style="flex: 1; display: flex; flex-direction: column; align-items: center; padding-top: 72px">
      {av('SR', 112)}
      <h1 style="margin: 20px 0 0; font-size: 24px; line-height: 30px; font-weight: 600">Sara Ruiz</h1>
      <p class="t2" style="margin-top: 6px; font-size: 15px; line-height: 22px">Llamada de audio cifrada</p>
      <div style="margin-top: 12px">{status('ok', 'Contacto verificado')}</div>
    </div>
    <div style="display: flex; justify-content: center; gap: 12px; margin-bottom: 24px"><button type="button" class="bs bc">Responder con mensaje</button><button type="button" class="bs bc">Recordar en 1 h</button></div>
    <div style="display: flex; justify-content: space-around; padding: 0 24px 24px; color: #475061">{cbtn('hang', 'Rechazar', '#b42318', '#ffffff', 'Rechazar')}{cbtn('phonecall', 'Aceptar', '#1f7a3d', '#ffffff', 'Aceptar')}</div>''', bg='#ffffff')

# 39 Videollamada
screen('Videollamada.dc.html', 'Videollamada', '', f'''
    <h1 class="sr">Videollamada con Sara Ruiz</h1>
    <div style="display: flex; align-items: center; gap: 10px"><div class="mx"><p class="t1s" style="color: #ffffff">Sara Ruiz</p><p class="t3" style="color: #c9ced6">03:12 · Llamada cifrada</p></div>{status('ok', '<span style="color: #ffffff">Buena calidad</span>').replace('#1f7a3d', '#7ee2a8')}</div>
    <div style="flex: 1; position: relative; border-radius: 16px; background: #2b2f38; display: flex; align-items: center; justify-content: center">
      {av('SR', 96, '#3d424b', '#ffffff')}
      <div style="position: absolute; right: 12px; bottom: 12px; width: 96px; height: 136px; border-radius: 12px; background: #3d424b; border: 2px solid #15171c; display: flex; align-items: center; justify-content: center"><span class="t3" style="color: #c9ced6">Tú</span></div>
    </div>
    <div style="display: flex; justify-content: space-between; padding: 4px 4px 20px">{cbtn('mic', 'Silenciar micrófono', '#2b2f38', '#ffffff')}{cbtn('camoff', 'Apagar cámara', '#2b2f38', '#ffffff')}{cbtn('flip', 'Cambiar de cámara', '#2b2f38', '#ffffff')}{cbtn('screen', 'Compartir pantalla', '#2b2f38', '#ffffff')}{cbtn('hang', 'Colgar', '#b42318', '#ffffff')}</div>''', bg='#15171c')

# 40 Llamada de grupo
def tile(ini, name, muted=False, speaking=False):
    border = '2px solid #15171c' if speaking else '1px solid #e4e7ec'
    m = svg('<rect x="9" y="3" width="6" height="12" rx="3"></rect><path d="M5 11a7 7 0 0 0 14 0M12 18v3M3 3l18 18"></path>', '#b42318', 14, '2', 'Micrófono apagado') if muted else ''
    return f'<div style="aspect-ratio: 3 / 4; border-radius: 16px; background: #ffffff; border: {border}; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px">{av(ini, 64)}<span style="display: flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 500">{m}{name}</span></div>'

screen('LlamadaGrupo.dc.html', 'Llamada de grupo', header('Estudio Arce', '4 personas · 32:10'), f'''
    <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px">{tile('PB', 'Pablo', speaking=True)}{tile('NU', 'Nuria', muted=True)}{tile('MV', 'Marc')}{tile('LR', 'Tú')}</div>
    <p class="t3" style="text-align: center">Habla Pablo</p>
    <div style="flex: 1"></div>''', f'<div class="bar" style="display: flex; justify-content: space-between; padding-top: 16px; padding-bottom: 28px">{cbtn("mic", "Silenciar micrófono")}{cbtn("camoff", "Activar cámara")}{cbtn("users", "Añadir personas")}{cbtn("spk", "Altavoz")}{cbtn("hang", "Colgar", "#b42318", "#ffffff")}</div>')

# 41 Llamada que no conecta (ola 53, 164: la llamada se contestó y no hubo camino de red; el código sabe si se ofreció nuestro relay, no su nombre ni los segundos)
screen('LlamadaFallida.dc.html', 'Llamada que no conecta', '', f'''
    <div style="display: flex; flex-direction: column; align-items: center; padding-top: 48px">
      {av('SR', 88)}
      <h1 style="margin: 16px 0 0; font-size: 24px; line-height: 30px; font-weight: 600">No se pudo conectar</h1>
      <p class="t2" style="margin-top: 6px; font-size: 15px; line-height: 22px; text-align: center">La llamada con Sara Ruiz se contestó, pero vuestros dispositivos no consiguieron conectarse.<br>Ledger Chat no graba las llamadas.</p>
    </div>
    {sec('Qué ha pasado')}
    {card(row('offline', 'No hubo camino de red entre los dos dispositivos', 'Pasa en algunas wifis de empresa o de hotel y en algunas redes móviles.', right='', href=None) + row('server', 'El relay tampoco consiguió unirlos', 'Esta llamada tuvo un relay disponible y no pudo unir los dos dispositivos.', right='', href=None))}
    {note('alert', 'Vuelve a intentarlo, o que uno de los dos cambie a wifi o a datos móviles.')}''', bar('Llamar otra vez', secondary='Escribir'), bg='#ffffff')

# 42 Ajustes de llamadas
screen('LlamadasAjustes.dc.html', 'Ajustes de llamadas', header('Llamadas'), f'''
    {sec('Red', True)}
    {card(toggle_row('Pasar siempre por relay', 'Oculta tu dirección IP a la otra persona; algo más de retardo', True))}
    <p class="t3">El enmascaramiento de IP usa un relay TURN cuando el servidor tiene uno configurado. Si no lo tiene, las llamadas entre redes distintas pueden no conectar. La voz y el vídeo van cifrados con DTLS-SRTP en los dos casos.</p>
    {sec('Vibración')}
    {card(toggle_row('Vibrar', 'Para llamadas entrantes y mensajes nuevos (el mismo interruptor que en Notificaciones)', True))}
    {note('phone', 'Durante una llamada, en Más › Ajustes de llamada tienes la supresión de ruido, el ahorro de datos para el vídeo y, si el navegador lo permite, dónde oyes la llamada.')}''')

# 43 Programar una llamada (ola 46, 166: sin enlace (178 es función nueva) ni aviso (no existe); con la persona de este chat)
screen('LlamadaProgramar.dc.html', 'Programar una llamada', header('Programar una llamada'), f'''
    <div class="card pad" style="display: flex; flex-direction: column; gap: 12px">
      <div><label for="t" class="lab">Título</label><input id="t" class="fld" value="Revisión de planos"></div>
      <div style="display: flex; gap: 8px"><div class="mx"><label for="d" class="lab">Día</label><input id="d" class="fld" value="Jue 18 dic"></div><div class="mx"><label for="h" class="lab">Hora</label><input id="h" class="fld" value="10:00"></div></div>
      <div><p class="lab">Con</p><p class="t1s">Sara Ruiz</p></div>
    </div>
    {radios([('Solo audio', None, False), ('Vídeo', None, True)], 'Tipo de llamada')}
    {note('lock', 'Se envía como un mensaje cifrado en este chat. Los dos veréis el botón Unirme diez minutos antes. No se añade a ningún calendario salvo que lo añadas desde la tarjeta.')}''', bar('Enviar invitación'))
print('D ok')
