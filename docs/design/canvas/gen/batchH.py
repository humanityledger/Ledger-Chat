from chatkit import *
from batch1 import LOGO
from batchB import ring, chat_row

def web(name, title, inner, wide=480):
    """A public web page at 1440 × 900: logo bar and one centred card. Fluid."""
    desktop(name, title, f'''<div style="width: 100%; display: flex; flex-direction: column">
    <header style="height: 72px; padding: 0 32px; display: flex; align-items: center; gap: 10px; background: #ffffff; border-bottom: 1px solid #e4e7ec">{LOGO}<span class="t1s">Ledger Chat</span><span class="mx"></span><a href="Estado.dc.html" class="lk" style="font-size: 14px; font-weight: 500; padding: 0 8px">Estado</a><span style="width: 8px"></span><a href="Ayuda.dc.html" class="lk" style="font-size: 14px; font-weight: 500; padding: 0 8px">Ayuda</a></header>
    <main style="flex: 1; display: flex; align-items: center; justify-content: center; padding: 48px 24px"><div style="width: 100%; max-width: {wide}px; display: flex; flex-direction: column; gap: 16px">{inner}</div></main>
  </div>''')

# Entrar
web('Connect.dc.html', 'Entrar en Ledger Chat', f'''
  <div class="card" style="padding: 32px; display: flex; flex-direction: column; gap: 20px">
    <div><h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Entrar en Ledger Chat</h1><p class="t2" style="margin-top: 8px; font-size: 15px; line-height: 22px">Tu cuenta vive en tus dispositivos. Elige cómo entrar.</p></div>
    <button type="button" class="bp" style="display: flex; align-items: center; justify-content: center; gap: 10px">{svg(P['key'], '#ffffff', 20)}Entrar con tu llave de acceso</button>
    <button type="button" class="bs" style="height: 48px; width: 100%; display: flex; align-items: center; justify-content: center; gap: 10px">{svg(P['lock'], size=20)}Entrar con una wallet de Ethereum</button>
    <div style="display: flex; align-items: center; gap: 12px" aria-hidden="true"><span style="flex: 1; height: 1px; background: #e4e7ec"></span><span class="t3">o</span><span style="flex: 1; height: 1px; background: #e4e7ec"></span></div>
    <a href="EnlazarEscanear.dc.html" class="bs" style="height: 48px; display: flex; align-items: center; justify-content: center; gap: 10px; text-decoration: none">{svg(P['qr'], size=20)}Enlazar desde tu teléfono</a>
  </div>
  {note('shield', 'No pedimos correo, teléfono ni contraseña. Nada de lo que hagas aquí se publica en ninguna red.')}
  <p class="help" style="margin: 0">¿Es tu primera vez? <a href="Main.dc.html" style="font-weight: 600">Crear una cuenta</a></p>''')

