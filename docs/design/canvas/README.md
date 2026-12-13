# Lienzo «Ledger Chat: 300 diseños»

Fuente de los 300 diseños del lienzo de Claude Design. Las pantallas se generan con código, así que todas comparten las mismas piezas y la misma norma (`docs/design/NORMA.md`).

- `gen/`: el generador. `common.py` tiene la hoja de estilos compartida y las piezas (filas, interruptores, barras, avisos); `chatkit.py` las de conversación; `dsl.py` la forma corta de las pantallas nuevas; `catalog.py` la lista de los 300 diseños por área.
- `canvas.json`: la posición de cada pantalla en el lienzo.
- `verify/`: la verificación (ver `docs/design/VERIFICACION_2026-12-13.md`).

## Regenerar

```bash
python3 docs/design/canvas/build.py          # escribe docs/design/canvas/boards/ (no se sube al repo)
```

## Verificar

Necesita Python 3 con `playwright` y Chromium, y la fuente Inter instalada para que las medidas coincidan.

```bash
python3 docs/design/canvas/verify/run.py     # sale con 1 si queda algún fallo sin explicar
python3 docs/design/canvas/verify/shot.py D220 Movimiento:2 Main@360x740   # capturas sueltas
```

`verify/allow.json` lista los casos revisados a mano que son intencionados (por ejemplo, la vista previa de una línea en la lista de chats). Cualquier hallazgo nuevo que no esté ahí hace fallar la verificación.

## Al integrar una pantalla

1. Busca su componente en `docs/design/INTEGRATION_MAP.md`.
2. Usa `components/ledger-ds` y los tokens de `app/ledger-ds.css`; no copies el HTML del lienzo.
3. Rellena los campos entre corchetes (`[PLAZO]`, `[VERSIÓN]`…) con el dato real del código o de la decisión de producto. Si no existe, la pantalla no se integra.
4. Las pantallas marcadas `[DISEÑO PROPUESTO]` o `[FUNCIÓN PROPUESTA]` describen algo que la app aún no hace.
