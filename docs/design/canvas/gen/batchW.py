from chatkit import *

AMT = lambda a, unit='cUSDC', size=34: f'<p style="margin: 0; font-size: {size}px; line-height: {int(size * 1.2)}px; font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: -0.01em">{a} <span style="font-size: {int(size * 0.5)}px; font-weight: 500; color: #5b606b">{unit}</span></p>'

def wcard(balance='124,50', small=False):
    seal = '<span role="img" aria-label="Persona verificada" style="display: inline-flex; vertical-align: -2px; margin-left: 6px">' + svg(P['check'], '#ddab3d', 14, '2.4') + '</span>'
    return f'''<div style="position: relative; border-radius: 20px; background: #15171c; color: #ffffff; padding: 20px; box-sizing: border-box; {'' if small else 'aspect-ratio: 1.586 / 1;'} display: flex; flex-direction: column; justify-content: space-between">
      <div><p style="margin: 0; font-size: 12.5px; line-height: 17px; color: #a3a9b4">Saldo privado</p><p style="margin: 4px 0 0; font-size: 32px; line-height: 38px; font-weight: 600; font-variant-numeric: tabular-nums">{balance} <span style="font-size: 15px; color: #c9ced6">cUSDC</span></p></div>
      <div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 12px"><div><p style="margin: 0; font-size: 14px; font-weight: 600">Lucía Romero{seal}</p><p style="margin: 2px 0 0; font-size: 12px; color: #a3a9b4; font-variant-numeric: tabular-nums">0x2f9a…c41e · Aztec</p></div><span style="font-size: 12px; color: #a3a9b4">Beta</span></div>
    </div>'''

def act4():
    return '<div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px">' + ''.join(f'<a href="{h}" class="card" style="display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px 4px; text-decoration: none; color: #15171c">{svg(P[i], size=20)}<span style="font-size: 12.5px; font-weight: 500">{l}</span></a>' for i, l, h in [('send', 'Enviar', 'PagoEnviar.dc.html'), ('in', 'Recibir', 'WalletRecibir.dc.html'), ('reply', 'Solicitar', 'PagoSolicitar.dc.html'), ('db', 'Depositar', 'WalletDepositar.dc.html')]) + '</div>'

def tx(icon, who, what, amt, sign, when, color='#15171c'):
    return f'<a href="PagoDetalle.dc.html" class="row">{av(''.join(w[0] for w in who.split()[:2]).upper()) if icon is None else "<div class=\"ico\">" + svg(P[icon]) + "</div>"}<div class="mx"><p class="t1">{who}</p><p class="t3">{what}</p></div><div style="text-align: right; flex: none"><p class="t1s" style="color: {color}; font-variant-numeric: tabular-nums">{sign}{amt}</p><p class="t3">{when}</p></div></a>'

TXS = (tx(None, 'Sara Ruiz', 'Enviado · cena del jueves', '25,00', '−', 'Hoy') + tx(None, 'Marc Vidal', 'Recibido', '40,00', '+', 'Ayer', '#1f7a3d')
       + tx('lock', 'Acuerdo con Estudio Arce', 'En garantía hasta el 20 dic', '100,00', '', '11 dic') + tx('db', 'Depósito desde Ethereum', 'Completado', '60,00', '+', '2 dic', '#1f7a3d'))

# Inicio de la wallet (móvil)
screen('WalletInicio.dc.html', 'Inicio de la wallet', header('Wallet', 'Red Aztec · beta'), f'''
    {wcard()}
    {act4()}
    <p class="sec">Actividad</p>
    <div class="card">{TXS}</div>
    {note('shield', 'No custodiamos tu dinero: las claves están en tus dispositivos. Los importes solo los ves tú y la otra persona.')}''')

