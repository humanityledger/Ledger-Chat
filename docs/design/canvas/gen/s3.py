from dsl import *
from batchB import chat_row
from batchH import web, LOGO

def cav(ini, size=40):
    return f'<div style="width: {size}px; height: {size}px; flex: none; border-radius: {size // 3.3:.0f}px; background: #15171c; color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: {max(12, size // 3)}px; font-weight: 600">{ini}</div>'

def topic(icon, name, last, unread=0, active=False):
    n = f'<span style="min-width: 20px; height: 20px; padding: 0 6px; box-sizing: border-box; border-radius: 10px; background: #15171c; color: #ffffff; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center">{unread}</span>' if unread else ''
    return f'<a href="#" style="display: flex; gap: 10px; align-items: center; padding: 10px 12px; border-radius: 12px; background: {"#f2f4f7" if active else "transparent"}; text-decoration: none; color: #15171c">{svg(P[icon], "#475061", 20)}<span class="mx"><span class="t1s ell" style="display: block; font-size: 14.5px">{name}</span><span class="t2 ell" style="display: block">{last}</span></span>{n}</a>'

# ── Comunidades
DRAW(125, rail('com') + f'''<section aria-label="Canales" style="flex: 1 1 300px; max-width: 340px; box-sizing: border-box; background: #ffffff; border-right: 1px solid #e4e7ec; padding: 16px 8px; display: flex; flex-direction: column; gap: 4px">
    <div style="display: flex; gap: 12px; align-items: center; padding: 0 8px 12px">{cav('BM')}<div class="mx"><p class="t1s">Builders Madrid</p><p class="t3">1.284 miembros</p></div>{ib('gear', 'Ajustes de la comunidad')}</div>
    {topic('mega', 'Anuncios', 'Encuentro el jueves a las 19:00')}{topic('chat', 'General', 'Lena: ¿alguien va al hackathon?', 24)}{topic('code', 'Noir y contratos', 'Hugo: el error venía del orden…', 3, True)}{topic('help', 'Ayuda para empezar', 'Tú: gracias, ya me funciona')}{topic('cal', 'Eventos', 'Silenciado')}
  </section>
  <main style="flex: 999 1 480px; min-width: 0; display: flex; flex-direction: column">
    <header class="hdr" style="padding: 0 16px"><div class="mx"><h1 class="ttl">Noir y contratos</h1><p class="sub">Builders Madrid · 214 en el canal</p></div>{ib('search', 'Buscar en el canal')}{ib('users', 'Miembros')}</header>
    <div style="flex: 1; padding: 24px 32px; display: flex; flex-direction: column; gap: 8px; justify-content: flex-end; max-width: 760px; width: 100%; box-sizing: border-box; align-self: center">
      {bin_('El error venía del orden de las notas. Si las insertas antes de nullificar, falla la prueba.', '19:30', 'Hugo Gil')}{bin_('¿Lo añades a la guía?', '19:34', 'Lena Novak')}{bout('Yo lo añado esta noche.', '19:40')}
    </div>
    <div style="padding: 12px 32px 20px; max-width: 760px; width: 100%; box-sizing: border-box; align-self: center"><label for="cm" class="sr">Mensaje en Noir y contratos</label><input id="cm" class="fld" placeholder="Mensaje en Noir y contratos" style="border-radius: 22px"></div>
  </main>
  <aside aria-label="Miembros en línea" style="flex: 1 1 260px; max-width: 300px; box-sizing: border-box; background: #ffffff; border-left: 1px solid #e4e7ec; padding: 24px 16px; display: flex; flex-direction: column; gap: 12px"><p class="sec" style="margin: 0">Administración</p>{row(av('LR', 32), 'Lucía Romero', 'Propietaria', right='', href=None)}{row(av('HG', 32), 'Hugo Gil', 'Administrador', right='', href=None)}<p class="sec" style="margin: 0">Normas</p><p class="t2">Respeto, nada de spam, sin enlaces de inversión.</p></aside>''')
web('D126.dc.html', 'Unirse con una invitación', f'''
  <div class="card" style="padding: 32px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px">
    {cav('BM', 72)}
    <h1 style="margin: 8px 0 0; font-size: 24px; line-height: 30px; font-weight: 600">Builders Madrid</h1>
    <p class="t2" style="font-size: 15px; line-height: 22px">Comunidad de desarrolladores de Aztec y Noir en Madrid. 1.284 miembros.</p>
    <p class="t3">Te invita Hugo Gil · caduca el 20 dic</p>
    <a href="Connect.dc.html" class="bp" style="display: flex; align-items: center; justify-content: center; text-decoration: none; margin-top: 8px">Abrir en Ledger Chat</a>
  </div>
  {N('lock', 'Los mensajes de la comunidad están cifrados: esta página no los muestra. Necesitas una cuenta para entrar.')}''') ; BUILT.append(126)
def post(title, by, when, text):
    return f'<article class="card pad"><p class="t3">{by} · {when}</p><h2 class="ttl" style="margin-top: 4px">{title}</h2><p class="t2" style="margin-top: 6px; font-size: 15px; line-height: 24px; color: #15171c">{text}</p><div style="margin-top: 12px; display: flex; gap: 8px"><button type="button" class="bs bc">Comentar · 12</button><button type="button" class="bs bc">Guardar</button></div></article>'
D(127, 'com', 'Anuncios · Builders Madrid', post('Encuentro de diciembre', 'Lucía Romero', 'hoy, 09:14', 'Nos vemos el jueves a las 19:00 en [LUGAR]. Charla corta sobre notas privadas y después, preguntas.'),
  post('Guía de errores frecuentes en Noir', 'Hugo Gil', '12 dic', 'Recopilamos los fallos que más se repiten en el canal de contratos. Añadid los vuestros en los comentarios.'), width=720)