# Prueba humana del mosaico (interactiva)
page('Mosaico.dc.html', 'Prueba humana del mosaico', f'''<div class="scr">
  {header('Prueba humana', 'Paso 1 de 2 · sin servicios de terceros')}
  <div class="body">
    <div><p class="t1s">Toca los 4 cuadrados con el mismo avatar que este</p><div style="margin-top: 10px; display: flex; align-items: center; gap: 12px"><span style="width: 48px; height: 48px; border-radius: 12px; background: #15171c; display: flex; align-items: center; justify-content: center">{svg(P['user'], '#ddab3d', 26, '2')}</span><span class="t2">{{{{count}}}} de 4</span></div></div>
    <div role="group" aria-label="Mosaico de 100 cuadrados" style="display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); gap: 3px">
      <sc-for list="{{{{cells}}}}" as="c" hint-placeholder-count="100"><button type="button" aria-label="{{{{c.label}}}}" aria-pressed="{{{{c.on}}}}" onClick="{{{{c.tap}}}}" style="aspect-ratio: 1 / 1; border: {{{{c.ring}}}}; border-radius: 6px; background: {{{{c.bg}}}}; padding: 0; cursor: pointer; display: flex; align-items: center; justify-content: center"><span style="width: 45%; height: 45%; border-radius: {{{{c.shape}}}}; background: {{{{c.fg}}}}"></span></button></sc-for>
    </div>
    {note('lock', 'Tu teléfono envía el recorrido del dedo para que nuestro servidor lo compruebe. No usamos servicios externos y no lo guardamos.')}
  </div>
  <div class="bar"><button type="button" class="bp" aria-disabled="{{{{ctaDisabled}}}}" style="opacity: {{{{ctaOpacity}}}}">Continuar</button><button type="button" class="bt" style="width: 100%; margin-top: 4px" onClick="{{{{reset}}}}">Otro mosaico</button></div>
</div>''', script='''  constructor(p) { super(p); this.state = { on: {} }; }
  renderVals() {
    const target = new Set([12, 37, 58, 84]);
    const shapes = ['50%', '2px', '50% 50% 2px 2px', '2px 50%'];
    const tones = ['#c9ced6', '#727a88', '#3d424b', '#a3a9b4'];
    const on = this.state.on;
    const count = Object.keys(on).filter((k) => on[k]).length;
    return {
      count: String(count),
      ctaOpacity: count === 4 ? '1' : '0.4', ctaDisabled: count === 4 ? 'false' : 'true',
      reset: () => this.setState({ on: {} }),
      cells: Array.from({ length: 100 }, (_, i) => {
        const t = target.has(i);
        const sel = !!on[i];
        const h = (i * 17 + 5) % 4;
        return {
          label: 'Cuadrado ' + (i + 1), on: sel ? 'true' : 'false',
          bg: sel ? '#15171c' : (t ? '#15171c' : '#f2f4f7'),
          fg: t ? '#ddab3d' : tones[h], shape: t ? '50%' : shapes[h],
          ring: sel ? '2px solid #ddab3d' : '0',
          tap: () => this.setState((s) => ({ on: { ...s.on, [i]: !s.on[i] } })),
        };
      }),
    };
  }''')

# Acceso a la beta
web('BetaAcceso.dc.html', 'Acceso a la beta', f'''
  <div class="card" style="padding: 32px; display: flex; flex-direction: column; gap: 16px">
    <h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Ledger Chat está en beta cerrada</h1>
    <p class="t2" style="font-size: 15px; line-height: 22px">Hasta el 31 de diciembre de 2026 también se puede entrar con una wallet de Ethereum, sin la marca de persona verificada. Los pagos privados son solo para personas invitadas, con límites.</p>
    {card(row(None, 'Mensajes y llamadas', right=status('ok', 'Abierto'), href=None) + row(None, 'Comunidades', right=status('ok', 'Abierto'), href=None) + row(None, 'Pagos privados', right=status('warn', 'Con invitación'), href=None))}
    <div><label for="code" class="lab">Código de invitación</label><input id="code" class="fld" placeholder="Pégalo aquí"></div>
    <button type="button" class="bp">Entrar en la beta de pagos</button>
    <a href="#" class="lk" style="font-size: 14px; font-weight: 500">No tengo código: pedir una invitación</a>
  </div>''', 520)

web('OtraPestana.dc.html', 'Abierto en otra pestaña', f'''
  <div class="card" style="padding: 32px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 12px">
    <span class="ico" style="width: 56px; height: 56px; border-radius: 16px">{svg(P['laptop'], size=26)}</span>
    <h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Ledger Chat ya está abierto en otra pestaña</h1>
    <p class="t2" style="font-size: 15px; line-height: 22px">Para que tus mensajes no se crucen, solo una pestaña puede usar tu cuenta a la vez.</p>
    <button type="button" class="bp" style="margin-top: 8px">Usar esta pestaña</button>
    <p class="t3">La otra pestaña se quedará en pausa. No se pierde nada.</p>
  </div>''')

page('Revocado.dc.html', 'Dispositivo desconectado', f'''<div class="scr" style="background: #ffffff">
  <div class="body" style="justify-content: center; align-items: center; text-align: center; gap: 12px; padding: 32px">
    <span class="ico" style="width: 64px; height: 64px; border-radius: 18px">{svg(P['ban'], size=28)}</span>
    <h1 style="margin: 8px 0 0; font-size: 24px; line-height: 30px; font-weight: 600">Este dispositivo se ha desconectado</h1>
    <p class="t2" style="font-size: 15px; line-height: 22px">Se desconectó desde tu iPhone el 13 dic a las 21:40. Ya no recibe mensajes nuevos.</p>
    <p class="t2">Los chats descargados siguen aquí. Si no fuiste tú, entra en tu teléfono y revisa Ajustes › Dispositivos.</p>
  </div>
  <div class="bar" style="border-top: 0"><button type="button" class="bp">Borrar los datos de este dispositivo</button><button type="button" class="bt" style="width: 100%; margin-top: 4px">Enlazarlo de nuevo</button></div>
</div>''')

