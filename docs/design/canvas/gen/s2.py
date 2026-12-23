from dsl import *
from batchB import chat_row

GROUP_COMPOSER = None

# ── Conversación (estados y piezas)
OVER(76, 'chat', DIALOG('¿Borrar para todos?', 'El mensaje desaparece de los dispositivos de Sara cuando vuelvan a conectarse. Si ya lo ha leído o copiado, no podemos evitarlo.', 'Cancelar', 'Borrar para todos', True,
     '<button type="button" class="bt" style="width: 100%; margin-top: 8px; color: #15171c">Borrar solo para mí</button>'))
CHAT(77, 'Sara Ruiz', 'Persona verificada', [day('Hoy'), bout('El jueves a las 10:30 me va mejor.', '10:42 · editado'),
     f'<div style="align-self: flex-start; padding: 8px 12px; border-radius: 16px; border: 1px dashed #c9ced6; color: #5b606b; font-size: 14px; display: flex; gap: 6px; align-items: center">{svg(P["trash"], "#5b606b", 14, "2")}Sara borró este mensaje</div>',
     bin_('Perfecto, a las 10:30.', '10:44'), N('edit', 'Los mensajes editados lo indican. Al tocar «editado» se ve cuándo.')])
page('D078.dc.html', 'Selección múltiple', f'''<div class="scr">
  <header class="hdr"><button type="button" class="ib" aria-label="Cancelar la selección">{svg(X, size=20, sw='2')}</button><h1 class="ttl mx">3 mensajes</h1></header>
  <div class="body" style="gap: 8px; justify-content: flex-end">
    <div style="display: flex; gap: 10px; align-items: center"><span style="width: 22px; height: 22px; border-radius: 11px; background: #15171c; display: flex; align-items: center; justify-content: center; flex: none">{svg(P['check'], '#ffffff', 14, '3')}</span>{bin_('¿Te va bien el jueves?', '10:40')}</div>
    <div style="display: flex; gap: 10px; align-items: center"><span style="width: 22px; height: 22px; border-radius: 11px; border: 2px solid #a3a9b4; box-sizing: border-box; flex: none"></span>{bin_('Perfecto.', '10:41')}</div>
    <div style="display: flex; gap: 10px; align-items: center"><span style="width: 22px; height: 22px; border-radius: 11px; background: #15171c; display: flex; align-items: center; justify-content: center; flex: none">{svg(P['check'], '#ffffff', 14, '3')}</span><span class="mx"></span>{bout('Sí, a las 10.', '10:42')}</div>
  </div>
  <div class="bar" style="display: flex; justify-content: space-around; padding-top: 8px">{''.join(f'<button type="button" style="display: flex; flex-direction: column; align-items: center; gap: 4px; border: 0; background: transparent; font: inherit; font-size: 12.5px; color: {c}; cursor: pointer; min-width: 64px; min-height: 44px">{svg(P[i], c, 22)}{l}</button>' for i, l, c in [('send', 'Reenviar', '#15171c'), ('file', 'Copiar', '#15171c'), ('archive', 'Guardar', '#15171c'), ('trash', 'Borrar', '#b42318')])}</div>
</div>'''); BUILT.append(78)
PIN = f'<a href="#" style="display: flex; gap: 10px; align-items: center; padding: 10px 16px; background: #ffffff; border-bottom: 1px solid #e4e7ec; text-decoration: none; color: #15171c">{svg(P["mega"], "#475061", 18, "2")}<span class="mx"><span class="t3" style="display: block; font-weight: 600; color: #475061">Fijado</span><span class="t2 ell" style="display: block; color: #15171c">Dirección del estudio: calle Mayor 12, 2.º B</span></span>{svg(P["chev"], "#727a88", 18, "2")}</a>'
CHAT(79, 'Estudio Arce', '4 miembros', [day('Hoy'), bin_('¿Alguien tiene la dirección exacta?', '09:10', 'Pablo'), bout('La he fijado arriba.', '09:12')], ini='EA', top=PIN)
CHAT(80, 'Sara Ruiz', 'Persona verificada', [day('Hoy'), bin_('¿Te va bien el jueves para revisar el contrato?', '10:40'), bout(quote('Sara', '¿Te va bien el jueves para revisar el contrato?') + 'Sí, a las 10.', '10:42')],
     foot=f'<div style="flex: none; padding: 8px 16px 0; background: #ffffff; border-top: 1px solid #e4e7ec"><div style="display: flex; gap: 8px; align-items: center; padding: 8px 10px; border-left: 3px solid #15171c; border-radius: 6px; background: #f2f4f7"><span class="mx"><span class="t3" style="display: block; font-weight: 600; color: #15171c">Respondiendo a Sara</span><span class="t3 ell" style="display: block">Perfecto. Te paso el borrador esta noche.</span></span><button type="button" class="ib" aria-label="Cancelar la respuesta" style="width: 36px; height: 36px">{svg(X, size=16, sw="2")}</button></div></div>' + composer('Tu respuesta', 'send'))
