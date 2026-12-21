from common import *

def cav(ini):
    return f'<div style="width: 40px; height: 40px; flex: none; border-radius: 12px; background: #15171c; color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 600">{ini}</div>'

TOP = lambda t, right='': f'<header class="hdr"><h1 class="ttl mx" style="padding-left: 8px">{t}</h1>{right}</header>'

# 30 Mis comunidades
screen('Comunidades.dc.html', 'Mis comunidades', TOP('Comunidades', ib('search', 'Buscar')), f'''
    {card(row(cav('BM'), 'Builders Madrid', '1.284 miembros · 27 sin leer', href='Comunidad.dc.html') + row(cav('EA'), 'Estudio Arce', '4 miembros · al día') + row(cav('LV'), 'Lectores de Vallecas', '86 miembros · silenciada'))}
    {sec('Unirse')}
    {card(row('link', 'Tengo un enlace de invitación', 'Pégalo o escanea el QR') + row('users', 'Invitaciones recibidas', '1 pendiente', right='<span style="min-width: 22px; height: 22px; padding: 0 7px; box-sizing: border-box; border-radius: 11px; background: #15171c; color: #ffffff; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center">1</span>'))}
    {note('lock', 'Las comunidades se cifran de extremo a extremo. No hay un buscador público: se entra con una invitación.')}''', bar('Crear una comunidad'))

# 31 Crear comunidad
screen('ComunidadCrear.dc.html', 'Crear una comunidad', header('Nueva comunidad', 'Paso 1 de 2'), f'''
    <div style="display: flex; gap: 4px" aria-hidden="true"><span style="flex: 1; height: 4px; border-radius: 2px; background: #15171c"></span><span style="flex: 1; height: 4px; border-radius: 2px; background: #e4e7ec"></span></div>
    <div style="display: flex; align-items: center; gap: 14px; padding: 8px 0"><button type="button" aria-label="Elegir imagen" style="width: 64px; height: 64px; flex: none; border: 1.5px dashed #a3a9b4; border-radius: 16px; background: #ffffff; display: flex; align-items: center; justify-content: center; cursor: pointer">{svg(P['image'], '#475061', 22)}</button><p class="t2 mx">[FUNCIÓN PROPUESTA] Imagen opcional. Hoy la comunidad lleva un mosaico hecho con su nombre.</p></div>
    <div class="card pad" style="display: flex; flex-direction: column; gap: 12px">
      <div><label for="n" class="lab">Nombre</label><input id="n" class="fld" value="Lectores de Vallecas"></div>
      <div><label for="d" class="lab">Descripción</label><textarea id="d" rows="2" class="fld" style="height: auto; padding: 10px 12px; resize: none" placeholder="De qué va, en una o dos frases"></textarea></div>
    </div>
    {sec('¿Quién puede unirse?')}
    {radios([('Privada', 'No aparece en ninguna lista. Solo entra quien tenga tu enlace de invitación', True), ('Pública', 'Aparece en Descubrir. Cualquiera con el enlace puede unirse y leer las publicaciones nuevas', False)], '¿Quién puede unirse?')}
    <div class="note">{svg(P['users'], '#475061', 16, '2')}<span>Para aprobar a cada persona antes de que entre, actívalo después de crearla en Gestionar › Moderación y modo lento.</span></div>''', bar('Continuar', 'Paso 2: el primer canal y un mensaje de bienvenida.'))

# 32 Ajustes de la comunidad (ola 43: lo que hace Gestionar; lo demás, [FUNCIÓN PROPUESTA])
screen('ComunidadAjustes.dc.html', 'Ajustes de la comunidad', header('Gestionar', 'Builders Madrid · Tu rol: Administrador'), f'''
    {card(row('flag', 'Publicaciones fijadas') + row('users', 'Miembros', None, right='<span class="t2" style="flex: 0 1 auto; max-width: 45%; text-align: right">1.284 · 3 en administración</span>' + CHEV, href='ComunidadMiembros.dc.html') + row('link', 'Invitar'))}
    {sec('Administración')}
    {card(row('edit', 'Nombre y descripción') + row('chat', 'Canales', None, right='<span class="t2" style="flex: none">4</span>' + CHEV) + row('shield', 'Permisos') + row('timer', 'Moderación y modo lento', None, right='<span class="t2" style="flex: none">30 segundos</span>' + CHEV) + row('lock', 'Privacidad y descubrimiento', None, right='<span class="t2" style="flex: none">Privada</span>' + CHEV) + row('code', 'Estadísticas'))}
    {card(row('trash', 'Borrar esta comunidad'))}
    {note('users', '[FUNCIÓN PROPUESTA] Imagen, denuncias abiertas (123), tamaño máximo de archivos y caducidad del enlace: hoy no existen.')}''')

# 33 Miembros y roles
def member(ini, name, role, you=False):
    r = f'<span class="t3" style="flex: none">{role}</span>' if role else ''
    return row(av(ini), name + (' · tú' if you else ''), None, right=r + CHEV)

screen('ComunidadMiembros.dc.html', 'Miembros y roles', header('Miembros', 'Builders Madrid'), f'''
    {searchbox('q', 'Buscar miembros', white=True)}
    {sec('Administración · 3')}
    {card(member('LR', 'Tú', 'Propietario') + member('HG', 'Hugo Gil', 'Administrador') + member('LN', 'Lena Novak', 'Moderador'))}
    {sec('Miembros · 3')}
    {card(member('SR', 'Sara Ruiz', 'Miembro') + member('PB', 'Pablo Blanco', 'Miembro') + member('NU', 'Nuria Úbeda', 'Miembro'))}
    {note('shield', 'Los roles deciden quién modera. Ningún rol, tampoco el de propietario, puede leer los chats privados de los miembros.')}
    {note('users', '[FUNCIÓN PROPUESTA] Silenciar a un miembro durante 24 h: hoy no existe.')}''')

