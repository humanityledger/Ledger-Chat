from common import *
from batchA import QR

def badge_n(n):
    return f'<span style="min-width: 22px; height: 22px; padding: 0 7px; box-sizing: border-box; border-radius: 11px; background: #15171c; color: #ffffff; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center">{n}</span>'

def request(ini, name, handle, signal, preview, href='SolicitudDetalle.dc.html'):
    return f'''<a href="{href}" class="row" style="align-items: flex-start; padding: 14px 16px">{av(ini)}<div class="mx">
      <div style="display: flex; justify-content: space-between; gap: 8px"><span class="t1s ell">{name}</span><span class="t3" style="flex: none">{handle}</span></div>
      <div style="margin-top: 2px">{signal}</div>
      <p class="t2 ell" style="margin-top: 4px">{preview}</p></div></a>'''

# 44 Bandeja de solicitudes
screen('Solicitudes.dc.html', 'Solicitudes de contacto', header('Solicitudes', 'Gente que aún no es tu contacto'), f'''
    {seg(['Nuevas · 3', 'Filtradas · 12'])}
    {card(request('ÓM', 'Óscar Méndez', 'Hace 2 h', status('ok', 'Persona verificada · 2 comunidades en común'), '«Hola Lucía, soy de Builders Madrid. ¿Hablamos del hackathon?»') + request('CF', 'Clara Fuentes', 'Ayer', status('ok', 'Persona verificada'), '«Te escribo por lo de los planos de la calle Mayor.»') + request('JP', '@jpastor', 'Lun', status('muted', 'Sin verificar · cuenta de 3 días'), '«Buenas, una pregunta rápida…»'))}
    {note('shield', 'Hasta que aceptes, no sabe si has leído su mensaje y no puede llamarte ni enviarte archivos.')}''')

# 45 Detalle de una solicitud
screen('SolicitudDetalle.dc.html', 'Detalle de una solicitud', header('Solicitud'), f'''
    <div class="card pad" style="display: flex; flex-direction: column; align-items: center; text-align: center; gap: 6px">{av('ÓM', 72)}<p class="t1s" style="font-size: 17px; margin-top: 6px">Óscar Méndez</p><p class="t3">@oscar.mendez</p></div>
    {sec('Lo que sabemos')}
    {card(row(None, 'Persona verificada', right=status('ok', 'Sí'), href=None) + row(None, 'Comunidades en común', right='<span class="t2" style="flex: none">2</span>', href=None) + row(None, 'Cuenta creada', right='<span class="t2" style="flex: none">Hace 7 meses</span>', href=None))}
    {sec('Su mensaje')}
    <div class="card pad"><p class="t1" style="font-weight: 400">Hola Lucía, soy de Builders Madrid. ¿Hablamos del hackathon de enero?</p><p class="t3" style="margin-top: 6px">Los enlaces y archivos de una solicitud no se abren.</p></div>
    <div style="display: flex; gap: 8px"><button type="button" class="bs bd" style="flex: 1">Bloquear</button><button type="button" class="bs" style="flex: 1">Denunciar</button></div>''',
       bar('Aceptar', 'Al aceptar, puede escribirte, llamarte y ver si has leído.', 'Borrar'))

# 46 Añadir un contacto
screen('SolicitudEnviar.dc.html', 'Añadir un contacto', header('Añadir un contacto'), f'''
    <div><label for="u" class="lab">Nombre de usuario</label><div style="display: flex; align-items: center; gap: 4px; height: 48px; border: 1.5px solid #15171c; border-radius: 10px; padding: 0 12px; background: #ffffff"><span style="font-size: 15px; color: #5b606b">@</span><input id="u" value="sara.ru" style="flex: 1; border: 0; outline: none; font: inherit; font-size: 15px; background: transparent"></div></div>
    {card(row(av('SR'), 'Sara Ruiz', '@sara.ruiz · verificada', right='<button type="button" class="bs bc">Enviar solicitud</button>', href=None) + row(av('SR'), '@sara.rubio', 'Sin verificar', right='<button type="button" class="bs bc">Enviar solicitud</button>', href=None))}
    <p class="t3">Solo aparece quien coincide exactamente o casi. No hay directorio que se pueda recorrer.</p>
    {sec('Otras formas')}
    {card(row('qr', 'Escanear su código', href='ContactoQR.dc.html') + row('link', 'Compartir tu enlace', 'ledgerchat.org/@lucia.romero'))}''')

