from dsl import *
from batchH import web, LOGO
from batchW import AMT, wcard

TESTNET = N('alert', 'Los acuerdos funcionan hoy en la red de pruebas. En Aztec Alpha se activarán cuando haya una auditoría externa.')

# ── Ajustes
DRAW(210, rail('set') + f'''<section aria-label="Secciones de ajustes" style="flex: 1 1 280px; max-width: 320px; box-sizing: border-box; background: #ffffff; border-right: 1px solid #e4e7ec; padding: 16px 8px; display: flex; flex-direction: column; gap: 2px">
    <p class="ttl" style="padding: 0 8px 12px">Ajustes</p>
    {''.join(f'<a href="#" style="display: flex; gap: 10px; align-items: center; padding: 10px 12px; border-radius: 12px; background: {"#f2f4f7" if i == 2 else "transparent"}; text-decoration: none; color: #15171c; font-size: 14.5px; font-weight: {600 if i == 2 else 500}">{svg(P[ic], "#475061", 20)}{l}</a>' for i, (ic, l) in enumerate([('user', 'Cuenta'), ('lock', 'Seguridad'), ('shield', 'Privacidad'), ('device', 'Dispositivos'), ('chat', 'Chats'), ('bell', 'Notificaciones'), ('palette', 'Apariencia'), ('db', 'Almacenamiento'), ('globe', 'Idioma'), ('help', 'Ayuda')]))}
  </section>
  <main style="flex: 999 1 480px; min-width: 0; padding: 40px 32px; display: flex; justify-content: center"><div style="width: 100%; max-width: 640px; display: flex; flex-direction: column; gap: 16px">
    <h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Privacidad</h1>
    {sec('Quién puede ver', True)}{card(R(None, 'Última conexión y en línea', None, right='<span class="t2" style="flex: none; text-align: right">Mis contactos</span>' + CHEV))}
    {sec('Interacciones')}{card(T('Confirmaciones de lectura', 'Mostrar cuándo has leído los mensajes', True) + T('Indicadores de escritura', 'Mostrar cuándo estás escribiendo', True))}
  </div></main>''')
M(211, ('Diagnóstico de mensajería', 'Para soporte'), C(RST('Conexión con la red de mensajes', 'ok', 'Conectado'), RST('Último mensaje recibido', 'ok', 'Hace 1 min'), RST('Mensajes en cola', 'muted', '0'), RST('Instalaciones de tu cuenta', 'ok', '3 de 10'), RS('Versión de la app', '[VERSIÓN]')),
  N('lock', 'Este informe no incluye mensajes, contactos ni direcciones. Puedes leerlo entero antes de enviarlo.'), bar_html=bar('Copiar el informe', secondary='Ver'))
M(212, ('Últimos accesos', 'Tu cuenta'), C(R('phone', 'Este teléfono', 'Ahora · guarda tu cuenta', right='', href=None), R('laptop', 'MacBook · Safari', 'Activo hace 10 min · ordenador vinculado', right='', href=None), R('laptop', 'Ordenador del trabajo', 'Activo el 2 nov · ordenador vinculado', right='', href=None)),
  N('clock', 'La hora de un ordenador cambia cuando abre Dispositivos vinculados o pide una firma a tu teléfono. Aquí no se muestran lugares ni direcciones IP.'), N('alert', '¿No reconoces alguno? Desvincúlalo en Dispositivos vinculados: se cierra su sesión al momento.'))
M(213, ('Añadir una llave de acceso', None), HERO('key', 'Llave de acceso de respaldo', 'Paso 1 de 3. Una segunda llave para esta misma cuenta, unida a [DOMINIO DE RESPALDO]. Si ledgerchat.org dejara de funcionar, es la llave que puede abrir allí tu cuenta, con la misma dirección y los mismos saldos. Los mensajes guardados solo en este navegador no se mueven con ella.', 'subtle'),
  N('alert', 'Tu navegador o tu teléfono te pregunta dónde guardarla. Es más seguro un sitio distinto del de tu llave actual: otro gestor de contraseñas o una llave de seguridad con PRF.'), bar_html=bar('1 de 3: confirma con tu llave actual'))
M(214, ('Bloqueo de la app', None), C(T('Pedir Face ID al abrir', None, True)), RG('Bloquear tras', ('Al salir de la app', None, True), ('1 minuto', None, False), ('15 minutos', None, False), ('1 hora', None, False)),
  C(T('Ocultar en el selector de apps', 'La vista previa sale en blanco', True)), N('lock', 'Si alguien coge tu teléfono desbloqueado, no podrá abrir Ledger Chat sin tu cara o tu huella.'))
M(215, ('Liberar espacio', '1,9 GB en este dispositivo'), C(*[R(av(i), n, s, right='<button type="button" class="bs bc">Liberar</button>', href=None) for i, n, s in [('EA', 'Estudio Arce', '1,3 GB · sobre todo vídeos'), ('BM', 'Builders Madrid', '310 MB'), ('SR', 'Sara Ruiz', '120 MB')]]),
  N('archive', 'Se borran los archivos de este dispositivo. Los mensajes se quedan; los archivos se pueden volver a descargar mientras el remitente los mantenga.'))