M(81, ('Hilo', '6 respuestas · Noir y contratos'), CP(f'<p class="t3" style="font-weight: 600; color: #475061">Hugo Gil · 19:30</p><p class="t1" style="margin-top: 4px; font-weight: 400">El error venía del orden de las notas. Si las insertas antes de nullificar, falla la prueba.</p>'),
  SEC('Respuestas'), f'<div style="display: flex; flex-direction: column; gap: 8px">{bin_("¿Lo añades a la guía?", "19:34", "Lena Novak")}{bout("Yo lo añado esta noche.", "19:40")}{bin_("Gracias, me ha pasado lo mismo.", "20:02", "Clara Fuentes")}</div>',
  bar_html=composer('Responder en el hilo', 'send'))
CHAT(82, 'Sara Ruiz', 'Persona verificada', [day('Hoy'), bin_('Perfecto. Te paso el borrador esta noche.', '10:43'),
     CP(f'<div style="display: flex; gap: 10px">{svg(P["lock"], "#9a3412", 18, "2")}<div><p class="t1s">No se pudo descifrar un mensaje</p><p class="t2" style="margin-top: 2px">Puede pasar si Sara lo envió justo cuando cambiaba de dispositivo. Puedes pedirle que lo reenvíe.</p></div></div>')])
CHAT(83, 'Sara Ruiz', 'Persona verificada', [day('Hoy'), bin_('Perfecto. Te paso el borrador esta noche.', '10:43'),
     CP(f'<div style="display: flex; gap: 10px">{svg(P["device"], "#9a3412", 18, "2")}<div><p class="t1s">Sara ha añadido un dispositivo</p><p class="t2" style="margin-top: 2px">Vuestros números de seguridad han cambiado. Si es importante, comparadlos otra vez.</p><a href="NumerosSeguridad.dc.html" class="bs bc" style="margin-top: 10px; display: inline-flex; align-items: center; text-decoration: none">Comparar números</a></div></div>'),
     bin_('Me he comprado un portátil nuevo.', '11:02')])
CHAT(84, 'Sara Ruiz', 'Persona verificada', [day('Hoy'), f'<div class="card pad" style="align-self: flex-end; width: 280px; box-sizing: border-box; border-radius: 16px 16px 6px 16px"><div style="display: flex; gap: 12px; align-items: center"><div class="ico">{svg(P["image"])}</div><div class="mx"><p class="t1 ell">IMG_2045.jpg</p><p class="t3">4,8 MB</p></div></div><div style="margin-top: 10px">{status("danger", "No se envió")}</div><p class="t2" style="margin-top: 2px">Se cortó la conexión. Sara no ha recibido nada.</p><div style="margin-top: 10px; display: flex; gap: 8px"><button type="button" class="bp" style="height: 40px; font-size: 14px; flex: 1">Reintentar</button><button type="button" class="bs">Borrar</button></div></div>'])
M(85, None, HERO('mic', 'Ledger Chat no puede usar el micrófono', 'Lo necesita para notas de voz y llamadas. Actívalo en Ajustes del teléfono › Ledger Chat › Micrófono.', 'subtle', True),
  N('lock', 'El audio se cifra en el teléfono antes de salir. No grabamos llamadas.'), bar_html=BAR2('Ahora no', 'Abrir Ajustes'))
