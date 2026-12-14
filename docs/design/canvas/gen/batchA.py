from common import *

# 16 Ajustes: índice
me = f'''<a href="AjustesCuenta.dc.html" class="card pad" style="display: flex; gap: 14px; align-items: center; text-decoration: none; color: #15171c">{av('LR', 56)}<div class="mx"><p class="t1s" style="font-size: 17px">Lucía Romero</p><p class="t3">@lucia.romero</p><div style="margin-top: 4px">{status('ok', 'Persona verificada')}</div></div>{CHEV}</a>'''
screen('Ajustes.dc.html', 'Ajustes', header('Ajustes'), f'''
    {me}
    {card(row('user', 'Cuenta', 'Nombre, foto, nombre de usuario', href='AjustesCuenta.dc.html') + row('lock', 'Seguridad', 'Passkeys, bloqueo de la app', href='AjustesSeguridad.dc.html') + row('shield', 'Privacidad', 'Quién te escribe y qué se ve', href='Privacidad.dc.html') + row('device', 'Dispositivos', '3 enlazados', href='Dispositivos.dc.html') + row('help', 'Ayuda y estado del servicio', href='Ayuda.dc.html'))}
    {card(row('chat', 'Chats', 'Mensajes temporales, copias', href='AjustesChats.dc.html') + row('bell', 'Notificaciones', 'Solo el nombre', href='Notificaciones.dc.html') + row('palette', 'Apariencia', 'Claro', href='Apariencia.dc.html') + row('db', 'Almacenamiento y datos', '1,9 GB en este dispositivo', href='AjustesAlmacenamiento.dc.html') + row('globe', 'Idioma', 'Español', href='AjustesIdioma.dc.html'))}
    <p class="help" style="margin: 0">Ledger Chat [VERSIÓN] · Humanity Ledger</p>''')

# 17 Cuenta y perfil
screen('AjustesCuenta.dc.html', 'Cuenta y perfil', header('Cuenta'), f'''
    <div style="display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 8px 0">{av('LR', 88)}<button type="button" class="bt" style="height: 36px; color: #15171c; font-weight: 600">Cambiar foto</button></div>
    <div class="card pad" style="display: flex; flex-direction: column; gap: 12px">
      <div><label for="n" class="lab">Nombre</label><input id="n" class="fld" value="Lucía Romero"></div>
      <div><label for="b" class="lab">Sobre ti</label><input id="b" class="fld" placeholder="Una línea, opcional"></div>
    </div>
    {card(row('at', 'Nombre de usuario', '@lucia.romero', href='AjustesUsuario.dc.html') + row('users', 'Persona verificada', right=status('ok', 'Hecho'), href='Verificacion.dc.html'))}
    {note('eye', 'Tu nombre y tu foto solo los ven las personas con las que hablas. No aparecen en ningún directorio.')}
    <div style="flex: 1"></div>
    <button type="button" class="bs bd" style="width: 100%; height: 48px">Borrar la cuenta</button>''')

# 18 Nombre de usuario y enlace
QR = '<svg width="120" height="120" viewBox="0 0 21 21" role="img" aria-label="Tu código QR"><path fill="#15171c" d="M0 0h7v7H0zM1 1v5h5V1zM2 2h3v3H2zM14 0h7v7h-7zM15 1v5h5V1zM16 2h3v3h-3zM0 14h7v7H0zM1 15v5h5v-5zM2 16h3v3H2zM8 0h1v2H8zM10 1h2v1h-2zM8 3h3v1H8zM12 3h1v3h-1zM9 5h2v2H9zM8 8h2v1H8zM11 8h3v1h-3zM0 8h2v1H0zM3 8h3v2H3zM15 8h2v2h-2zM18 8h3v1h-3zM1 10h1v2H1zM7 10h2v2H7zM10 10h1v3h-1zM12 10h2v1h-2zM19 10h2v3h-2zM4 11h2v2H4zM13 12h4v1h-4zM8 13h2v1H8zM0 12h3v1H0zM15 14h2v2h-2zM18 14h3v1h-3zM8 15h3v2H8zM12 15h2v1h-2zM19 16h2v2h-2zM13 17h4v1h-4zM8 18h1v3H8zM10 18h2v1h-2zM14 19h3v2h-3zM10 20h3v1h-3zM18 19h1v2h-1z"></path></svg>'
screen('AjustesUsuario.dc.html', 'Nombre de usuario y enlace', header('Nombre de usuario'), f'''
    <div><label for="u" class="lab">Nombre de usuario</label><div style="display: flex; align-items: center; gap: 4px; height: 48px; border: 1.5px solid #15171c; border-radius: 10px; padding: 0 12px; background: #ffffff"><span style="font-size: 15px; color: #5b606b">@</span><input id="u" value="lucia.romero" style="flex: 1; border: 0; outline: none; font: inherit; font-size: 15px; background: transparent"></div><p class="t3" style="margin-top: 6px">De 3 a 32 caracteres: letras de la a a la z, números y guion bajo, empezando por una letra.</p></div>
    {sec('Tu enlace')}
    <div class="card pad" style="display: flex; gap: 16px; align-items: center"><div style="flex: none">{QR}</div><div class="mx"><p class="t1s" style="overflow-wrap: anywhere">ledgerchat.org/<wbr>u#Pl5LqZ…XnKeQ</p><p class="t2" style="margin-top: 4px">El enlace lleva un código aleatorio, no tu nombre de usuario.</p></div></div>
    <div style="display: flex; gap: 8px"><button type="button" class="bs" style="flex: 1">Copiar enlace</button><button type="button" class="bs" style="flex: 1">Compartir QR</button></div>
    {note('link', 'Si cambias el nombre, tu enlace y tu código QR siguen funcionando. El nombre anterior queda libre para otra persona. Tus chats no cambian.')}''', bar('Guardar'))