M(128, ('Perfil del miembro', 'Builders Madrid'), f'<div style="display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center">{av("HG", 72)}<p class="t1s" style="font-size: 17px; margin-top: 8px">Hugo Gil</p><p class="t3">0x0000…00a1 · Se unió el 4 de octubre de 2026</p><div style="margin-top: 4px">{status("ok", "Persona verificada")}</div></div>',
  C(RS('Rol', 'Administrador')), '<button type="button" class="bp">Enviar un mensaje privado</button>', TXT('Si no habéis hablado antes, espera en sus Solicitudes hasta que lo acepte.', 't3'),
  '<div style="display: flex; gap: 8px"><button type="button" class="bs" style="flex: 1">Pagar</button><button type="button" class="bs" style="flex: 1">Añadir</button><button type="button" class="bs" style="flex: 1">Copiar</button></div>',
  SEC('Acciones de administración'), '<div style="display: flex; gap: 8px"><button type="button" class="bs" style="flex: 1">Moderador</button><button type="button" class="bs" style="flex: 1">Miembro</button></div>',
  '<button type="button" class="bs bd" style="width: 100%">Quitar de la comunidad</button>', C(R('flag', 'Denunciar')),
  N('users', '[FUNCIÓN PROPUESTA] El nombre de usuario, las comunidades en común y silenciar 24 h: hoy no existen.'))
def bars(vals):
    mx = max(vals)
    return '<div style="display: flex; align-items: flex-end; gap: 6px; height: 120px" role="img" aria-label="Mensajes por día, últimos 14 días">' + ''.join(f'<span style="flex: 1; height: {int(v * 100 / mx)}%; border-radius: 4px 4px 0 0; background: #15171c"></span>' for v in vals) + '</div>'
D(129, 'com', 'Estadísticas de Builders Madrid',
  '<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px">' + ''.join(f'<div class="card pad"><p class="t3">{k}</p><p style="margin: 4px 0 0; font-size: 28px; line-height: 34px; font-weight: 600; font-variant-numeric: tabular-nums">{v}</p><p class="t3">{d}</p></div>' for k, v, d in [('Miembros', '1.284', '+46 este mes'), ('Activos esta semana', '312', '24 %'), ('Denuncias abiertas', '2', 'Respuesta media: 3 h')]) + '</div>',
  CP('<p class="t1s">Mensajes por día</p><div style="margin-top: 12px">' + bars([40, 52, 38, 61, 74, 49, 33, 58, 66, 71, 45, 80, 92, 64]) + '</div>'),
  N('lock', 'Solo cuentas, nunca contenido: las cifras se calculan sin leer ningún mensaje. Las ve solo la administración.'), width=960)
M(130, ('Nuevo canal', 'Builders Madrid'), FIELD('n', 'Nombre', 'ofertas-de-trabajo'), TXT('Aparecerá como #ofertas-de-trabajo. Cada canal es su propio grupo cifrado de extremo a extremo con todos los miembros.'),
  N('users', '[FUNCIÓN PROPUESTA] «Para qué es» y «Quién escribe» (todos los miembros o solo administración): hoy un canal tiene solo nombre y escriben quienes pueden publicar en la comunidad.'), bar_html=bar('Crear el canal'))
M(131, ('Nueva comunidad', 'Paso 2 de 2'), TXT('Empieza con pocos canales. Podrás añadir más cuando haga falta, en Gestionar › Canales.'),
  '<div class="card">' + ''.join(f'<button type="button" role="checkbox" aria-checked="{"true" if on else "false"}" class="ch" style="border-top: {"0" if i == 0 else "1px solid #eceef2"}"><span style="width: 22px; height: 22px; flex: none; border-radius: 6px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; background: {"#15171c" if on else "#ffffff"}; border: {"0" if on else "2px solid #a3a9b4"}">{svg(P["check"], "#ffffff", 14, "3") if on else ""}</span><span class="mx"><span class="t1" style="display: block">{t}</span>{f'<span class="t3" style="display: block">{s}</span>' if s else ''}</span></button>' for i, (t, s, on) in enumerate([("#general", "Canal principal. Lleva las publicaciones de la comunidad", True)])) + '</div>',
  N('users', '[FUNCIÓN PROPUESTA] Elegir más canales al crear (Anuncios, Presentaciones, Eventos) y que Anuncios sea solo de la administración.'),
  bar_html=bar('Crear «Lectores de Vallecas»'))
M(132, ('Archivos', 'Builders Madrid'), searchbox('q', 'Buscar archivos', True), C(R('file', 'guia-errores-noir.pdf', 'Hugo · Noir y contratos · 1,1 MB'), R('image', 'cartel-encuentro.png', 'Lucía · Anuncios · 640 KB'), R('file', 'slides-notas-privadas.pdf', 'Lena · Eventos · 4,2 MB')),
  N('lock', 'Los archivos se descargan cifrados y se descifran en tu dispositivo.'))
M(133, None, HERO('clock', 'Esta invitación ha caducado', 'Pide a quien te la envió un enlace nuevo. Las invitaciones de Builders Madrid duran 7 días.', 'warn', True), bar_html=bar('Volver'))
M(134, None, HERO('check', 'Solicitud enviada', 'La administración de Lectores de Vallecas decide si entras.', 'ok', True),
  N('clock', 'Mientras tanto no ves sus publicaciones. Cuando alguien de la administración te apruebe, aparecerá en Tus comunidades.'), bar_html=bar('Cerrar'))
