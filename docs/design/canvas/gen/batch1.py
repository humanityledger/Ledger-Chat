from common import page, header, svg, status, P

LOGO = '''<svg width="32" height="32" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="lg" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#f5d57f"></stop><stop offset=".48" stop-color="#ddab3d"></stop><stop offset="1" stop-color="#b27e1b"></stop></linearGradient><clipPath id="lc"><path d="M27.0 14.5 H51.0 A12 12 0 0 1 63.0 26.5 V40.5 A12 12 0 0 1 51.0 52.5 H39.5 L26.27 62.20 Q24.5 63.5 25.25 61.43 L28.5 52.5 H27.0 A12 12 0 0 1 15.0 40.5 V26.5 A12 12 0 0 1 27.0 14.5 Z"></path></clipPath></defs><rect width="100" height="100" rx="22.37" fill="#f2f3f5"></rect><g transform="translate(50 50) scale(0.84) translate(-50 -50)"><path d="M27.0 14.5 H51.0 A12 12 0 0 1 63.0 26.5 V40.5 A12 12 0 0 1 51.0 52.5 H39.5 L26.27 62.20 Q24.5 63.5 25.25 61.43 L28.5 52.5 H27.0 A12 12 0 0 1 15.0 40.5 V26.5 A12 12 0 0 1 27.0 14.5 Z" fill="#15171c"></path><path d="M49.0 36.5 H73.0 A12 12 0 0 1 85.0 48.5 V62.5 A12 12 0 0 1 73.0 74.5 H71.5 L74.75 83.43 Q75.5 85.5 73.73 84.20 L60.5 74.5 H49.0 A12 12 0 0 1 37.0 62.5 V48.5 A12 12 0 0 1 49.0 36.5 Z" fill="#ffffff"></path><path d="M49.0 36.5 H73.0 A12 12 0 0 1 85.0 48.5 V62.5 A12 12 0 0 1 73.0 74.5 H71.5 L74.75 83.43 Q75.5 85.5 73.73 84.20 L60.5 74.5 H49.0 A12 12 0 0 1 37.0 62.5 V48.5 A12 12 0 0 1 49.0 36.5 Z" fill="url(#lg)" clip-path="url(#lc)"></path><path d="M49.0 36.5 H73.0 A12 12 0 0 1 85.0 48.5 V62.5 A12 12 0 0 1 73.0 74.5 H71.5 L74.75 83.43 Q75.5 85.5 73.73 84.20 L60.5 74.5 H49.0 A12 12 0 0 1 37.0 62.5 V48.5 A12 12 0 0 1 49.0 36.5 Z" fill="none" stroke="#15171c" stroke-width="4.6" stroke-linejoin="round"></path></g></svg>'''

chev = svg(P['chev'], '#727a88', 18, '2')

# 01 Bienvenida
def fact(icon, title, text):
    return f'<div class="row" style="align-items: flex-start; padding: 14px 16px"><div class="ico">{svg(P[icon])}</div><div class="mx"><p class="t1s">{title}</p><p class="t2" style="margin-top: 2px">{text}</p></div></div>'

