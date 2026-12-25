# Ficha 045 y 046: buscar en este dispositivo

```
Estado: Aprobada por delegación del operador (16-12-2026), en la opción más estrecha: chats y lo ya cargado, sin leer la base de XMTP
Pantallas: 045 (Búsqueda global), 046 (Búsqueda sin resultados)
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 15 de diciembre de 2026 en la ola 36, sobre `main` en a33ca21. Aprobada el 22 de diciembre de 2026 (ola 55) por la delegación de `docs/plan/DECISIONES_2026-12-16.md` («Funciones nuevas»): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal. De las dos opciones de la decisión pedida al operador se toma la más segura: **limitarla a chats y mensajes ya cargados (sin lectura de la base de XMTP)**. El operador la revierte o la amplía con una palabra.

## 1. Hoy (comprobado con `git grep`)

- **El campo de la lista no busca.** `ChatListSearch` (`components/chat/list/ChatListHeader.tsx`) dice «Search or start a new chat», pero en `LedgerChatV2` su valor (`peerInput`) solo se usa en 4 sitios: el estado, `handleStartConversation`, el propio campo y el botón «Message @usuario / dirección / enlace». La cadena de filtros de la lista (archivados, filtro, borrados, comunidades) no lo lee. El comentario «anything else just filters the list» no es verdad hoy.
- **Ctrl/⌘ K** abre `InChatSearch` (`components/chat/InChatSearch.tsx`), que busca solo en los mensajes **cargados** del chat abierto. Sin chat abierto no hace nada visible.
- **`LedgerChatSearchModal`** (`components/chat/LedgerChatSearchModal.tsx`) existe y no se monta en ningún sitio.
- **Buscar una persona por su nombre de usuario** existe aparte: `LedgerChatUserSearch` (exacto, pasa por el servidor como hoy).
- **Notas privadas:** `searchNotes` en `lib/chat/private-notes.ts`.
- **Mensajes en el dispositivo:** el SDK de XMTP los guarda en su base local del navegador, sin cifrar (`docs/security/XMTP_DB_KEY.md`, corregido el 25 de diciembre de 2026); la app pide a cada conversación sus últimos 15 o 30 al arrancar (`lib/xmtp/client.ts`, `dm.messages({ limit })`), no el historial completo.

## 2. Qué hace

Una sola búsqueda, en el campo que ya existe, sin pantalla nueva en el móvil y como panel en el escritorio (tablero 045):

- **Chats:** por el nombre que ves (nombre verificado, el que le pusiste o la dirección corta). Filtra la lista al escribir.
- **Mensajes:** el texto de los mensajes ya descifrados en este dispositivo, agrupados por chat, con el fragmento y la fecha. Tocar uno abre el chat en ese mensaje (`revealMessage`).
- **Archivos:** los adjuntos por su nombre (`parseAttachmentMessage`, `hl.largefile`).
- **Comunidades:** por nombre de comunidad y de canal; las publicaciones, solo las ya descifradas.
- **Sin resultados (046):** «Sin resultados», «No hay chats, mensajes ni archivos con esas palabras en este dispositivo», «Buscar solo “<primera palabra>”» si hay más de una, y «Buscar a una persona por su nombre de usuario» (abre `LedgerChatUserSearch`). Se mantiene el botón actual de @usuario, enlace o dirección.
- **Casos límite:** consulta vacía o de 1 carácter (no busca mensajes, solo chats); mayúsculas, tildes y ñ («Ruiz» = «ruiz», «camion» encuentra «camión»); texto de sistema y señales (`isSystemSignal`) fuera; mensajes borrados para mí, chats vaciados (`survivesClear`) y ocultos fuera; chats archivados incluidos y marcados; 10 000 mensajes sin bloquear la pantalla (por lotes, con un tope de resultados por grupo y «Ver más»).
- **Ctrl/⌘ K sin chat abierto** lleva el foco a este campo (hoy no hace nada y deja la búsqueda del chat abierta para el siguiente).

## 3. Datos

Todo en el dispositivo. Índice en memoria construido a partir de lo que ya está descifrado (estado `messages` de `LedgerChatV2` y, si se aprueba, una lectura acotada de la base local de XMTP por conversación). No se guarda ningún índice en disco en la primera versión; nada en Prisma ni en el canal de sincronización.

## 4. API

Ninguna ruta nueva. La búsqueda por nombre de usuario sigue en la ruta que ya usa `LedgerChatUserSearch`.

## 5. Privacidad

- Nada de lo que se escribe sale del dispositivo: ni a nuestro servidor, ni a XMTP, ni a la otra persona. Test que lo fija: la función de búsqueda es pura y el componente no llama a `fetch`.
- Solo encuentra lo que este dispositivo ya ha descifrado; los mensajes antiguos de otros dispositivos no están, y la pantalla lo dice (tablero 046).
- No cambia la pantalla 220 (qué ve el servidor).

## 6. Ajustes

Ninguno.

## 7. Tests y criterio de aceptación

- `lib/chat/local-search.ts` (puro): normalización (tildes, mayúsculas, ñ), exclusión de señales, borrados y vaciados, agrupación por chat, tope por grupo, consulta de 0 y 1 caracteres, 10 000 mensajes en menos de 50 ms en Node.
- Test de fuente: el campo filtra la lista; el panel no tiene `fetch`; los textos pasan por `t()` y están en es/de/ru/zh; sin acciones solo con hover.
- Harness `/chat?e2e=chatlist&q=planos` y `&q=presupuesto%20obra` (sin resultados), con captura a 390, 412 y 1440.
- **Aceptación:** escribir «planos» en la lista con los datos del harness muestra 1 chat, los mensajes y los 2 archivos del tablero; «presupuesto obra» muestra el estado 046; ninguna petición de red durante la búsqueda.

## 8. Textos del tablero que cambian

- «Se busca en este ordenador» → «en este dispositivo» (también hay móvil).
- «Nada de lo que escribes sale de aquí»: se mantiene, respaldado por el test de privacidad.
- El tablero muestra «Comunidades» como filtro; la lista hoy filtra por Todos, No leídos, Grupos y Pagos. Se propone que el filtro de Comunidades viva solo dentro de la búsqueda.

## 9. Riesgos y lo que no se hace

- Leer el historial completo de cada conversación de la base de XMTP puede ser lento en móviles con muchos chats: la primera versión busca en lo ya cargado y dice «en este dispositivo»; ampliar a la base completa es una decisión aparte.
- No se busca en el servidor ni en otros dispositivos, ni dentro del contenido de los archivos (solo su nombre).
- No toca la wallet, el ID card, claves ni pagos: los mensajes de pago aparecen como «Pago» sin importe en el fragmento.

**Decisión que se pide al operador:** aprobar esta ficha tal cual, o limitarla a chats y mensajes ya cargados (sin lectura de la base de XMTP).

## 10. Integración (ola 55, 22-12-2026)

Lo que quedó en el código, frente a lo que proponía esta ficha:

- **Hecho.** `lib/chat/local-search.ts` (pura: plegado de mayúsculas y tildes, todas las palabras, mensajes del más nuevo al más antiguo, archivos por nombre, tope de 200 por tipo, 2 caracteres para buscar en mensajes) y `components/chat/list/LocalSearchResults.tsx` (Todo, Chats, Mensajes, Archivos; «Ver todo»; estado 046 con «Buscar solo “…”» y «Buscar a una persona por su nombre de usuario», que abre `LedgerChatUserSearch`). `LedgerChatV2` la monta en la lista mientras el campo tiene texto, con los chats de `listableChats()` (la misma cadena que la lista: vaciados, borrados y canales de comunidad fuera) y con las reglas del hilo: vaciado, borrado para mí, mensajes que desaparecen ya quemados y chats bloqueados con PIN (su nombre se encuentra; su contenido no). Solo se busca como texto lo que `formatMessagePreview` enseña como texto. Ctrl/⌘ K sin chat abierto lleva al campo. El campo tiene «Borrar búsqueda».
- **Dónde se busca (y la pantalla lo dice así):** el nombre que ves de cada chat, la última línea de cada chat (la de la lista) y los mensajes que la app tiene cargados en memoria, que son los de los chats abiertos hace poco (`messages`, recortado por chat en `LedgerChatV2`). No se lee la base local de XMTP ni nada del servidor.
- **No hecho, y por qué:** comunidades y canales (sus publicaciones no están en `messages` y su lista vive en `LedgerCommunitiesTab`: queda para una ampliación); notas privadas (no están en el tablero); el panel de escritorio en la columna de contenido (los resultados salen en la columna de la lista en todos los tamaños, y el chat abierto se queda donde está); «Ver más» por grupo dentro de un chat (hay «Ver todo» por tipo).
- **Evidencia:** `test/unit/chat/local-search-boards-045-046.test.ts`; harness `/chat?e2e=chatlist&q=planos` y `&q=presupuesto%20obra`; capturas `harness-chatlist-search` y `harness-chatlist-search-empty`.