# 34 Solicitudes de entrada
def req(ini, name, who):
    return f'<div class="row" style="align-items: flex-start; padding: 14px 16px">{av(ini)}<div class="mx"><p class="t1 ell">{name}</p><p class="t3">{who}</p><div style="margin-top: 10px; display: flex; gap: 8px"><button type="button" class="bp" style="height: 36px; font-size: 13px; width: auto; padding: 0 14px">Aceptar</button><button type="button" class="bs bc">Rechazar</button></div></div></div>'

screen('ComunidadSolicitudes.dc.html', 'Solicitudes de entrada', header('Solicitudes de entrada', 'Builders Madrid · 5'), f'''
    {card(req('OM', 'Óscar Méndez', 'Persona verificada · invitado por Hugo Gil') + req('JP', '@jpastor', 'Sin verificar · llegó por el enlace público') + req('CF', 'Clara Fuentes', 'Persona verificada · en 2 comunidades contigo'))}
    {note('users', 'Al aceptar, la persona entra en la comunidad y recibe las publicaciones anteriores cifradas para ella.')}''',
       '<div class="bar" style="display: flex; gap: 8px"><button type="button" class="bs" style="flex: 1; height: 48px">Rechazar las 5</button><button type="button" class="bp" style="flex: 1">Aceptar verificadas</button></div>')

# 35 Moderación
def report(ini, who, why, quote, when):
    return f'''<div class="card pad">
      <div style="display: flex; align-items: center; gap: 10px">{av(ini, 32)}<p class="t1s mx ell">{who}</p><span class="t3">{when}</span></div>
      <p class="t3" style="margin-top: 8px">Denunciado por {why}</p>
      <p class="t2" style="margin-top: 6px; padding: 10px 12px; border-radius: 10px; background: #f7f8fa; color: #15171c">{quote}</p>
      <div style="margin-top: 12px; display: flex; gap: 8px; flex-wrap: wrap"><button type="button" class="bs bc">Mantener</button><button type="button" class="bs bc bd">Borrar</button><button type="button" class="bs bc">Silenciar 24 h</button></div>
    </div>'''

screen('ComunidadModeracion.dc.html', 'Moderación', header('Moderación', 'Builders Madrid'), f'''
    {seg(['Abiertas · 2', 'Resueltas'])}
    {report('PG', 'Promo Global', 'spam · 4 personas', 'Gana un 30 % diario con nuestro bot de inversión. Escríbeme por privado.', '20:02')}
    {report('UX', '@nuevo_8841', 'insultos · 1 persona', '[Mensaje denunciado, visible solo para moderación]', 'Ayer')}
    {note('flag', 'Solo la moderación ve el mensaje denunciado. Quien denuncia no se muestra a la persona denunciada.')}''')

# 36 Mensajes dentro de un canal
B_IN = 'align-self: flex-start; max-width: 82%; background: #ffffff; border: 1px solid #e4e7ec; border-radius: 16px 16px 16px 6px; padding: 10px 14px; font-size: 15px; line-height: 22px'
B_OUT = 'align-self: flex-end; max-width: 82%; background: #15171c; color: #ffffff; border-radius: 16px 16px 6px 16px; padding: 10px 14px; font-size: 15px; line-height: 22px'
NAME = 'display: block; font-size: 12.5px; line-height: 17px; font-weight: 600; color: #475061; margin-bottom: 2px'
screen('ComunidadTema.dc.html', 'Mensajes de un canal', header('Noir y contratos', 'Builders Madrid · 214 en el canal', right=ib('more', 'Opciones del canal')), f'''
    <div class="note" style="background: #ffffff; border: 1px solid #e4e7ec">{svg(P['mega'], '#475061', 16, '2')}<span><strong style="font-weight: 600; color: #15171c">Fijado:</strong> antes de preguntar, mirad la guía de errores frecuentes.</span></div>
    <div style="{B_IN}"><span style="{NAME}">Hugo Gil</span>El error venía del orden de las notas. Si las insertas antes de nullificar, falla la prueba.</div>
    <div style="{B_IN}"><span style="{NAME}">Lena Novak</span>¿Lo añades a la guía?</div>
    <div style="{B_OUT}">Yo lo añado esta noche.</div>
    <a href="#" style="align-self: flex-start; display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 10px; background: #ffffff; border: 1px solid #e4e7ec; text-decoration: none">{svg(P['reply'], '#475061', 16, '2')}<span style="font-size: 13px; font-weight: 600">6 respuestas</span><span class="t3">· última hace 5 min</span></a>
    <div style="flex: 1"></div>''',
       f'''<div class="bar" style="padding-top: 8px; display: flex; gap: 8px"><label for="m" class="sr">Mensaje en Noir y contratos</label><input id="m" class="fld" placeholder="Mensaje en Noir y contratos" style="flex: 1; border-radius: 22px; background: #f7f8fa; border-color: #e4e7ec"><button type="button" aria-label="Enviar" style="width: 44px; height: 44px; flex: none; border: 0; border-radius: 22px; background: #15171c; display: flex; align-items: center; justify-content: center; cursor: pointer">{svg(P['send'], '#ffffff', 18, '2')}</button></div>''')
print('C ok')
