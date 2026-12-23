# Ficha 056: seleccionar varios chats en la lista

```
Estado: Propuesta
Pantallas: 056 (Selección múltiple en la lista)
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 22 de diciembre de 2026 en la ola 58, sobre `main` en acdc001. La ejecución programada del 14-dic del operador («integrar todas, con su backend y sus APIs») pide la ficha y luego el código; esta función no toca dinero, claves, identidad, moderación ni textos legales y no necesita ningún dato que decida el operador, así que se implementa en la misma ola. El operador puede rechazarla en el PR.

## 1. Hoy (comprobado con `git grep`)

- Cada chat de la lista ya tiene sus acciones, de una en una: deslizar en el móvil (`components/chat/SwipeableConversationRow.tsx`: fijar, leído, archivar, silenciar, eliminar) y clic derecho en el escritorio (menú `sidebarMenu` de `components/terminal/LedgerChatV2.tsx`).
- Las acciones viven en `LedgerChatV2`: `applyArchive`/`toggleArchive` (`archived:<chat>`), `applyMute`/`toggleMute` con `MuteSheet` (`muted:<chat>` y `muteuntil:<chat>`), `markConversationAsRead` (`read:<chat>`) y `deleteConversation` (`cleared:` y `deleted:` con la marca de agua de `lib/chat/incoming-revival.ts`). Todas escriben en el canal de sincronización (`setSynced`, `lib/sync/runtime.ts`), así que llegan a tus otros dispositivos.
- La selección de varios **mensajes** existe (078, `selection` en `LedgerChatV2`); la de varios **chats** no.

## 2. Qué hace

- **Entrar:** «Seleccionar chats» en el menú Más del móvil; «Seleccionar» en el menú del chat (clic derecho, o pulsación larga donde el navegador la convierte en menú). Desde el menú del chat, ese chat sale ya marcado.
- **Mientras se selecciona:** la cabecera de la lista cambia a «Dejar de seleccionar» (X, 44 px) y un `h1` con «1 seleccionado» o «N seleccionados». Cada fila es una casilla (`role="checkbox"`, `aria-checked`) con un círculo a la izquierda: tocarla marca o desmarca; no abre el chat ni se desliza. El dock se oculta y abajo aparece la barra de acciones.
- **Acciones (barra de abajo, icono y palabra, 44 px):**
  - **Archivar** (o **Mover a la bandeja de entrada** dentro de Archivados), todos a la vez, con «Deshacer» 4 s que devuelve cada chat a donde estaba.
  - **Silenciar:** si todos están silenciados, **Activar sonido** para todos (con «Deshacer», que devuelve a cada uno su plazo). Si no, abre la misma hoja de plazos (`MuteSheet`, subtítulo «N chats») y silencia los que no lo estaban; los que ya lo estaban conservan su plazo.
  - **Leídos:** marca como leídos los que tienen mensajes sin leer; desactivado si ninguno los tiene.
  - **Eliminar:** pregunta antes con `ConfirmDialog` («¿Eliminar N chats?», mismo texto que eliminar uno: se quitan de tus dispositivos, la otra persona conserva su copia, vuelven si te escriben). Es el mismo `deleteConversation` de siempre, chat por chat. En un grupo no abandona el grupo (igual que hoy «Eliminar grupo»).
  - Tras cualquier acción, la selección termina.
- **Salir:** la X, Escape, el botón Atrás del móvil (`useBackLayer`), cambiar de pestaña, de filtro o entrar/salir de Archivados.
- **Casos límite:** un chat que desaparece de la lista mientras está marcado (eliminado desde otro dispositivo, archivado desde otro) deja de contar y no recibe la acción; 0 marcados deja la barra con todo desactivado; las direcciones se comparan en minúsculas; un chat con candado se puede marcar (no se abre).

## 3. Datos

Ninguno nuevo. La selección vive solo en la memoria de la pantalla. Las acciones escriben las mismas claves que hoy (`archived:`, `muted:`, `muteuntil:`, `read:`, `cleared:`, `deleted:`) por `setSynced`. Nada en Prisma.

## 4. API

Ninguna ruta nueva.

## 5. Privacidad

Igual que hacer cada acción a mano: nada sale hacia nuestro servidor ni hacia la otra persona. El canal de sincronización entre tus dispositivos ya existe y va por XMTP. No cambia la pantalla 220.

## 6. Ajustes

Ninguno.

## 7. Tests y criterio de aceptación

- `lib/chat/list-selection.ts` (puro): marcar y desmarcar en minúsculas, empezar con un chat, solo cuentan los chats que siguen en la lista, plan de acciones (archivar o mover a la bandeja, silenciar o activar sonido, a quién silenciar, cuáles tienen sin leer), textos de recuento y de aviso para 1 y para N, entrada vacía o rara.
- Test de fuente (`test/unit/chat/list-selection-board-056.test.ts`): la fila es `role="checkbox"` con `aria-checked`; eliminar pasa por `ConfirmDialog`; las acciones llaman a las funciones de siempre (`applyArchive`, `applyMute`, `markConversationAsRead`, `deleteConversation`); sin `window.confirm`, sin acciones solo con hover, sin animación; textos en es/de/ru/zh; harness y captura.
- Harness `/chat?e2e=chatlist&state=select` con dos chats marcados, y su captura.
- **Aceptación:** con el harness, la cabecera dice «2 seleccionados», las filas marcadas llevan el círculo con la marca, y la barra muestra Archivar, Silenciar, Leídos y Eliminar.

## 8. Textos del tablero que cambian

- «Borrar» → «Eliminar», la palabra que la app usa para esta acción en todas partes.

## 9. Riesgos y lo que no se hace

- Eliminar muchos chats a la vez es irreversible: por eso siempre pregunta, y no hay «Deshacer» (tampoco lo hay para uno).
- No se añade «Seleccionar todo» ni «Fijar» en la barra: el tablero no los tiene.
- No se toca la selección de mensajes (078).