web('Mantenimiento.dc.html', 'Mantenimiento', f'''
  <div class="card" style="padding: 32px; display: flex; flex-direction: column; gap: 12px">
    <h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Mantenimiento programado</h1>
    <p class="t2" style="font-size: 15px; line-height: 22px">De [HORA DE INICIO] a [HORA DE FIN] (hora de Madrid). Tus mensajes y tus fondos no se tocan.</p>
    {card(row(None, 'Mensajes ya descargados', right=status('ok', 'Disponibles'), href=None) + row(None, 'Enviar y recibir', right=status('warn', 'En pausa'), href=None))}
    <p class="t3">Sigue el avance en ledgerchat.org/status.</p>
  </div>''')

# Nuevo dispositivo: escanear
page('EnlazarEscanear.dc.html', 'Nuevo dispositivo: escanear', f'''<div class="scr" style="background: #15171c">
  <header class="hdr" style="background: #15171c; border-bottom-color: #2b2f38"><button type="button" class="ib" aria-label="Cerrar">{svg('<path d="M6 6l12 12M18 6L6 18"></path>', '#ffffff', 20, '2')}</button><h1 class="ttl mx" style="color: #ffffff">Enlazar este dispositivo</h1></header>
  <div style="flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px; padding: 24px">
    <div style="position: relative; width: 260px; height: 260px; border-radius: 24px; background: #2b2f38" role="img" aria-label="Visor de la cámara">
      {''.join(f'<span style="position: absolute; {p}; width: 36px; height: 36px; border-color: #ffffff; border-style: solid; border-width: {b}; border-radius: {r}"></span>' for p, b, r in [('left: 16px; top: 16px', '3px 0 0 3px', '10px 0 0 0'), ('right: 16px; top: 16px', '3px 3px 0 0', '0 10px 0 0'), ('left: 16px; bottom: 16px', '0 0 3px 3px', '0 0 0 10px'), ('right: 16px; bottom: 16px', '0 3px 3px 0', '0 0 10px 0')])}
    </div>
    <p style="margin: 0; font-size: 15px; line-height: 22px; color: #f2f4f7; text-align: center">En tu otro móvil u ordenador: Ajustes › Dispositivos vinculados › Mostrar el código.</p>
  </div>
  <div class="bar" style="background: #1d2026; border-top-color: #2b2f38"><p style="margin: 0; font-size: 13px; line-height: 19px; color: #c9ced6">El otro dispositivo te pedirá confirmar y este creará su propia llave de acceso con Face ID, tu huella o el bloqueo de pantalla.</p></div>
</div>''')

# Aprobar un dispositivo nuevo
screen('EnlazarAprobar.dc.html', 'Aprobar un dispositivo nuevo', header('Aprobar un dispositivo'), f'''
    <div class="card pad" style="display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px"><span class="ico" style="width: 56px; height: 56px; border-radius: 16px">{svg(P['laptop'], size=26)}</span><p class="t1s" style="font-size: 17px">MacBook · Safari</p><p class="t3">Pedido ahora mismo</p></div>
    <p class="sec">Comprueba que coincide</p>
    <div class="card pad" style="text-align: center"><p style="margin: 0; font-size: 28px; line-height: 34px; font-weight: 600; letter-spacing: 0.16em; font-variant-numeric: tabular-nums">7KQ2M-X9D4R</p><p class="t3" style="margin-top: 6px">El mismo código aparece en el otro dispositivo</p></div>
    {note('alert', 'Quien tenga ese dispositivo abrirá tu cuenta, tus mensajes y tus saldos. ¿El código es distinto o no eres tú? Pulsa No soy yo.')}''',
       '<div class="bar" style="display: flex; flex-direction: column; gap: 8px"><button type="button" class="bp">Confirmar con tu passkey</button><button type="button" class="bs" style="width: 100%; height: 48px">No soy yo</button></div>')