page('Main.dc.html', 'Bienvenida sin asistencia', f'''<div class="scr" style="background: #ffffff">
  <div style="flex: none; height: 64px; box-sizing: border-box; padding: 0 16px; display: flex; align-items: center; justify-content: space-between">
    <div style="display: flex; align-items: center; gap: 10px">{LOGO}<span class="t1s">Ledger Chat</span></div>
    <span class="t3">Paso {{{{stepLabel}}}} de 3</span>
  </div>
  <div style="flex: none; padding: 0 16px; display: flex; gap: 4px" aria-hidden="true">
    <sc-for list="{{{{bars}}}}" as="b" hint-placeholder-count="3"><div style="flex: 1; height: 4px; border-radius: 2px; background: {{{{b.color}}}}"></div></sc-for>
  </div>
  <div class="body" style="padding-top: 32px; gap: 24px">
    <sc-if value="{{{{isStep1}}}}" hint-placeholder-val="{{{{true}}}}">
      <div><h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Mensajes y pagos privados en una sola app</h1><p class="t2" style="margin-top: 8px; font-size: 15px; line-height: 22px">Tres cosas que conviene saber antes de empezar.</p></div>
      <div class="card">
        {fact('lock', 'Solo lo leéis quienes estáis en el chat', 'Los mensajes se cifran en tu dispositivo y no podemos leerlos. Si activas las vistas previas de los avisos, su texto pasa por nuestro servidor.')}
        {fact('shield', 'Tu cuenta vive en tus dispositivos', 'No hay contraseña que podamos restablecer. Puedes añadir una llave de acceso de reserva u otro dispositivo en Ajustes → Dispositivos vinculados.')}
        {fact('alert', 'Es una beta', 'Los pagos tienen límites durante la beta y la red de Aztec está en fase alfa.')}
      </div>
    </sc-if>
    <sc-if value="{{{{isStep2}}}}" hint-placeholder-val="{{{{false}}}}">
      <div><h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Elige cómo te encuentran</h1><p class="t2" style="margin-top: 8px; font-size: 15px; line-height: 22px">Tu nombre de usuario es lo que compartes. Tu dirección no se muestra a nadie.</p></div>
      <div>
        <label for="u" class="lab">Nombre de usuario</label>
        <div style="display: flex; align-items: center; gap: 4px; height: 48px; border: 1.5px solid #15171c; border-radius: 10px; padding: 0 12px">
          <span style="font-size: 15px; color: #5b606b">@</span>
          <input id="u" value="lucia.romero" style="flex: 1; border: 0; outline: none; font: inherit; font-size: 15px; color: #15171c; background: transparent">
        </div>
        <div style="margin-top: 8px">{status('ok', 'Disponible')}</div>
      </div>
      <div class="note">{svg(P['lock'], '#475061', 16, '2')}<span>Quien no tenga tu nombre de usuario no puede escribirte, salvo que lo permitas en Privacidad.</span></div>
    </sc-if>
    <sc-if value="{{{{isStep3}}}}" hint-placeholder-val="{{{{false}}}}">
      <div><h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Deja lista la recuperación</h1><p class="t2" style="margin-top: 8px; font-size: 15px; line-height: 22px">Si pierdes este teléfono, así vuelves a entrar con tus chats.</p></div>
      <div class="card">
        <div class="row"><div class="ico">{svg(P['key'])}</div><div class="mx"><p class="t1s">Llave de acceso</p><p class="t3">Guardada en tu cuenta de Apple o Google</p></div>{status('ok', 'Creada')}</div>
        <div class="row"><div class="ico">{svg(P['laptop'])}</div><div class="mx"><p class="t1s">Un segundo dispositivo</p><p class="t3">Ordenador o tableta, con un QR</p></div><a href="Dispositivos.dc.html" class="bs bc" style="display: inline-flex; align-items: center; text-decoration: none">Enlazar</a></div>
      </div>
      <div class="note">{svg(P['alert'], '#475061', 16, '2')}<span>Puedes hacerlo luego en Ajustes › Cuenta. Hasta entonces, si pierdes el teléfono pierdes el acceso.</span></div>
    </sc-if>
  </div>
  <div class="bar" style="border-top: 0; padding-top: 0">
    <button type="button" class="bp" onClick="{{{{next}}}}">{{{{cta}}}}</button>
    <button type="button" class="bt" style="width: 100%; margin-top: 4px" onClick="{{{{back}}}}">{{{{backLabel}}}}</button>
  </div>
</div>''', script='''  constructor(p) { super(p); this.state = { step: 1 }; }
  renderVals() {
    const s = this.state.step;
    return {
      stepLabel: String(s), isStep1: s === 1, isStep2: s === 2, isStep3: s === 3,
      bars: [1, 2, 3].map((i) => ({ color: i <= s ? '#15171c' : '#e4e7ec' })),
      cta: s === 3 ? 'Entrar en Ledger Chat' : 'Continuar',
      backLabel: s === 1 ? 'Ya tengo cuenta' : 'Atrás',
      next: () => this.setState({ step: s < 3 ? s + 1 : 1 }),
      back: () => this.setState({ step: s > 1 ? s - 1 : 1 }),
    };
  }''')

# 02 Migración
def person(ini, name, text, right):
    return f'<div class="row"><div class="av">{ini}</div><div class="mx"><p class="t1">{name}</p><p class="t3 cl2">{text}</p></div>{right}</div>'

page('Migracion.dc.html', 'Cambio de red de mensajes', f'''<div class="scr">
  {header('Cambio de red de mensajes')}
  <div class="body">
    <div class="card pad">
      <p class="t1s">Ledger Chat pasa a su propia red de mensajes</p>
      <p class="t2" style="margin-top: 4px">La red que usábamos cierra. Tus chats siguen aquí. Cada contacto abre la versión nueva una vez y podéis seguir escribiéndoos.</p>
      <div style="margin-top: 16px; display: flex; justify-content: space-between; align-items: baseline"><span style="font-size: 13px; font-weight: 600">8 de 14 contactos listos</span><span class="t3">Antes de [FECHA DE CIERRE]</span></div>
      <div class="bar6" style="margin-top: 8px" role="img" aria-label="8 de 14 contactos listos"><div style="width: 57%"></div></div>
    </div>
    <p class="sec">Pendientes · 6</p>
    <div class="card">
      {person('MV', 'Marc Vidal', 'Aún no ha abierto la versión nueva', '<button type="button" class="bs bc">Avisar</button>')}
      {person('IA', 'Irene Alonso', 'Avisada hace 2 días', '<button type="button" class="bs bc">Avisar</button>')}
      {person('DK', 'Daniel Kovač', 'Usa otra app compatible', status('off', 'No podrá seguir'))}
      <a href="#" class="row"><span class="t2 mx">Ver los 3 restantes</span>{chev}</a>
    </div>
    <p class="sec">Listos · 8</p>
    <div class="card">
      <a href="#" class="row"><div class="ico">{svg(P['check'], '#1f7a3d', 20, '2.2')}</div><span class="t1 mx">8 contactos ya están en la red nueva</span>{chev}</a>
    </div>
  </div>
  <div class="bar"><button type="button" class="bp">Avisar a los 6 pendientes</button><p class="help">Se envía por el chat que ya tenéis, con un enlace.</p></div>
</div>''')