M(135, ('Normas', 'Builders Madrid'), CP('<ol style="margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 8px; font-size: 15px; line-height: 22px"><li>Respeto: nada de insultos ni ataques personales.</li><li>Sin spam ni enlaces de inversión.</li><li>Las ofertas de trabajo, en su canal.</li><li>Lo que se habla aquí no se publica fuera sin permiso.</li></ol>'),
  TXT('Última actualización: 2 dic · por Lucía Romero', 't3'), bar_html=bar('Entendido'))
OVER(136, 'Miembros', DIALOG('¿Expulsar a @nuevo_8841?', 'Saldrá de Builders Madrid y no podrá volver a entrar con invitaciones de esta comunidad. Sus mensajes anteriores se quedan salvo que los borres.', 'Cancelar', 'Expulsar',
     True, '<label style="display: flex; gap: 10px; align-items: center; margin-top: 12px; font-size: 14px"><input type="checkbox" checked style="width: 20px; height: 20px; accent-color: #15171c">Borrar también sus mensajes</label>'))
CHAT(137, 'General', 'Builders Madrid · modo lento', [bin_('¿Alguien va al hackathon de enero?', '20:51', 'Lena'), bin_('Yo sí, con dos personas más.', '20:52', 'Hugo'), bout('Me apunto.', '20:53')], ini='BM',
     foot=f'<div class="bar" style="padding-top: 8px"><p class="t3" style="margin-bottom: 8px; text-align: center">Modo lento: podrás escribir otra vez en 0:24</p><div style="display: flex; gap: 8px"><label for="m" class="sr">Mensaje</label><input id="m" class="fld" disabled placeholder="Espera 0:24" style="flex: 1; border-radius: 22px; background: #f2f4f7; border-color: #e4e7ec"></div></div>')
M(138, ('Comunidad antigua', 'Solo lectura'), N('alert', 'Esta comunidad usa el formato anterior: sus mensajes no tenían cifrado de extremo a extremo. Ya no se puede escribir en ella.'),
  C(R('archive', 'Exportar los mensajes', 'Un archivo en tu dispositivo'), R('users', 'Recrearla con cifrado', 'Mismo nombre, mismos miembros invitados')), TXT('[DECISIÓN PENDIENTE: fecha de borrado de las comunidades antiguas]', 't3'))
M(139, ('Transferir la propiedad', 'Builders Madrid'), TXT('La nueva propietaria podrá borrar la comunidad y cambiar la administración. Tú pasarás a administradora.'),
  C(R(av('HG'), 'Hugo Gil', 'Administrador', right=radio(True), href=None), R(av('LN'), 'Lena Novak', 'Moderadora', right=radio(False), href=None)),
  N('key', 'Te pediremos tu llave de acceso. No se puede deshacer sin que Hugo te la devuelva.'), bar_html=bar('Transferir a Hugo'))
CHAT(140, 'Eventos', 'Builders Madrid', [bin_('¿Qué día os viene mejor para enero?', '10:02', 'Lucía'),
     '<div class="card pad" style="align-self: flex-start; width: 290px; box-sizing: border-box">' + '<p class="t1s">¿Qué día os viene mejor?</p><p class="t3">Votación anónima · 48 votos · cierra el 20 dic</p>' + ''.join(f'<button type="button" style="margin-top: 8px; width: 100%; position: relative; height: 40px; border-radius: 10px; border: 1px solid #e4e7ec; background: #ffffff; font: inherit; font-size: 14px; cursor: pointer; overflow: hidden; text-align: left; padding: 0 12px"><span style="position: absolute; inset: 0; width: {p}%; background: #f2f4f7"></span><span style="position: relative; display: flex; justify-content: space-between"><span>{o}</span><span style="font-weight: 600">{p} %</span></span></button>' for o, p in [('Jueves 15', 52), ('Martes 20', 31), ('Sábado 24', 17)]) + '</div>'], ini='BM')
M(141, ('Moderación', 'Builders Madrid'), seg(['Abiertas · 2', 'Resueltas · 38'], 1),
  C(R(av('PG'), 'Promo Global · spam', 'Mensaje borrado y cuenta expulsada · por Hugo, 3 h', right='', href=None), R(av('UX'), '@nuevo_8841 · insultos', 'Silenciado 24 h · por Lena, ayer', right='', href=None), R(av('JP'), '@jpastor · spam', 'Se mantuvo: no incumplía las normas · 10 dic', right='', href=None)),
  N('clock', 'Tiempo medio de respuesta este mes: 3 h. Objetivo: menos de 24 h.'))
# 142 (ola 81): la lista sale de los enlaces /join/<código> que te mandan en tus chats, en este dispositivo
# (lib/communities/received-invites.ts). El enlace solo lleva el código: el nombre y los miembros se ven al tocar Ver.
M(142, ('Invitaciones', 'A comunidades'), C(R(av('CF'), 'Clara Fuentes', 'Te invita · código LVK7Q2', right='<button type="button" class="bs bc">Ver</button>', href=None), R(av('ML'), 'Marta López', 'Te invita · código DPX9M4', right='<button type="button" class="bs bc">Ver</button>', href=None)),
  N('shield', 'Esta lista sale de los enlaces que te mandaron en tus chats y se queda en este dispositivo. Ver abre la página de la invitación en nuestro servidor; la comunidad no sabe nada hasta que entras.'))