# Sincronización del primer arranque (escritorio)
def srow(name, pct, word):
    return f'<div class="row"><span class="t1 mx">{name}</span><span style="width: 160px; flex: none" class="bar6"><div style="width: {pct}%"></div></span><span class="t3" style="width: 96px; text-align: right">{word}</span></div>'
web('SyncInicial.dc.html', 'Sincronización del primer arranque', f'''
  <div class="card" style="padding: 32px; display: flex; flex-direction: column; gap: 16px">
    <h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Preparando tus chats en este ordenador</h1>
    <p class="t2" style="font-size: 15px; line-height: 22px">Todo se descifra aquí, en este dispositivo. Puedes empezar a escribir: lo que falte va llegando.</p>
    <div style="display: flex; justify-content: space-between"><span style="font-size: 13px; font-weight: 600">18 de 26 chats</span><span class="t3">Unos 40 s</span></div>
    <div class="bar6"><div style="width: 69%"></div></div>
    {card(srow('Chats', 100, 'Listos') + srow('Comunidades', 60, '3 de 5') + srow('Archivos recientes', 20, 'Bajo demanda'))}
  </div>''', 560)

# Copia de seguridad del historial
screen('CopiaHistorial.dc.html', 'Copia de seguridad del historial', header('Copia del historial'), f'''
    <div class="card pad"><p class="t1s">Un archivo cifrado con tu frase</p><p class="t2" style="margin-top: 4px">Contiene los mensajes y chats que guarda este dispositivo. No incluye tus claves ni tus sesiones, y no se sube a ningún sitio.</p></div>
    <div class="card pad" style="display: flex; flex-direction: column; gap: 12px">
      <div><label for="p1" class="lab">Frase para cifrar la copia</label><input id="p1" class="fld" type="password" value="••••••••••••••"></div>
      <div><label for="p2" class="lab">Repite la frase</label><input id="p2" class="fld" type="password" value="••••••••••••••"></div>
      <p class="t3">Sin la frase nadie puede abrir el archivo, tampoco nosotros. Si la olvidas, la copia no se puede recuperar.</p>
    </div>
    {card(row('archive', 'Restaurar una copia', 'Se suma a lo que ya tienes; nunca borra nada'))}''', bar('Descargar la copia'))

# Lista de chats en escritorio
LIST_ROWS = [('SR', 'Sara Ruiz', 'Perfecto, gracias.', '10:53', 0), ('EA', 'Estudio Arce', 'Nuria: planos-finales.zip', '10:12', 3), ('BM', 'Builders Madrid', 'Lena: ¿alguien va al hackathon?', '09:51', 24), ('MV', 'Marc Vidal', 'Nos vemos el viernes', 'Ayer', 0), ('IA', 'Irene Alonso', 'Nota de voz · 0:41', 'Ayer', 0), ('LV', 'Lectores de Vallecas', 'Clara: la próxima, en enero', 'Lun', 0), ('NP', 'Notas privadas', 'Lista de la obra', 'Lun', 0)]
def dlist_rows(active=None):
    out = ''
    for ini, n, l, t, u in LIST_ROWS:
        badge = f'<span style="min-width: 20px; height: 20px; padding: 0 6px; box-sizing: border-box; border-radius: 10px; background: #15171c; color: #ffffff; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center">{u}</span>' if u else ''
        bg = '#f2f4f7' if n == active else 'transparent'
        out += f'<a href="ConversacionEscritorio.dc.html" style="display: flex; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 12px; background: {bg}; text-decoration: none; color: #15171c">{av(ini, 44)}<div class="mx"><div style="display: flex; justify-content: space-between; gap: 8px"><span class="t1s ell" style="font-size: 14.5px">{n}</span><span class="t3" style="flex: none">{t}</span></div><div style="display: flex; gap: 8px; align-items: center"><p class="t2 ell mx">{l}</p>{badge}</div></div></a>'
    return out