# 03 Recuperar
def option(icon, title, text):
    return f'<a href="#" class="row" style="align-items: flex-start; padding: 14px 16px"><div class="ico">{svg(P[icon])}</div><div class="mx"><p class="t1s">{title}</p><p class="t2" style="margin-top: 2px">{text}</p></div><span style="align-self: center">{chev}</span></a>'

page('Recuperar.dc.html', 'Recuperar la cuenta', f'''<div class="scr">
  <header class="hdr flat" style="background: transparent"><button type="button" class="ib" aria-label="Volver">{svg(P['back'], size=20, sw='2')}</button></header>
  <div class="body" style="padding-top: 8px; gap: 12px">
    <div style="margin-bottom: 12px"><h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Recuperar tu cuenta</h1><p class="t2" style="margin-top: 8px; font-size: 15px; line-height: 22px">Elige lo que tengas a mano. Con cualquiera de las dos recuperas tus chats y tus fondos.</p></div>
    <div class="card">
      {option('key', 'Con tu llave de acceso', 'La passkey guardada en tu cuenta de Apple o Google. Usa Face ID, huella o PIN.')}
      {option('qr', 'Desde otro dispositivo enlazado', 'En tu ordenador o tableta, abre Ajustes › Dispositivos y escanea el código.')}
    </div>
    <p class="sec">Si algo ha ido mal</p>
    <div class="card pad"><p class="t1s">Te han robado el teléfono</p><p class="t2" style="margin-top: 4px">Al entrar aquí, desconéctalo en Ajustes › Dispositivos. Dejará de recibir mensajes nuevos al momento.</p></div>
    <div class="card pad"><p class="t1s">No tienes ninguna de las dos</p><p class="t2" style="margin-top: 4px">Nadie puede recuperarla por ti, tampoco nosotros: no guardamos tus claves. Una cuenta nueva no trae los chats ni los fondos de la anterior.</p></div>
  </div>
  <div class="bar" style="background: transparent; border-top: 0; text-align: center"><a href="#" style="font-size: 14px; font-weight: 500; color: #475061">Cómo funciona la recuperación</a></div>
</div>''')

# 04 Dispositivos
QR = '<svg width="72" height="72" viewBox="0 0 21 21" role="img" aria-label="Código QR para enlazar"><path fill="#15171c" d="M0 0h7v7H0zM1 1v5h5V1zM2 2h3v3H2zM14 0h7v7h-7zM15 1v5h5V1zM16 2h3v3h-3zM0 14h7v7H0zM1 15v5h5v-5zM2 16h3v3H2zM8 0h1v2H8zM10 1h2v1h-2zM8 3h3v1H8zM12 3h1v3h-1zM9 5h2v2H9zM8 8h2v1H8zM11 8h3v1h-3zM0 8h2v1H0zM3 8h3v2H3zM15 8h2v2h-2zM18 8h3v1h-3zM1 10h1v2H1zM7 10h2v2H7zM10 10h1v3h-1zM12 10h2v1h-2zM19 10h2v3h-2zM4 11h2v2H4zM13 12h4v1h-4zM8 13h2v1H8zM0 12h3v1H0zM15 14h2v2h-2zM18 14h3v1h-3zM8 15h3v2H8zM12 15h2v1h-2zM19 16h2v2h-2zM13 17h4v1h-4zM8 18h1v3H8zM10 18h2v1h-2zM14 19h3v2h-3zM10 20h3v1h-3zM18 19h1v2h-1z"></path></svg>'
page('Dispositivos.dc.html', 'Dispositivos enlazados', f'''<div class="scr">
  {header('Dispositivos')}
  <div class="body">
    <div class="card pad" style="display: flex; gap: 16px; align-items: center">
      <div style="width: 96px; height: 96px; flex: none; border: 1px solid #e4e7ec; border-radius: 12px; display: flex; align-items: center; justify-content: center">{QR}</div>
      <div class="mx"><p class="t1s">Enlazar un dispositivo</p><p class="t2" style="margin-top: 2px">Abre ledgerchat.org en el otro dispositivo y escanea este código.</p><p class="t3" style="margin-top: 4px">Caduca en 2 min</p></div>
    </div>
    <p class="sec">Con tu cuenta · 3 de 10</p>
    <div class="card">
      <div class="row"><div class="ico">{svg(P['phone'])}</div><div class="mx"><p class="t1">iPhone</p><p class="t3">Este dispositivo</p></div>{status('ok', 'Al día')}</div>
      <div class="row"><div class="ico">{svg(P['laptop'])}</div><div class="mx"><p class="t1">MacBook · Safari</p><p class="t3">Sincronizando 12 chats</p><div class="bar6" style="margin-top: 6px; height: 4px"><div style="width: 64%; height: 4px"></div></div></div></div>
      <div class="row"><div class="ico">{svg(P['tablet'])}</div><div class="mx"><p class="t1 ell">Tableta Android</p><p class="t3">Sin conexión hace 41 días</p></div><button type="button" class="bs bc bd">Desconectar</button></div>
    </div>
    <div class="note">{svg(P['alert'], '#475061', 16, '2')}<span>Un dispositivo desconectado deja de recibir mensajes nuevos al momento. Lo que ya descargó sigue en él: bórralo allí si puedes.</span></div>
  </div>
</div>''')

