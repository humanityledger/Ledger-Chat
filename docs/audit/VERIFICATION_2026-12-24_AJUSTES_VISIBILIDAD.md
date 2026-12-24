# Ajustes: tarjeta centrada y fallos de visibilidad (24-12-2026)

El operador envió una captura de Ajustes en su iPhone: la tarjeta de identidad pegada a la izquierda. La captura está dibujada a 780 px de ancho en una pantalla de 390, y la tarjeta mide 440 como máximo. Reproducido con el mismo ancho en `/chat?e2e=settings`.

## Corregido

- **Tarjeta de identidad:** centrada cuando la lista es más ancha que ella. En «Identidad verificada» usa el tamaño grande solo si caben 480 px; antes, en el móvil, «ZKPassport» y la fecha se partían en dos líneas. `IdentityCard.tsx` y su CSS, protegidos, no cambian.
- **Títulos y notas pegados a su tarjeta:** `ledger-ds.css` se carga después de Tailwind y su `margin: 0` anulaba los `mt-*` y `mb-*` de las clases `ld-*`. En Ajustes y sus paneles esos márgenes son ahora importantes (`!mt-2`).
- **Almacenamiento:** el nombre de cada tipo y su explicación salían en la misma línea, sin espacio.
- **Iconos:** Ledger Agent tenía el de Apariencia y tres filas de ayuda compartían uno. Cada fila tiene el suyo.
- **Líneas entre filas** que faltaban en «Acerca de» y «Artículos de ayuda», flechas casi invisibles en Perfil, y alineación de Idioma, la moneda de propinas, el identificador zk y las claves de registros.

## Comprobado

- Chromium, a 390 y 780 px: la lista y las secciones, sin texto cortado, fuera de pantalla ni con contraste menor de 4,5:1. En español, a 340, 390, 834, 844 (horizontal) y 1440 px: lista, identidad, privacidad y almacenamiento.
- 16 paneles interiores abiertos a 390 px (copia de seguridad, dispositivos, accesos, avisos, idioma, texto, caché y otros), revisados en captura.
- `test/unit/settings/settings-visibility.test.ts`, nuevo.
- `check:patterns`, `check:routes`, `check:copy`, `check:brand`, `check:artifacts`; ESLint, 0 errores; `tsc`, los mismos 318 errores con y sin el cambio (sin cliente de Prisma en este entorno).
- `npx vitest run test/unit`: 6.284 pasan y 10 fallan. 8 fallan igual sin el cambio, por el cliente de Prisma. Los otros 2 son los tiempos de `hostile-messages` (251-261 ms, límite 250) con la máquina cargada; ese archivo, solo, pasó 3 de 3.

## No verificado

- Safari: el motor WebKit no se pudo descargar aquí; lo ejecuta «settings-webkit» en CI. Tampoco un iPhone real.
- `next build`, los contratos y Lighthouse en local.
- La causa de los 780 px. Lo más probable es el zoom de Safari al 50 % para ese sitio.
- El mismo problema de márgenes sigue en pantallas de fuera de Ajustes (chat y comunidades).