M(143, ('Qué puede hacer cada rol', 'Builders Madrid'), '<div class="seg" style="display: flex; gap: 4px; padding: 4px; border-radius: 12px; background: #f2f4f7"><button type="button" class="bs" style="flex: 1; border: 0; background: transparent">Administrador</button><button type="button" class="bs" style="flex: 1">Moderador</button><button type="button" class="bs" style="flex: 1; border: 0; background: transparent">Miembro</button></div>', TXT('Los moderadores fijan publicaciones y quitan miembros. No cambian los ajustes.'), C(row(None, 'Fijar publicaciones para todos', None, right='<span class="st" style="color: #15171c">' + svg(P['check'], '#15171c', 16, '2.2') + 'Sí</span>', href=None), row(None, 'Quitar a miembros de un rol inferior', None, right='<span class="st" style="color: #15171c">' + svg(P['check'], '#15171c', 16, '2.2') + 'Sí</span>', href=None), row(None, 'Añadir miembros y responder a las solicitudes de entrada', None, right='<span class="st" style="color: #5b606b">' + svg(P['x'], '#5b606b', 16, '2.2') + 'No</span>', href=None), row(None, 'Cambiar permisos, moderación, canales, privacidad y el enlace de invitación', None, right='<span class="st" style="color: #5b606b">' + svg(P['x'], '#5b606b', 16, '2.2') + 'No</span>', href=None), row(None, 'Borrar la comunidad', None, right='<span class="st" style="color: #5b606b">' + svg(P['x'], '#5b606b', 16, '2.2') + 'No</span>', href=None)), N('crown', 'El propietario puede hacerlo todo siempre, también borrar la comunidad. Hay un solo propietario.'), TXT('Los roles son fijos: lo que puede hacer cada uno no se puede cambiar.', 't3'), N('users', '[FUNCIÓN PROPUESTA] Roles con permisos que se activan uno a uno (borrar mensajes, silenciar, cambiar las normas) y se guardan: hoy cada rol hace lo mismo en todas las comunidades.'))
CHAT(144, 'Ofertas 2025', 'Canal archivado', [bin_('Buscamos desarrollador de Noir, remoto.', '3 nov', 'Pablo'), N('archive', 'La administración archivó este canal el 1 dic. Se puede leer, pero no escribir.')], ini='BM',
     foot='<div class="bar"><p class="help" style="margin: 0">Canal archivado</p></div>')
M(145, ('Anuncios', 'Builders Madrid'), CP(f'<div style="display: flex; gap: 8px; align-items: center">{svg(P["mega"], "#475061", 16, "2")}<span class="t3" style="font-weight: 600; color: #475061">Fijado por Lucía Romero</span></div><p class="t1s" style="margin-top: 8px">Encuentro de diciembre</p><p class="t2" style="margin-top: 4px">Jueves a las 19:00 en [LUGAR]. Charla corta sobre notas privadas y preguntas.</p>'),
  C(R('cal', 'Añadir a mi calendario', 'Se exporta un archivo; no se conecta a ningún calendario'), R('reply', 'Comentar', '12 comentarios')))
M(146, ('Silenciar', 'Builders Madrid'), RG('Durante', ('8 horas', None, False), ('1 semana', None, False), ('Siempre', None, True)), C(T('Avisar si me mencionan', None, True), T('Avisar de los anuncios', None, True)), bar_html=bar('Silenciar'))

# ── Historias
page('D152.dc.html', 'Crear una historia con foto', f'''<div class="scr" style="background: #15171c">
  <header class="hdr flat" style="background: #15171c"><button type="button" class="ib" aria-label="Cerrar">{svg(X, '#ffffff', 20, '2')}</button><h1 class="ttl mx" style="color: #ffffff">Nueva historia</h1></header>
  <div style="flex: 1; margin: 0 16px; position: relative; border-radius: 16px; background: #3d424b" role="img" aria-label="Foto elegida"><p style="position: absolute; left: 16px; right: 16px; bottom: 24px; margin: 0; font-size: 22px; line-height: 28px; font-weight: 600; color: #ffffff; text-align: center">Domingo de lectura</p></div>
  <a href="HistoriaAudiencia.dc.html" style="margin: 12px 16px 0; display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 12px; background: rgba(255,255,255,0.08); text-decoration: none">{svg(P['eye'], '#ffffff', 18, '2')}<span class="mx" style="font-size: 14px; color: #ffffff">La verán: Mis contactos, salvo 2</span>{svg(P['chev'], '#c9ced6', 18, '2')}</a>
  <div class="bar" style="background: #15171c; border-top: 0"><button type="button" class="bp" style="background: #ffffff; color: #15171c">Publicar 24 horas</button><p class="help" style="color: #a3a9b4">La foto se guarda en nuestro servidor, cifrada en reposo, durante 24 horas.</p></div>
</div>'''); BUILT.append(152)
M(153, None, HERO('clock', 'Esta historia ya no está', 'Las historias duran 24 horas. Sara puede volver a compartirla si quiere.', 'subtle', True), bar_html=bar('Volver al chat'))
M(154, ('Historias archivadas', 'Solo las ves tú'), '<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px">' + ''.join(f'<div style="aspect-ratio: 9 / 16; border-radius: 10px; background: {c}; display: flex; align-items: flex-end; padding: 6px; box-sizing: border-box"><span style="font-size: 12px; font-weight: 600; color: #ffffff">{d}</span></div>' for c, d in [('#3d424b', '13 dic'), ('#2b2f38', '10 dic'), ('#475061', '2 dic'), ('#3d424b', '28 nov'), ('#2b2f38', '21 nov'), ('#475061', '14 nov')]) + '</div>',
  C(T('Archivar mis historias', 'Cada dispositivo tuyo que abre Historias guarda una copia y la enseña aquí cuando pasan las 24 horas', True)))
