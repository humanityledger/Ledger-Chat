from chatkit import *

READ = svg('<path d="M2 12l5 5L18 6M9 15l2 2L22 6"></path>', '#ffffff', 14, '2.2')
SENT = svg('<path d="M5 12l5 5L20 7"></path>', '#a3a9b4', 14, '2.2')
CLOCK = svg(P['clock'], '#a3a9b4', 13, '2')

def tile(icon, label):
    return f'<button type="button" onClick="{{{{closeSheet}}}}" style="display: flex; flex-direction: column; align-items: center; gap: 8px; border: 0; background: transparent; font: inherit; color: #15171c; cursor: pointer"><span style="width: 56px; height: 56px; border-radius: 16px; background: #f2f4f7; display: flex; align-items: center; justify-content: center">{svg(P[icon], size=24)}</span><span style="font-size: 13px; font-weight: 500">{label}</span></button>'

page('Movimiento.dc.html', 'Sistema de movimiento', f'''<div class="scr">
  <div style="position: relative; flex: 1; display: flex; flex-direction: column; min-height: 0">
  {chat_header('Sara Ruiz', 'Prueba los botones')}
  <div class="body" style="gap: 8px; overflow: hidden; justify-content: flex-end">
    {bin_('¿Te va bien quedar el jueves para revisar el contrato?', '10:40')}
    <sc-for list="{{{{msgs}}}}" as="m" hint-placeholder-count="1">
      <div class="mRise" style="{OUT}">{{{{m.text}}}}<span style="display: flex; justify-content: flex-end; align-items: center; gap: 4px; margin-top: 2px; font-size: 12px; line-height: 16px; color: #a3a9b4">{{{{m.time}}}}
        <sc-if value="{{{{m.queued}}}}" hint-placeholder-val="{{{{false}}}}"><span class="mTick" role="img" aria-label="Enviando">{CLOCK}</span></sc-if>
        <sc-if value="{{{{m.sent}}}}" hint-placeholder-val="{{{{false}}}}"><span class="mTick" role="img" aria-label="Entregado">{SENT}</span></sc-if>
        <sc-if value="{{{{m.read}}}}" hint-placeholder-val="{{{{true}}}}"><span class="mTick" role="img" aria-label="Leído">{READ}</span></sc-if>
      </span></div>
      <sc-if value="{{{{m.reacted}}}}" hint-placeholder-val="{{{{false}}}}"><div style="align-self: flex-end; margin-top: -4px"><span class="mPop" style="display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 8px; border-radius: 12px; background: #ffffff; border: 1px solid #e4e7ec; font-size: 12.5px">👍<span style="font-weight: 600; color: #475061">1</span></span></div></sc-if>
    </sc-for>
    <div style="display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px">
      <button type="button" class="bs bc" onClick="{{{{send}}}}">Enviar un mensaje</button>
      <button type="button" class="bs bc" onClick="{{{{react}}}}">Reaccionar</button>
      <button type="button" class="bs bc" onClick="{{{{openSheet}}}}">Abrir adjuntos</button>
      <button type="button" class="bs bc" onClick="{{{{copy}}}}">Copiar</button>
    </div>
    <p class="t3">Enviar: el mensaje sube 10 px y aparece en 180 ms; el reloj pasa a entregado y a leído. Reaccionar: la reacción crece en 200 ms. Hoja: sube en 200 ms sobre un fondo que se oscurece en 160 ms. Con «reducir movimiento» todo aparece sin animar.</p>
  </div>
  {composer()}
  <sc-if value="{{{{sheetOpen}}}}" hint-placeholder-val="{{{{false}}}}">
    <button type="button" class="mFade" aria-label="Cerrar" onClick="{{{{closeSheet}}}}" style="position: absolute; inset: 0; border: 0; background: rgba(21,23,28,0.45); cursor: pointer"></button>
    <div class="mSheet" role="dialog" aria-label="Adjuntar" style="position: absolute; left: 0; right: 0; bottom: 0; background: #ffffff; border-radius: 16px 16px 0 0; padding: 0 16px 28px">
      <div style="width: 36px; height: 4px; border-radius: 2px; background: #c9ced6; margin: 8px auto 4px" aria-hidden="true"></div>
      <h2 class="ttl" style="margin: 8px 0 16px">Adjuntar</h2>
      <div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px 8px">{tile('image', 'Galería')}{tile('video', 'Cámara')}{tile('file', 'Archivo')}{tile('lock', 'Pago')}</div>
    </div>
  </sc-if>
  <sc-if value="{{{{toast}}}}" hint-placeholder-val="{{{{false}}}}">
    <div class="mFade" role="status" style="position: absolute; left: 16px; right: 16px; bottom: 96px; height: 48px; border-radius: 12px; background: #15171c; color: #ffffff; display: flex; align-items: center; gap: 10px; padding: 0 16px; font-size: 14px">{svg(P['check'], '#ffffff', 16, '2.2')}Mensaje copiado</div>
  </sc-if>
  </div>
</div>''', script='''  constructor(p) {
    super(p);
    this.state = { msgs: [{ id: 0, text: 'Sí, el jueves a las 10 me va bien.', time: '10:42', st: 'read', reacted: false }], sheetOpen: false, toast: false };
    this.timers = [];
  }
  componentWillUnmount() { this.timers.forEach(clearTimeout); }
  later(ms, fn) { this.timers.push(setTimeout(fn, ms)); }
  setSt(id, st) { this.setState((s) => ({ msgs: s.msgs.map((m) => (m.id === id ? { ...m, st } : m)) })); }
  renderVals() {
    const texts = ['Te paso el borrador esta noche.', 'Llevo los planos impresos.', 'Perfecto, hasta el jueves.'];
    return {
      msgs: this.state.msgs.map((m) => ({ ...m, queued: m.st === 'queued', sent: m.st === 'sent', read: m.st === 'read' })),
      sheetOpen: this.state.sheetOpen, toast: this.state.toast,
      send: () => {
        const id = Date.now();
        const text = texts[this.state.msgs.length % texts.length];
        this.setState((s) => ({ msgs: [...s.msgs, { id, text, time: '10:5' + (s.msgs.length % 10), st: 'queued', reacted: false }] }));
        this.later(600, () => this.setSt(id, 'sent'));
        this.later(1400, () => this.setSt(id, 'read'));
      },
      react: () => this.setState((s) => ({ msgs: s.msgs.map((m, i) => (i === s.msgs.length - 1 ? { ...m, reacted: !m.reacted } : m)) })),
      openSheet: () => this.setState({ sheetOpen: true }),
      closeSheet: () => this.setState({ sheetOpen: false }),
      copy: () => { this.setState({ toast: true }); this.later(4000, () => this.setState({ toast: false })); },
    };
  }''')
print('motion ok')