M(216, ('Exportar un chat', 'Sara Ruiz'), FIELD('p', 'Frase para cifrar el archivo', '', 'Mínimo 12 caracteres'),
  N('lock', 'El archivo se cifra con tu frase y se guarda en tus descargas. Sin ella nadie puede abrirlo, ni siquiera nosotros. Las fotos y los archivos no se copian en él.'), bar_html=bar('Exportar'))
M(217, ('Excepciones', 'Notificaciones'), C(R(av('SR'), 'Sara Ruiz', 'Siempre avisar, también con No molestar'), R(av('MV'), 'Marc Vidal', 'Silenciado'), R(av('EV'), 'Eventos', 'Silenciado hasta el lunes'), R('plus', 'Añadir una excepción')))
M(218, ('Nodo de Aztec', 'Para la wallet privada'), RG('Nodo', ('Nodo público', 'El predeterminado', False), ('Uno propio', 'Escribe su dirección', True)), FIELD('n', 'Dirección del nodo', '', 'https://tu-nodo.example'),
  N('eye', 'El nodo ve tu IP y qué notas busca tu wallet; nunca tus claves, importes ni destinatarios. Un nodo que elijas nunca se sustituye por nuestro relay.'), bar_html=bar('Usar este nodo'))
web('D219.dc.html', 'Cookies y consentimiento', f'''
  <div class="card" style="padding: 32px; display: flex; flex-direction: column; gap: 16px">
    <h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Cookies</h1>
    <p class="t2" style="font-size: 15px; line-height: 22px">Solo usamos lo imprescindible para que entres y no se mezclen tus pestañas. Sin publicidad ni rastreo.</p>
    {card(RST('Necesarias: sesión y seguridad', 'ok', 'Siempre') + RST('Analítica', 'muted', 'No usamos') + RST('Publicidad', 'muted', 'No usamos'))}
    <button type="button" class="bp">Entendido</button>
    <a href="#" class="lk" style="font-size: 14px; font-weight: 500">Política de cookies</a>
  </div>''', 520); BUILT.append(219)
M(220, ('Lo que ve nuestro servidor', 'Lista completa'), SEC('No puede leerlo', True), C(RST('Texto de los mensajes', 'ok', 'Cifrado', 'Salvo los que van por el servidor si falla XMTP.'), RST('Archivos, fotos y notas de voz', 'ok', 'Cifrado'), RST('Llamadas', 'ok', 'Cifrado')),
  SEC('Sí lo ve'), C(RST('Tu nombre de usuario', 'muted', 'Sí'), RST('Cuándo te conectas', 'muted', 'Sí'), RST('Tu dirección IP', 'muted', 'Sí', 'Para frenar abusos, y en los registros de inicio de sesión y de seguridad.'), RST('Solicitudes de contacto y quién las envía', 'muted', 'Sí'), RST('Tu lista de contactos', 'muted', 'Sí'), RST('Estados', 'muted', 'Sí', '24 horas; no van cifrados de extremo a extremo.')),
  N('file', 'Esta lista sale del código y cambia con él. La lista completa dice también qué ven XMTP y la red de Aztec.'))
M(221, ('Accesibilidad', None), C(R('text', 'Tamaño del texto', 'Normal', href='AparienciaTexto.dc.html'), R('eye', 'Más contraste', 'No', href='D232.dc.html'), RST('Reducir movimiento', 'muted', 'No', 'Sigue el ajuste de tu dispositivo.'), T('Subtítulos en notas de voz', '[FUNCIÓN PROPUESTA]', False)),
  N('help', 'Si algo no funciona con lector de pantalla o con teclado, cuéntanoslo. Soporte y denuncias'))
M(222, ('Uso de datos', 'Este mes'), C(RS('Archivos y fotos', '1,1 GB'), RS('Llamadas', '380 MB')), C(T('Ahorro de datos', 'Las videollamadas empiezan a 360p y 15 imágenes por segundo', False)), N('lock', 'Las cifras se cuentan en este dispositivo y no se envían. Los mensajes y la wallet no se cuentan aquí.'))
M(223, ('Sobre Ledger Chat', None), f'<div style="display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 16px 0">{LOGO.replace("width=\"32\" height=\"32\"", "width=\"72\" height=\"72\"")}<p class="t1s" style="font-size: 17px">Ledger Chat</p><p class="t3">[VERSIÓN] · de Humanity Ledger</p></div>',
  C(R('file', 'Términos'), R('shield', 'Privacidad'), R('code', 'Código fuente', 'github.com/humanityledger'), R('file', 'Licencias de código abierto', href='D224.dc.html'), R('alert', 'Auditoría externa', 'Todavía no hay ninguna', right='', href=None)))
M(224, ('Licencias', 'Código abierto que usamos'), searchbox('q', 'Buscar', True), C(*[RS(n, l) for n, l in [('@xmtp/browser-sdk', 'MIT'), ('@aztec-labs/aztec.js', 'No declarada'), ('next', 'MIT'), ('react', 'MIT'), ('lucide-react', 'ISC')]]), TXT('Cada paquete con la licencia que declara en package-lock.json. Debajo, la licencia de Ledger Chat: MIT o Apache-2.0.', 't3'))