M(155, ('Solo compartir con…', '5 personas'), searchbox('q', 'Buscar contactos', True), C(R(av('SR'), 'Sara Ruiz', right=radio(True), href=None), R(av('MV'), 'Marc Vidal', right=radio(True), href=None), R(av('IA'), 'Irene Alonso', right=radio(False), href=None)), bar_html=bar('Guardar la lista'))
M(156, ('Historias de Marc Vidal', None), C(T('Silenciar sus historias', 'No aparecerán arriba en tus chats', True)), N('eye', 'Marc no sabe que has silenciado sus historias. Vuestro chat no cambia.'))
DRAW(157, rail() + f'''<main style="flex: 999 1 480px; min-width: 0; display: flex; align-items: center; justify-content: center; background: #15171c; position: relative">
    <h1 class="sr">Historia de Sara Ruiz</h1>
    <button type="button" aria-label="Historia anterior" class="ib" style="position: absolute; left: 32px; background: #2b2f38">{svg(P['back'], '#ffffff', 20, '2')}</button>
    <div style="width: 420px; height: 760px; border-radius: 20px; background: #2b2f38; display: flex; flex-direction: column; padding: 16px; box-sizing: border-box; gap: 12px">
      <div style="display: flex; gap: 4px" aria-hidden="true"><span style="flex: 1; height: 3px; border-radius: 2px; background: #ffffff"></span><span style="flex: 1; height: 3px; border-radius: 2px; background: rgba(255,255,255,0.3)"></span></div>
      <div style="display: flex; align-items: center; gap: 10px">{av('SR', 36, '#3d424b', '#ffffff')}<p class="t1s" style="color: #ffffff">Sara Ruiz</p><span class="t3" style="color: #c9ced6">hace 2 h</span></div>
      <div style="flex: 1; display: flex; align-items: center; justify-content: center; padding: 24px"><p style="margin: 0; font-size: 28px; line-height: 36px; font-weight: 600; color: #ffffff; text-align: center">Primer día en la obra nueva.</p></div>
      <button type="button" style="align-self: center; min-height: 46px; padding: 0 20px; border: 1px solid rgba(255,255,255,0.22); border-radius: 23px; background: rgba(255,255,255,0.1); font: inherit; font-size: 15px; font-weight: 600; color: #ffffff">Responder en el chat</button>
      <p class="t3" style="color: #c9ced6; text-align: center">Tu respuesta llega a Sara en vuestro chat privado.</p>
    </div>
    <button type="button" aria-label="Historia siguiente" class="ib" style="position: absolute; right: 32px; background: #2b2f38">{svg(P['chev'], '#ffffff', 20, '2')}</button>
  </main>''')
M(158, ('Respuestas a tu historia', 'Domingo de lectura'), C(R(av('SR'), 'Sara Ruiz', '«¿Qué libro es?» · hace 12 min', href='Conversacion.dc.html'), R(av('MV'), 'Marc Vidal', '«Me apunto el título.» · hace 40 min', href='Conversacion.dc.html')),
  N('lock', 'Cada respuesta llega a vuestro chat privado. Nadie más la ve. Solo salen las respuestas que hay en los chats de este dispositivo.'))

# ── Llamadas
page('D167.dc.html', 'Llamando', f'''<div class="scr" style="background: #ffffff">
  <div class="body" style="align-items: center; padding-top: 72px; gap: 8px">{av('SR', 112)}<h1 style="margin: 20px 0 0; font-size: 24px; line-height: 30px; font-weight: 600">Sara Ruiz</h1><p class="t2" style="font-size: 15px; line-height: 22px">Llamando…</p><div style="margin-top: 8px">{status('muted', 'Buscando la mejor ruta')}</div></div>
  <div style="flex: none; display: flex; justify-content: center; gap: 20px; padding: 8px 0 40px">{''.join(f'<button type="button" aria-label="{l}" style="width: 60px; height: 60px; border: 0; border-radius: 30px; background: {b}; display: flex; align-items: center; justify-content: center; cursor: pointer">{svg(P[i], c, 24, "2")}</button>' for i, l, b, c in [('spk', 'Altavoz', '#f2f4f7', '#15171c'), ('mic', 'Silenciar micrófono', '#f2f4f7', '#15171c'), ('hang', 'Colgar', '#b42318', '#ffffff')])}</div>
</div>'''); BUILT.append(167)
# Ola 50 (168): la llamada minimizada es de dos personas (no hay llamadas de grupo, 163) y vuelve con «Volver».
CHAT(168, 'Sara Ruiz', 'Persona verificada', [bin_('¿Seguimos con los planos?', '11:30'), bout('Sí, te enseño la planta baja.', '11:31')],
     top=f'<a href="Videollamada.dc.html" class="mFade" style="display: flex; align-items: center; gap: 10px; padding: 10px 16px; background: #15171c; color: #ffffff; text-decoration: none">{svg(P["phonecall"], "#7ee2a8", 18, "2")}<span class="mx" style="font-size: 14px">Llamada con Sara Ruiz · 32:10</span><span style="font-size: 13px; font-weight: 600">Volver</span></a>')
CHAT(169, 'Estudio Arce', '4 miembros', [day('Hoy'), f'<div class="card pad" style="align-self: flex-start; width: 280px; box-sizing: border-box"><div style="display: flex; gap: 8px; align-items: center">{svg(P["calplus"], "#475061", 18, "2")}<span class="t3" style="font-weight: 600; color: #475061">Videollamada</span></div><p class="t1s" style="margin-top: 6px">Revisión de planos</p><p class="t2">Jueves 18 dic, 10:00 · 4 invitados</p><div style="margin-top: 10px; display: flex; gap: 8px"><button type="button" class="bp" style="height: 40px; font-size: 14px; flex: 1">Unirme</button><button type="button" class="bs">No podré</button></div></div>'], ini='EA')
def vtile(ini, name, big=False):
    return f'<div style="position: relative; border-radius: 16px; background: #2b2f38; display: flex; align-items: center; justify-content: center; {"flex: 1;" if big else "height: 150px;"}">{av(ini, 96 if big else 56, "#3d424b", "#ffffff")}<span style="position: absolute; left: 12px; bottom: 10px; font-size: 13px; font-weight: 500; color: #ffffff">{name}</span></div>'
