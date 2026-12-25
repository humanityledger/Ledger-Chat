from dsl import *
from batchB import chat_row

# ── Entrada y cuenta
M(5, 'Entrar con una wallet', CP('<p class="t1s">Firma un mensaje, sin gastar nada</p><p class="t2" style="margin-top: 4px">Tu wallet te pedirá firmar un texto de inicio de sesión con la fecha y un número único. No es una transacción y no mueve fondos.</p>'),
  C(R('lock', 'MetaMask', 'Instalada en este navegador'), R('qr', 'WalletConnect', 'Otra wallet, con un QR'), R('device', 'Coinbase Wallet', 'App en este teléfono')),
  N('alert', 'Si la wallet te pide aprobar un gasto o firmar algo distinto, cancela: Ledger Chat nunca lo pide para entrar.'))
M(6, None, HERO('x', 'Firma cancelada', 'No has entrado y no se ha movido nada. Puedes volver a intentarlo cuando quieras.', 'danger', True),
  C(RS('Wallet', 'MetaMask'), RS('Qué se pidió', 'Firmar un mensaje de entrada')), bar_html='<div class="bar"><button type="button" class="bp">Volver a intentarlo</button><button type="button" class="bt" style="width: 100%; margin-top: 4px">Usar una llave de acceso</button></div>')
M(8, None, HERO('alert', 'Ese no era el mosaico', 'Pasa a veces. Te damos otro con avatares distintos; no cuenta en tu contra.', 'warn', True),
  N('lock', 'La prueba se hace en tu teléfono. No usamos servicios externos ni guardamos tus toques.'), bar_html=bar('Probar otro mosaico'))
# 010: la respuesta llega por correo; nada avisa dentro de la app (components/beta/BetaRequestForm.tsx). Las plazas salen del servidor.
M(10, None, HERO('check', 'Solicitud enviada', 'Si hay plaza, te responderemos por correo con tu código de invitación. Mientras, puedes usar los mensajes, las llamadas y las comunidades.', 'ok', True),
  C(RS('Enviada', 'Hoy, 22:51'), RS('Plazas', 'Hasta [MÁXIMO DE MIEMBROS]')), bar_html=bar('Ir a mis chats'))
M(14, None, HERO('key', 'No encontramos tu llave de acceso', 'Este teléfono no tiene ninguna passkey de Ledger Chat. Puede que la creases en otra cuenta de Apple o Google.', 'warn', True),
  C(R('user', 'Probar con otra cuenta de Apple o Google'), R('qr', 'Entrar desde otro dispositivo enlazado', href='EnlazarEscanear.dc.html'), R('help', 'Qué hacer si no tienes ninguno', href='Recuperar.dc.html')))
M(15, None, HERO('check', 'Cuenta recuperada', 'Tus chats se están descargando y descifrando en este teléfono.', 'ok', True),
  C(RST('Chats', 'ok', 'Listos'), RST('Comunidades', 'muted', '3 de 5'), RST('Wallet', 'ok', 'Lista')),
  N('device', 'Si recuperas porque perdiste el teléfono anterior, desconéctalo ahora en Ajustes › Dispositivos.'), bar_html=bar('Revisar mis dispositivos'))
M(16, ('Pedir un aval', 'Te faltan 1 de 3'), TXT('Elige a alguien verificado que te conozca en persona. Le llegará una petición en vuestro chat.'),
  C(R(av('SR'), 'Sara Ruiz', 'Persona verificada · contacto desde nov', right='<button type="button" class="bs bc">Pedir</button>', href=None),
    R(av('MV'), 'Marc Vidal', 'Persona verificada', right='<button type="button" class="bs bc">Pedir</button>', href=None),
    R(av('HG'), 'Hugo Gil', 'Persona verificada · ya te avaló', right=status('ok', 'Avalado'), href=None)),
  N('users', 'Nadie ve quién avaló a quién. Un aval no se puede vender ni transferir.'))
M(17, ('Dar un aval', 'Óscar Méndez te lo pide'), CP(f'<div style="display: flex; gap: 12px; align-items: center">{av("ÓM", 48)}<div><p class="t1s">Óscar Méndez</p><p class="t3">@oscar.mendez · contacto desde el 12 dic</p></div></div>'),
  CP('<p class="t1s">Avala solo si le conoces en persona</p><p class="t2" style="margin-top: 4px">Confirmas que es una persona real y que esta es su única cuenta. Si se descubre que avalaste cuentas falsas, tus avales dejan de contar.</p>'),
  bar_html=BAR2('No le conozco', 'Avalar a Óscar'))