# 05 Bandeja (sin conexión)
B_IN = 'align-self: flex-start; max-width: 78%; background: #ffffff; border: 1px solid #e4e7ec; border-radius: 16px 16px 16px 6px; padding: 10px 14px; font-size: 15px; line-height: 22px'
B_OUT = 'align-self: flex-end; max-width: 78%; background: #15171c; color: #ffffff; border-radius: 16px 16px 6px 16px; padding: 10px 14px; font-size: 15px; line-height: 22px'
B_Q = 'align-self: flex-end; max-width: 78%; background: #ffffff; border: 1.5px dashed #a3a9b4; border-radius: 16px 16px 6px 16px; padding: 10px 14px; font-size: 15px; line-height: 22px'
meta_q = f'<div style="margin-top: 4px; display: flex; justify-content: flex-end">{status("muted", "En cola")}</div>'
page('Bandeja.dc.html', 'Mensajes sin conexión', f'''<div class="scr">
  {header('Sara Ruiz', '@sara.ruiz')}
  <div class="warn" role="status">{svg(P['offline'], '#9a3412', 18, '2')}<span>Sin conexión. Lo que escribas se enviará solo cuando vuelva la red.</span></div>
  <div class="body" style="gap: 8px">
    <p class="t3" style="align-self: center">Hoy</p>
    <div style="{B_IN}">¿Te va bien quedar el jueves para revisar el contrato?</div>
    <div style="{B_OUT}">Sí, el jueves a las 10 me va bien.<div style="margin-top: 2px; text-align: right; font-size: 12px; color: #c9ced6">10:42 · Entregado</div></div>
    <div style="display: flex; align-items: center; gap: 10px; margin: 8px 0" aria-hidden="true"><div style="flex: 1; height: 1px; background: #e4e7ec"></div><span class="t3">Esperando conexión</span><div style="flex: 1; height: 1px; background: #e4e7ec"></div></div>
    <div style="{B_Q}">Te paso el borrador esta noche.{meta_q}</div>
    <div style="{B_Q}"><div style="display: flex; align-items: center; gap: 10px"><div class="ico" style="width: 36px; height: 36px; border-radius: 10px">{svg(P['file'], size=18)}</div><div><p class="t1" style="font-size: 14px">contrato-v3.pdf</p><p class="t3">2,4 MB · cifrado</p></div></div>{meta_q}</div>
    <div style="flex: 1"></div>
    <div class="note">{svg(P['clock'], '#475061', 16, '2')}<span><strong style="font-weight: 600; color: #15171c">2 en cola</strong> en este dispositivo. Si cierras la app, se envían al abrirla.</span></div>
  </div>
  <div class="bar" style="padding-top: 8px; display: flex; gap: 8px">
    <label for="m" class="sr">Mensaje</label>
    <input id="m" class="fld" placeholder="Mensaje" style="flex: 1; border-radius: 22px; background: #f7f8fa; border-color: #e4e7ec">
    <button type="button" aria-label="Enviar" style="width: 44px; height: 44px; flex: none; border: 0; border-radius: 22px; background: #15171c; display: flex; align-items: center; justify-content: center; cursor: pointer">{svg(P['send'], '#ffffff', 18, '2')}</button>
  </div>
</div>''')
print('batch1 ok')