CTRL = ''.join(f'<button type="button" aria-label="{l}" style="width: 56px; height: 56px; border: 0; border-radius: 28px; background: {b}; display: flex; align-items: center; justify-content: center; cursor: pointer">{svg(P[i], "#ffffff", 22, "2")}</button>' for i, l, b in [('mic', 'Silenciar micrófono', '#2b2f38'), ('camoff', 'Apagar cámara', '#2b2f38'), ('screen', 'Compartir pantalla', '#2b2f38'), ('users', 'Personas', '#2b2f38'), ('hang', 'Colgar', '#b42318')])
DRAW(170, f'''<main style="flex: 1 1 100%; background: #15171c; display: flex; flex-direction: column; padding: 24px; gap: 16px; box-sizing: border-box">
    <div style="display: flex; align-items: center"><div class="mx"><h1 class="ttl" style="color: #ffffff">Sara Ruiz</h1><p class="sub" style="color: #a3a9b4">03:12 · cifrada de extremo a extremo</p></div>{status('ok', '<span style="color: #ffffff">Buena calidad</span>').replace('#1f7a3d', '#7ee2a8')}</div>
    <div style="flex: 1; display: flex; gap: 16px; min-height: 0">{vtile('SR', 'Sara Ruiz', True)}<div style="width: 260px; display: flex; flex-direction: column; gap: 16px">{vtile('LR', 'Tú')}</div></div>
    <div style="display: flex; justify-content: center; gap: 16px">{CTRL}</div>
  </main>''')
DRAW(171, f'''<main style="flex: 1 1 100%; background: #15171c; display: flex; flex-direction: column; padding: 24px; gap: 16px; box-sizing: border-box">
    <div style="display: flex; align-items: center; gap: 12px"><h1 class="ttl mx" style="color: #ffffff">Compartiendo tu pantalla con Estudio Arce</h1><button type="button" class="bs bd" style="background: #ffffff">Dejar de compartir</button></div>
    <div style="flex: 1; display: flex; gap: 16px; min-height: 0"><div style="flex: 1; border-radius: 16px; border: 2px solid #ddab3d; background: #f7f8fa; display: flex; align-items: center; justify-content: center" role="img" aria-label="Tu pantalla compartida"><span class="t2">Lo que elegiste en el navegador</span></div><div style="width: 220px; display: flex; flex-direction: column; gap: 12px">{vtile('PB', 'Pablo')}{vtile('NU', 'Nuria')}{vtile('MV', 'Marc')}</div></div>
    <p style="margin: 0; text-align: center; font-size: 13px; color: #c9ced6">Solo se comparte lo que elegiste en el navegador, sin sonido.</p>
    <div style="display: flex; justify-content: center; gap: 16px">{CTRL}</div>
  </main>''')
DRAW(172, f'''<main style="flex: 1 1 100%; background: #15171c; display: flex; flex-direction: column; padding: 24px; gap: 16px; box-sizing: border-box">
    <div><h1 class="ttl" style="color: #ffffff">Estudio Arce · llamada de grupo</h1><p class="sub" style="color: #a3a9b4">4 personas · 32:10</p></div>
    <div style="flex: 1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; min-height: 0">{''.join(vtile(i, n, True).replace("flex: 1;", "") for i, n in [('PB', 'Pablo · hablando'), ('NU', 'Nuria'), ('MV', 'Marc'), ('LR', 'Tú')])}</div>
    <div style="display: flex; justify-content: center; gap: 16px">{CTRL}</div>
  </main>''')
web('D173.dc.html', 'Sala de espera de una reunión', f'''
  <div class="card" style="padding: 32px; display: flex; flex-direction: column; gap: 16px">
    <h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Revisión de planos</h1>
    <p class="t2">Jueves 18 dic, 10:00 · organiza Lucía Romero</p>
    <div style="height: 220px; border-radius: 16px; background: #2b2f38; display: flex; align-items: center; justify-content: center" role="img" aria-label="Vista previa de tu cámara">{av('LR', 72, '#3d424b', '#ffffff')}</div>
    <div style="display: flex; gap: 8px"><button type="button" class="bs" style="flex: 1">Micrófono: activado</button><button type="button" class="bs" style="flex: 1">Cámara: activada</button></div>
    <button type="button" class="bp">Pedir entrar</button>
    <p class="t3">Lucía te dejará pasar. Nadie te ve ni te oye hasta entonces.</p>
  </div>''', 560); BUILT.append(173)
M(174, None, HERO('camoff', 'Permite la cámara y el micrófono', 'Ledger Chat los necesita para esta videollamada. Solo se usan mientras dura.', 'subtle', True),
  C(RST('Micrófono', 'ok', 'Permitido'), RST('Cámara', 'danger', 'Bloqueada')), N('lock', 'En el navegador: icono del candado › Cámara › Permitir. En el teléfono: Ajustes › Ledger Chat.'), bar_html=BAR2('Solo audio', 'Volver a intentarlo'))