M(18, ('Cuenta veterana', 'Comprobando'), HERO('clock', 'Comprobando en tu teléfono', 'Se verifica la firma del proveedor sobre un correo antiguo tuyo. El contenido y la dirección no salen del dispositivo.', 'subtle'),
  C(RST('Leer el correo elegido', 'ok', 'Hecho'), RST('Comprobar la firma', 'muted', '0:08'), RST('Generar la prueba', 'muted', 'Después')), bar_html=bar('Cancelar'))
# 019: no hay ajuste «solo personas verificadas»; el servidor guarda dos huellas con clave para impedir una segunda cuenta,
# así que no se dice «solo que lo verificaste» (components/g8/HumanVerificationCenter.tsx).
M(19, None, HERO('check', 'Eres persona verificada', 'Aparece la marca junto a tu nombre.', 'ok', True),
  CP(f'<div style="display: flex; gap: 12px; align-items: center">{av("LR", 48)}<div><p class="t1s">Lucía Romero</p><div style="margin-top: 2px">{status("ok", "Persona verificada")}</div></div></div>'),
  N('shield', 'No guardamos el documento ni su número. Una persona, una cuenta: el servidor rechaza una segunda cuenta de la misma persona.'), bar_html=bar('Hecho'))
OVER(20, 'Cuenta', DIALOG('¿Borrar tu cuenta?', 'Se borran tu nombre de usuario y tu perfil de Ledger Chat. [QUÉ MÁS SE BORRA EN EL SERVIDOR]. Los mensajes ya entregados siguen en los dispositivos de los demás.',
     'Cancelar', 'Borrar la cuenta', True, '<div class="note" style="margin-top: 12px"><span>Antes, retira tu saldo: la wallet no se borra, pero sin la cuenta no podrás usarla desde Ledger Chat.</span></div>'))
M(21, ('Términos de la beta', 'Léelos antes de seguir'), CP('<p class="t1s">Lo importante, en corto</p><ul style="margin: 8px 0 0; padding-left: 18px; font-size: 13.5px; line-height: 20px; color: #475061"><li>Es una beta: puede haber fallos y perder lo que envíes.</li><li>No custodiamos tu dinero ni tus claves.</li><li>Tolerancia cero al abuso: se puede denunciar y bloquear.</li><li>El token de prueba no tiene valor; los pagos con valor son en cUSDC.</li></ul>'),
  C(R('file', 'Términos completos', '[VERSIÓN DE LOS TÉRMINOS]'), R('shield', 'Política de privacidad')),
  '<label style="display: flex; gap: 12px; align-items: flex-start; padding: 14px 16px; background: #ffffff; border: 1px solid #e4e7ec; border-radius: 12px; font-size: 14px; line-height: 20px"><input type="checkbox" style="width: 20px; height: 20px; margin: 0; flex: none; accent-color: #15171c">He leído y acepto los términos de la beta.</label>',
  bar_html=bar('Aceptar y seguir'))
M(22, ('Idioma', 'Puedes cambiarlo luego en Ajustes'), RG('Idioma', ('Español', None, True), ('English', None, False), ('Deutsch', 'Traducido por máquina', False), ('Русский', 'Traducido por máquina', False), ('中文', 'Traducido por máquina', False)), bar_html=bar('Continuar'))
# 023: sin plazo fijo. La cookie dura 7 días pero /api/auth/session-heal la renueva hasta 30 días desde que entraste;
# el botón lleva a /connect, que ofrece todas las formas de entrar (components/chat/pin/PinPrompt.tsx, fase nosession).
M(23, None, HERO('lock', 'Volver a iniciar sesión', 'Por seguridad, la sesión de este navegador ha caducado. Tus chats siguen en tu buzón cifrado.', 'subtle', True),
  bar_html=bar('Volver a iniciar sesión'))