# Wallet en escritorio
desktop('WalletEscritorio.dc.html', 'Wallet en escritorio', rail('wallet') + f'''<main style="flex: 999 1 480px; padding: 32px; display: flex; justify-content: center">
    <div style="width: 100%; max-width: 1080px; display: flex; flex-wrap: wrap; gap: 24px; align-content: flex-start">
      <h1 class="ttl" style="width: 100%; font-size: 24px; line-height: 30px">Wallet</h1>
      <div style="flex: 1 1 340px; max-width: 420px; display: flex; flex-direction: column; gap: 16px">{wcard()}{act4()}
        <div class="card">{row('lock', 'Saldo público', '0,00 cUSDC · visible en la red', href='WalletSaldos.dc.html') + row('alert', 'Comisiones', '0,42 AZTEC para comisiones') + row('shield', 'Seguridad de la wallet', href='WalletSeguridad.dc.html')}</div>
      </div>
      <div style="flex: 999 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 12px">
        <div style="display: flex; align-items: center; justify-content: space-between"><p class="sec" style="margin: 0">Actividad</p><a href="WalletActividad.dc.html" class="lk" style="font-size: 14px; margin: -8px 0">Ver todo</a></div>
        <div class="card">{TXS}</div>
        <div class="card pad"><p class="t1s">Límites de la beta</p><div style="margin-top: 10px; display: flex; justify-content: space-between"><span class="t2">Usado este mes</span><span class="t2" style="color: #15171c; font-variant-numeric: tabular-nums">165 de [LÍMITE MENSUAL] cUSDC</span></div><div class="bar6" style="margin-top: 8px"><div style="width: 33%"></div></div><p class="t3" style="margin-top: 8px">Hasta [LÍMITE POR PAGO] cUSDC por pago. <a href="WalletLimites.dc.html" style="font-weight: 600">Por qué hay límites</a></p></div>
      </div>
    </div>
  </main>''')

# Crear la wallet privada
screen('WalletCrear.dc.html', 'Crear la wallet privada', header('Wallet privada'), f'''
    <div><h2 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Tu wallet privada</h2><p class="t2" style="margin-top: 8px; font-size: 15px; line-height: 22px">Se crea en este dispositivo a partir de tu llave de acceso. Nadie más tiene las claves, tampoco nosotros.</p></div>
    <div class="card">{row('key', 'Protegida con tu llave de acceso', 'Face ID o huella para cada pago', right='', href=None) + row('eye', 'Importes privados', 'Solo los ves tú y la otra persona', right='', href=None) + row('alert', 'Red en fase alfa', 'Aztec puede tener fallos graves; usa importes pequeños', right='', href=None)}</div>
    <label style="display: flex; gap: 12px; align-items: flex-start; padding: 14px 16px; background: #ffffff; border: 1px solid #e4e7ec; border-radius: 12px; font-size: 14px; line-height: 20px"><input type="checkbox" style="width: 20px; height: 20px; margin: 0; flex: none; accent-color: #15171c">He leído los riesgos de la beta y entiendo que puedo perder lo que envíe.</label>''', bar('Crear la wallet', 'Tarda unos segundos: se genera en tu teléfono.'))