page('D086.dc.html', 'Cámara para enviar una foto', f'''<div class="scr" style="background: #15171c">
  <header class="hdr" style="background: #15171c; border-bottom-color: #2b2f38"><button type="button" class="ib" aria-label="Cerrar">{svg(X, '#ffffff', 20, '2')}</button><h1 class="ttl mx" style="color: #ffffff">Foto para Sara</h1>{ib('flip', 'Cambiar de cámara', '#ffffff')}</header>
  <div style="flex: 1; margin: 0 16px; border-radius: 16px; background: #2b2f38" role="img" aria-label="Visor de la cámara"></div>
  <div style="flex: none; display: flex; align-items: center; justify-content: space-around; padding: 24px 16px 32px">
    <button type="button" aria-label="Galería" style="width: 48px; height: 48px; border: 0; border-radius: 12px; background: #3d424b; cursor: pointer"></button>
    <button type="button" aria-label="Hacer la foto" style="width: 76px; height: 76px; border-radius: 38px; border: 4px solid #ffffff; background: transparent; padding: 4px; cursor: pointer"><span style="display: block; width: 100%; height: 100%; border-radius: 50%; background: #ffffff"></span></button>
    <button type="button" aria-label="Grabar vídeo" style="width: 48px; height: 48px; border: 0; border-radius: 24px; background: #3d424b; display: flex; align-items: center; justify-content: center; cursor: pointer">{svg(P['video'], '#ffffff', 22)}</button>
  </div>
  <p style="margin: 0 0 16px; text-align: center; font-size: 12.5px; color: #a3a9b4">La foto se cifra en este dispositivo antes de salir.</p>
</div>'''); BUILT.append(86)
page('D087.dc.html', 'Editar una foto antes de enviar', f'''<div class="scr" style="background: #15171c">
  <header class="hdr" style="background: #15171c; border-bottom-color: #2b2f38"><button type="button" class="ib" aria-label="Cerrar">{svg(X, '#ffffff', 20, '2')}</button><h1 class="ttl mx" style="color: #ffffff">Editar</h1></header>
  <div style="flex: 1; margin: 0 16px; position: relative; border-radius: 12px; background: #2b2f38" role="img" aria-label="Foto que vas a enviar"><div style="position: absolute; left: 30%; top: 40%; width: 34%; height: 12%; border-radius: 8px; background: repeating-linear-gradient(45deg, #3d424b 0 6px, #727a88 6px 12px)" aria-hidden="true"></div></div>
  <div style="flex: none; display: flex; justify-content: space-around; padding: 16px">{''.join(f'<button type="button" style="display: flex; flex-direction: column; align-items: center; gap: 6px; border: 0; background: transparent; color: {"#ffffff" if i == 2 else "#c9ced6"}; font: inherit; font-size: 12.5px; cursor: pointer; min-width: 64px">{svg(P[ic], "#ffffff" if i == 2 else "#c9ced6", 22)}{l}</button>' for i, (ic, l) in enumerate([('scan', 'Recortar'), ('edit', 'Dibujar'), ('eye', 'Difuminar'), ('text', 'Texto')]))}</div>
  <div class="bar" style="background: #1d2026; border-top-color: #2b2f38; display: flex; gap: 8px; align-items: center"><label for="cap" class="sr">Comentario</label><input id="cap" class="fld" placeholder="Añade un comentario" style="flex: 1; border-radius: 22px; background: #15171c; border-color: #2b2f38; color: #f2f4f7"><button type="button" aria-label="Enviar" style="width: 44px; height: 44px; flex: none; border: 0; border-radius: 22px; background: #f2f4f7; display: flex; align-items: center; justify-content: center; cursor: pointer">{svg(P['send'], '#15171c', 18, '2')}</button></div>
</div>'''); BUILT.append(87)
page('D088.dc.html', 'Visor de PDF', f'''<div class="scr">
  {header('contrato-v3.pdf', 'Página 2 de 14 · 2,4 MB')}
  <div class="body" style="align-items: center"><div role="img" aria-label="Página 2 del contrato" style="width: 100%; aspect-ratio: 1 / 1.414; background: #ffffff; border: 1px solid #e4e7ec; border-radius: 4px; padding: 28px; box-sizing: border-box; display: flex; flex-direction: column; gap: 10px">{''.join(f'<span style="height: 8px; border-radius: 4px; background: #eceef2; width: {w}%"></span>' for w in [60, 100, 96, 100, 88, 100, 72, 100, 94, 40])}</div></div>
  <div class="bar" style="display: flex; gap: 8px"><button type="button" class="bs" style="flex: 1; height: 48px">Buscar en el PDF</button><button type="button" class="bs" style="flex: 1; height: 48px">Abrir con…</button></div>
</div>'''); BUILT.append(88)
M(89, ('Mensajes programados', 'En este chat'), C(R('clock', 'Mañana, 9:00', 'Recuerda traer el contrato firmado.', right='<button type="button" class="bs bc">Editar</button>', href=None), R('clock', 'Lunes, 9:00', 'Buen inicio de semana.', right='<button type="button" class="bs bc">Editar</button>', href=None)),
  N('device', 'Se envían desde este dispositivo a esa hora, no desde un servidor.'))
