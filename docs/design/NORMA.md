# Norma de diseño de Ledger Chat

23 de diciembre de 2026 (primera versión, 13 de diciembre). La marca y sus reglas están en `docs/design/BRAND.md`; esta norma dice cómo se hace una pantalla con ellas. Vale para cada pantalla nueva y para cada pantalla que se rehaga. En código: `app/ledger-ds.css` (tokens `--ld-*`, clases `ld-*`, movimiento) y `components/ledger-ds` (componentes). Plan pantalla a pantalla: `docs/design/INTEGRATION_MAP.md`. Lo comprueba `test/unit/ledger-ds/ledger-ds.test.ts`.

## 1. Principios, en orden

1. **Verdad.** Cada texto describe lo que el código hace hoy. Un dato que no existe va como `[PLACEHOLDER]`. Nunca sellos de auditoría, cifras inventadas ni promesas (CLAUDE.md §1).
2. **Calma.** Nada palpita, parpadea ni se mueve solo. Sin degradados de fondo, emojis decorativos, insignias de adorno ni eslóganes.
3. **Un propósito por pantalla.** Un título que dice qué hace, una acción principal.
4. **Privacidad visible.** Cuando algo toca la privacidad o el dinero, la pantalla dice qué se envía, a quién y qué no se ve.
5. **Papel y tinta.** Si la pantalla funciona con dos colores, está terminada. La lima es una sola cosa, lo encendido: lo que responde al dedo, la flecha que avanza, lo que espera ser leído. Nunca escribe sobre papel. El oro, solo para lo compartido entre dos personas y la verificación humana.
6. **Nunca por debajo de lo integrado.** Si la app ya tiene una pieza más rica, el diseño parte de ella.

## 2. Formatos

Móvil 390 × 844 (referencia), escritorio 1440 × 900 en tres columnas (navegación 72, lista 360, contenido, información 360). Márgenes de 16 en móvil y 32 en escritorio. Texto de lectura a 720 de ancho como máximo.

## 3. Tokens

| Token | Claro | Oscuro (opcional) | Uso |
|---|---|---|---|
| `--ld-ink` | #141900 | #fff9f2 | Texto principal, acción principal |
| `--ld-text-2` | #4b4f3b | #d3d4ce | Explicaciones |
| `--ld-text-3` | #626554 | #b6b8b0 | Metadatos |
| `--ld-line` / `--ld-divider` | #e8e8e6 | #333922 | Bordes y separadores |
| `--ld-canvas` | #f9f3ea | #141900 | Fondo de pantalla |
| `--ld-surface` | #fff9f2 | #1c220a | Tarjetas |
| `--ld-subtle` | #f2ede4 | #292e17 | Notas, fondos de icono |
| `--ld-lit` / `--ld-on-lit` | #c8fa00 / #141900 | | Lo encendido: fondo lima, tinta encima |
| `--ld-ok` / `--ld-warn` / `--ld-danger` | #3d6b00 / #9a3412 / #b42318 | | Estados, siempre con icono y palabra |
| `--ld-gold` | #ddab3d | | Solo lo compartido y la verificación humana |

Titulares en Martel 400: `ld-display` 28/30, espaciado -4,5 %. Todo lo demás en Geist, pesos 400, 500 y 600: `ld-title` 17/22, `ld-body` 15/22, `ld-meta` 13/19, `ld-small` 12,5/17, `ld-label` 12/16 en mayúsculas con espaciado +10 %. Nunca por debajo de 12. Espaciado en base 4. Radios 10 (controles), 12 (notas), 16 (tarjetas y burbujas). Contraste mínimo 4,5:1 sobre las tres superficies; zonas táctiles de 44 × 44. Foco: anillo de tinta con halo lima. Un color nuevo no entra en un componente (`npm run check:brand`).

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
