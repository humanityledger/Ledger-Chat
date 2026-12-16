from common import page, header, svg, status, P

chev = svg(P['chev'], '#727a88', 18, '2')
B_IN = 'align-self: flex-start; max-width: 80%; background: #ffffff; border: 1px solid #e4e7ec; border-radius: 16px 16px 16px 6px; padding: 10px 14px; font-size: 15px; line-height: 22px'
NAME = 'display: block; font-size: 12.5px; line-height: 17px; font-weight: 600; color: #475061; margin-bottom: 2px'

COMPOSER = f'''<div class="bar" style="padding-top: 8px; display: flex; gap: 8px">
    <button type="button" class="ib" aria-label="Adjuntar" style="background: #f2f4f7">{svg(P['plus'], size=20, sw='2')}</button>
    <label for="m" class="sr">Mensaje</label>
    <input id="m" class="fld" placeholder="Mensaje" style="flex: 1; border-radius: 22px; background: #f7f8fa; border-color: #e4e7ec">
  </div>'''

# 06 Archivo grande
page('ArchivoGrande.dc.html', 'Archivo grande reanudable', f'''<div class="scr">
  {header('Estudio Arce', '4 miembros')}
  <div class="body">
    <div style="{B_IN}"><span style="{NAME}">Pablo</span>¿Nos subes el vídeo completo de la obra?</div>
    <div class="card pad" style="align-self: flex-end; width: 304px; box-sizing: border-box; border-radius: 16px 16px 6px 16px">
      <div style="display: flex; gap: 12px; align-items: center"><div class="ico">{svg(P['video'])}</div><div class="mx"><p class="t1 ell">obra-planta-baja.mp4</p><p class="t3">212 de 486 MB · 9 de 20 partes</p></div></div>
      <div class="bar6" style="margin-top: 12px" role="img" aria-label="44 por ciento subido"><div style="width: 44%"></div></div>
      <div style="margin-top: 10px">{status('warn', 'En pausa: sin conexión')}</div>
      <p class="t2" style="margin-top: 2px">Las partes ya subidas no se repiten.</p>
      <div style="margin-top: 12px; display: flex; gap: 8px"><button type="button" class="bp" style="height: 40px; font-size: 14px; flex: 1">Reanudar</button><button type="button" class="bs">Cancelar</button></div>
    </div>
    <div class="card pad" style="align-self: flex-start; width: 304px; box-sizing: border-box; border-radius: 16px 16px 16px 6px">
      <span style="{NAME}; margin-bottom: 8px">Nuria</span>
      <div style="display: flex; gap: 12px; align-items: center"><div class="ico">{svg(P['file'])}</div><div class="mx"><p class="t1 ell">planos-finales.zip</p><p class="t3">1,2 GB · se descarga por partes</p></div></div>
      <div style="margin-top: 12px; display: flex; gap: 8px"><button type="button" class="bs" style="flex: 1">Descargar</button><button type="button" class="bs" style="flex: 1">Solo con wifi</button></div>
    </div>
    <div style="flex: 1"></div>
    <div class="note">{svg(P['lock'], '#475061', 16, '2')}<span>Cada parte se cifra en tu teléfono antes de salir. El almacenamiento solo guarda partes cifradas. Hasta 32 GB por archivo, en partes de 16 MB.</span></div>
  </div>
  {COMPOSER}
</div>''')

# 07 Archivos y enlaces
def frow(tag, name, meta):
    return f'<div class="row"><div class="ico" style="font-size: 12px; font-weight: 600; color: #3d424b">{tag}</div><div class="mx"><p class="t1 ell">{name}</p><p class="t3">{meta}</p></div></div>'

def lrow(name, meta):
    return f'<a href="#" class="row"><div class="ico">{svg(P["link"], size=18)}</div><div class="mx"><p class="t1 ell">{name}</p><p class="t3">{meta}</p></div>{chev}</a>'

