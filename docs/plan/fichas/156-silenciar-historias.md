# Ficha 156: silenciar las historias de alguien

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas, no fija texto legal, no modera a nadie y no guarda nada nuevo en el servidor (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 156
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 64 (23-dic-2026), antes del código.

## 1. Hoy

Comprobado con `git grep` sobre `main` c29ceb7:
- Las historias se leen con `GET /api/chat/stories` (`app/api/chat/stories/route.ts`): las tuyas y las de quien te guardó como contacto. Viven 24 h en nuestro servidor, sin cifrado de extremo a extremo.
- Dos sitios las enseñan: la fila «Historias» encima de los chats (`components/chat/list/StoriesRow.tsx`, 040, con `lib/chat/story-strip.ts`) y la pestaña Historias (`components/chat/LedgerUpdatesTab.tsx`, sección «Recientes»). Las dos abren el mismo visor (`components/chat/status/StoryViewer.tsx`).
- No existe ninguna forma de silenciar las historias de una persona. Silenciar un chat (`muted:<dirección>`, `lib/chat/mute.ts`) solo afecta a los avisos de ese chat, no a sus historias.
- La sincronización entre tus dispositivos ya existe: `setSynced(cuenta, { clave: valor })` en `lib/sync/runtime.ts`, sobre el canal XMTP `hl.device-sync.v1` entre tus propias instalaciones. Solo pasan las claves que lista `KEY_RULES` en `lib/sync/lww.ts` (`test/unit/sync/sync-schema-complete.test.ts` lo exige).

## 2. Qué hace

- En el visor, en las historias de otra persona, un botón de opciones (icono, 44 px, con nombre para el lector de pantalla) abre una hoja «Historias de <nombre>», como el tablero: un interruptor «Silenciar sus historias» con la línea «No aparecerán arriba en tus chats», y la nota «<nombre> no sabe que has silenciado sus historias. Vuestro chat no cambia.». La historia se para mientras la hoja está abierta; Escape o Cerrar la cierran.
- Con el interruptor encendido:
  - la persona desaparece de la fila «Historias» de encima de los chats; si era la única, la fila no se dibuja (como hoy sin historias);
  - en la pestaña Historias pasa de «Recientes» a una sección «Silenciadas», al final, con el mismo aspecto atenuado; se abre igual y desde su visor se vuelve a activar.
- Apagarlo la devuelve a su sitio. El cambio vale en todos tus dispositivos.
- Si el visor se abrió desde la fila y silencias a esa persona, el visor sigue abierto hasta que lo cierras (no desaparece debajo del dedo).
- En tus propias historias no hay botón de opciones.

Casos límite: dirección en mayúsculas o minúsculas (se guarda en minúsculas); una persona silenciada sin historias activas no se ve en ningún sitio, y su clave se queda (si vuelve a publicar, sigue silenciada); sin `localStorage` (navegación muy restringida) el cambio vale solo mientras la página está abierta; dos dispositivos que cambian a la vez: gana el último (LWW), como el resto de la sincronización.

## 3. Datos

- Una clave por persona en el almacén del dispositivo: `storymute:<dirección en minúsculas>` = `true`; al quitarlo, `null` (lápida LWW, para que «quitar» en el móvil gane a un «silenciar» más viejo en el ordenador).
- Regla nueva en `KEY_RULES` (`lib/sync/lww.ts`): solo una dirección y solo `true` o `null`; cualquier otra cosa se descarta al llegar.
- Nada en el servidor, nada en Prisma, ninguna migración.

## 4. API

Ninguna ruta nueva ni cambiada. La lista de historias sigue llegando entera de `GET /api/chat/stories`; el filtro se aplica en el dispositivo.

## 5. Privacidad

- Sale del dispositivo: solo hacia tus otras instalaciones, cifrado de extremo a extremo por el canal de sincronización de XMTP que ya existe.
- Nuestro servidor: no ve nada nuevo. No sabe a quién silencias.
- La otra persona: no recibe nada y no puede saberlo. Si abres una historia suya estando silenciada, la vista se registra igual que hoy (si tienes las confirmaciones de lectura activas), porque silenciar no cambia el visor. El texto no promete otra cosa.
- 220 no cambia: el servidor no aprende nada.

## 6. Ajustes

Ninguna clave nueva en `lib/settings/schema.ts`: no es un ajuste de la app, es una marca por persona en la sincronización, como `muted:` o `archived:`.

## 7. Tests y criterio de aceptación

`test/unit/chat/story-mute-board-156.test.ts`:
- `storyMuteKey` pasa la dirección a minúsculas; `splitByStoryMute` separa las personas mostradas de las silenciadas sin cambiar el orden y sin perder a nadie;
- `mutedStoryAuthors` lee solo las claves `storymute:` con `true` y descarta lápidas;
- la regla de `lww.ts`: acepta `true` y `null` con una dirección, rechaza otro valor u otra cosa que no sea una dirección; un silencio hecho en un dispositivo llega a otro con `applyRemote`, y la lápida gana;
- fuente: la fila filtra a las personas silenciadas pero el visor abierto sigue buscando en todas; la pestaña tiene la sección «Silenciadas»; el visor lleva el botón de opciones solo con `onToggleMute` y no en las tuyas, con `LdToggleRow`; los textos pasan por `t()` y están en es, de, ru y zh; nada depende del hover.

Criterio: con una persona silenciada en el dispositivo A, el dispositivo B deja de enseñarla en la fila tras sincronizar, y vuelve a enseñarla al quitar el silencio en cualquiera de los dos.

## 8. Textos del tablero que cambian

Ninguno: el tablero dice lo que hace el código («No aparecerán arriba en tus chats»; «Marc no sabe que has silenciado sus historias. Vuestro chat no cambia.»). Lo que el tablero no dibuja y se añade: la sección «Silenciadas» de la pestaña Historias, para poder volver a activarlas.

## 9. Riesgos y lo que no se hace

- No se esconde a la persona en el servidor ni se deja de descargar su historia: la lista llega igual y se filtra aquí.
- No silencia avisos: las historias no generan avisos hoy.
- Una versión antigua de la app en otro dispositivo descarta la clave nueva (no está en su `KEY_RULES`) y sigue enseñando a la persona hasta que se actualice.