M(90, ('Denunciar', 'Un mensaje de @nuevo_8841'), CP('<p class="t3">Mensaje denunciado</p><p class="t1" style="margin-top: 4px; font-weight: 400">[Contenido del mensaje]</p>'),
  RG('Motivo', ('Spam o estafa', None, True), ('Acoso o amenazas', None, False), ('Contenido sexual no deseado', None, False), ('Otro', None, False)),
  N('shield', 'Con la denuncia enviamos a moderación solo los mensajes que elijas, con tu permiso. El resto del chat sigue cifrado.'),
  bar_html=bar('Denunciar y bloquear', secondary='Solo denunciar'))
CHAT(91, '@jpastor', 'Sin verificar · cuenta de 3 días', [N('alert', 'No es una persona verificada y la cuenta es muy nueva. Ten cuidado con enlaces, pagos y peticiones de datos.'), bin_('Buenas, una pregunta rápida sobre el piso que anuncias.', '20:14')], ini='JP',
     foot='<div class="bar" style="display: flex; gap: 8px"><button type="button" class="bs bd" style="flex: 1; height: 48px">Bloquear</button><button type="button" class="bp" style="flex: 1">Responder</button></div>')
page('D092.dc.html', 'Cargando mensajes antiguos', f'''<div class="scr">
  {chat_header('Sara Ruiz', 'Persona verificada')}
  <div class="body" style="gap: 8px">
    <p class="t3" style="align-self: center" aria-live="polite">Cargando mensajes de noviembre…</p>
    <div aria-hidden="true" style="align-self: flex-start; width: 62%; height: 52px; border-radius: 16px 16px 16px 6px; background: #eceef2"></div>
    <div aria-hidden="true" style="align-self: flex-end; width: 48%; height: 38px; border-radius: 16px 16px 6px 16px; background: #e4e7ec"></div>
    {day('Hoy')}{bin_('¿Te va bien quedar el jueves?', '10:40')}{bout('Sí, a las 10.', '10:42')}
  </div>
  {composer()}
</div>'''); BUILT.append(92)
D(94, 'chats', 'Escribir un artículo', FIELD('t', 'Título', 'Guía de errores frecuentes en Noir'),
  '<div class="card pad" style="min-height: 360px"><p class="t3">Cuerpo</p><p class="t1" style="margin-top: 8px; font-weight: 400; line-height: 26px">Cuando insertas notas antes de nullificarlas, la prueba falla porque…</p></div>',
  N('lock', 'El artículo se cifra de extremo a extremo, igual que un mensaje. Solo lo leen los miembros del chat o de la comunidad donde lo publiques.'),
  '<div style="display: flex; gap: 8px; justify-content: flex-end"><button type="button" class="bs">Guardar borrador</button><button type="button" class="bp" style="width: auto; padding: 0 20px">Enviar</button></div>', width=760)
D(95, 'com', 'Guía de errores frecuentes en Noir',
  '<p class="t3">8 min de lectura · 1650 palabras</p>',
  '<div style="font-size: 17px; line-height: 28px; color: #15171c; display: flex; flex-direction: column; gap: 16px"><p style="margin: 0">Cuando insertas notas antes de nullificarlas, el circuito comprueba un estado que todavía no existe y la prueba falla sin un mensaje claro.</p><p style="margin: 0">La solución es ordenar las operaciones: primero se nullifican las notas que se gastan y después se crean las nuevas.</p><p style="margin: 0">[CONTINÚA EL ARTÍCULO]</p></div>',
  C(R('reply', 'Comentar en el tema', '[FUNCIÓN PROPUESTA]'), R('send', 'Compartir en un chat', '[FUNCIÓN PROPUESTA] Hoy se reenvía desde el mensaje')), width=720)
CHAT(96, 'Sara Ruiz', 'Persona verificada', [day('Hoy'), bout('Mira esto: https://catastro.gob.es/consulta', '10:50'),
     N('shield', 'Sin vista previa: están desactivadas en Privacidad. Activadas, la imagen se carga desde esa web, que ve tu IP.')])
