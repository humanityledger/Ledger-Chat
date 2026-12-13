# Norma de diseño de Ledger Chat

13 de diciembre de 2026. Vale para cada pantalla nueva y para cada pantalla que se rehaga. En código: `app/ledger-ds.css` (tokens `--ld-*`, clases `ld-*`, movimiento) y `components/ledger-ds` (componentes). Plan pantalla a pantalla: `docs/design/INTEGRATION_MAP.md`. Lo comprueba `test/unit/ledger-ds/ledger-ds.test.ts`.

## 1. Principios, en orden

1. **Verdad.** Cada texto describe lo que el código hace hoy. Un dato que no existe va como `[PLACEHOLDER]`. Nunca sellos de auditoría, cifras inventadas ni promesas (CLAUDE.md §1).
2. **Calma.** Nada palpita, parpadea ni se mueve solo. Sin degradados de fondo, emojis decorativos, insignias de adorno ni eslóganes.
3. **Un propósito por pantalla.** Un título que dice qué hace, una acción principal.
4. **Privacidad visible.** Cuando algo toca la privacidad o el dinero, la pantalla dice qué se envía, a quién y qué no se ve.
5. **Seriedad de protocolo.** Blanco, tinta y gris. El oro solo para lo compartido entre dos personas y la verificación humana.
6. **Nunca por debajo de lo integrado.** Si la app ya tiene una pieza más rica, el diseño parte de ella.

## 2. Formatos

Móvil 390 × 844 (referencia), escritorio 1440 × 900 en tres columnas (navegación 72, lista 360, contenido, información 360). Márgenes de 16 en móvil y 32 en escritorio. Texto de lectura a 720 de ancho como máximo.

## 3. Tokens

| Token | Claro | Oscuro (opcional) | Uso |
|---|---|---|---|
| `--ld-ink` | #15171c | #f2f4f7 | Texto principal, acción principal |
| `--ld-text-2` | #475061 | #c9ced6 | Explicaciones |
| `--ld-text-3` | #5b606b | #a3a9b4 | Metadatos |
| `--ld-line` | #e4e7ec | #2b2f38 | Bordes |
| `--ld-divider` | #eceef2 | #2b2f38 | Separadores de fila |
| `--ld-canvas` | #f7f8fa | #15171c | Fondo de pantalla |
| `--ld-surface` | #ffffff | #1d2026 | Tarjetas |
| `--ld-subtle` | #f2f4f7 | #2b2f38 | Notas, fondos de icono |
| `--ld-ok` / `--ld-warn` / `--ld-danger` | #1f7a3d / #9a3412 / #b42318 | | Estados, siempre con icono y palabra |
| `--ld-gold` | #ddab3d | | Solo lo compartido y la verificación humana |

Tipografía Inter, pesos 400, 500 y 600: `ld-display` 24/30, `ld-title` 17/22, `ld-body` 15/22, `ld-meta` 13/19, `ld-small` 12,5/17, `ld-label` 12/16 en mayúsculas. Nunca por debajo de 12. Espaciado en base 4. Radios 10 (controles), 12 (notas), 16 (tarjetas y burbujas). Contraste mínimo 4,5:1; zonas táctiles de 44 × 44.

## 4. Componentes (`components/ledger-ds`)

`LdHeader` (64, Volver de 44, un `h1`), `LdCard`, `LdSection`, `LdRow` (56 de alto mínimo), `LdNote`, `LdWarn`, `LdStatus` (icono y palabra), `LdButton` (`primary` 48, `secondary` 40, `compact` 36, `danger` nunca principal, `text`), `LdBar` (una acción principal y una línea de ayuda), `LdSwitch`, `LdToggleRow`, `LdRadioGroup`, `LdSegmented`, `LdSheet` (Escape y el fondo la cierran), `LdToast` (4 s, nunca para errores que exigen actuar).

## 5. Estados que resuelve cada pantalla

Por defecto, cargando (esqueleto sin brillo animado), vacío, error (qué pasó y si se envió algo), sin conexión, sin permiso, texto largo y en alemán, texto al 200 % y tema oscuro.

## 6. Texto

Español de España en el original; las traducciones pasan por `lib/i18n/messages`. Frases cortas, sin exclamaciones. Tras un fallo: «No se envió nada» cuando es verdad. Jerga explicada en la misma pantalla.

## 7. Movimiento

Solo como respuesta a lo que hace la persona: pulsar 120 ms, aparecer 160 ms, mensaje enviado 180 ms (sube 10 px), hoja y reacción 200 ms. Nada en bucle. Con «reducir movimiento» no se anima nada.

## 8. Entrega de una pantalla

Nombre `Área/Pantalla/Formato`, caso de uso en una frase, componente o ruta que sustituye, tokens y componentes que usa, estados, placeholders pendientes y la comprobación contra esta norma.