# ── Apariencia
D(231, 'set', 'Tema oscuro', '<div role="radiogroup" aria-label="Tema" style="display: flex; gap: 16px; flex-wrap: wrap">' + ''.join(f'<button type="button" role="radio" aria-checked="{"true" if on else "false"}" style="flex: 1 1 200px; border: 2px solid {"#15171c" if on else "#e4e7ec"}; border-radius: 16px; padding: 12px; background: #ffffff; font: inherit; cursor: pointer; display: flex; flex-direction: column; gap: 10px"><span style="height: 120px; border-radius: 10px; background: {bg}; border: 1px solid #e4e7ec"></span><span class="t1s">{l}</span></button>' for l, bg, on in [('Claro', '#f7f8fa', False), ('Oscuro', '#15171c', True), ('Sistema', 'linear-gradient(90deg, #f7f8fa 50%, #15171c 50%)', False)]) + '</div>',
  N('moon', 'El oscuro es opcional y cambia solo cómo lo ves tú. Mantiene el mismo contraste mínimo que el claro.'), width=760)
M(232, ('Más contraste', None), C(T('Más contraste', 'Bordes y textos secundarios más oscuros', True)), CP('<p style="margin: 0; font-size: 15px; color: #15171c">Texto principal</p><p style="margin: 4px 0 0; font-size: 13px; color: #323946">Texto secundario con más contraste</p><div style="margin-top: 10px; height: 1px; background: #8d94a0"></div>'),
  N('eye', 'Útil con mucha luz o baja visión. Los colores de estado no cambian, y el ajuste llega a tus otros dispositivos.'))
page('D233.dc.html', 'Texto al 200 %', f'''<div class="scr">
  <header class="hdr" style="height: auto; min-height: 64px"><button type="button" class="ib" aria-label="Volver">{svg(P['back'], size=24, sw='2')}</button><h1 style="margin: 0; font-size: 30px; line-height: 38px; font-weight: 600">Ajustes</h1></header>
  <div class="body">{''.join(f'<a href="#" class="card" style="display: flex; align-items: center; gap: 14px; padding: 16px; text-decoration: none; color: #15171c"><span class="mx" style="font-size: 30px; line-height: 38px; font-weight: 500">{l}</span>{svg(P["chev"], "#727a88", 24, "2")}</a>' for l in ['Cuenta', 'Privacidad', 'Notificaciones', 'Apariencia'])}
  <p style="margin: 0; font-size: 26px; line-height: 34px; color: #475061">Con el texto al 200 %, las filas crecen y nada se corta.</p></div>
</div>'''); BUILT.append(233)
M(234, ('Emoji', None), RG('Qué emoji ves', ('Los de tu dispositivo', 'Apple, Google, Microsoft u otros, según el dispositivo', True), ('Twemoji', 'Iguales en todos los dispositivos. Se descargan una vez de nuestro sitio, unos 0,5 MB.', False)),
  CP('<p style="margin: 0; font-size: 28px; letter-spacing: 6px">😀 👍 ❤️ 🙏 🎉</p>'), N('eye', 'Los emoji que envías son los mismos; solo cambia cómo se dibujan en tu pantalla. La elección llega a tus otros dispositivos. Dibujos de Twemoji, de Twitter y colaboradores, CC BY 4.0. Licencia'))
D(235, 'set', 'Tamaño del texto', CP('<div style="display: flex; flex-direction: column; gap: 8px"><div style="align-self: flex-start; background: #ffffff; border: 1px solid #e4e7ec; border-radius: 16px 16px 16px 6px; padding: 10px 14px; font-size: 17px; line-height: 25px">¿Te va bien el jueves a las 10?</div><div style="align-self: flex-end; background: #15171c; color: #ffffff; border-radius: 16px 16px 6px 16px; padding: 10px 14px; font-size: 17px; line-height: 25px">Sí, perfecto. Llevo los planos.</div></div>'),
  '<div style="display: flex; gap: 8px">' + ''.join(f'<button type="button" class="bs" style="flex: 1; {"background: #15171c; color: #ffffff; border-color: #15171c" if l == "Grande" else ""}">{l}</button>' for l in ['Pequeño', 'Normal', 'Grande', 'Muy grande']) + '</div>',
  N('text', 'En el ordenador también puedes usar Ctrl + y Ctrl − para ampliar toda la ventana.'), width=640)

# ── Wallet y pagos (resto)
M(250, ('Nuevo acuerdo', 'Con Estudio Arce'), CP(f'<div style="text-align: center">{AMT("100,00")}<p class="t3" style="margin-top: 4px">Se bloquea en garantía hasta que se cumpla</p></div>'),
  FIELD('c', 'Qué se entrega', 'Planos finales de la planta baja'), C(R('cal', 'Fecha límite', '20 dic'), R('reply', 'Si no se cumple', 'Puedes pedir el reembolso')), TESTNET, bar_html=bar('Revisar el acuerdo'))