# Enviar un pago en un chat
KEYS = ''.join(f'<button type="button" style="height: 52px; border: 0; border-radius: 12px; background: transparent; font: inherit; font-size: 22px; font-weight: 500; color: #15171c; cursor: pointer">{k}</button>' for k in ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫'])
page('PagoEnviar.dc.html', 'Enviar un pago en un chat', f'''<div class="scr" style="background: #ffffff">
  {header('Pagar a Sara Ruiz', 'Persona verificada')}
  <div class="body" style="align-items: center; gap: 8px; padding-top: 32px">
    {AMT('25,00', 'cUSDC', 44)}
    <p class="t3">Saldo privado: 124,50 cUSDC · máximo [LÍMITE POR PAGO] por pago</p>
    <div style="margin-top: 12px; width: 100%"><label for="c" class="lab">Concepto (opcional, solo lo veis los dos)</label><input id="c" class="fld" value="Cena del jueves"></div>
    <div style="flex: 1"></div>
    <div style="width: 100%; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px">{KEYS}</div>
  </div>
  <div class="bar" style="border-top: 0"><a href="PagoRevisar.dc.html" class="bp" style="display: flex; align-items: center; justify-content: center; text-decoration: none">Revisar el pago</a></div>
</div>''')

# Revisar antes de enviar
def li(text, ok=True):
    return f'<li style="display: flex; gap: 8px; align-items: flex-start; font-size: 13.5px; line-height: 19px; color: #15171c">{svg(P["lock"] if ok else P["eye"], "#1f7a3d" if ok else "#9a3412", 16, "2")}<span>{text}</span></li>'
screen('PagoRevisar.dc.html', 'Revisar antes de enviar', header('Revisar el pago'), f'''
    <div class="card pad" style="text-align: center">{AMT('25,00')}<p class="t2" style="margin-top: 6px">a Sara Ruiz · «Cena del jueves»</p></div>
    <div class="card pad"><p class="t1s">Privado</p><ul style="margin: 8px 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px">{li('El importe')}{li('Que Sara es quien lo recibe')}{li('Tu saldo privado antes y después')}</ul></div>
    <div class="card pad"><p class="t1s">Público en la red</p><ul style="margin: 8px 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px">{li('Que tu cuenta de Aztec envió una transacción, y cuándo', False)}{li('La comisión de red que paga tu cuenta', False)}{li('El identificador de la transacción, que el chat os muestra a los dos', False)}</ul></div>
    <div class="note">{svg(P['alert'], '#475061', 16, '2')}<span>Comisión de red: se paga en Fee Juice desde tu cuenta. Máximo: [COMISIÓN MÁXIMA LEÍDA DE LA RED].</span></div>''', bar('Enviar en privado', 'Te pediremos Face ID. Un pago enviado no se puede deshacer.'))

# Enviando: prueba en curso
page('PagoProbando.dc.html', 'Enviando: prueba en curso', f'''<div class="scr" style="background: #ffffff">
  <div class="body" style="justify-content: center; align-items: center; text-align: center; gap: 12px; padding: 32px">
    <h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Preparando tu pago</h1>
    <p class="t2" style="font-size: 15px; line-height: 22px">Tu teléfono está generando la prueba que mantiene el pago privado. La prueba y tus datos no salen de aquí.</p>
    <div class="card" style="width: 100%; text-align: left; margin-top: 12px">{row(None, 'Leer tu saldo privado', right=status('ok', 'Hecho'), href=None) + row(None, 'Generar la prueba', right=status('muted', '0:21'), href=None) + row(None, 'Enviar a la red', right='<span class="t3">Después</span>', href=None)}</div>
    <p class="t3">Suele tardar entre [TIEMPO TÍPICO]. Mantén la app abierta. Todavía no se ha enviado nada.</p>
  </div>
  <div class="bar" style="border-top: 0"><button type="button" class="bs" style="width: 100%; height: 48px">Cancelar</button></div>
</div>''')

# Pago enviado
page('PagoEnviado.dc.html', 'Pago enviado', f'''<div class="scr" style="background: #ffffff">
  <div class="body" style="justify-content: center; align-items: center; text-align: center; gap: 12px; padding: 32px">
    <span class="mPop" style="width: 64px; height: 64px; border-radius: 32px; background: #15171c; display: flex; align-items: center; justify-content: center">{svg(P['check'], '#ffffff', 30, '2.4')}</span>
    <h1 style="margin: 8px 0 0; font-size: 24px; line-height: 30px; font-weight: 600">Pago enviado</h1>
    {AMT('25,00')}
    <p class="t2" style="font-size: 15px; line-height: 22px">Sara lo verá en vuestro chat cuando la red lo confirme.</p>
    <div class="card" style="width: 100%; text-align: left">{row(None, 'Estado', right=status('ok', 'En un bloque'), href=None) + row(None, 'Comisión', right='<span class="t2" style="flex: none">0,0031 AZTEC</span>', href=None) + row('link', 'Ver la transacción', '0x8c1f…72ad')}</div>
  </div>
  <div class="bar" style="border-top: 0"><button type="button" class="bp">Volver al chat</button></div>
</div>''')

# Pago fallido
page('PagoFallido.dc.html', 'Pago fallido', f'''<div class="scr" style="background: #ffffff">
  <div class="body" style="justify-content: center; align-items: center; text-align: center; gap: 12px; padding: 32px">
    <span style="width: 64px; height: 64px; border-radius: 32px; background: #fdecec; display: flex; align-items: center; justify-content: center">{svg(P['x'], '#b42318', 30, '2')}</span>
    <h1 style="margin: 8px 0 0; font-size: 24px; line-height: 30px; font-weight: 600">No se envió nada</h1>
    <p class="t2" style="font-size: 15px; line-height: 22px">Tu cuenta no tiene Fee Juice para pagar la comisión de red. Tu saldo de 124,50 cUSDC está intacto.</p>
    <div class="card" style="width: 100%; text-align: left">{row('db', 'Añadir Fee Juice', 'Desde Ethereum o desde otra wallet de Aztec') + row('link', 'Pedir un enlace de comisión', 'Un contacto paga la comisión por ti', href='#')}</div>
  </div>
  <div class="bar" style="border-top: 0"><button type="button" class="bp">Volver a intentarlo</button></div>
</div>''')

# Solicitar un pago
screen('PagoSolicitar.dc.html', 'Solicitar un pago', header('Solicitar un pago', 'A Marc Vidal'), f'''
    <div class="card pad" style="text-align: center">{AMT('40,00')}<p class="t3" style="margin-top: 6px">Toca para cambiar el importe</p></div>
    <div><label for="c" class="lab">Concepto</label><input id="c" class="fld" value="Entradas del concierto"></div>
    {card(row('timer', 'Caduca', 'En 7 días') + toggle_row('Permitir pagar una parte', None, False))}
    {note('lock', 'La solicitud viaja cifrada por vuestro chat. Marc decide si paga; nada se cobra solo.')}''', bar('Enviar la solicitud'))

# Tarjetas en el chat
PCARD = f'''<div style="align-self: flex-end; width: 260px; border-radius: 16px 16px 6px 16px; background: #15171c; color: #ffffff; padding: 14px; box-sizing: border-box">
    <div style="display: flex; align-items: center; gap: 8px">{svg(P['lock'], '#c9ced6', 16, '2')}<span style="font-size: 12.5px; color: #c9ced6">Pago privado</span></div>
    <p style="margin: 8px 0 0; font-size: 26px; line-height: 32px; font-weight: 600; font-variant-numeric: tabular-nums">25,00 <span style="font-size: 14px; color: #c9ced6">cUSDC</span></p>
    <p style="margin: 2px 0 0; font-size: 13px; color: #c9ced6">Cena del jueves</p>
    <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #2b2f38; display: flex; justify-content: space-between; align-items: center"><span class="st" style="color: #7ee2a8">{svg(P['check'], '#7ee2a8', 16, '2.2')}Confirmado</span><span style="font-size: 12px; color: #a3a9b4">10:58</span></div>
  </div>'''
RCARD = f'''<div style="align-self: flex-start; width: 260px; border-radius: 16px 16px 16px 6px; background: #ffffff; border: 1px solid #e4e7ec; padding: 14px; box-sizing: border-box">
    <div style="display: flex; align-items: center; gap: 8px">{svg(P['reply'], '#475061', 16, '2')}<span style="font-size: 12.5px; color: #475061">Marc te pide</span></div>
    <p style="margin: 8px 0 0; font-size: 26px; line-height: 32px; font-weight: 600; font-variant-numeric: tabular-nums">40,00 <span style="font-size: 14px; color: #5b606b">cUSDC</span></p>
    <p style="margin: 2px 0 0; font-size: 13px; color: #475061">Entradas del concierto · caduca en 7 días</p>
    <div style="margin-top: 12px; display: flex; gap: 8px"><a href="PagoRevisar.dc.html" class="bp" style="height: 40px; font-size: 14px; display: flex; align-items: center; justify-content: center; text-decoration: none; flex: 1">Pagar</a><button type="button" class="bs">Rechazar</button></div>
  </div>'''
page('PagoTarjeta.dc.html', 'Tarjeta de pago en el chat', f'''<div class="scr">
  {chat_header('Sara Ruiz', 'Persona verificada')}
  <div class="body" style="gap: 8px; justify-content: flex-end">
    {bin_('¿Me pasas lo de la cena cuando puedas?', '10:55')}
    {PCARD}
    {bin_('Recibido, gracias.', '10:59')}
    <p class="t3" style="align-self: center; text-align: center">El chat solo lleva el identificador de la transacción. El importe lo leéis cada uno desde vuestra wallet.</p>
  </div>
  {composer()}
</div>''')
page('PagoSolicitudTarjeta.dc.html', 'Tarjeta de solicitud en el chat', f'''<div class="scr">
  {chat_header('Marc Vidal', 'Persona verificada', 'MV')}
  <div class="body" style="gap: 8px; justify-content: flex-end">
    {bout('Ya tengo las entradas.', '18:02')}
    {RCARD}
    {bin_('Cuando puedas, sin prisa.', '18:03', None)}
  </div>
  {composer()}
</div>''')

# Recibir
QR = '<svg width="200" height="200" viewBox="0 0 21 21" role="img" aria-label="Código para recibir"><path fill="#15171c" d="M0 0h7v7H0zM1 1v5h5V1zM2 2h3v3H2zM14 0h7v7h-7zM15 1v5h5V1zM16 2h3v3h-3zM0 14h7v7H0zM1 15v5h5v-5zM2 16h3v3H2zM8 0h1v2H8zM10 1h2v1h-2zM8 3h3v1H8zM12 3h1v3h-1zM9 5h2v2H9zM8 8h2v1H8zM11 8h3v1h-3zM0 8h2v1H0zM3 8h3v2H3zM15 8h2v2h-2zM18 8h3v1h-3zM1 10h1v2H1zM7 10h2v2H7zM10 10h1v3h-1zM12 10h2v1h-2zM19 10h2v3h-2zM4 11h2v2H4zM13 12h4v1h-4zM8 13h2v1H8zM0 12h3v1H0zM15 14h2v2h-2zM18 14h3v1h-3zM8 15h3v2H8zM12 15h2v1h-2zM19 16h2v2h-2zM13 17h4v1h-4zM8 18h1v3H8zM10 18h2v1h-2zM14 19h3v2h-3zM10 20h3v1h-3zM18 19h1v2h-1z"></path></svg>'
screen('WalletRecibir.dc.html', 'Recibir', header('Recibir'), f'''
    <div class="card pad" style="display: flex; flex-direction: column; align-items: center; gap: 12px">{QR}<p class="t1s">@lucia.romero</p><p class="t3" style="text-align: center; word-break: break-all; font-variant-numeric: tabular-nums">0x2f9a 81c0 4d7e … 19b3 c41e</p><button type="button" class="bs bc">Copiar la dirección de Aztec</button></div>
    {note('chat', 'Lo más fácil: pide que te paguen desde vuestro chat. Así nadie tiene que copiar direcciones.')}
    {note('alert', 'Solo recibe tokens de la red Aztec. Si alguien envía desde Ethereum a esta dirección, se pierde.')}''')

# Actividad (escritorio)
def trow(date, who, concept, amt, st):
    return f'<div style="display: grid; grid-template-columns: 120px minmax(0, 1fr) minmax(0, 1fr) 140px 140px; gap: 16px; align-items: center; padding: 12px 20px; border-top: 1px solid #eceef2; font-size: 14px"><span class="t3">{date}</span><span class="ell">{who}</span><span class="ell" style="color: #475061">{concept}</span><span style="text-align: right; font-weight: 600; font-variant-numeric: tabular-nums">{amt}</span><span style="justify-self: end">{st}</span></div>'
desktop('WalletActividad.dc.html', 'Actividad de pagos', rail('wallet') + f'''<main style="flex: 999 1 480px; padding: 32px; display: flex; justify-content: center">
    <div style="width: 100%; max-width: 1080px; display: flex; flex-direction: column; gap: 16px">
      <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap"><h1 class="ttl mx" style="font-size: 24px; line-height: 30px">Actividad de pagos</h1><button type="button" class="bs bc">Exportar (cifrado)</button></div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap">{''.join(f'<button type="button" class="bs bc" style="{"background: #15171c; color: #ffffff; border-color: #15171c" if i == 0 else ""}">{l}</button>' for i, l in enumerate(['Todo', 'Enviados', 'Recibidos', 'Acuerdos', 'Depósitos']))}</div>
      <div class="card" style="overflow-x: auto"><div style="min-width: 760px">
        <div style="display: grid; grid-template-columns: 120px minmax(0, 1fr) minmax(0, 1fr) 140px 140px; gap: 16px; padding: 12px 20px; font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #5b606b"><span>Fecha</span><span>Con</span><span>Concepto</span><span style="text-align: right">Importe</span><span style="text-align: right">Estado</span></div>
        {trow('Hoy, 10:58', 'Sara Ruiz', 'Cena del jueves', '−25,00', status('ok', 'Confirmado'))}{trow('Ayer, 18:40', 'Marc Vidal', 'Entradas del concierto', '+40,00', status('ok', 'Confirmado'))}{trow('11 dic', 'Estudio Arce', 'Acuerdo: planos', '100,00', status('warn', 'En garantía'))}{trow('2 dic', 'Ethereum', 'Depósito', '+60,00', status('ok', 'Completado'))}{trow('28 nov', 'Irene Alonso', 'Libro', '−12,00', status('danger', 'No se envió'))}
      </div></div>
      <p class="t3">Los importes se leen en tu dispositivo. El chat solo lleva el identificador de cada transacción, así que ningún servidor guarda este historial.</p>
    </div>
  </main>''')

# Detalle de un pago
screen('PagoDetalle.dc.html', 'Detalle de un pago', header('Pago a Sara Ruiz'), f'''
    <div class="card pad" style="text-align: center">{AMT('25,00')}<p class="t2" style="margin-top: 6px">Cena del jueves</p><div style="margin-top: 8px">{status('ok', 'Confirmado en la red')}</div></div>
    {card(row(None, 'Fecha', right='<span class="t2" style="flex: none">Hoy, 10:58</span>', href=None) + row(None, 'Comisión', right='<span class="t2" style="flex: none">0,0031 AZTEC</span>', href=None) + row(None, 'Bloque', right='<span class="t2" style="flex: none">[NÚMERO DE BLOQUE]</span>', href=None) + row('link', 'Transacción', '0x8c1f…72ad · abrir en el explorador'))}
    {note('eye', 'En el explorador se ve que tu cuenta envió una transacción y su comisión. El importe y quién lo recibe no se ven.')}''', bar('Ir al chat', secondary='Compartir'))

# Comisión pública: consentimiento
screen('ComisionPublica.dc.html', 'Comisión pública: consentimiento', header('Pagar la comisión en público'), f'''
    <div class="warn" style="border: 1px solid #fde4c8; border-radius: 12px">{svg(P['eye'], '#9a3412', 18, '2')}<span>La comisión privada no está disponible ahora. Para enviar este pago, tu cuenta tendría que pagar la comisión de forma pública.</span></div>
    <div class="card pad"><p class="t1s">Qué cambia</p><p class="t2" style="margin-top: 4px">Se verá que tu cuenta pagó una comisión, y cuándo. El importe y quién lo recibe siguen siendo privados.</p></div>
    <div class="card pad"><p class="t1s">Esta vez y solo esta vez</p><p class="t2" style="margin-top: 4px">Te lo preguntaremos en cada pago. Nunca se cambia solo.</p></div>''',
       '<div class="bar" style="display: flex; gap: 8px"><button type="button" class="bs" style="flex: 1; height: 48px">No enviar</button><button type="button" class="bp" style="flex: 1">Pagar en público</button></div>')

# Centro de seguridad
screen('WalletSeguridad.dc.html', 'Centro de seguridad de la wallet', header('Seguridad de la wallet'), f'''
    {card(row(None, 'Pagos nuevos', right=status('ok', 'Permitidos'), href=None) + row(None, 'Red', right=status('ok', 'Aztec Alpha · comprobada'), href=None) + row(None, 'Contratos', right=status('ok', 'Coinciden con los publicados'), href=None) + row(None, 'Versión de la app', right=status('ok', 'Al día'), href=None))}
    {sec('Protección')}
    {card(toggle_row('Face ID para cada pago', None, True) + toggle_row('Avisar de pagos recibidos', None, True) + row('alert', 'Auditoría externa', 'Todavía no hay ninguna', href=None, right=''))}
    {note('shield', 'Si algo de lo de arriba deja de cumplirse, los pagos nuevos se detienen solos. Reclamar, reembolsar y retirar siguen funcionando.')}''')

# Límites de la beta
screen('WalletLimites.dc.html', 'Límites de la beta', header('Límites de la beta'), f'''
    <div class="card pad"><p class="t1s">Por qué hay límites</p><p class="t2" style="margin-top: 4px">La red de Aztec está en fase alfa y Ledger Chat no tiene todavía auditoría externa. Los límites acotan lo que podría perderse por un fallo.</p></div>
    {card(row(None, 'Por pago', right='<span class="t2" style="flex: none">[LÍMITE POR PAGO] cUSDC</span>', href=None) + row(None, 'Al mes', right='<span class="t2" style="flex: none">[LÍMITE MENSUAL] cUSDC</span>', href=None) + row(None, 'Personas en la beta de pagos', right='<span class="t2" style="flex: none">Hasta [MÁXIMO DE MIEMBROS]</span>', href=None) + row(None, 'Fin de la beta', right='<span class="t2" style="flex: none">[FECHA DE FIN DE LA BETA]</span>', href=None))}
    {note('lock', 'HLC es un token de prueba sin valor. Los pagos con valor son en cUSDC.')}''')

# Pagos nuevos en pausa
screen('PagosPausa.dc.html', 'Pagos nuevos en pausa', header('Wallet'), f'''
    <div class="card pad"><div>{status('warn', 'Pagos nuevos en pausa')}</div><p class="t1s" style="margin-top: 8px">Tu dinero no está bloqueado</p><p class="t2" style="margin-top: 4px">Hemos parado los pagos nuevos por precaución. Puedes reclamar, reembolsar, cancelar y retirar como siempre.</p></div>
    {card(row('in', 'Reclamar un acuerdo') + row('reply', 'Reembolsar') + row('db', 'Retirar a Ethereum'))}
    <a href="Estado.dc.html" class="lk" style="font-size: 14px; align-self: center">Ver qué ha pasado</a>''')

# Saldo privado y saldo público
screen('WalletSaldos.dc.html', 'Saldo privado y saldo público', header('Tus saldos'), f'''
    <div class="card pad"><p class="t3">Privado</p>{AMT('124,50', size=28)}<p class="t2" style="margin-top: 4px">Solo lo ves tú. Desde aquí se paga en los chats.</p></div>
    <div class="card pad"><p class="t3">Público</p>{AMT('0,00', size=28)}<p class="t2" style="margin-top: 4px">Visible para cualquiera en la red. Lo necesitas para retirar a Ethereum.</p></div>
    {note('eye', 'Mover dinero entre los dos saldos deja ver el importe que mueves, no lo que haces después con él.')}''', bar('Mover a tu saldo público', secondary='Ocultar'))

# Depositar desde Ethereum (escritorio)
desktop('WalletDepositar.dc.html', 'Depositar desde Ethereum', rail('wallet') + f'''<main style="flex: 999 1 480px; padding: 48px 32px; display: flex; justify-content: center">
    <div style="width: 100%; max-width: 560px; display: flex; flex-direction: column; gap: 16px">
      <h1 class="ttl" style="font-size: 24px; line-height: 30px">Depositar desde Ethereum</h1>
      <div class="card pad" style="display: flex; flex-direction: column; gap: 12px">
        <div><label for="a" class="lab">Importe</label><input id="a" class="fld" value="60,00"></div>
        <div><label for="t" class="lab">Token</label><select id="t" class="fld"><option>USDC → cUSDC</option></select></div>
        {card(row(None, 'Desde', right='<span class="t2" style="flex: none">MetaMask · 0x91c2…77fa</span>', href=None) + row(None, 'Llega a', right='<span class="t2" style="flex: none">Tu saldo privado</span>', href=None) + row(None, 'Tarda', right='<span class="t2" style="flex: none">[TIEMPO ESTIMADO]</span>', href=None))}
      </div>
      {note('eye', 'El depósito es público en Ethereum: se ve la dirección de origen y el importe. Lo que hagas después dentro de Aztec es privado.')}
      {note('alert', 'El puente de depósito usa un servicio de terceros que ve el origen, el destino y el importe. [NOMBRE DEL SERVICIO Y SU POLÍTICA]')}
      <button type="button" class="bp">Firmar en MetaMask</button>
    </div>
  </main>''')
print('W ok')
