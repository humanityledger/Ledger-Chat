# Ficha 234: emoji del sistema o de la app

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas, no toca identidad ni moderación y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 234
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 24 de diciembre de 2026 en la ola 86, sobre `main` en c1acf8b. Se revierte con una palabra del operador: el ajuste vuelve a «Los de tu dispositivo» para todos borrando la fila de Ajustes y la línea `html[data-emoji="app"]` de `app/ledger-tokens.css`.

## 1. Hoy (comprobado con `git grep`)

- No hay emoji propios: el texto de la app se dibuja con `--font-text`, `--font-display` y `--font-code` (`app/ledger-tokens.css`), que terminan en las fuentes del dispositivo, así que cada dispositivo dibuja sus emoji (Apple, Google, Microsoft, Samsung, Noto en Linux…). Los tipos de letra del chat (`lib/chat/fonts.ts`) igual.
- Los tipos de la marca se sirven desde nuestro sitio (`app/fonts.ts`, `app/fonts/LICENSES.txt`) y `test/unit/brand/brand.test.ts` exige que sean ocho archivos y menos de 320 KB: es lo que se descarga siempre.
- `/fonts/` no pasa por el middleware (`middleware.ts`, `matcher`) y el service worker lo guarda como inmutable (`public/sw.js`, `isImmutableStaticAsset`). La CSP permite `font-src 'self' data:`.
- Los ajustes que cambian el aspecto se aplican en `<html>` desde `applyDOMSideEffects` de `lib/wallet/SettingsEnginePXE.ts`, al cargar y en cada cambio (como `high_contrast`, 232).

## 2. Qué hace

- Ajustes › Apariencia del chat gana la fila «Emoji», con el valor elegido («Los de tu dispositivo» o «Twemoji»). Abre un panel (`components/chat/settings/EmojiStylePanel.tsx`):
  - «Qué emoji ves», un grupo de radio con dos opciones:
    - **Los de tu dispositivo** (por defecto): «Apple, Google, Microsoft u otros, según el dispositivo».
    - **Twemoji**: «Iguales en todos los dispositivos. Se descargan una vez de nuestro sitio, unos 0,5 MB.».
  - La fila de emoji del tablero (😀 👍 ❤️ 🙏 🎉), dibujada con el ajuste en vigor, así que enseña lo que enseñan los chats.
  - La nota: «Los emoji que envías son los mismos; solo cambia cómo se dibujan en tu pantalla. La elección llega a tus otros dispositivos. Dibujos de Twemoji, de Twitter y colaboradores, CC BY 4.0.» y el enlace «Licencia» a `/fonts/twemoji/LICENSE.txt`.