# 19 Seguridad
screen('AjustesSeguridad.dc.html', 'Seguridad de la cuenta', header('Seguridad'), f'''
    {sec('Llaves de acceso', True)}
    {card(row('key', 'iCloud · iPhone de Lucía', 'Creada el 18 nov · usada hoy', right='') + row('key', 'Google · Android', 'Creada el 2 dic · usada hace 9 días', right='<button type="button" class="bs bc bd">Quitar</button>', href=None) + row('plus', 'Añadir otra llave', href='#'))}
    {sec('En este dispositivo')}
    {card(toggle_row('Bloquear la app', 'Pide Face ID al abrir', True) + row(None, 'Bloquear tras', 'Al salir de la app', href='#') + toggle_row('Ocultar en el selector de apps', 'Se ve en blanco al cambiar de app', True))}
    {sec('Actividad')}
    {card(row('clock', 'Últimos accesos', 'Ve dónde y cuándo se ha usado tu cuenta', href='#'))}''')

# 20 Almacenamiento y datos
def stor(label, size, pct, color):
    return f'<div style="display: flex; align-items: center; gap: 10px"><span style="width: 10px; height: 10px; border-radius: 2px; background: {color}; flex: none" aria-hidden="true"></span><span class="t2 mx" style="color: #15171c">{label}</span><span class="t3">{size}</span></div>'

screen('AjustesAlmacenamiento.dc.html', 'Almacenamiento y datos', header('Almacenamiento y datos'), f'''
    <div class="card pad">
      <div style="display: flex; justify-content: space-between; align-items: baseline"><p class="t1s">1,9 GB en este dispositivo</p><span class="t3">cifrado</span></div>
      <div style="margin-top: 12px; height: 10px; border-radius: 5px; overflow: hidden; display: flex; background: #eceef2" role="img" aria-label="Vídeos 1,2 GB, archivos 480 MB, fotos 190 MB, mensajes 30 MB"><span style="width: 52%; background: #15171c"></span><span style="width: 21%; background: #727a88"></span><span style="width: 8%; background: #c9ced6"></span><span style="width: 2%; background: #a3a9b4"></span></div>
      <div style="margin-top: 12px; display: flex; flex-direction: column; gap: 8px">{stor('Vídeos', '1,2 GB', 52, '#15171c')}{stor('Archivos', '480 MB', 21, '#727a88')}{stor('Fotos', '190 MB', 8, '#c9ced6')}{stor('Mensajes', '30 MB', 2, '#a3a9b4')}</div>
    </div>
    {card(row('trash', 'Revisar y liberar espacio', 'Ordenado por tamaño, chat a chat'))}
    {sec('Descarga automática')}
    {card(row(None, 'Con datos móviles', 'Solo fotos') + row(None, 'Con wifi', 'Fotos, vídeos y archivos') + toggle_row('Ahorro de datos en llamadas', 'Menos calidad, menos consumo', False))}''')

# 21 Idioma
screen('AjustesIdioma.dc.html', 'Idioma', header('Idioma'), f'''
    {radios([('Español', 'Español', True), ('English', 'Inglés', False), ('Deutsch', 'Alemán', False), ('Русский', 'Ruso', False), ('中文', 'Chino', False)], 'Idioma de la app')}
    {note('globe', 'Alemán, ruso y chino están traducidos por máquina y pendientes de revisión. Los textos legales están solo en inglés.')}''')

# 22 Chats (mensajes temporales, copias)
screen('AjustesChats.dc.html', 'Ajustes de chats', header('Chats'), f'''
    {sec('Mensajes temporales para chats nuevos', True)}
    {radios([('Desactivados', None, False), ('5 minutos', None, False), ('1 hora', None, False), ('1 día', None, True)], 'Mensajes temporales')}
    <p class="t3">Se borran en todos los dispositivos de la conversación. Alguien puede hacer una captura antes.</p>
    {sec('En este dispositivo')}
    {card(toggle_row('Enviar con Intro', 'En ordenador', True) + toggle_row('Guardar fotos recibidas en la galería', 'Salen del cifrado de Ledger Chat', False))}
    {card(row('archive', 'Exportar un chat', 'Archivo cifrado con una clave que eliges'))}''')

# 23 Bloqueados
screen('AjustesBloqueados.dc.html', 'Contactos bloqueados', header('Bloqueados'), f'''
    {card(row(av('UX'), '@nuevo_8841', 'Bloqueado el 30 nov', right='<button type="button" class="bs bc">Desbloquear</button>', href=None) + row(av('PG'), 'Promo Global', 'Bloqueado el 12 nov · denunciado', right='<button type="button" class="bs bc">Desbloquear</button>', href=None) + row(av('AT'), '@a.torres', 'Bloqueado el 3 oct', right='<button type="button" class="bs bc">Desbloquear</button>', href=None))}
    {note('ban', 'Quien está bloqueado no puede escribirte, llamarte ni ver si estás conectada. No se le avisa.')}''', bar('Bloquear a alguien'))
print('A ok')