CHAT(251, 'Estudio Arce', '4 miembros', [day('11 dic'), f'<div class="card pad" style="align-self: flex-end; width: 280px; box-sizing: border-box"><div style="display: flex; gap: 8px; align-items: center">{svg(P["lock"], "#475061", 16, "2")}<span class="t3" style="font-weight: 600; color: #475061">Acuerdo en garantía</span></div><p style="margin: 8px 0 0; font-size: 24px; line-height: 30px; font-weight: 600">100,00 <span style="font-size: 14px; color: #5b606b">cUSDC</span></p><p class="t2">Planos finales · hasta el 20 dic</p><div style="margin-top: 10px">{status("warn", "Esperando la entrega")}</div><div style="margin-top: 10px; display: flex; gap: 8px"><button type="button" class="bp" style="height: 40px; font-size: 14px; flex: 1">Confirmar entrega</button><button type="button" class="bs">Detalles</button></div></div>'], ini='EA')
M(252, ('Reclamar', 'Acuerdo con Marc Vidal'), CP(f'<div style="text-align: center">{AMT("100,00")}<div style="margin-top: 8px">{status("ok", "Entrega confirmada")}</div></div>'), C(RS('Acuerdo', 'Planos finales'), RS('Confirmado', 'Hoy, 12:10')),
  N('lock', 'El importe pasa a tu saldo privado. Reclamar funciona aunque los pagos nuevos estén en pausa.'), bar_html=bar('Reclamar 100,00 cUSDC'))
M(253, ('Reembolsar', 'Acuerdo con Estudio Arce'), CP(f'<div style="text-align: center">{AMT("100,00")}<div style="margin-top: 8px">{status("warn", "Fecha límite pasada")}</div></div>'),
  N('reply', 'La fecha límite pasó sin entrega confirmada. El importe vuelve a tu saldo privado; Estudio Arce verá que lo has recuperado.'), bar_html=bar('Recuperar 100,00 cUSDC'))
M(254, ('Pago por tiempo', 'A Nuria Úbeda'), CP(f'<div style="text-align: center">{AMT("300,00")}<p class="t3" style="margin-top: 4px">Repartidos en 30 días · 10,00 al día</p></div>'),
  C(R('cal', 'Empieza', 'Hoy'), R('cal', 'Termina', '12 ene'), T('Puedo pararlo cuando quiera', 'Lo no pagado vuelve a mi saldo', True)), TESTNET, bar_html=bar('Revisar'))
D(255, 'wallet', 'Pago por tiempo a Nuria Úbeda', CP(f'<div style="display: flex; gap: 24px; flex-wrap: wrap; align-items: center"><div class="mx">{AMT("120,00", size=40)}<p class="t3">de 300,00 cUSDC pagados · día 12 de 30</p></div>{status("ok", "En curso")}</div><div class="bar6" style="margin-top: 16px"><div style="width: 40%"></div></div>'),
  C(RS('Al día', '10,00 cUSDC'), RS('Nuria puede retirar ya', '120,00 cUSDC'), RS('Vuelve a ti si lo paras', '180,00 cUSDC')),
  '<div style="display: flex; gap: 8px; justify-content: flex-end"><button type="button" class="bs">Pausar</button><button type="button" class="bs bd">Parar y recuperar el resto</button></div>', TESTNET, width=760)
M(257, ('Retirar a Ethereum', None), FIELD('a', 'Importe', '50,00'), FIELD('to', 'Dirección de Ethereum', '0x91c2…77fa'), C(RS('Recibirás', '≈ 50,00 USDC'), RS('Tarda', '[TIEMPO ESTIMADO]')),
  N('eye', 'La retirada es pública en Ethereum: se ve la dirección de destino y el importe.'), N('alert', 'Retirar funciona aunque los pagos nuevos estén en pausa.'), bar_html=bar('Retirar'))
M(259, ('Enlace de comisión', None), CP('<p class="t1s">Que un contacto pague tu comisión</p><p class="t2" style="margin-top: 4px">Si tu cuenta no tiene Fee Juice, envía este enlace a alguien de confianza. Pagará solo la comisión de una transacción.</p>'),
  CP('<p class="t3">Enlace</p><p class="t1" style="margin-top: 4px; word-break: break-all">ledgerchat.org/fee/[CÓDIGO]</p>'), N('eye', 'Quien pague la comisión será la cuenta pública de esa transacción.'), bar_html=bar('Compartir el enlace'))
M(263, ('Wallet', None), CP(f'<div>{status("warn", "Recarga necesaria")}</div><p class="t1s" style="margin-top: 8px">Esta página es una versión anterior</p><p class="t2" style="margin-top: 4px">Hemos publicado un arreglo. Recarga para hacer pagos nuevos. Reclamar, reembolsar y retirar siguen funcionando.</p>'), bar_html=bar('Recargar la página'))
M(265, ('Mover a tu saldo público', None), FIELD('a', 'Importe', '50,00'), C(RS('Saldo privado después', '74,50 cUSDC'), RS('Saldo público después', '50,00 cUSDC')),
  N('eye', 'Se verá en la red el importe que mueves a tu saldo público. Lo necesitas para retirar a Ethereum.'), bar_html=bar('Mover 50,00 cUSDC'))