# ── Dispositivos y sincronización
# 029 (ola 51): el servidor responde igual a un código caducado, ya usado o inexistente (claimInvite en
# lib/auth/deviceKeyRelay.ts), así que el título no dice «caducado». Dura 2 minutos (INVITE_TTL_SEC = 120) y sirve una vez.
M(29, None, HERO('clock', 'Este código ya no sirve', 'Los códigos para enlazar duran dos minutos y sirven una sola vez. Muestra uno nuevo en el otro dispositivo: Ajustes → Dispositivos vinculados → Mostrar el código.', 'warn', True), bar_html=bar('Escanear otro código'))
M(32, ('Restaurar una copia', 'Se suma a lo que ya tienes'), CP(f'<div style="display: flex; gap: 12px; align-items: center"><div class="ico">{svg(P["archive"])}</div><div><p class="t1">ledger-chat-history-2026-12-13.lcarchive</p><p class="t3">1,4 GB</p></div></div>'),
  FIELD('p', 'Frase de la copia', '', 'La que pusiste al crearla'), N('archive', 'Restaurar nunca borra: añade los chats y mensajes que falten en este dispositivo.'), bar_html=bar('Restaurar'))
OVER(33, 'Dispositivos', DIALOG('¿Desconectar la tableta Android?', 'Dejará de recibir mensajes nuevos al momento. Lo que ya descargó seguirá en ella hasta que lo borres allí.', 'Cancelar', 'Desconectar'))
CHAT(34, 'Marc Vidal', 'Ya en la red nueva', [day('Hoy'), N('check', 'Marc ya está en la red nueva. Seguís en el mismo chat; el historial anterior se queda en este dispositivo.'), bin_('¿Me oyes ahora por aquí?', '12:02', None)], ini='MV')
page('D035.dc.html', 'Cambio de red: aviso en la lista de chats', f'''<div class="scr">
  <header class="hdr"><h1 class="ttl mx" style="padding-left: 8px">Chats</h1>{ib('search', 'Buscar')}{ib('edit', 'Nuevo chat')}</header>
  <a href="Migracion.dc.html" class="warn" style="text-decoration: none" role="status">{svg(P['alert'], '#9a3412', 18, '2')}<span class="mx">6 contactos aún no están en la red nueva. Avísales antes de [FECHA DE CIERRE].</span>{svg(P['chev'], '#9a3412', 18, '2')}</a>
  <div class="body">{card(chat_row('SR', 'Sara Ruiz', 'Perfecto, gracias.', '10:53') + chat_row('MV', 'Marc Vidal', 'Pendiente de pasar a la red nueva', 'Ayer') + chat_row('EA', 'Estudio Arce', 'Nuria: planos-finales.zip', '10:12', 3))}</div>
</div>'''); BUILT.append(35)
CHAT(36, 'Sara Ruiz', 'Persona verificada', [day('Hoy'), bout('Te mando el contrato luego.', '09:12'), N('device', 'Enviado desde tu MacBook. Aparece aquí porque tus dispositivos comparten la conversación.'), bout('Ya está, revisa el PDF.', '09:30')])
M(37, None, HERO('device', 'Nuevo dispositivo en tu cuenta', 'Se ha vinculado un ordenador a tu cuenta. Si fuiste tú, no tienes que hacer nada.', 'warn', True),
  C(RS('Dispositivo', 'Safari on macOS'), RS('Cuándo', '23 dic 2026, 22:40'), RS('Aprobado desde', 'Otro de tus dispositivos')), bar_html=BAR2('Fui yo', 'Desvincular', True))
M(38, ('Dispositivos', '10 de 10'), N('alert', 'Has llegado al máximo de 10 dispositivos por cuenta. Para enlazar uno nuevo, desconecta uno que ya no uses.'),
  C(*[R(i, n, s, right='<button type="button" class="bs bc bd">Quitar</button>', href=None) for i, n, s in [('tablet', 'Tableta Android', 'Sin conexión hace 41 días'), ('laptop', 'PC de la oficina', 'Sin conexión hace 23 días'), ('laptop', 'MacBook · Safari', 'Activo hoy')]]),
  TXT('Y 7 más', 't3'))