page('ArchivosChat.dc.html', 'Archivos y enlaces del chat', f'''<div class="scr">
  {header('Archivos y enlaces', 'Estudio Arce')}
  <div style="flex: none; padding: 12px 16px; background: #ffffff; border-bottom: 1px solid #e4e7ec; display: flex; flex-direction: column; gap: 12px">
    <div style="display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 12px; border-radius: 10px; background: #f2f4f7">{svg(P['search'], '#5b606b', 16, '2')}<label for="q" class="sr">Buscar en este chat</label><input id="q" placeholder="Buscar por nombre o remitente" style="flex: 1; border: 0; background: transparent; font: inherit; font-size: 15px; outline: none"></div>
    <div class="seg" role="tablist">
      <sc-for list="{{{{tabs}}}}" as="t" hint-placeholder-count="3"><button type="button" role="tab" aria-selected="{{{{t.sel}}}}" onClick="{{{{t.pick}}}}" style="flex: 1; height: 36px; border: 0; border-radius: 8px; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; background: {{{{t.bg}}}}; color: {{{{t.fg}}}}; box-shadow: {{{{t.shadow}}}}">{{{{t.label}}}}</button></sc-for>
    </div>
  </div>
  <div class="body">
    <sc-if value="{{{{isMedia}}}}" hint-placeholder-val="{{{{true}}}}">
      <p class="sec" style="margin-top: 0">Diciembre</p>
      <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; border-radius: 12px; overflow: hidden">
        <sc-for list="{{{{tiles}}}}" as="m" hint-placeholder-count="12"><div style="aspect-ratio: 1 / 1; background: {{{{m.bg}}}}; display: flex; align-items: flex-end; justify-content: flex-end; padding: 6px; box-sizing: border-box"><sc-if value="{{{{m.video}}}}" hint-placeholder-val="{{{{false}}}}"><span style="font-size: 12px; font-weight: 600; color: #ffffff; background: rgba(21,23,28,0.72); padding: 2px 6px; border-radius: 6px">{{{{m.dur}}}}</span></sc-if></div></sc-for>
      </div>
    </sc-if>
    <sc-if value="{{{{isFiles}}}}" hint-placeholder-val="{{{{false}}}}">
      <div class="card">{frow('PDF', 'contrato-v3.pdf', 'Tú · 2,4 MB · 12 dic')}{frow('ZIP', 'planos-finales.zip', 'Nuria · 1,2 GB · 11 dic')}{frow('XLS', 'presupuesto-obra.xlsx', 'Pablo · 88 KB · 3 dic')}{frow('DOC', 'memoria-calidades.docx', 'Nuria · 410 KB · 28 nov')}</div>
    </sc-if>
    <sc-if value="{{{{isLinks}}}}" hint-placeholder-val="{{{{false}}}}">
      <div class="card">{lrow('catastro.gob.es', 'Pablo · 10 dic')}{lrow('ledgerchat.org/docs', 'Tú · 6 dic')}</div>
      <div class="note">{svg(P['shield'], '#475061', 16, '2')}<span>Las vistas previas las pide nuestro servidor, así esas webs no ven tu IP.</span></div>
    </sc-if>
    <div style="flex: 1"></div>
    <div class="note">{svg(P['lock'], '#475061', 16, '2')}<span style="flex: 1">Guardado cifrado en este dispositivo · 1,7 GB</span><a href="#" class="lk" style="flex: none; min-height: 32px; padding: 0 6px; margin: -6px -6px -6px 0">Liberar</a></div>
  </div>
</div>''', script='''  constructor(p) { super(p); this.state = { tab: 'media' }; }
  renderVals() {
    const tab = this.state.tab;
    const defs = [['media', 'Fotos y vídeos'], ['files', 'Archivos'], ['links', 'Enlaces']];
    const tones = ['#d9dde3', '#c9ced6', '#e4e7ec', '#bfc5ce', '#d3d8df', '#e9ebef', '#c4cad3', '#dde1e6', '#ced3da', '#e1e4e9', '#c8cdd5', '#d6dae0'];
    return {
      isMedia: tab === 'media', isFiles: tab === 'files', isLinks: tab === 'links',
      tabs: defs.map(([id, label]) => ({ label, sel: tab === id ? 'true' : 'false', bg: tab === id ? '#ffffff' : 'transparent', fg: tab === id ? '#15171c' : '#475061', shadow: tab === id ? '0 1px 2px rgba(16,24,40,0.08)' : 'none', pick: () => this.setState({ tab: id }) })),
      tiles: tones.map((bg, i) => ({ bg, video: i === 1 || i === 6, dur: i === 1 ? '4:12' : '0:38' })),
    };
  }''')

# 08 Comunidad con canales
def topic(icon, name, time, last, unread=None):
    n = f'<span style="min-width: 22px; height: 22px; padding: 0 7px; box-sizing: border-box; border-radius: 11px; background: #15171c; color: #ffffff; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center">{unread}</span>' if unread else ''
    return (f'<a href="#" class="row" style="min-height: 64px"><div class="ico">{svg(P[icon])}</div><div class="mx">'
            f'<div style="display: flex; justify-content: space-between; gap: 8px"><span class="t1s ell">{name}</span><span class="t3" style="flex: none">{time}</span></div>'
            f'<div style="display: flex; gap: 8px; align-items: center"><p class="t2 ell mx">{last}</p>{n}</div></div></a>')

