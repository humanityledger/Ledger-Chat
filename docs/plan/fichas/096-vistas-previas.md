# Ficha 096: desactivar las vistas previas de enlaces

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 096
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 22 de diciembre de 2026 en la ola 57, sobre `main` en acdc001. Se revierte con una palabra del operador.

## 1. Hoy (comprobado con `git grep`)

- Cada burbuja con un enlace pide su vista previa: `MessageBubble` › `BubbleLinkPreview` › `useLinkPreview` (`components/chat/LedgerLinkPreview.tsx`) llama a `GET /api/link-preview?url=…`. El cuadro de escribir hace lo mismo al teclear un enlace (`detectLinkPreview` en `components/terminal/LedgerChatV2.tsx`).
- `app/api/link-preview/route.ts` es pública (sin sesión), limitada a 30 por minuto por IP (`getClientIP`), y lee la página desde nuestro servidor con `fetchPublicUrl`. Devuelve título, descripción, **la dirección de la imagen** y **la del icono** (o el servicio de iconos de Google).
- Esa imagen y ese icono los carga el navegador directamente (`<img src>` en `LinkPreviewCard`; la CSP deja `img-src https:`). Así que la web del enlace, o Google por el icono, sí ven la IP de quien recibe el mensaje. Ningún ajuste lo evita hoy.

## 2. Qué hace

- Ajustes › Privacidad › Interacciones gana «Vistas previas de enlaces», activado por defecto (lo de hoy). Debajo: «Nuestro servidor lee la página. La imagen y el icono se cargan desde esa web, que ve tu IP.».
- Desactivado: ninguna burbuja ni el cuadro de escribir piden nada a `/api/link-preview`, y no se carga ninguna imagen de la web. El enlace se queda como texto y se abre solo si lo tocas, como siempre.
- El ajuste sigue a la cuenta en sus otros dispositivos (sincronización de ajustes de siempre) y se aplica al momento en esta pestaña, sin recargar.
- Casos límite: con el ajuste desactivado, una vista previa ya en la memoria de esta página tampoco se dibuja; volver a activarlo la pide de nuevo.

## 3. Datos

- Una clave nueva `link_previews` (booleano) en el JSON de ajustes que ya se guarda por cuenta (`lib/settings/store.ts`, `UserSettings.settings`). Sin cambio de esquema en Prisma: es un JSON.
- En el dispositivo, `ledger_link_previews` = `off` mientras esté desactivado, para que la burbuja lo sepa sin esperar a los ajustes.

## 4. API

Ninguna nueva. `/api/chat/settings` acepta la clave sola, porque su lista sale de `DEFAULT_PXE_SETTINGS`.

## 5. Privacidad

- Activado (como hoy): sale el enlace hacia nuestro servidor, que lee la página; la imagen y el icono se piden desde tu navegador a esa web (o a Google).
- Desactivado: no sale nada al recibir o escribir un enlace.
- Nuestro servidor ve el valor del ajuste, como los demás ajustes sincronizados. Nada nuevo que contar en la pantalla 220 más allá de esa clave.

## 6. Ajustes

`link_previews: true` en `lib/settings/schema.ts`, con su entrada en `lib/settings/effects.ts` (efecto en `components/chat/LedgerLinkPreview.tsx`).

## 7. Tests y criterio de aceptación

`test/unit/chat/link-previews-board-096.test.ts`:
- Valor por defecto `true`; el saneador acepta `true` y `false` y rechaza otro tipo.
- `linkPreviewsEnabled()` es `true` sin nada guardado y `false` tras `setLinkPreviewsEnabled(false)`; activarlo borra la marca; avisa con un evento; sin `localStorage` no rompe.
- `useLinkPreview` no llama a `fetch` con el ajuste desactivado (fuente) y `detectLinkPreview` tampoco.
- La fila de Privacidad escribe `link_previews`, pasa por `t()` y dice que la web ve la IP.
- El motor de ajustes refleja `link_previews` de otro dispositivo en este.

## 8. Textos del tablero que cambian

- «[FUNCIÓN PROPUESTA] Sin vista previa. Hoy las vistas previas siempre se piden a través de nuestro servidor.» pasa a «Sin vista previa: están desactivadas en Privacidad. Activadas, la imagen se carga desde esa web, que ve tu IP.».
- La nota debajo de cada mensaje con enlace no se dibuja en la app: sería una línea más en cada enlace. Lo explica la fila de Privacidad.

## 9. Riesgos y lo que no se hace

- No se cambia el valor por defecto: decidir que vengan desactivadas es del operador (cambia cómo se ve cada chat).
- No se pasan las imágenes por nuestro servidor (sería otra ruta que haga de proxy de imágenes de cualquier web: otro riesgo y otra ficha).