page('D175.dc.html', 'Llamada en espera', f'''<div class="scr" style="background: #ffffff">
  <div class="body" style="align-items: center; padding-top: 40px; gap: 8px">{av('SR', 88)}<h1 style="margin: 16px 0 0; font-size: 24px; line-height: 30px; font-weight: 600">Sara Ruiz</h1><p class="t2" style="font-size: 15px; line-height: 22px">12:48 · en curso</p>
    <div class="card pad" style="width: 100%; margin-top: 24px"><div style="display: flex; gap: 12px; align-items: center">{av('MV')}<div class="mx"><p class="t1s">Marc Vidal te llama</p><p class="t3">Llamada de audio</p></div></div><div style="margin-top: 12px; display: flex; flex-direction: column; gap: 8px"><button type="button" class="bp">Colgar a Sara y responder</button><button type="button" class="bt" style="width: 100%">Rechazar</button></div></div>
    <p class="t3" style="width: 100%">[FUNCIÓN PROPUESTA] Poner a Sara en espera y responder: hoy la app lleva una sola llamada a la vez.</p>
  </div>
</div>'''); BUILT.append(175)
# Ola 82 (175): sin «Poner en espera» (una llamada a la vez); Marc llama mientras suena en su lado, y si Sara cuelga antes, la llamada de Marc suena como cualquier otra.
page('D176.dc.html', 'Calidad baja', f'''<div class="scr" style="background: #ffffff">
  <div class="warn" role="status">{svg(P['offline'], '#9a3412', 18, '2')}<span>Conexión débil: el sonido puede cortarse.</span></div>
  <div class="body" style="align-items: center; padding-top: 40px; gap: 8px">{av('SR', 88)}<h1 style="margin: 16px 0 0; font-size: 24px; line-height: 30px; font-weight: 600">Sara Ruiz</h1><p class="t2" style="font-size: 15px; line-height: 22px">12:48</p><div style="margin-top: 8px">{status('warn', 'Calidad baja')}</div></div>
  <div style="flex: none; display: flex; justify-content: center; gap: 20px; padding: 8px 0 40px">{''.join(f'<button type="button" aria-label="{l}" style="width: 60px; height: 60px; border: 0; border-radius: 30px; background: {b}; display: flex; align-items: center; justify-content: center; cursor: pointer">{svg(P[i], c, 24, "2")}</button>' for i, l, b, c in [('mic', 'Silenciar micrófono', '#f2f4f7', '#15171c'), ('spk', 'Altavoz', '#f2f4f7', '#15171c'), ('hang', 'Colgar', '#b42318', '#ffffff')])}</div>
</div>'''); BUILT.append(176)
# Ola 46 (177): solo lo que guarda el registro de la llamada; sin calidad, ruta ni datos usados (no se conservan).
M(177, None, HERO('phonecall', 'Llamada terminada', 'Sara Ruiz · 10:00 · Llamada de voz', 'subtle', True), C(RS('Duración', '12:48'), RS('Quién llamó', 'Tú'), RS('Jueves 18 de diciembre', 'De 10:00 a 10:12')),
  N('lock', 'Ledger Chat no graba las llamadas. Este resumen sale de los mensajes de la llamada en este chat, cifrados de extremo a extremo; la otra persona ve la misma llamada.'), bar_html=BAR2('Volver al chat', 'Llamar otra vez'))
web('D178.dc.html', 'Unirse a una llamada por enlace', f'''
  <div class="card" style="padding: 32px; display: flex; flex-direction: column; gap: 12px">
    <h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Te han invitado a una videollamada</h1>
    <p class="t2" style="font-size: 15px; line-height: 22px">«Revisión de planos» · organiza Lucía Romero · jueves 18 dic, 10:00</p>
    <a href="Connect.dc.html" class="bp" style="display: flex; align-items: center; justify-content: center; text-decoration: none">Entrar con Ledger Chat</a>
    <p class="t3">Necesitas una cuenta. La llamada se cifra de extremo a extremo y la organizadora decide quién entra.</p>
  </div>''', 520); BUILT.append(178)
M(179, ('Responder con un mensaje', 'A Sara Ruiz'), C(*[R('chat', t, right='', href='#') for t in ['Ahora no puedo, te llamo luego.', 'Estoy en una reunión.', '¿Me escribes?', 'Llego en 10 minutos.']]), R('edit', 'Escribir otro mensaje'), N('lock', 'El mensaje va cifrado por vuestro chat y la llamada se rechaza.'))
# 180 (ola 53): en Ajustes › Llamadas, sincronizado entre tus dispositivos; HD ya baja sola con la congestión (no hay «Automática» aparte) y la cámara se elige en la llamada (girar).
M(180, ('Ajustes de vídeo', 'En todos tus dispositivos'), RG('Calidad del vídeo', ('HD', 'Hasta 720p; baja sola si la conexión es débil', True), ('Ahorro de datos', '360p, 15 imágenes por segundo', False)), C(T('Empezar las videollamadas con la cámara apagada', None, False), T('Reducir el ruido de fondo', None, True)), N('phone', 'Durante una llamada puedes cambiarlos en Más › Ajustes de llamada.'))
page('D181.dc.html', 'Relay lento durante la llamada', f'''<div class="scr" style="background: #ffffff">
  <div class="warn" role="status">{svg(P['server'], '#9a3412', 18, '2')}<span class="mx">El relay de Europa va lento. Podemos pasar la llamada a otro sin colgar.</span></div>
  <div class="body" style="align-items: center; padding-top: 40px; gap: 8px">{av('SR', 88)}<h1 style="margin: 16px 0 0; font-size: 24px; line-height: 30px; font-weight: 600">Sara Ruiz</h1><p class="t2">12:48 · por relay</p>
    <div class="card" style="width: 100%; margin-top: 16px">{RST('Ledger Relay Europa', 'warn', '310 ms')}{RST('casa.relay.org (tuyo)', 'ok', '61 ms')}</div></div>
  <div class="bar" style="border-top: 0"><button type="button" class="bp">Cambiar a casa.relay.org</button><p class="help">El audio puede cortarse un segundo al cambiar.</p></div>
</div>'''); BUILT.append(181)