page('Comunidad.dc.html', 'Comunidad con canales', f'''<div class="scr">
  {header('Builders Madrid', '1.284 miembros · cifrada', right='<button type="button" class="ib" aria-label="Buscar en la comunidad">' + svg(P['search'], size=20, sw='2') + '</button>')}
  <div style="flex: none; padding: 12px 16px; background: #ffffff; border-bottom: 1px solid #e4e7ec">
    <div class="seg" role="tablist">
      <button type="button" role="tab" aria-selected="true" style="flex: 1; height: 36px; border: 0; border-radius: 8px; font: inherit; font-size: 13px; font-weight: 600; background: #ffffff; color: #15171c; box-shadow: 0 1px 2px rgba(16,24,40,0.08); cursor: pointer">Temas</button>
      <button type="button" role="tab" aria-selected="false" style="flex: 1; height: 36px; border: 0; border-radius: 8px; font: inherit; font-size: 13px; font-weight: 600; background: transparent; color: #475061; cursor: pointer">Miembros</button>
      <button type="button" role="tab" aria-selected="false" style="flex: 1; height: 36px; border: 0; border-radius: 8px; font: inherit; font-size: 13px; font-weight: 600; background: transparent; color: #475061; cursor: pointer">Archivos</button>
    </div>
  </div>
  <div class="body">
    <div class="card">
      {topic('mega', 'Anuncios', '09:14', 'Encuentro el jueves a las 19:00')}
      {topic('chat', 'General', '20:51', 'Lena: ¿alguien va al hackathon de enero?', 24)}
      {topic('code', 'Noir y contratos', '19:30', 'Hugo: el error venía del orden de las notas', 3)}
      {topic('help', 'Ayuda para empezar', 'Ayer', 'Tú: gracias, ya me funciona')}
      {topic('cal', 'Eventos', 'Lun', 'Silenciado · 112 sin leer')}
    </div>
    <div class="card"><a href="#" class="row"><div class="ico">{svg(P['archive'])}</div><div class="mx"><p class="t1">Canales archivados · 2</p><p class="t3">Cerrados por la administración, siguen legibles</p></div>{chev}</a></div>
  </div>
  <div class="bar" style="display: flex; gap: 8px"><button type="button" class="bp" style="flex: 1">Nuevo canal</button><button type="button" class="bs" style="height: 48px">Invitar</button></div>
</div>''')

# 09 Notificaciones
page('Notificaciones.dc.html', 'Notificaciones', f'''<div class="scr">
  {header('Notificaciones')}
  <div class="body">
    <div class="card pad">
      <div style="display: flex; align-items: center; gap: 12px"><div class="mx"><p class="t1s">Este iPhone</p><div style="margin-top: 2px">{status('ok', 'Recibe avisos')}</div></div><button type="button" class="bs bc">Enviar prueba</button></div>
      <p class="t2" style="margin-top: 8px">Último aviso hace 4 min. En iPhone llegan solo con Ledger Chat añadido a la pantalla de inicio.</p>
    </div>
    <p class="sec">Qué se ve en el aviso</p>
    <div class="card" role="radiogroup" aria-label="Qué se ve en el aviso">
      <sc-for list="{{{{previews}}}}" as="p" hint-placeholder-count="3"><button type="button" role="radio" aria-checked="{{{{p.aria}}}}" onClick="{{{{p.pick}}}}" class="ch" style="border-top: {{{{p.border}}}}"><span class="rd" style="border: {{{{p.ring}}}}"></span><span class="mx"><span class="t1" style="display: block">{{{{p.label}}}}</span><span class="t3" style="display: block">{{{{p.sample}}}}</span></span></button></sc-for>
    </div>
    <p class="sec">Más ajustes</p>
    <div class="card">
      <sc-for list="{{{{toggles}}}}" as="t" hint-placeholder-count="3"><div class="row" style="border-top: {{{{t.border}}}}"><div class="mx"><p class="t1">{{{{t.label}}}}</p><p class="t3">{{{{t.hint}}}}</p></div><button type="button" role="switch" class="sw" aria-checked="{{{{t.aria}}}}" aria-label="{{{{t.label}}}}" onClick="{{{{t.flip}}}}" style="background: {{{{t.track}}}}; justify-content: {{{{t.side}}}}"><span></span></button></div></sc-for>
      <a href="#" class="row"><div class="mx"><p class="t1">Excepciones por chat</p><p class="t3">3 silenciados · 1 siempre avisa</p></div>{chev}</a>
    </div>
  </div>
</div>''', script='''  constructor(p) { super(p); this.state = { preview: 'name', calls: true, quiet: true, mentions: false }; }
  renderVals() {
    const s = this.state;
    const pv = [['all', 'Nombre y mensaje', 'Sara Ruiz: Te paso el borrador esta noche'], ['name', 'Solo el nombre', 'Sara Ruiz te ha escrito'], ['none', 'Nada', 'Mensaje nuevo en Ledger Chat']];
    const tg = [['calls', 'Llamadas entrantes', 'Suenan con el teléfono bloqueado'], ['quiet', 'Horas de silencio', 'De 23:00 a 8:00, salvo llamadas'], ['mentions', 'Comunidades: solo menciones', 'El resto queda en el contador']];
    return {
      previews: pv.map(([id, label, sample], i) => ({ label, sample, border: i ? '1px solid #eceef2' : '0', aria: s.preview === id ? 'true' : 'false', ring: s.preview === id ? '6px solid #15171c' : '2px solid #a3a9b4', pick: () => this.setState({ preview: id }) })),
      toggles: tg.map(([id, label, hint], i) => { const on = s[id]; return { label, hint, border: i ? '1px solid #eceef2' : '0', aria: on ? 'true' : 'false', track: on ? '#15171c' : '#d0d5dd', side: on ? 'flex-end' : 'flex-start', flip: () => this.setState({ [id]: !on }) }; }),
    };
  }''')