M(39, ('Qué se trae', 'A un dispositivo nuevo'), C(RST('Tus chats y comunidades', 'ok', 'Sí'), RST('Mensajes desde que lo enlazas', 'ok', 'Sí'), RST('Mensajes anteriores', 'muted', 'Con una copia'), RST('Notas privadas', 'ok', 'Sí, cifradas'), RST('Wallet', 'ok', 'Sí, con tu llave')),
  N('lock', 'Las notas privadas llegan cifradas a tus otros dispositivos. Nadie más puede leerlas, tampoco nosotros.'))

# ── Lista de chats y navegación
M(46, ('Buscar', '«presupuesto obra»'), HERO('search', 'Sin resultados', 'No hay chats, mensajes ni archivos con esas palabras en este dispositivo.', 'subtle'),
  C(R('search', 'Buscar solo «presupuesto»'), R('users', 'Buscar a una persona por su nombre de usuario', href='SolicitudEnviar.dc.html')), N('lock', 'Solo se busca en lo que la app ya ha abierto en este dispositivo. Los mensajes más antiguos y los de tus otros dispositivos no están.'))
M(50, None, HERO('scan', 'No reconocemos este código', 'No es un contacto, un dispositivo, una comunidad ni un pago de Ledger Chat. No lo hemos abierto.', 'warn', True),
  CP('<p class="t3">Contenido del código</p><p class="t2" style="margin-top: 4px; word-break: break-all; color: #15171c">https://promo-regalo.example/xk29</p>'), bar_html=BAR2('Copiar', 'Escanear otro'))
M(51, None, HERO('camoff', 'Ledger Chat no puede usar la cámara', 'La necesita para escanear códigos. Actívala en Ajustes del teléfono › Ledger Chat › Cámara.', 'subtle', True),
  N('lock', 'La imagen se procesa en el teléfono y no se guarda.'), bar_html=BAR2('Pegar un enlace', 'Abrir Ajustes'))
M(52, ('Carpetas', 'Ordena tus chats a tu manera'), C(R('chat', 'Trabajo', '6 chats'), R('users', 'Familia', '3 chats'), R('lock', 'Pagos', 'Chats con pagos recientes · automática'), R('plus', 'Nueva carpeta')),
  N('lock', 'Las carpetas se guardan cifradas en tus dispositivos. Los demás no saben en qué carpeta están.'))
M(53, ('Silenciados', '4 chats'), C(*[R(av(i), n, s, right='<button type="button" class="bs bc">Activar</button>', href=None) for i, n, s in [('BM', 'Builders Madrid', 'Para siempre'), ('LV', 'Lectores de Vallecas', 'Hasta mañana, 8:00'), ('EV', 'Eventos', 'Hasta el lunes'), ('PB', 'Pablo Blanco', '8 horas')]]))
M(54, 'Nuevo chat', searchbox('q', 'Nombre de usuario o nombre'), C(R('users', 'Nuevo grupo', href='D104.dc.html'), R('chat', 'Nueva comunidad', href='ComunidadCrear.dc.html'), R('qr', 'Escanear un código', href='Escaner.dc.html')),
  SEC('Contactos'), C(*[R(av(i), n, s, href='Conversacion.dc.html') for i, n, s in [('SR', 'Sara Ruiz', 'Persona verificada'), ('MV', 'Marc Vidal', 'Persona verificada'), ('IA', 'Irene Alonso', 'Persona verificada')]]))
SK = '<div class="row" style="min-height: 68px"><span style="width: 48px; height: 48px; border-radius: 24px; background: #eceef2; flex: none"></span><span class="mx"><span style="display: block; width: 55%; height: 12px; border-radius: 6px; background: #eceef2"></span><span style="display: block; margin-top: 8px; width: 80%; height: 10px; border-radius: 5px; background: #f2f4f7"></span></span></div>'
page('D055.dc.html', 'Cargando la lista', f'''<div class="scr">
  <header class="hdr"><h1 class="ttl mx" style="padding-left: 8px">Chats</h1>{ib('search', 'Buscar')}</header>
  <div class="body"><div class="card" aria-busy="true" aria-label="Cargando chats">{SK * 7}</div><p class="t3" style="text-align: center">Descifrando tus chats en este dispositivo…</p></div>
</div>'''); BUILT.append(55)
def selrow(i, n, l, on):
    box = f'<span style="width: 22px; height: 22px; flex: none; border-radius: 11px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; background: {"#15171c" if on else "#ffffff"}; border: {"0" if on else "2px solid #a3a9b4"}">{svg(P["check"], "#ffffff", 14, "3") if on else ""}</span>'
    return f'<button type="button" role="checkbox" aria-checked="{"true" if on else "false"}" class="ch" style="border-top: 1px solid #eceef2; min-height: 68px">{box}{av(i, 48)}<span class="mx"><span class="t1s" style="display: block">{n}</span><span class="t2 ell" style="display: block">{l}</span></span></button>'