OVER(97, 'chat', f'<div class="mFade" role="status" style="position: absolute; left: 16px; right: 16px; bottom: 32px; min-height: 48px; border-radius: 12px; background: #15171c; color: #ffffff; display: flex; align-items: center; gap: 10px; padding: 12px 16px; box-sizing: border-box; font-size: 14px">{svg(P["check"], "#ffffff", 16, "2.2")}<span class="mx">Enlace copiado. Solo lo abre quien ya está en este chat.</span></div>')
M(98, ('Información del mensaje', 'Enviado hoy, 10:42'), CP(bout('Sí, el jueves a las 10 me va bien.', '10:42')),
  C(RST('Enviado', 'ok', '10:42:03'), RST('Entregado a Sara', 'ok', '10:42:04'), RST('Leído', 'ok', '10:43')),
  N('eye', 'Sara tiene activadas las confirmaciones de lectura. Si las quita, solo verás «entregado».'))
CHAT(99, 'Sara Ruiz', 'Persona verificada', [day('Hoy'), bin_('¿Tienes el contacto del estudio?', '11:10'),
     f'<div class="card pad" style="align-self: flex-end; width: 260px; box-sizing: border-box; border-radius: 16px 16px 6px 16px"><div style="display: flex; gap: 12px; align-items: center">{av("EA")}<div><p class="t1s">Estudio Arce</p><p class="t3">@estudio.arce · verificado</p></div></div><button type="button" class="bs bc" style="margin-top: 10px; width: 100%">Enviar solicitud</button></div>',
     N('user', 'Se comparte solo el nombre de usuario. Sara tendrá que enviar una solicitud.')])
M(100, ('Programar una reunión', 'Con Sara Ruiz'), CP(FIELD('t', 'Título', 'Revisión del contrato') + '<div style="height: 12px"></div><div style="display: flex; gap: 8px"><div class="mx">' + FIELD('d', 'Día', 'Jue 18 dic') + '</div><div class="mx">' + FIELD('h', 'Hora', '10:00') + '</div></div>'),
  C(T('Videollamada', None, True), T('Avisar 10 min antes', None, True)), N('lock', 'La reunión se envía cifrada por este chat.'), bar_html=bar('Enviar la invitación'))
CHAT(101, 'Sara Ruiz', 'Persona verificada', [day('Hoy'), bin_('Contrato firmado.', '12:00'),
     f'<div style="align-self: flex-end; width: 140px; height: 140px; border-radius: 24px; background: #f2f4f7; display: flex; align-items: center; justify-content: center" role="img" aria-label="Sticker de Ledger Chat: dos burbujas brindando">{svg(P["chat"], "#15171c", 64, "1.6")}</div>',
     N('heart', 'Los stickers son de Ledger Chat. Algunos ocupan el chat un instante al llegar, solo cuando los abres.')])
CHAT(102, 'Nuria Úbeda', 'Persona verificada', [day('Hoy'), f'<div style="align-self: flex-start; width: 260px; border-radius: 16px; overflow: hidden; background: #2b2f38; position: relative; aspect-ratio: 9 / 12" role="img" aria-label="Vídeo de 0:38"><button type="button" aria-label="Reproducir el vídeo" style="position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 56px; height: 56px; border: 0; border-radius: 28px; background: rgba(255,255,255,0.92); display: flex; align-items: center; justify-content: center; cursor: pointer">{svg("<path d=\"M8 5v14l11-7z\"></path>", "#15171c", 22, "2")}</button><span style="position: absolute; right: 8px; bottom: 8px; font-size: 12px; font-weight: 600; color: #ffffff; background: rgba(21,23,28,0.72); padding: 2px 6px; border-radius: 6px">0:38 · 9 MB</span></div>',
     N('lock', 'El vídeo se descifra en tu dispositivo antes de reproducirse.')], ini='NU')
CHAT(103, 'Sara Ruiz', 'Escribiendo…', [day('Hoy'), bin_('¿Te va bien el jueves?', '10:40'), bout('Sí, a las 10.', '10:42'),
     '<div style="align-self: flex-start; padding: 10px 14px; border-radius: 16px; background: #ffffff; border: 1px solid #e4e7ec"><span class="t3" style="font-style: italic">Sara está escribiendo…</span></div>',
     N('eye', 'El aviso de «escribiendo» y «en línea» solo lo ven tus contactos, y puedes quitarlo en Privacidad. El aviso es solo texto, sin animación.')])