# 47 Mi código y escanear
screen('ContactoQR.dc.html', 'Código de contacto', header('Código de contacto'), f'''
    {seg(['Mi código', 'Escanear'])}
    <div class="card" style="padding: 24px; display: flex; flex-direction: column; align-items: center; gap: 12px">
      {av('LR', 56)}<div style="text-align: center"><p class="t1s">Lucía Romero</p><p class="t3">@lucia.romero</p></div>
      <div style="padding: 12px; border: 1px solid #e4e7ec; border-radius: 16px">{QR.replace('width="120" height="120"', 'width="196" height="196"')}</div>
    </div>
    {note('users', 'Quien lo escanee en persona queda añadido al momento, sin pasar por Solicitudes.')}''',
       '<div class="bar" style="display: flex; gap: 8px"><button type="button" class="bs" style="flex: 1; height: 48px">Restablecer código</button><button type="button" class="bp" style="flex: 1">Compartir</button></div>')

# 48 Solicitud aceptada: primer chat
screen('SolicitudAceptada.dc.html', 'Primer chat tras aceptar', header('Óscar Méndez', '@oscar.mendez'), f'''
    <div class="card pad" style="text-align: center"><p class="t1s">Has aceptado a Óscar</p><p class="t2" style="margin-top: 4px">Ahora puede escribirte y llamarte. Para comprobar que es él, comparad vuestros números de seguridad.</p><button type="button" class="bs bc" style="margin-top: 12px">Comparar números</button></div>
    <div style="align-self: flex-start; max-width: 80%; background: #ffffff; border: 1px solid #e4e7ec; border-radius: 16px 16px 16px 6px; padding: 10px 14px; font-size: 15px; line-height: 22px">Hola Lucía, soy de Builders Madrid. ¿Hablamos del hackathon de enero?</div>
    <div style="flex: 1"></div>''',
       f'''<div class="bar" style="padding-top: 8px; display: flex; gap: 8px"><label for="m" class="sr">Mensaje</label><input id="m" class="fld" placeholder="Mensaje" style="flex: 1; border-radius: 22px; background: #f7f8fa; border-color: #e4e7ec"><button type="button" aria-label="Enviar" style="width: 44px; height: 44px; flex: none; border: 0; border-radius: 22px; background: #15171c; display: flex; align-items: center; justify-content: center; cursor: pointer">{svg(P['send'], '#ffffff', 18, '2')}</button></div>''')

# 49 Solicitudes filtradas
screen('SolicitudesFiltradas.dc.html', 'Solicitudes filtradas', header('Solicitudes', 'Gente que aún no es tu contacto'), f'''
    {seg(['Nuevas · 3', 'Filtradas · 12'], 1)}
    {note('filter', 'Las hemos apartado porque las cuentas son nuevas, no están verificadas o muchas personas las han denunciado. No recibes avisos de ellas.')}
    {card(request('PG', 'Promo Global', 'Hoy', status('danger', 'Denunciada por 31 personas'), '[Contenido oculto]') + request('X4', '@crypto_x4', 'Ayer', status('muted', 'Cuenta de 1 día · sin verificar'), '«Oportunidad única, escríbeme…»') + request('ML', '@m.lopez', 'Mar', status('muted', 'Sin verificar'), '«Hola, nos conocimos en el evento…»'))}
    <p class="t3" style="text-align: center">Se borran solas pasados [PLAZO].</p>''', bar('Borrar las 12', secondary='Ajustes'))
print('E ok')
