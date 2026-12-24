from common import page, header, svg, status, P

chev = svg(P['chev'], '#727a88', 18, '2')

RADIO_LOOP = '''<sc-for list="{{%s}}" as="r" hint-placeholder-count="3"><button type="button" role="radio" aria-checked="{{r.aria}}" onClick="{{r.pick}}" class="ch" style="border-top: {{r.border}}"><span class="rd" style="border: {{r.ring}}"></span><span class="mx"><span class="t1" style="display: block">{{r.label}}</span><span class="t3" style="display: block">{{r.hint}}</span></span>%s</button></sc-for>'''
RADIO_JS = "{ label, hint, border: i ? '1px solid #eceef2' : '0', aria: sel ? 'true' : 'false', ring: sel ? '6px solid #15171c' : '2px solid #a3a9b4', pick: () => this.setState({ %s: id }) }"
SWITCH_ROW = '''<sc-for list="{{toggles}}" as="t" hint-placeholder-count="3"><div class="row" style="border-top: {{t.border}}"><p class="t1 mx">{{t.label}}</p><button type="button" role="switch" class="sw" aria-checked="{{t.aria}}" aria-label="{{t.label}}" onClick="{{t.flip}}" style="background: {{t.track}}; justify-content: {{t.side}}"><span></span></button></div></sc-for>'''

# 11 Privacidad
page('Privacidad.dc.html', 'Privacidad granular', f'''<div class="scr">
  {header('Privacidad')}
  <div class="body">
    <p class="sec" style="margin-top: 0">Quién puede escribirte</p>
    <div class="card" role="radiogroup" aria-label="Quién puede escribirte">{RADIO_LOOP % ('who', '')}</div>
    <p class="sec">Lo que ven los demás</p>
    <div class="card">{SWITCH_ROW}</div>
    <p class="sec">Lo que ve nuestro servidor</p>
    <div class="card">
      <div class="row" style="align-items: flex-start; padding: 12px 16px">{status('ok', 'Nunca')}<p class="t2 mx">El texto de tus mensajes, tus archivos y tus llamadas.</p></div>
      <div class="row" style="align-items: flex-start; padding: 12px 16px">{status('off', 'Sí')}<p class="t2 mx">Tu nombre de usuario, cuándo te conectas y tu IP, para frenar abusos. Se borra a los [PLAZO].</p></div>
      <a href="#" class="row"><span class="t1 mx">Ver la lista completa</span>{chev}</a>
    </div>
  </div>
</div>''', script='''  constructor(p) { super(p); this.state = { who: 'user', read: false, typing: true, links: false }; }
  renderVals() {
    const s = this.state;
    const who = [['user', 'Quien tenga tu usuario', 'Los desconocidos llegan a Solicitudes'], ['contacts', 'Solo tus contactos', 'El resto no puede escribirte'], ['verified', 'Solo personas verificadas', 'Frena las cuentas creadas en masa']];
    const tg = [['read', 'Confirmaciones de lectura'], ['typing', 'Aviso de «escribiendo»'], ['links', 'Vistas previas de enlaces']];
    return {
      who: who.map(([id, label, hint], i) => { const sel = s.who === id; return ''' + RADIO_JS % 'who' + '''; }),
      toggles: tg.map(([id, label], i) => { const on = s[id]; return { label, border: i ? '1px solid #eceef2' : '0', aria: on ? 'true' : 'false', track: on ? '#15171c' : '#d0d5dd', side: on ? 'flex-end' : 'flex-start', flip: () => this.setState({ [id]: !on }) }; }),
    };
  }''')

# 12 Verificación sin pasaporte
def step(mark, title, text, extra=''):
    return f'<div class="row" style="align-items: flex-start; padding: 14px 16px">{mark}<div class="mx"><p class="t1s">{title}</p><p class="t2" style="margin-top: 2px">{text}</p>{extra}</div></div>'

DONE = f'<span style="width: 28px; height: 28px; flex: none; border-radius: 14px; background: #15171c; display: flex; align-items: center; justify-content: center">{svg(P["check"], "#ffffff", 14, "2.6")}</span>'
def num(n, bg, fg):
    return f'<span style="width: 28px; height: 28px; flex: none; border-radius: 14px; background: {bg}; color: {fg}; font-size: 13px; font-weight: 600; display: flex; align-items: center; justify-content: center">{n}</span>'

VOUCH = '''<div style="margin-top: 10px; display: flex; gap: 4px" role="img" aria-label="2 de 3 avales"><span style="flex: 1; height: 6px; border-radius: 3px; background: #ddab3d"></span><span style="flex: 1; height: 6px; border-radius: 3px; background: #ddab3d"></span><span style="flex: 1; height: 6px; border-radius: 3px; background: #eceef2"></span></div><p class="t3" style="margin-top: 6px">2 de 3 avales</p>'''