# ── Grupos
def mem(i, n, on):
    box = f'<span style="width: 22px; height: 22px; flex: none; border-radius: 11px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; background: {"#15171c" if on else "#ffffff"}; border: {"0" if on else "2px solid #a3a9b4"}">{svg(P["check"], "#ffffff", 14, "3") if on else ""}</span>'
    return f'<button type="button" role="checkbox" aria-checked="{"true" if on else "false"}" class="ch" style="border-top: 1px solid #eceef2">{av(i)}<span class="t1 mx">{n}</span>{box}</button>'
M(104, ('Nuevo grupo', 'Paso 1 de 2 · 2 elegidas'), searchbox('q', 'Buscar contactos', True),
  f'<div class="card">{(mem("SR", "Sara Ruiz", True) + mem("MV", "Marc Vidal", True) + mem("IA", "Irene Alonso", False) + mem("PB", "Pablo Blanco", False) + mem("NU", "Nuria Úbeda", False)).replace("border-top: 1px solid #eceef2", "border-top: 0", 1)}</div>',
  bar_html=bar('Continuar', 'Hasta [MÁXIMO DE MIEMBROS DE GRUPO] personas. Solo puedes añadir contactos.'))
M(105, ('Nuevo grupo', 'Paso 2 de 2'), '<div style="display: flex; align-items: center; gap: 14px"><button type="button" aria-label="Elegir imagen" style="width: 64px; height: 64px; flex: none; border: 1.5px dashed #a3a9b4; border-radius: 32px; background: #ffffff; display: flex; align-items: center; justify-content: center; cursor: pointer">' + svg(P['image'], '#475061', 22) + '</button><div class="mx">' + FIELD('n', 'Nombre del grupo', 'Cena de los jueves') + '</div></div>',
  C(T('Mensajes temporales', '1 día', False), T('Solo administración cambia el nombre', None, True)), N('lock', 'El grupo se cifra de extremo a extremo. El nombre y la imagen también.'), bar_html=bar('Crear el grupo'))
M(106, ('Cena de los jueves', 'Grupo · 4 personas'), C(R('users', 'Miembros', '4', href='D114.dc.html'), R('link', 'Enlace de invitación', 'Desactivado', href='D110.dc.html'), R('gear', 'Permisos', href='D109.dc.html'), R('timer', 'Mensajes temporales', 'Desactivados', href='D115.dc.html'), R('file', 'Archivos y enlaces', '6 archivos')),
  C(T('Silenciar', None, False)), N('users', '[FUNCIÓN PROPUESTA] Enlace de invitación (110), permisos (109), administración (114) y salir del grupo: la app aún no los tiene.'), '<button type="button" class="bs bd" style="width: 100%; height: 48px">Salir del grupo</button>')
GROUP = [day('Hoy'), bin_('¿Mismo sitio que la semana pasada?', '18:02', 'Marc'), bin_('Por mí sí.', '18:05', 'Irene'), bout('Reservo para 4 a las 21:00.', '18:10'), reactions([('👍', 3)], 'flex-end')]
DRAW(107, rail() + f'''<section aria-label="Chats" style="flex: 1 1 300px; max-width: 360px; box-sizing: border-box; background: #ffffff; border-right: 1px solid #e4e7ec; padding: 16px 8px"><p class="ttl" style="padding: 0 8px 12px">Chats</p>{chat_row('CJ', 'Cena de los jueves', 'Tú: Reservo para 4 a las 21:00', '18:10')}{chat_row('SR', 'Sara Ruiz', 'Perfecto, gracias.', '10:53')}{chat_row('EA', 'Estudio Arce', 'Nuria: planos-finales.zip', '10:12', 3)}</section>
  <main style="flex: 999 1 480px; min-width: 0; display: flex; flex-direction: column"><header class="hdr" style="padding: 0 16px">{av('CJ', 40)}<div class="mx" style="margin-left: 10px"><h1 class="ttl">Cena de los jueves</h1><p class="sub">Marc, Irene, Sara y tú</p></div>{ib('phonecall', 'Llamada de grupo')}{ib('users', 'Miembros')}</header>
    <div style="flex: 1; padding: 24px 32px; display: flex; flex-direction: column; gap: 8px; justify-content: flex-end; max-width: 760px; width: 100%; box-sizing: border-box; align-self: center">{''.join(GROUP)}</div>
    <div style="padding: 12px 32px 20px; max-width: 760px; width: 100%; box-sizing: border-box; align-self: center"><label for="gm" class="sr">Mensaje al grupo</label><input id="gm" class="fld" placeholder="Mensaje a Cena de los jueves" style="border-radius: 22px"></div></main>''')