M(266, ('Activos', 'En tu wallet'), C(R('lock', 'cUSDC', '124,50 privado · 0,00 público', right=status('ok', 'Pagos con valor'), href=None), R('lock', 'Token de prueba', '500,00 · token de prueba', right=status('muted', 'Sin valor'), href=None), R('alert', 'Fee Juice', '0,42 · para comisiones', right='', href=None)),
  N('alert', 'Solo mostramos los tokens de esta lista.'))
M(267, ('WalletConnect', 'Conectar una app'), CP(f'<div style="display: flex; gap: 12px; align-items: center"><div class="ico">{svg(P["globe"])}</div><div><p class="t1s">app.example.org</p><p class="t3">Quiere conectarse a tu wallet de Ethereum</p></div></div>'),
  C(RST('Ver tu dirección', 'ok', 'Sí'), RST('Pedirte firmas', 'warn', 'Siempre preguntará'), RST('Mover fondos sin preguntar', 'ok', 'Nunca')), N('alert', 'Comprueba que la dirección de la web es la que esperas.'), bar_html=BAR2('Rechazar', 'Conectar'))
M(268, ('Firmar', 'app.example.org'), CP('<p class="t3">Te pide firmar</p><p class="t1" style="margin-top: 4px; font-weight: 400; font-family: ui-monospace, monospace; font-size: 13px; line-height: 19px; word-break: break-all">Aprobar gasto ilimitado de USDC para 0x7a2c…e91b</p>'),
  CP(f'<div style="display: flex; gap: 10px">{svg(P["alert"], "#b42318", 18, "2")}<div><p class="t1s" style="color: #b42318">Permiso ilimitado</p><p class="t2" style="margin-top: 2px">Esa dirección podría gastar todo tu USDC sin volver a preguntarte.</p></div></div>'),
  bar_html=BAR2('Firmar igualmente', 'Rechazar', False).replace('class="bs" style="flex: 1; height: 48px">Firmar igualmente', 'class="bs bd" style="flex: 1; height: 48px">Firmar igualmente'))
M(269, ('Sesiones de WalletConnect', '2 activas'), C(R('globe', 'app.example.org', 'Conectada hace 3 días', right='<button type="button" class="bs bc bd">Desconectar</button>', href=None), R('globe', 'dex.example.com', 'Conectada hace 1 hora', right='<button type="button" class="bs bc bd">Desconectar</button>', href=None)),
  N('lock', 'Desconectar no deshace permisos ya firmados en la red. Para eso, revoca el permiso del token.'))
D(270, 'wallet', 'Wallet de Ethereum conectada', C(RS('Dirección', '0x91c2…77fa'), RS('Red', 'Ethereum'), RS('Conectada con', 'MetaMask')),
  C(R('db', 'Depositar en Ledger Chat', 'De Ethereum a tu saldo privado', href='WalletDepositar.dc.html'), R('lock', 'Sesiones de WalletConnect', '2 activas', href='D269.dc.html')),
  N('eye', 'Ledger Chat lee tu dirección pública para depositar y retirar. Nunca pide tu frase de recuperación.'), width=640)
M(271, ('Factura privada', 'Para Estudio Arce'), FIELD('c', 'Concepto', 'Diseño de planos, diciembre'), FIELD('a', 'Importe', '450,00'), C(R('cal', 'Vence', '31 dic'), T('Adjuntar PDF', None, False)),
  N('lock', 'La factura viaja cifrada por vuestro chat. El cobro sigue las mismas reglas de privacidad que un pago.'), bar_html=bar('Enviar la factura'))
M(272, ('Propina', 'Hugo Gil · Builders Madrid'), '<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px">' + ''.join(f'<button type="button" class="bs" style="height: 56px; font-size: 17px; {"background: #15171c; color: #ffffff; border-color: #15171c" if v == "5" else ""}">{v} cUSDC</button>' for v in ['2', '5', '10']) + '</div>',
  FIELD('m', 'Mensaje (opcional)', 'Gracias por la guía'), N('eye', 'La propina es privada: la comunidad no ve quién da ni cuánto. Hugo lo verá en vuestro chat.'), bar_html=bar('Dar 5 cUSDC'))
D(273, 'wallet', 'Tesorería de Builders Madrid', CP(f'<div style="display: flex; gap: 24px; flex-wrap: wrap; align-items: center"><div class="mx">{AMT("1.240,00", size=40)}<p class="t3">Saldo de la comunidad</p></div>{status("ok", "2 de 3 firmas para gastar")}</div>'),
  C(R('send', 'Pago a [PROVEEDOR] · sala del encuentro', '300,00 · firmado por 1 de 2 más', right='<button type="button" class="bs bc">Firmar</button>', href=None), R('in', 'Propinas de diciembre', '+184,00 · 23 aportaciones', right='', href=None)),
  N('users', 'Cada gasto necesita la firma de 2 de las 3 personas de administración. Los miembros ven el saldo, no quién aportó.'), TESTNET, width=880)