# ── Contactos y solicitudes
M(188, ('Contactos', '4 contactos'), SEC('Verificados'), C(R(av('IA'), 'Irene A.', '0x2B5A…41C0'), R(av('MV'), 'Marc V.', '0x9F3E…07D2'), R(av('SR'), 'Sara R.', '0x4D1B…8A66')), SEC('Sin verificar'), C(R(av('JP'), 'Jaime P.', '0x71C7…976F')))
M(189, ('Solicitud enviada', 'A Sara Rubio'), HERO('clock', 'Esperando respuesta', 'Sara Rubio verá tu solicitud cuando abra Ledger Chat. No sabrás si la ha visto hasta que acepte.', 'subtle'),
  bar_html=bar('Retirar la solicitud'))
M(190, None, HERO('x', 'No ha aceptado tu solicitud', 'No te diremos si la rechazó o la borró.', 'subtle', True), bar_html=bar('Volver'))
web('D191.dc.html', 'Perfil público web', f'''
  <div class="card" style="padding: 32px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px">
    {av('LR', 88)}<h1 style="margin: 12px 0 0; font-size: 24px; line-height: 30px; font-weight: 600">Lucía Romero</h1><p class="t3">@lucia.romero</p><div>{status('ok', 'Persona verificada')}</div>
    <a href="Connect.dc.html" class="bp" style="display: flex; align-items: center; justify-content: center; text-decoration: none; margin-top: 12px">Enviar una solicitud en Ledger Chat</a>
  </div>
  {N('eye', 'Esta página solo muestra el nombre, la foto y si es persona verificada. Nada más sale de Ledger Chat.')}''', 440); BUILT.append(191)
M(192, ('Compartir tu perfil', None), CP(f'<div style="display: flex; gap: 12px; align-items: center">{av("LR", 48)}<div class="mx"><p class="t1s" style="overflow-wrap: anywhere">ledgerchat.org/<wbr>@lucia.romero</p><p class="t3">Enlace público de tu perfil</p></div></div>'),
  C(R('link', 'Copiar el enlace'), R('qr', 'Enseñar mi código', href='ContactoQR.dc.html'), R('send', 'Compartir en otra app')), C(T('Perfil público activado', 'Si lo quitas, el enlace deja de funcionar', True)))
# 193, wave 52: no private note (the app keeps none per contact); the name also syncs, encrypted, to your devices.
M(193, ('Editar contacto', 'Sara Ruiz'), FIELD('n', 'Nombre que ves tú', 'Sara (estudio)'),
  N('lock', 'Solo tú ves este nombre. Sara no sabe que lo has cambiado. Se guarda en este dispositivo y se sincroniza, cifrado, con tus otros dispositivos.'), bar_html=bar('Guardar'))
OVER(194, 'Información', DIALOG('¿Bloquear a @nuevo_8841?', 'No podrá escribirte, llamarte ni ver si estás en línea. No se le avisa. Puedes desbloquearlo en Ajustes › Bloqueados.', 'Cancelar', 'Bloquear', True,
     '<label style="display: flex; gap: 10px; align-items: center; margin-top: 12px; font-size: 14px"><input type="checkbox" style="width: 20px; height: 20px; accent-color: #15171c">Denunciar también la cuenta</label>'))
M(195, ('Denunciar una cuenta', '@crypto_x4'), RG('Motivo', ('Estafa o inversión falsa', None, True), ('Se hace pasar por otra persona', None, False), ('Spam', None, False), ('Otro', None, False)),
  FIELD('d', 'Detalles (opcional)', '', 'Qué ha pasado', 'area'), N('shield', 'Revisamos las denuncias en [PLAZO DE RESPUESTA]. La cuenta no sabrá quién la denunció.'), bar_html=bar('Enviar denuncia'))
M(196, ('En común', 'Con Óscar Méndez'), SEC('Comunidades en común'), C(R(cav('BM'), 'Builders Madrid', '1.284 miembros'), R(cav('LD'), 'Lectores de Vallecas', '86 miembros')),
  N('eye', 'Solo las comunidades en las que estáis los dos. Sus listas de miembros ya lo muestran a cada miembro.'),
  N('users', '[FUNCIÓN PROPUESTA] Contactos en común (Hugo Gil, Lena Novak): enseñarían parte de los contactos de otra persona, así que esperan la decisión del operador.'))
M(197, ('Tu agenda', None), HERO('shield', 'No leemos tu agenda', 'Ledger Chat no sube tus contactos del teléfono. Así nadie sabe a quién conoces, ni nosotros.', 'subtle'),
  CP('<p class="t1s">Cómo encontrar a tu gente</p><ul style="margin: 8px 0 0; padding-left: 18px; font-size: 14px; line-height: 21px; color: #475061"><li>Comparte tu nombre de usuario o tu enlace.</li><li>Escanead vuestros códigos en persona.</li><li>Entra en una comunidad con una invitación.</li></ul>'))
M(198, ('Invitar a alguien', None), CP('<p class="t1s">Únete a Ledger Chat</p><p class="t2" style="margin-top: 4px">Te escribo desde Ledger Chat: mensajes y pagos privados. Mi usuario es @lucia.romero: ledgerchat.org/@lucia.romero</p>'),
  C(R('send', 'Enviar por otra app'), R('file', 'Copiar el texto')), N('lock', 'No sabemos a quién invitas: el texto se envía con la app que elijas.'))
print('s3', len(BUILT))