desktop('EscritorioLista.dc.html', 'Lista de chats en escritorio', rail() + f'''<section aria-label="Chats" style="flex: 1 1 300px; max-width: 400px; box-sizing: border-box; background: #ffffff; border-right: 1px solid #e4e7ec; padding: 16px 8px">
    <div style="padding: 0 8px 12px; display: flex; flex-direction: column; gap: 12px"><div style="display: flex; align-items: center"><h1 class="ttl mx">Chats</h1>{ib('edit', 'Nuevo chat')}</div>{searchbox('q', 'Buscar')}{seg(['Todos', 'No leídos · 2', 'Grupos', 'Comunidades'])}</div>
    <div style="display: flex; flex-direction: column; gap: 2px">{dlist_rows()}</div>
  </section>
  <main style="flex: 999 1 480px; display: flex; align-items: center; justify-content: center; padding: 48px">
    <div style="max-width: 420px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 12px">{LOGO.replace('width="32" height="32"', 'width="64" height="64"')}<p class="ttl" style="margin-top: 8px">Elige un chat</p><p class="t2" style="font-size: 15px; line-height: 22px">Tus mensajes se descifran en este ordenador. Atajos: Ctrl + K para buscar, Ctrl + / para ver todos.</p><a href="Atajos.dc.html" class="lk" style="font-size: 14px">Ver todos los atajos</a></div>
  </main>''')

# Filtros
TOP = lambda t, right='': f'<header class="hdr"><h1 class="ttl mx" style="padding-left: 8px">{t}</h1>{right}</header>'
screen('ChatsFiltros.dc.html', 'Filtros de la lista de chats', TOP('Chats', ib('search', 'Buscar') + ib('edit', 'Nuevo chat')), f'''
    <div style="display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none">{''.join(f'<button type="button" aria-pressed="{"true" if i == 1 else "false"}" style="height: 36px; padding: 0 14px; flex: none; border-radius: 18px; border: 1px solid {"#15171c" if i == 1 else "#e4e7ec"}; background: {"#15171c" if i == 1 else "#ffffff"}; color: {"#ffffff" if i == 1 else "#15171c"}; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer">{l}</button>' for i, l in enumerate(['Todos', 'No leídos · 2', 'Grupos', 'Comunidades', 'Pagos']))}</div>
    {card(chat_row('EA', 'Estudio Arce', 'Nuria: planos-finales.zip', '10:12', 3) + chat_row('BM', 'Builders Madrid', 'Lena: ¿alguien va al hackathon?', '09:51', 24))}
    <p class="t3" style="text-align: center">Solo los chats con mensajes sin leer.</p>
    <button type="button" class="bt" style="align-self: center; color: #15171c; font-weight: 600">Marcar todo como leído</button>''')

# Acciones al deslizar
SW = f'<div data-swipe style="position: relative; overflow: hidden; border-top: 1px solid #eceef2"><div style="position: absolute; inset: 0; display: flex; justify-content: flex-end"><button type="button" style="width: 80px; border: 0; background: #475061; color: #ffffff; font: inherit; font-size: 12.5px; font-weight: 600; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px">{svg(P["bell"], "#ffffff", 18)}Silenciar</button><button type="button" style="width: 80px; border: 0; background: #15171c; color: #ffffff; font: inherit; font-size: 12.5px; font-weight: 600; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px">{svg(P["archive"], "#ffffff", 18)}Archivar</button></div><div style="position: relative; transform: translateX(-160px); background: #ffffff">{chat_row("MV", "Marc Vidal", "Nos vemos el viernes", "Ayer").replace(chr(60) + "a href", chr(60) + "a style=" + chr(34) + "border-top: 0" + chr(34) + " href", 1)}</div></div>'
screen('ChatsDeslizar.dc.html', 'Acciones al deslizar', TOP('Chats', ib('search', 'Buscar') + ib('edit', 'Nuevo chat')), f'''
    <div class="card">{chat_row('SR', 'Sara Ruiz', 'Perfecto, gracias.', '10:53')}{SW}{chat_row('IA', 'Irene Alonso', 'Nota de voz · 0:41', 'Ayer')}</div>
    {note('chat', 'Desliza a la izquierda para archivar, silenciar o borrar; a la derecha, para fijar o marcar como leído. Archivar, silenciar y fijar se pueden deshacer durante 4 segundos; borrar pregunta antes.')}''')

screen('ChatsArchivados.dc.html', 'Chats archivados', header('Archivados', '3 chats'), f'''
    {card(chat_row('LV', 'Lectores de Vallecas', 'Clara: la próxima, en enero', '2 dic') + chat_row('PB', 'Pablo Blanco', 'Gracias por todo', '28 nov') + chat_row('CF', 'Clara Fuentes', 'Te escribo por los planos', '12 nov'))}
    {card(toggle_row('Mantener archivados', 'Si lo quitas, vuelven a la lista al recibir un mensaje', True))}''')