M(274, ('Pagos en el chat', 'Qué es privado'), SEC('Privado', True), C(RST('El importe', 'ok', 'Solo vosotros'), RST('Quién lo recibe', 'ok', 'Solo vosotros'), RST('Tu saldo', 'ok', 'Solo tú')),
  SEC('Público en la red'), C(RST('Que tu cuenta envió una transacción', 'warn', 'Sí'), RST('La comisión que paga tu cuenta', 'warn', 'Sí'), RST('El identificador de la transacción', 'warn', 'Sí')), N('file', 'Esta lista es la misma que ves antes de cada pago.'))
M(275, None, HERO('check', 'Historial exportado', 'Se ha guardado «pagos-2026.lcbak» cifrado con tu frase. Contiene 48 movimientos.', 'ok', True), N('lock', 'Sin la frase nadie puede abrirlo. Guárdala con tu llave de acceso.'), bar_html=bar('Hecho'))
M(276, ('Tokens de prueba', 'Sin valor'), CP(f'{AMT("500,00", "de prueba", 28)}<p class="t2" style="margin-top: 4px">Es un token de prueba sin ningún valor. Sirve para probar pagos, acuerdos y pagos por tiempo sin riesgo.</p>'),
  C(R('in', 'Pedir más tokens de prueba', 'Hasta [LÍMITE DE PRUEBA] al día')), N('alert', 'No compres ni vendas tokens de prueba: no vale nada y nadie te lo recomprará.'))
M(277, ('Comprobante', 'Pago a Sara Ruiz'), CP(f'<div style="text-align: center">{AMT("25,00")}<p class="t2" style="margin-top: 4px">a Sara Ruiz · 13 dic, 10:58</p><div style="margin-top: 8px">{status("ok", "Confirmado en la red")}</div></div>'),
  C(RS('Transacción', '0x8c1f…72ad'), RS('Prueba', 'Revela solo este pago')), N('lock', '[DISEÑO PROPUESTO] El comprobante demostraría este pago a quien se lo envíes, sin enseñar tu saldo ni otros pagos.'), bar_html=bar('Compartir el comprobante'))
page('D278.dc.html', 'Pago recibido: aviso', f'''<div class="scr" style="background: #e4e7ec">
  <h1 class="sr">Aviso de pago recibido en la pantalla de bloqueo</h1>
  <div style="padding: 120px 12px 0; display: flex; flex-direction: column; gap: 8px">
    <div class="card pad mRise" style="border-radius: 20px"><div style="display: flex; gap: 10px; align-items: center">{LOGO}<span class="t3 mx" style="font-weight: 600; color: #475061">LEDGER CHAT</span><span class="t3">ahora</span></div><p class="t1s" style="margin-top: 8px">Marc Vidal te ha pagado</p><p class="t2">Abre el chat para ver el importe.</p></div>
    <p class="t3" style="text-align: center; margin-top: 8px">El aviso no muestra el importe: lo verías en la pantalla de bloqueo.</p>
  </div>
</div>'''); BUILT.append(278)
M(279, ('Pagar a alguien sin wallet', '[DISEÑO PROPUESTO]'), CP('<p class="t1s">Irene aún no tiene wallet privada</p><p class="t2" style="margin-top: 4px">Le enviaremos un aviso en vuestro chat para que la cree. El dinero no sale de tu saldo hasta entonces.</p>'),
  C(R('send', 'Avisar a Irene'), R('lock', 'Crear un acuerdo que pueda reclamar', '[REQUIERE CONTRATO DE RECLAMACIÓN]')), N('alert', 'Nunca enviamos dinero a una dirección que la otra persona no controla.'))
M(280, ('Acuerdo vencido', 'Con Estudio Arce'), CP(f'<div>{status("warn", "Venció el 20 dic sin confirmar")}</div><p class="t1s" style="margin-top: 8px">100,00 cUSDC siguen en garantía</p><p class="t2" style="margin-top: 4px">Puedes recuperarlos o ampliar el plazo si Estudio Arce está de acuerdo.</p>'),
  bar_html=BAR2('Ampliar el plazo', 'Recuperar 100,00'))

# ── Sistema, estado y ayuda
web('D283.dc.html', 'Estado del servicio en la web', f'''
  <h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Estado de Ledger Chat</h1>
  {CP(f'<div>{status("warn", "Pagos nuevos en pausa")}</div><p class="t2" style="margin-top: 6px">Reclamar, reembolsar y retirar funcionan. Actualizado hace 1 min.</p>')}
  {C(RST('Mensajes', 'ok', 'Funciona'), RST('Llamadas', 'ok', 'Funciona'), RST('Comunidades', 'ok', 'Funciona'), RST('Pagos nuevos', 'warn', 'En pausa'), RST('Red de Aztec', 'off', 'Bloques lentos'))}
  {CP('<p class="t1s">Historial</p><p class="t2" style="margin-top: 6px">13 dic · Pausa preventiva de pagos nuevos (en curso)<br>2 dic · Retraso en notificaciones, 40 min (resuelto)</p>')}''', 720); BUILT.append(283)