- Con «Twemoji», `<html>` lleva `data-emoji="app"` y `app/ledger-tokens.css` llena el hueco `--font-emoji` de las tres pilas de la marca (después de nuestras letras y antes de las del dispositivo) con la cara «Ledger Emoji». Los tipos del chat que usan las letras del dispositivo («Sistema», «Serif», «Redondeada», «Lectura fácil») llevan el mismo hueco antes de su familia genérica. Con «Los de tu dispositivo», el hueco nombra «Ledger Emoji Off», una familia que no existe, y el navegador la salta.
- El archivo es Twemoji Mozilla 0.7.0 (COLR v0, el formato de color más antiguo y el que más navegadores dibujan; aquí solo se ha probado en Chromium, falta verlo en Safari y Firefox de un dispositivo real, H6), del paquete npm `twemoji-colr-font` 15.0.3, copiado en `public/fonts/twemoji/twemoji-mozilla-0.7.0.woff2` (476 456 bytes, SHA-256 `598b6867…df64f98`) con su licencia al lado. Fuera de `app/fonts`: no es un tipo de la marca y no se descarga si no se elige.
- `unicode-range` es el del propio archivo por encima de Latin-1, sin ™ ni su glifo de uso privado: letras, cifras, ©, ® y ™ nunca salen de él.
- Casos límite:
  - Un valor guardado que no sea `'app'` (ausente, otro texto, número) deja los del dispositivo; `lib/settings/sanitize.ts` solo sincroniza `'system'` o `'app'`.
  - Elegir dos veces no duplica nada (`applyEmojiStyle` pone o quita un atributo).
  - Mientras el archivo llega, y sin conexión antes de la primera descarga, se ven los del dispositivo (`font-display: swap`); después, el service worker lo guarda.
  - Los emoji compuestos con cifra (1️⃣, #️⃣) siguen con los del dispositivo, porque las cifras quedan fuera del rango a propósito.
  - Los caracteres que Arial o nuestras letras ya tienen (♥, ☺ sin selector de variación…) se siguen dibujando como texto, igual que hoy.

## 3. Datos

- Una clave nueva sincronizada, `emoji_style` (`'system' | 'app'`), en `lib/settings/schema.ts` con valor por defecto `'system'`. Viaja con el resto de los ajustes a tus otros dispositivos. Sin Prisma ni migración.

## 4. API

- Ninguna ruta nueva. El archivo se sirve como estático desde `public/`.

## 5. Privacidad

- Sale del dispositivo lo mismo que con cualquier otro ajuste sincronizado: el valor dentro de tus ajustes. Nadie más lo ve.
- Con «Twemoji», el navegador pide una vez `/fonts/twemoji/twemoji-mozilla-0.7.0.woff2` a nuestro propio sitio, como cualquier otro archivo estático. No hay petición a terceros (ni CDN de Twemoji ni de Google). La pantalla 220 no cambia.
- Lo que envías no cambia: el emoji es el mismo carácter Unicode y la otra persona lo ve con su dispositivo o con su ajuste.

## 6. Ajustes

- `emoji_style: 'system'` en `DEFAULT_PXE_SETTINGS`, con su validación en `lib/settings/sanitize.ts` y su entrada en `lib/settings/effects.ts` (efecto en `lib/wallet/SettingsEnginePXE.ts`). Sin variables `NEXT_PUBLIC` nuevas.

## 7. Tests y criterio de aceptación

- `test/unit/settings/emoji-style-board-234.test.ts`: lógica (`emojiStyleOf`, `isEmojiStyle`, `applyEmojiStyle` idempotente y sin tocar otros atributos), ajuste sincronizado y saneado, efecto en el motor, el archivo (existe, es WOFF2, menos de 520 KB, sin CDN), la licencia (OFL y CC BY 4.0), el hueco en las tres pilas y en los tipos del chat, el rango (nada por debajo de U+0100, sin ™ ni uso privado, con los cinco emoji del tablero dentro) y la pantalla (fila con su valor, un solo grupo de radio, la fila de muestra en vivo, el crédito y la licencia, textos con `tr()` en los cuatro idiomas, nada en hover, sin «de Ledger Chat»).
- Comprobado en Chromium con los tokens reales: con «Los de tu dispositivo» no se pide el archivo; con «Twemoji» se pide una vez y la fila de muestra cambia de dibujo.
- Aceptación: al elegir «Twemoji», los emoji de los chats, la lista y Ajustes se ven con el mismo dibujo en un iPhone, un Android y un ordenador, en el acto y en tus otros dispositivos; al volver a «Los de tu dispositivo», la app se ve como antes.

## 8. Textos del tablero que cambian

- «Los de Ledger Chat» pasa a «Twemoji»: no los dibujamos nosotros, y la licencia CC BY 4.0 pide el crédito.
- «Apple, Google o Microsoft» pasa a «Apple, Google, Microsoft u otros»: Samsung, Linux y otros dibujan los suyos.
- Se añaden el peso de la descarga, que la elección llega a tus otros dispositivos, el crédito y el enlace a la licencia.

## 9. Riesgos y lo que no se hace

- Cambia cómo se dibujan los emoji en toda la app con el ajuste encendido, también si alguno aparece en una pantalla protegida (wallet, ID card); el código de esas pantallas no cambia.
- El tablero de 234 se generó como [FUNCIÓN PROPUESTA]; el generador (`docs/design/canvas/gen/s4.py`) ya dice lo que hace el código.
- El archivo trae los emoji de su versión de Twemoji: los más nuevos que no tenga se ven con los del dispositivo.
- No sigue a otra fuente de emoji (Noto Color Emoji en COLRv1 no lo dibuja Safari; OpenMoji es CC BY-SA). Cambiarla es cambiar un archivo y su licencia.