# Búsqueda global en escritorio
def gres(icon, t, s):
    return f'<a href="#" class="row" style="border-top: 1px solid #eceef2"><div class="ico">{svg(P[icon])}</div><div class="mx"><p class="t1 ell">{t}</p><p class="t3 ell">{s}</p></div></a>'
desktop('BusquedaGlobal.dc.html', 'Búsqueda global', rail() + f'''<main style="flex: 999 1 480px; padding: 32px; display: flex; justify-content: center">
    <div style="width: 100%; max-width: 760px; display: flex; flex-direction: column; gap: 16px">
      <h1 class="sr">Buscar en Ledger Chat</h1>
      {searchbox('g', 'Buscar en chats, mensajes y archivos', True).replace('placeholder="Buscar en chats, mensajes y archivos"', 'placeholder="Buscar en chats, mensajes y archivos" value="planos"')}
      <div style="display: flex; gap: 8px">{''.join(f'<button type="button" class="bs bc" style="{"background: #15171c; color: #ffffff; border-color: #15171c" if i == 0 else ""}">{l}</button>' for i, l in enumerate(['Todo', 'Chats', 'Mensajes', 'Archivos']))}</div>
      <p class="sec" style="margin: 0">Chats</p>
      <div class="card">{gres('users', 'Planos del local', 'Grupo · Archivado').replace('border-top: 1px solid #eceef2', 'border-top: 0')}</div>
      <p class="sec" style="margin: 0">Mensajes · 6</p>
      <div class="card">{(gres('chat', 'Sara Ruiz', 'Lo miro esta noche y te digo sobre los planos.') + gres('chat', 'Hugo Martín', 'Tú: ¿te paso los planos por aquí o por correo?') + gres('chat', 'Nuria Úbeda', 'Mañana os enseño los planos.')).replace('border-top: 1px solid #eceef2', 'border-top: 0', 1)}</div>
      <p class="sec" style="margin: 0">Archivos · 2</p>
      <div class="card">{(gres('file', 'planos-finales.zip', 'Estudio Arce · 1,2 GB · 11 dic') + gres('file', 'planos-planta-baja.pdf', 'Tú · 3,1 MB · 2 dic')).replace('border-top: 1px solid #eceef2', 'border-top: 0', 1)}</div>
      <p class="t3">Se busca en este dispositivo: en el nombre de tus chats, en el último mensaje de cada uno y en los mensajes de los chats que abriste hace poco. Nada de lo que escribes sale de aquí.</p>
    </div>
  </main>''')

# Lista vacía
page('ChatsVacio.dc.html', 'Primer uso: lista vacía', f'''<div class="scr">
  {TOP('Chats', ib('edit', 'Nuevo chat'))}
  <div class="body" style="align-items: center; justify-content: center; text-align: center; gap: 12px; padding: 32px">
    {LOGO.replace('width="32" height="32"', 'width="72" height="72"')}
    <p class="t1s" style="font-size: 20px; line-height: 26px; margin-top: 8px">Aún no tienes chats</p>
    <p class="t2" style="font-size: 15px; line-height: 22px">Comparte tu nombre de usuario o tu código para que te escriban, o busca a alguien.</p>
    <div style="width: 100%; display: flex; flex-direction: column; gap: 8px; margin-top: 12px"><a href="SolicitudEnviar.dc.html" class="bp" style="display: flex; align-items: center; justify-content: center; text-decoration: none">Buscar a alguien</a><a href="ContactoQR.dc.html" class="bs" style="height: 48px; display: flex; align-items: center; justify-content: center; text-decoration: none">Enseñar mi código</a></div>
    <p class="t3" style="margin-top: 8px">@lucia.romero</p>
  </div>
</div>''')

# Novedades
def news(date, title, text):
    return f'<div class="card pad"><p class="t3">{date}</p><p class="t1s" style="margin-top: 2px">{title}</p><p class="t2" style="margin-top: 4px">{text}</p></div>'