M(284, ('Incidente', '13 dic · en curso'), CP(f'<div>{status("warn", "Pagos nuevos en pausa")}</div><p class="t1s" style="margin-top: 8px">Pausa preventiva</p><p class="t2" style="margin-top: 4px">Revisamos un fallo en la app. Tu dinero no está bloqueado.</p>'),
  SEC('Actualizaciones'), C(RS('21:10', 'Arreglo publicado'), RS('19:42', 'Pausa preventiva')), C(T('Avisarme cuando se resuelva', None, True)))
page('D285.dc.html', 'Sin conexión en toda la app', f'''<div class="scr">
  <header class="hdr"><h1 class="ttl mx" style="padding-left: 8px">Chats</h1></header>
  <div class="warn" role="status">{svg(P['offline'], '#9a3412', 18, '2')}<span class="mx">Sin conexión. Puedes leer y escribir: se enviará al volver la red.</span></div>
  <div class="body"><div class="card" style="opacity: 0.9">{''.join(row(av(i, 48), n, l, right=f'<span class="t3">{t}</span>', href=None) for i, n, l, t in [('SR', 'Sara Ruiz', 'Perfecto, gracias.', '10:53'), ('EA', 'Estudio Arce', 'Nuria: planos-finales.zip', '10:12'), ('MV', 'Marc Vidal', 'Nos vemos el viernes', 'Ayer')])}</div>
  {N('lock', 'Llamadas, pagos y archivos nuevos esperan a la conexión. Nada se pierde.')}</div>
</div>'''); BUILT.append(285)
M(286, None, HERO('alert', 'Algo ha fallado', 'No se ha enviado nada. Tus chats y tu dinero están bien. Puedes volver a intentarlo.', 'danger', True),
  CP('<p class="t3">Código para soporte</p><p class="t1" style="margin-top: 4px; font-family: ui-monospace, monospace; font-size: 14px">LC-[CÓDIGO DE ERROR]</p>'), bar_html=BAR2('Contar el problema', 'Volver a intentarlo'))
M(287, None, HERO('reload', 'Hay una versión nueva', 'Incluye arreglos de seguridad. Tarda unos segundos y no se pierde nada.', 'subtle', True), C(R('file', 'Qué cambia', href='Novedades.dc.html')), bar_html=bar('Actualizar ahora', secondary='Luego'))
M(288, ('Artículos de ayuda', 'No me llegan los mensajes de alguien'), CP('<ol style="margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 10px; font-size: 15px; line-height: 22px"><li>Comprueba que tienes conexión: mientras una barra diga «Estás sin conexión», no llega ni sale nada.</li><li>El primer mensaje de alguien nuevo puede esperar en Solicitudes de contacto › Filtradas hasta que lo aceptes.</li><li>Comprueba que no lo has bloqueado en Ajustes › Privacidad › Direcciones bloqueadas. Un chat silenciado sigue recibiendo sus mensajes, sin aviso.</li><li>Si alguno de los dos cambió de dispositivo, comparad los números de seguridad: en el chat, toca su nombre y luego Verificar el cifrado.</li><li>Si sigue igual, escríbenos desde Ajustes › Soporte y denuncias.</li></ol>'),
  TXT('¿Te ha servido?', 't1s'), '<div style="display: flex; gap: 8px"><button type="button" class="bs" style="flex: 1">Sí</button><button type="button" class="bs" style="flex: 1">No</button></div>')