page('Verificacion.dc.html', 'Persona verificada sin pasaporte', f'''<div class="scr">
  {header('Persona verificada')}
  <div class="body">
    <div class="card pad" style="display: flex; gap: 16px; align-items: center">
      <div style="display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); gap: 2px; width: 100px; flex: none" role="img" aria-label="Tu mosaico de verificación"><sc-for list="{{{{cells}}}}" as="c" hint-placeholder-count="100"><span style="aspect-ratio: 1 / 1; border-radius: 1.5px; background: {{{{c}}}}"></span></sc-for></div>
      <div class="mx"><p class="t1s">Demuestra que eres una persona sin decir quién eres</p><p class="t2" style="margin-top: 4px">Nunca pedimos pasaporte, DNI ni foto.</p></div>
    </div>
    <div class="card">
      {step(DONE, 'Prueba del mosaico', 'Hecha el 2 dic, sin servicios de terceros.')}
      {step(num('2', '#fbf3df', '#7a5a12'), 'Avales de tu comunidad', 'Tres personas verificadas que te conocen confirman que eres tú. Nadie ve quién avaló a quién.', VOUCH)}
      {step(num('o', '#f2f4f7', '#475061'), 'O una cuenta veterana tuya', 'Un correo o una cuenta con años de antigüedad. Se comprueba en tu teléfono; no vemos su nombre ni su contenido.', '<button type="button" class="bs bc" style="margin-top: 10px">Elegir cuenta</button>')}
    </div>
    <div class="note">{svg(P['users'], '#475061', 16, '2')}<span>Una persona, una cuenta. Al verificarte, aparece la marca junto a tu nombre.</span></div>
  </div>
  <div class="bar"><button type="button" class="bp">Pedir el último aval</button></div>
</div>''', script='''  renderVals() {
    const tones = ['#15171c', '#3d424b', '#727a88', '#c9ced6', '#e4e7ec', '#f2f4f7'];
    const cells = Array.from({ length: 100 }, (_, i) => {
      const h = (i * 37 + (i % 7) * 11 + Math.floor(i / 10) * 5) % 23;
      return h === 3 || h === 17 ? '#ddab3d' : tones[h % tones.length];
    });
    return { cells };
  }''')

# 13 Estado del servicio
def comp(name, kind, word):
    return f'<div class="row"><span class="t1 mx">{name}</span>{status(kind, word)}</div>'

def event(time, title, text):
    return f'<div style="display: flex; gap: 12px"><span class="t3" style="width: 44px; flex: none; padding-top: 1px">{time}</span><p class="t2 mx" style="color: #15171c"><strong style="font-weight: 600">{title}</strong> {text}</p></div>'

page('Estado.dc.html', 'Estado del servicio', f'''<div class="scr">
  {header('Estado del servicio', 'Actualizado hace 1 min')}
  <div class="warn" role="status" style="align-items: center">{svg(P['reload'], '#9a3412', 18, '2')}<span class="mx">Esta página es una versión anterior. Recarga para hacer pagos nuevos.</span><button type="button" class="bs bc">Recargar</button></div>
  <div class="body">
    <div class="card pad"><p class="t1s">Los pagos nuevos están en pausa</p><p class="t2" style="margin-top: 2px">Puedes seguir reclamando, reembolsando y retirando. Tu dinero no está bloqueado.</p></div>
    <div class="card">
      {comp('Mensajes', 'ok', 'Funciona')}{comp('Llamadas', 'ok', 'Funciona')}{comp('Reclamar y retirar', 'ok', 'Funciona')}{comp('Pagos nuevos', 'warn', 'En pausa')}{comp('Red de Aztec', 'off', 'Bloques lentos')}
    </div>
    <p class="sec">Qué ha pasado</p>
    <div class="card pad" style="display: flex; flex-direction: column; gap: 12px">
      {event('21:10', 'Arreglo publicado.', 'Las páginas abiertas antes de esta hora deben recargarse para pagar.')}
      {event('19:42', 'Pausa preventiva.', 'Paramos los pagos nuevos mientras revisábamos un fallo de la app.')}
    </div>
    <div style="flex: 1"></div>
    <p class="help" style="margin: 0">También en <a href="#" style="font-weight: 600">ledgerchat.org/status</a></p>
  </div>
</div>''')

# 14 Ayuda
def art(t):
    return f'<a href="#" class="row"><span class="t1 mx">{t}</span>{chev}</a>'