screen('Novedades.dc.html', 'Novedades', header('Novedades'), f'''
    {news('[FECHA]', 'Compartir desde otras apps', 'Con la app instalada en Android, Ledger Chat aparece en el menú Compartir. Lo compartido se queda en tu teléfono hasta que lo añades a un mensaje.')}
    {news('[FECHA]', 'Versión mínima para pagar', 'Si una pestaña se queda con una versión antigua, te pedirá recargar antes de un pago nuevo. Retirar sigue funcionando.')}
    {news('3 dic', 'Nuevo logo', 'Dos burbujas, la tuya y la de la otra persona. Donde se cruzan, lo que compartís.')}
    <a href="#" class="lk" style="align-self: center; font-size: 14px">Ver todo el historial de cambios</a>''')

# Escáner universal (049). Ola 80: solo lo que reconoce el escáner del chat (lib/scan/chatScan.ts): contactos y dispositivos.
page('Escaner.dc.html', 'Escáner universal', f'''<div class="scr" style="background: #15171c">
  <header class="hdr" style="background: #15171c; border-bottom-color: #2b2f38"><button type="button" class="ib" aria-label="Cerrar">{svg('<path d="M6 6l12 12M18 6L6 18"></path>', '#ffffff', 20, '2')}</button><h1 class="ttl mx" style="color: #ffffff">Escanear</h1>{ib('image', 'Elegir una imagen', '#ffffff')}</header>
  <div style="flex: 1; display: flex; align-items: center; justify-content: center; padding: 24px"><div style="width: 280px; height: 280px; border-radius: 24px; border: 2px solid rgba(255,255,255,0.7); box-sizing: border-box" role="img" aria-label="Visor de la cámara"></div></div>
  <div style="flex: none; padding: 16px 16px 28px; background: #1d2026; border-radius: 16px 16px 0 0">
    <p style="margin: 0 0 12px; font-size: 13px; line-height: 19px; color: #c9ced6">Reconoce:</p>
    <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px">{''.join(f'<div style="display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 12px; background: #2b2f38; color: #f2f4f7; font-size: 13px">{svg(P[i], "#f2f4f7", 16)}{l}</div>' for i, l in [('user', 'Contactos'), ('device', 'Dispositivos')])}</div>
    <p style="margin: 12px 0 0; font-size: 12.5px; line-height: 17px; color: #a3a9b4">Escanea un código de Ledger Chat o el código de dirección de cualquier cartera para iniciar un chat y guardar el contacto, o el código que aparece en tu ordenador para iniciar sesión allí. La imagen se lee en este dispositivo y no se guarda.</p>
  </div>
</div>''')

# Atajos de teclado (escritorio)
def keyrow(keys, what):
    k = ''.join(f'<kbd style="display: inline-flex; align-items: center; height: 26px; padding: 0 8px; border-radius: 6px; border: 1px solid #d0d5dd; background: #f7f8fa; font: inherit; font-size: 12.5px; font-weight: 600">{x}</kbd>' for x in keys)
    return f'<div class="row"><span class="t1 mx">{what}</span><span style="display: flex; gap: 4px">{k}</span></div>'
desktop('Atajos.dc.html', 'Atajos de teclado', rail('set') + f'''<main style="flex: 999 1 480px; padding: 48px 32px; display: flex; justify-content: center">
    <div style="width: 100%; max-width: 880px; display: flex; flex-direction: column; gap: 16px">
      <h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Atajos de teclado</h1>
      <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px">
        <div>{sec('Navegar', True)}<div class="card" style="margin-top: 12px">{keyrow(['Ctrl', 'K'], 'Buscar') + keyrow(['Ctrl', 'N'], 'Chat nuevo') + keyrow(['Alt', '↑'], 'Chat anterior') + keyrow(['Alt', '↓'], 'Chat siguiente') + keyrow(['Esc'], 'Cerrar panel')}</div></div>
        <div>{sec('Escribir', True)}<div class="card" style="margin-top: 12px">{keyrow(['Intro'], 'Enviar') + keyrow(['Mayús', 'Intro'], 'Nueva línea') + keyrow(['↑'], 'Editar el último mensaje') + keyrow(['Ctrl', 'Mayús', 'M'], 'Silenciar el micrófono') + keyrow(['Ctrl', '/'], 'Ver los atajos')}</div></div>
      </div>
      <p class="t3">En Mac, Ctrl es ⌘.</p>
    </div>
  </main>''')
print('H ok')