M(289, None, HERO('check', 'Problema enviado', 'Te contestamos en tu ticket LC-7KQ2MX. Solo añadimos los datos técnicos que viste en «Ver qué se envía».', 'ok', True), bar_html=bar('Abrir el ticket'))
LOCK = lambda inner: f'''<div class="scr" style="background: #e4e7ec"><h1 class="sr">Notificación en la pantalla de bloqueo</h1><div style="padding: 120px 12px 0; display: flex; flex-direction: column; gap: 8px">{inner}</div></div>'''
page('D290.dc.html', 'Notificación del sistema: mensaje', LOCK(f'<div class="card pad mRise" style="border-radius: 20px"><div style="display: flex; gap: 10px; align-items: center">{LOGO}<span class="t3 mx" style="font-weight: 600; color: #475061">LEDGER CHAT</span><span class="t3">ahora</span></div><p class="t1s" style="margin-top: 8px">Sara Ruiz</p><p class="t2">Te ha escrito</p></div><p class="t3" style="text-align: center">Con «Solo el nombre», el texto del mensaje no sale en la pantalla de bloqueo.</p>')); BUILT.append(290)
# Ola 84: el aviso lleva el icono de la app (no las iniciales), «Llamada de voz» como en la app y solo
# «Rechazar»: responder necesita un toque dentro de la app (answerCall), así que «Aceptar» es una propuesta.
page('D291.dc.html', 'Notificación del sistema: llamada', LOCK(f'<div class="card pad mRise" style="border-radius: 20px"><div style="display: flex; gap: 12px; align-items: center">{LOGO}<div class="mx"><p class="t1s">Sara Ruiz</p><p class="t2">Llamada de voz · Ledger Chat</p></div></div><div style="margin-top: 12px; display: flex; gap: 8px"><button type="button" class="bs bd" style="flex: 1; height: 48px">Rechazar</button></div></div><p class="t3" style="text-align: center">Al tocar el aviso se abre la llamada en Ledger Chat. [FUNCIÓN PROPUESTA] Aceptar desde el aviso.</p>')); BUILT.append(291)
page('D292.dc.html', 'Aviso dentro de la app', f'''<div class="scr">
  {chat_header('Estudio Arce', '4 miembros', 'EA')}
  <a href="Conversacion.dc.html" class="mRise" style="position: absolute; left: 12px; right: 12px; top: 72px; z-index: 5; display: flex; gap: 12px; align-items: center; padding: 12px 14px; border-radius: 16px; background: #ffffff; border: 1px solid #e4e7ec; box-shadow: 0 1px 2px rgba(16,24,40,0.08); text-decoration: none; color: #15171c">{av('SR', 36)}<span class="mx"><span class="t1s" style="display: block">Sara Ruiz</span><span class="t2 ell" style="display: block">Nuevo mensaje</span></span></a>
  <div class="body" style="gap: 8px; justify-content: flex-end">{bin_('¿Seguimos con los planos?', '11:30', 'Pablo')}{bout('Sí, os enseño la planta baja.', '11:31')}</div>
  {composer()}
</div>'''.replace('<div class="scr">', '<div class="scr" style="position: relative">', 1)); BUILT.append(292)
M(293, ('Instalar Ledger Chat', None), CP('<ol style="margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 10px; font-size: 15px; line-height: 22px"><li>Toca Compartir en la barra de Safari.</li><li>Elige «Añadir a pantalla de inicio».</li><li>Abre Ledger Chat desde el icono nuevo.</li></ol>'),
  N('bell', 'En iPhone, las notificaciones solo funcionan con la app añadida a la pantalla de inicio.'), bar_html=bar('Entendido'))
web('D294.dc.html', 'Navegador no compatible', f'''
  <div class="card" style="padding: 32px; display: flex; flex-direction: column; gap: 12px">
    <h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Este navegador no es compatible</h1>
    <p class="t2" style="font-size: 15px; line-height: 22px">Ledger Chat necesita llaves de acceso y cifrado que este navegador no ofrece.</p>
    {C(RS('Chrome, Edge, Brave', '[VERSIÓN MÍNIMA]'), RS('Safari', '[VERSIÓN MÍNIMA]'), RS('Firefox', '[VERSIÓN MÍNIMA]'))}
  </div>''', 520); BUILT.append(294)
M(295, ('Riesgos de la beta', None), C(R('alert', 'Aztec está en fase alfa', 'Puede tener fallos graves', right='', href=None), R('shield', 'Sin auditoría externa todavía', 'Por eso hay límites', right='', href=None), R('lock', 'Tú guardas las claves', 'Si pierdes tus llaves, nadie puede recuperar tu cuenta', right='', href=None), R('file', 'Comisión pública', 'Tu cuenta aparece como la que paga la comisión', right='', href=None)),
  N('alert', 'Usa importes que puedas permitirte perder mientras dure la beta.'))
M(296, ('Wallet', None), CP(f'<div>{status("off", "Red de Aztec lenta")}</div><p class="t1s" style="margin-top: 8px">Los pagos tardan más de lo normal</p><p class="t2" style="margin-top: 4px">La red está tardando unos [MINUTOS] en confirmar. Tu pago no se pierde: aparecerá como confirmado cuando entre en un bloque.</p>'), C(R('server', 'Ver el estado', href='Estado.dc.html')))
web('D297.dc.html', 'Página no encontrada', f'''
  <div class="card" style="padding: 32px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 12px">
    <h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Esta página no existe</h1>
    <p class="t2" style="font-size: 15px; line-height: 22px">Puede que el enlace esté mal escrito o que la invitación haya caducado.</p>
    <a href="Connect.dc.html" class="bp" style="display: flex; align-items: center; justify-content: center; text-decoration: none">Ir a Ledger Chat</a>
  </div>'''); BUILT.append(297)
M(298, None, HERO('eye', 'Estás en navegación privada', 'Al cerrar esta ventana se borra todo lo que Ledger Chat guarda en este navegador, también los chats descargados. La próxima vez tendrás que entrar de nuevo, como en un dispositivo nuevo.', 'warn', True),
  N('device', 'Para usar Ledger Chat a diario, ábrelo en una ventana normal o instálalo como app.'), bar_html=bar('Seguir de todos modos'))
M(299, None, HERO('db', 'Tu dispositivo está casi lleno', 'Quedan 180 MB. Los mensajes nuevos se siguen recibiendo, pero no se descargarán fotos ni vídeos.', 'warn', True), bar_html=bar('Liberar espacio en Ledger Chat'))
M(300, None, HERO('clock', 'La hora de tu dispositivo no es correcta', 'Va 12 minutos por detrás. Las pruebas de los pagos y algunas verificaciones fallan con la hora mal.', 'warn', True),
  N('gear', 'Activa «Ajustar la hora automáticamente» en los ajustes del sistema.'), bar_html=bar('Ya lo he corregido'))
print('s4', len(BUILT))