page('Ayuda.dc.html', 'Ayuda y reporte de problemas', f'''<div class="scr">
  {header('Ayuda')}
  <div class="body">
    <div style="display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 12px; border-radius: 10px; background: #ffffff; border: 1px solid #e4e7ec">{svg(P['search'], '#5b606b', 16, '2')}<label for="q" class="sr">Buscar en la ayuda</label><input id="q" placeholder="¿En qué te ayudamos?" style="flex: 1; border: 0; background: transparent; font: inherit; font-size: 15px; outline: none"></div>
    <div class="card">{art('No me llegan los mensajes de alguien')}{art('Cómo enlazar el ordenador')}<a href="mailto:security@ledgerchat.org" class="row"><span class="t1 mx">Informar de un fallo de seguridad</span>{chev}</a></div>
    <p class="sec">Contar un problema</p>
    <form class="card pad" style="display: flex; flex-direction: column; gap: 16px">
      <div><label for="cat" class="lab">Qué falla</label><select id="cat" class="fld"><option>Mensajes</option><option>Llamadas</option><option>Comunidades</option><option>Cuenta y dispositivos</option><option>Otra cosa</option></select></div>
      <div><label for="d" class="lab">Qué ha pasado</label><textarea id="d" rows="2" placeholder="Qué intentabas hacer y qué viste" class="fld" style="height: auto; padding: 10px 12px; resize: none"></textarea></div>
      <div style="display: flex; gap: 12px; align-items: flex-start"><div class="mx"><p class="t1">Adjuntar datos técnicos</p><p class="t3">Versión, navegador y últimos errores de esta pestaña, sin direcciones, enlaces, números largos ni texto entre comillas. <a href="#" style="font-weight: 600">Ver qué se envía</a></p></div><button type="button" role="switch" class="sw" aria-checked="{{{{aria}}}}" aria-label="Adjuntar datos técnicos" onClick="{{{{flip}}}}" style="background: {{{{track}}}}; justify-content: {{{{side}}}}"><span></span></button></div>
    </form>
  </div>
  <div class="bar"><button type="button" class="bp">Enviar</button><p class="help">Te contestamos en tu ticket, en Soporte.</p></div>
</div>''', script='''  constructor(p) { super(p); this.state = { on: false }; }
  renderVals() {
    const on = this.state.on;
    return { aria: on ? 'true' : 'false', track: on ? '#15171c' : '#d0d5dd', side: on ? 'flex-end' : 'flex-start', flip: () => this.setState({ on: !on }) };
  }''')

# 15 Relay (wave 89: the code's truth. The app picks the relay by itself, the first that answers,
# so there is no choice to make; no latency figures (159, 181); the relay carries calls, not
# notifications (the app does not use its push yet); the fingerprint stays a proposed function.)
def relay_row(host, hint, kind, word, remove=False):
    btn = '<button type="button" class="bs" style="flex: none; height: 36px; padding: 0 12px">Quitar</button>' if remove else ''
    return f'<div class="row">{svg(P['server'], '#475061', 18, '2')}<span class="mx"><span class="t1" style="display: block">{host}</span><span class="t3" style="display: flex; flex-wrap: wrap; gap: 4px 8px">{hint}{status(kind, word)}</span></span>{btn}</div>'

page('Relay.dc.html', 'Ledger Relay propio', f'''<div class="scr">
  {header('Relay', 'Para las llamadas')}
  <div class="body">
    <div class="note">{svg(P['server'], '#475061', 16, '2')}<span>Un relay lleva tus llamadas cuando no pueden conectarse directamente, y siempre mientras «Pasar siempre por relay» está activado. Solo pasa voz y vídeo cifrados, así que no puede escucharlos, pero ve tu IP y cuándo llamas.</span></div>
    <p class="sec">Relays</p>
    <div class="card" style="flex: none">{relay_row('relay.tuorganizacion.org', 'De tu organización', 'ok', 'Listo para llamadas')}{relay_row('casa.relay.org', 'Añadido en este dispositivo', 'danger', 'No responde', True)}</div>
    <p class="t3" style="margin: 0">Las llamadas usan el que responde antes; si ninguno está listo, el de Ledger Chat.</p>
    <p class="sec">Añadir el tuyo</p>
    <div class="card pad" style="flex: none; display: flex; flex-direction: column; gap: 12px">
      <div><label for="url" class="lab">Dirección</label><input id="url" class="fld" placeholder="https://relay.tudominio.org"></div>
      <p class="t3" style="margin: 0">[FUNCIÓN PROPUESTA] Con la huella, la app comprobaría que habla con tu relay y no con otro.</p>
    </div>
    <div style="flex: 1"></div>
    <p class="help" style="margin: 0"><a href="#" style="font-weight: 600">Cómo montar un Ledger Relay</a></p>
  </div>
  <div class="bar"><button type="button" class="bp">Probar y añadir</button></div>
</div>''')
print('batch3 ok')