M(108, ('Añadir personas', 'Cena de los jueves'), searchbox('q', 'Buscar contactos', True), f'<div class="card">{(mem("PB", "Pablo Blanco", True) + mem("NU", "Nuria Úbeda", False) + mem("CF", "Clara Fuentes", False)).replace("border-top: 1px solid #eceef2", "border-top: 0", 1)}</div>',
  N('users', 'Las personas que añadas verán los mensajes desde ahora, no los anteriores.'), bar_html=bar('Añadir a 1 persona'))
M(109, ('Permisos', 'Cena de los jueves'), SEC('Todos los miembros pueden', True), C(T('Enviar mensajes', None, True), T('Enviar archivos', None, True), T('Cambiar nombre e imagen', None, False), T('Añadir personas', None, False)),
  N('crown', 'La administración siempre puede hacer todo esto.'))
M(110, ('Enlace de invitación', 'Cena de los jueves'), CP('<p class="t1s">ledgerchat.org/g/[CÓDIGO]</p><p class="t3" style="margin-top: 4px">Caduca el 20 dic · 3 de 10 usos</p><div style="margin-top: 12px; display: flex; gap: 8px"><button type="button" class="bs bc">Copiar</button><button type="button" class="bs bc">Compartir</button><button type="button" class="bs bc bd">Anular</button></div>'),
  C(T('Pedir aprobación para entrar', None, True), R('timer', 'Caducidad', '7 días'), R('users', 'Máximo de usos', '10')), N('lock', 'Quien tenga el enlace puede pedir entrar. No ve los mensajes hasta que entra.'))
OVER(111, 'Cena de los jueves', DIALOG('¿Salir de «Cena de los jueves»?', 'Dejarás de recibir sus mensajes. Los demás verán que has salido. El historial se queda en tu dispositivo hasta que borres el chat.', 'Cancelar', 'Salir del grupo'))
CHAT(112, 'Cena de los jueves', 'Ya no eres miembro', [day('Hoy'), bin_('Reservo para 4.', '18:10', 'Marc'), N('users', 'Marc te ha quitado del grupo. Ya no recibes mensajes nuevos; los anteriores siguen aquí.')], ini='CJ', calls=False,
     foot='<div class="bar" style="display: flex; gap: 8px"><button type="button" class="bs bd" style="flex: 1; height: 48px">Borrar el chat</button><button type="button" class="bs" style="flex: 1; height: 48px">Archivar</button></div>')
M(113, None, HERO('users', 'El grupo está lleno', '«Cena de los jueves» ha llegado al máximo de [MÁXIMO DE MIEMBROS DE GRUPO] personas. Para más gente, una comunidad funciona mejor.', 'subtle', True), bar_html=bar('Crear una comunidad', secondary='Cerrar'))
M(114, ('Administración', 'Cena de los jueves'), C(R(av('LR'), 'Tú', 'Administradora', right='', href=None), R(av('MV'), 'Marc Vidal', 'Administrador', right='<button type="button" class="bs bc">Quitar</button>', href=None)),
  SEC('Miembros'), C(R(av('IA'), 'Irene Alonso', right='<button type="button" class="bs bc">Hacer admin</button>', href=None), R(av('SR'), 'Sara Ruiz', right='<button type="button" class="bs bc">Hacer admin</button>', href=None)))
M(115, ('Mensajes temporales', 'Para todo el grupo'), RG('Duración', ('Desactivados', None, False), ('5 minutos', None, False), ('1 hora', None, False), ('1 día', None, True)),
  N('timer', 'Afecta a los mensajes nuevos de todos. Lo verán en el chat. Alguien puede hacer una captura antes de que se borren.'), bar_html=bar('Guardar'))
M(116, ('Silenciar', 'Cena de los jueves'), RG('Durante', ('8 horas', None, False), ('1 semana', None, True), ('Siempre', None, False)),
  C(T('Avisar si me mencionan', None, True)), bar_html=bar('Silenciar'))
print('s2', len(BUILT))
