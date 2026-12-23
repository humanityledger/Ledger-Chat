# Ficha 097: copiar el enlace de un mensaje

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 097
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 22 de diciembre de 2026 en la ola 61, sobre `main` en c29ceb7. Se revierte con una palabra del operador. Tampoco toca identidad, moderación ni datos del servidor: el enlace no sale por ningún sitio que no elija la persona al pegarlo.

## 1. Hoy (comprobado con `git grep`)

- El menú de un mensaje (diseño 064) vive en `components/terminal/LedgerChatV2.tsx` (`aria-label={tr("Message actions")}`): Responder, Responder en hilo, Reenviar, Copiar, Fijar, Guardar, Detalles, Seleccionar, Editar, pagos, Denunciar y borrar. No hay enlace a un mensaje concreto.
- Cada mensaje que el dispositivo ha visto se guarda en su base local `chatDB` (`lib/chat/indexeddb.ts`, IndexedDB `HumanityLedgerChatDB`), con `conversationId` = `dm-<dirección o id de grupo>`; `chatDB.getMessage(id)` lo lee por su id.
- Los id de XMTP son 64 caracteres hexadecimales; los temporales empiezan por `optimistic-` (chat), `local-` (comunidades) o `sched_` (programados).
- La app ya abre enlaces con almohadilla: `/chat#u=<token>` (perfil, `app/u`). `revealMessage(id)` (`lib/chat/reveal-message.ts`) lleva a un mensaje del hilo abierto (lo usan la búsqueda 045 y las fijadas).
- Las reglas de qué enseña la lista y el hilo: `listableChats()` (chats borrados, vaciados y canales de comunidad fuera), `isHidden` (borrado para mí), `clearedAtMs` + `survivesClear` (vaciado), `ledger_locked_<chat>` (chat con PIN), mensajes `__BURN_…` (desaparecen).
- Las vistas previas de enlaces las pide el servidor: `/api/link-preview?url=…` (`LedgerLinkPreview.tsx` en la burbuja y `detectLinkPreview` en el compositor).

## 2. Qué hace

- **Copiar enlace** en el menú del mensaje, justo después de «Copiar». Copia `https://<sitio>/chat#m=<id del mensaje>` y avisa con el texto del tablero: «Enlace copiado. Solo lo abre quien ya está en este chat.» Si el portapapeles no deja, «No se pudo copiar el enlace».
- Solo aparece para mensajes con id de la red (64 hex): no para los que aún no se han enviado, los programados ni los que desaparecen (`__BURN_…`), porque el enlace sobreviviría al mensaje.
- **Abrir un enlace:** al cargar `/chat#m=<id>` (o al pegarlo en la barra con la app abierta, `hashchange`), la app quita el id de la barra de direcciones, busca el mensaje en `chatDB` de este dispositivo y, si el chat lo enseñaría, abre ese chat y lleva al mensaje. Si el chat tiene PIN, abre su candado como desde la lista.
- **No está:** si este dispositivo no tiene el mensaje, o el chat está borrado o vaciado aquí, o el mensaje se borró para mí o ya desapareció: «Este mensaje no está en este dispositivo. Un enlace a un mensaje solo lo abren las personas de su chat, en un dispositivo que tenga el mensaje.»
- Casos límite: el id se lee solo si la almohadilla es exactamente `#m=` + 64 hex (mayúsculas se aceptan y se pasan a minúsculas); la lista de chats puede tardar en cargar tras entrar, así que se reintenta hasta 8 s antes del aviso; abrir el mismo enlace dos veces lleva al mismo sitio.

## 3. Datos

- Nada nuevo. El enlace se construye en el dispositivo con el origen y el id; la búsqueda es en `chatDB` (dispositivo). Sin Prisma, sin canal de sincronización, sin XMTP.

## 4. API

- Ninguna ruta nueva. Ninguna petición al copiar ni al abrir.

## 5. Privacidad

- **Qué lleva el enlace:** solo el id del mensaje. Ni dirección, ni chat, ni texto (test).
- **Nuestro servidor:** el id va detrás de `#`, y el navegador no manda esa parte al pedir `/chat`. Además, un enlace a un mensaje nunca se pide a `/api/link-preview` (ni en la burbuja ni en el compositor), así que tampoco llega por ahí. Nada nuevo que contar en la pantalla 220.
- **Quien recibe el enlace sin estar en el chat:** no tiene el mensaje, así que ve «no está en este dispositivo». El id solo no da acceso a nada: el contenido está cifrado por XMTP para los miembros.
- **Dónde lo pegue la persona:** si lo pega fuera de la app (otro servicio), ese servicio ve el id. Es una cadena sin significado fuera del chat.

## 6. Ajustes

- Ninguno.

## 7. Tests y criterio de aceptación

- `test/unit/chat/message-link-board-097.test.ts`: qué mensajes tienen enlace (id de red, nunca los que desaparecen), la forma del enlace (sin dirección, chat ni texto, sin parámetros), la lectura estricta de `#m=`, el reconocimiento de un enlace a un mensaje (sin vista previa en la burbuja ni en el compositor), adónde lleva con las reglas de la lista (borrado, vaciado, borrado para mí, desaparecido, PIN, otro chat, otro id, sin registro), idempotencia, y la estructura de la pantalla: la entrada entre Copiar y Fijar, el texto por `tr()`, el id fuera de la barra antes de buscar, ninguna petición, y las claves en es/de/ru/zh.
- Aceptación: en dos dispositivos de la misma persona con el chat cargado, el enlace abre el mensaje; en una cuenta que no está en el chat, el aviso; en el panel de red, ninguna petición con el id.

## 8. Textos del tablero que cambian

- Ninguno. El tablero D097 solo dibuja el aviso «Enlace copiado. Solo lo abre quien ya está en este chat.», que es cierto: quien no está en el chat no tiene el mensaje.

## 9. Riesgos y lo que no se hace

- **Mensajes antiguos:** el chat se abre, pero si el mensaje es anterior a lo que el hilo ha cargado (las últimas 50 líneas por página), `revealMessage` no lo encuentra y el hilo queda al final. Cargar páginas hasta llegar es otra pieza.
- **Otro dispositivo sin historial:** una persona del chat en un dispositivo nuevo, que aún no tiene ese mensaje, ve el aviso. Es lo que dice el aviso.
- **Sin sesión:** si el enlace se abre sin haber entrado, la entrada puede perder la almohadilla por el camino; no se ha comprobado en un navegador real.
- **Comunidades:** sus publicaciones tienen otro menú y otro almacén; fuera de esta ficha.
- Sin captura revisada: el menú está dentro de `LedgerChatV2` y ningún harness lo dibuja.