page('D056.dc.html', 'Selección múltiple en la lista', f'''<div class="scr">
  <header class="hdr"><button type="button" class="ib" aria-label="Cancelar la selección">{svg(X, size=20, sw='2')}</button><h1 class="ttl mx">2 seleccionados</h1></header>
  <div class="body"><div class="card">{(selrow('SR', 'Sara Ruiz', 'Perfecto, gracias.', True) + selrow('EA', 'Estudio Arce', 'Nuria: planos-finales.zip', True) + selrow('MV', 'Marc Vidal', 'Nos vemos el viernes', False)).replace('border-top: 1px solid #eceef2', 'border-top: 0', 1)}</div></div>
  <div class="bar" style="display: flex; justify-content: space-around; padding-top: 8px">{''.join(f'<button type="button" style="display: flex; flex-direction: column; align-items: center; gap: 4px; border: 0; background: transparent; font: inherit; font-size: 12.5px; color: {c}; cursor: pointer; min-width: 64px; min-height: 44px">{svg(P[i], c, 22)}{l}</button>' for i, l, c in [('archive', 'Archivar', '#15171c'), ('bell', 'Silenciar', '#15171c'), ('check', 'Leídos', '#15171c'), ('trash', 'Borrar', '#b42318')])}</div>
</div>'''); BUILT.append(56)
page('D057.dc.html', 'Chats fijados', f'''<div class="scr">
  <header class="hdr"><h1 class="ttl mx" style="padding-left: 8px">Chats</h1>{ib('search', 'Buscar')}{ib('edit', 'Nuevo chat')}</header>
  <div class="body">{sec('Fijados · 2', True)}{card(chat_row('NP', 'Notas privadas', 'Lista de la obra', 'Lun') + chat_row('SR', 'Sara Ruiz', 'Perfecto, gracias.', '10:53'))}{sec('Todos')}{card(chat_row('EA', 'Estudio Arce', 'Nuria: planos-finales.zip', '10:12', 3) + chat_row('MV', 'Marc Vidal', 'Nos vemos el viernes', 'Ayer'))}<p class="t3" style="text-align: center">Puedes fijar hasta 5 chats.</p></div>
</div>'''); BUILT.append(57)
NAV = ''.join(f'<a href="#" aria-current="{"page" if i == 0 else "false"}" style="flex: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 0; text-decoration: none; color: {"#15171c" if i == 0 else "#5b606b"}; font-size: 12px; font-weight: {600 if i == 0 else 500}">{svg(P[ic], "#15171c" if i == 0 else "#5b606b", 24)}{l}</a>' for i, (ic, l) in enumerate([('chat', 'Chats'), ('users', 'Comunidades'), ('phonecall', 'Llamadas'), ('lock', 'Wallet'), ('gear', 'Ajustes')]))
page('D058.dc.html', 'Barra de navegación inferior', f'''<div class="scr">
  <header class="hdr"><h1 class="ttl mx" style="padding-left: 8px">Chats</h1>{ib('search', 'Buscar')}{ib('edit', 'Nuevo chat')}</header>
  <div class="body">{card(chat_row('SR', 'Sara Ruiz', 'Perfecto, gracias.', '10:53') + chat_row('EA', 'Estudio Arce', 'Nuria: planos-finales.zip', '10:12', 3) + chat_row('BM', 'Builders Madrid', 'Lena: ¿alguien va al hackathon?', '09:51', 24))}{N('chat', 'Cinco secciones fijas, siempre en el mismo orden. El punto de no leídos lleva número, nunca un punto de color solo.')}</div>
  <nav aria-label="Secciones" style="flex: none; display: flex; background: #ffffff; border-top: 1px solid #e4e7ec; padding-bottom: 20px">{NAV}</nav>
</div>'''); BUILT.append(58)
print('s1', len(BUILT))
