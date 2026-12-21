import os
from common import page, svg, P, OUT
from catalog import flat

items = flat()
assert len(items) == 300
for it in items:
    it['done'] = bool(it['file']) and os.path.exists(os.path.join(OUT, it['file'] + '.dc.html'))
done = sum(1 for i in items if i['done'])
pct = round(done * 100 / 300)

areas = []
for it in items:
    if not areas or areas[-1][0] != it['area']:
        areas.append((it['area'], []))
    areas[-1][1].append(it)

OK_ICON = svg(P['check'], '#1f7a3d', 16, '2.2')
PEND_ICON = svg(P['clock'], '#5b606b', 16, '2')

n = 0
cards = []
for area, its in areas:
    a_done = sum(1 for i in its if i['done'])
    cells = []
    for it in its:
        n += 1
        fmt = 'Escritorio' if it['fmt'] == 'E' else 'Móvil'
        st = (f'<span class="st" style="color: #1f7a3d">{OK_ICON}Hecho</span>' if it['done']
              else f'<span class="st" style="color: #5b606b">{PEND_ICON}Pendiente</span>')
        name = it['name']
        label = (f'<a href="{it["file"]}.dc.html" style="color: #15171c; text-decoration: none; font-weight: 500">{name}</a>' if it['done']
                 else f'<span style="color: #15171c">{name}</span>')
        cells.append(f'<div style="display: flex; gap: 10px; align-items: baseline; padding: 8px 0; border-top: 1px solid #eceef2"><span style="flex: none; width: 32px; font-size: 12.5px; color: #5b606b; font-variant-numeric: tabular-nums">{n:03d}</span><div style="flex: 1; min-width: 0"><p style="margin: 0; font-size: 14px; line-height: 20px">{label}</p><p style="margin: 0; font-size: 12.5px; line-height: 17px; color: #5b606b">{fmt}</p></div>{st}</div>')
    cards.append(f'''<section class="card" style="padding: 20px 24px 12px" aria-label="{area}">
      <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 16px; margin-bottom: 8px"><h2 style="margin: 0; font-size: 17px; line-height: 22px; font-weight: 600">{area}</h2><span style="font-size: 13px; color: #5b606b">{a_done} de {len(its)}</span></div>
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); column-gap: 32px">{''.join(cells)}</div>
    </section>''')

inner = f'''<div style="width: 100%; box-sizing: border-box; background: #f7f8fa; font-family: Inter, system-ui, sans-serif; color: #15171c; padding: 48px 24px 64px">
  <div style="max-width: 1280px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px">
    <div class="card" style="padding: 24px">
      <h1 style="margin: 0; font-size: 24px; line-height: 30px; font-weight: 600">Catálogo de diseños de Ledger Chat</h1>
      <p style="margin: 8px 0 0; font-size: 15px; line-height: 22px; color: #475061">300 diseños distintos, cada uno en un solo formato: móvil (390 × 844) para lo que se usa con el teléfono en la mano, escritorio (1440 × 900) para las vistas de tres columnas, la wallet y la web pública. Todos siguen la misma norma.</p>
      <div style="margin-top: 16px; display: flex; justify-content: space-between; align-items: baseline"><span style="font-size: 13px; font-weight: 600">{done} de 300 hechos</span><span style="font-size: 13px; color: #5b606b">{pct} %</span></div>
      <div class="bar6" style="margin-top: 8px" role="img" aria-label="{done} de 300 hechos"><div style="width: {pct}%"></div></div>
    </div>
    {''.join(cards)}
  </div>
</div>'''

page('Catalogo.dc.html', 'Catálogo de diseños', inner, preview=(1440, 6200))
print('catalog', done, 'done')