# 10 Llamada
def kv(k, v):
    return f'<div style="display: flex; justify-content: space-between; gap: 16px; padding: 10px 0; border-top: 1px solid #eceef2"><span class="t2" style="font-size: 14px">{k}</span><span style="font-size: 14px; line-height: 19px; font-weight: 500; text-align: right">{v}</span></div>'

CB = 'width: 60px; height: 60px; border: 0; border-radius: 30px; display: flex; align-items: center; justify-content: center; cursor: pointer'
page('Llamada.dc.html', 'Diagnóstico de llamada', f'''<div class="scr" style="background: #ffffff">
  <div style="flex: none; padding-top: 40px; display: flex; flex-direction: column; align-items: center">
    <div class="av" style="width: 88px; height: 88px; border-radius: 44px; font-size: 28px">SR</div>
    <h1 style="margin: 16px 0 0; font-size: 24px; line-height: 30px; font-weight: 600">Sara Ruiz</h1>
    <p class="t2" style="margin-top: 4px; font-size: 15px; line-height: 22px">12:48 · Audio</p>
  </div>
  <div class="body" style="padding-top: 24px">
    <div class="pad" style="background: #f7f8fa; border-radius: 16px">
      <div style="display: flex; align-items: center; justify-content: space-between">{status('ok', 'Calidad buena')}<span class="t3">Se actualiza cada 2 s</span></div>
      <div style="margin-top: 8px">{kv('Ruta', 'Por relay de Ledger Chat')}{kv('Retardo', '84 ms')}{kv('Audio perdido', '0,4 %')}{kv('Tu red', 'No permite conexión directa')}</div>
      <p class="t3" style="margin-top: 8px">El relay solo pasa audio cifrado: no puede oírlo.</p>
    </div>
    <div class="card pad">
      <p class="t1s">Comprobad que nadie escucha en medio</p>
      <p class="t2" style="margin-top: 2px">Leed estos números en voz alta. Si Sara ve los mismos, la llamada es solo vuestra.</p>
      <p style="margin: 12px 0 0; font-size: 22px; line-height: 28px; font-weight: 600; letter-spacing: 0.08em; font-variant-numeric: tabular-nums">4071 · 2296 · 8813</p>
    </div>
  </div>
  <div style="flex: none; display: flex; justify-content: center; gap: 20px; padding: 8px 0 36px">
    <button type="button" aria-label="Silenciar micrófono" style="{CB}; background: #f2f4f7">{svg(P['mic'], size=24)}</button>
    <button type="button" aria-label="Altavoz" style="{CB}; background: #f2f4f7">{svg(P['spk'], size=24)}</button>
    <button type="button" aria-label="Activar cámara" style="{CB}; background: #f2f4f7">{svg(P['video'], size=24)}</button>
    <button type="button" aria-label="Colgar" style="{CB}; background: #b42318">{svg(P['hang'], '#ffffff', 24, '2')}</button>
  </div>
</div>''')
print('batch2 ok')
