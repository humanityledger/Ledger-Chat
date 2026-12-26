# Ficha 054: nuevo chat

```
Estado: Aprobada por el operador (26-12-2026), forma B: «Hoja propia» (docs/plan/DECISIONES_2026-12-26.md)
Pantallas: 054
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 92 (24-dic-2026), bloque A del plan («Solo diseño», ola 36), sobre `main` 98ce1ab. La pantalla está en «Solo diseño», pero desde la ola 36 se queda fuera por la misma duda: hoy «Nuevo chat» no abre ninguna pantalla, lleva el foco al buscador de la lista, y el tablero es una pantalla propia. Integrarlo cambia lo que hace un botón de todas las sesiones, y las órdenes de esta ejecución dicen que las «Solo diseño» se integran sin cambiar el comportamiento. **Necesita decisión** del operador (§9) sobre ese cambio. No toca dinero, claves, identidad, moderación ni textos legales. Sin código hasta que la apruebe.

## 1. Hoy (comprobado con `git grep` en `main` 98ce1ab)

- **El tablero** (`D054.dc.html`, móvil): «Volver» y el título «Nuevo chat»; un campo «Nombre de usuario o nombre»; una tarjeta con «Nuevo grupo», «Nueva comunidad» y «Escanear un código»; la sección «Contactos» con una fila por persona (foto, nombre, «Persona verificada»).
- **«Nuevo chat» lleva el foco al buscador** `ledger-new-chat-input` («Search or start a new chat», `ChatListSearch` de `components/chat/list/ChatListHeader.tsx`) desde todos sus sitios: el botón de `ChatListDesktopTitle` (escritorio), el menú «Más» de la lista (`components/terminal/LedgerChatV2.tsx`, también en el móvil), `ChatPickPane` y `FirstSyncPanel` (columna de contenido del escritorio). Ctrl/⌘ K hace lo mismo (045).
- **Qué hace el buscador:** con texto, la lista pasa a ser la búsqueda en el dispositivo (045 y 046, `renderLocalSearch`); si el texto es un @usuario exacto, un enlace de Ledger Chat o una dirección, sale «Escribir a …» y Enter abre el chat (`handleStartConversation`).
- **Lo demás del tablero ya existe por separado:**
  - «Añadir un contacto» (184, `components/chat/LedgerChatUserSearch.tsx`): búsqueda en la red por @usuario, nombre o dirección (`GET /api/chat/users/search`), «Enviar solicitud» y «Otras formas» (escanear un código, mi código o enlace). Se abre desde `onFindUsername`.
  - «Escanear un código» (049, `setShowScanner`) y «Nueva comunidad» (`components/communities/CreateCommunitySheet.tsx`, desde la pestaña Comunidades).
  - La lista de contactos (188, `components/chat/list/ContactsList.tsx`) con la marca dorada de quien verificó (`GoldTickFor`).
- **«Nuevo grupo» no existe** como acción: ninguna pantalla crea un grupo de chat (`createSecureGroup` solo lo llaman las comunidades, `lib/communities/mls.ts`), y 104 y 105 se retiraron por decisión del 16-12-2026.

## 2. Qué haría (si se decide que sí)

**Forma B (recomendada): la hoja del tablero.**
- «Nuevo chat», desde el menú «Más», el botón del escritorio, `ChatPickPane` y `FirstSyncPanel`, abre una hoja `NewChatSheet` con `LdHeader` («Volver», un `h1` «Nuevo chat») y `useBackLayer`.
- El campo filtra **tus contactos** en el dispositivo mientras escribes. Si el texto es un @usuario exacto, un enlace o una dirección, sale la misma fila «Escribir a …» de hoy, con la misma función. Debajo, «Buscar en Ledger Chat» abre «Añadir un contacto» (184) con el texto escrito: la búsqueda en la red sigue siendo esa hoja, con sus solicitudes.
- Tarjeta de acciones: «Nueva comunidad» (abre `CreateCommunitySheet`) y «Escanear un código» (el escáner de hoy). «Nuevo grupo», fuera.
- Sección «Contactos»: los de `ContactsList`, en orden alfabético, con `GoldTickFor`. «Persona verificada» solo donde la marca dorada lo respalda; sin marca, sin palabra.
- El buscador de la lista se queda como está para buscar; Ctrl/⌘ K sigue yendo a él.
- Estados: sin contactos («Aún no tienes contactos», con «Buscar en Ledger Chat»), ningún contacto coincide, sin conexión (el filtro local funciona; «Escribir a» y la búsqueda en la red dicen que hace falta conexión), texto largo en alemán, 200 %, oscuro, 360 px y escritorio (la hoja centrada, como 184).

**Forma C: sin hoja.** «Nuevo chat» sigue llevando el foco; con el campo enfocado y vacío, debajo salen las acciones y los contactos en lugar de la lista. Cambia lo que se ve al tocar el buscador para filtrar, que es lo que más se usa: no la recomendamos.

**Forma A: retirar el tablero.** El buscador ya es «Busca o empieza un chat nuevo» y las piezas del tablero existen por separado.

## 3. Datos

Ninguno nuevo. Los contactos salen de `getLocalContacts` (dispositivo, sincronizados como hoy); nada nuevo en Prisma, XMTP ni el canal de sincronización.

## 4. API

Ninguna ruta nueva. La búsqueda en la red sigue siendo `GET /api/chat/users/search`, solo cuando la persona pulsa «Buscar en Ledger Chat», como hoy en 184.

## 5. Privacidad

Filtrar contactos no sale del dispositivo. Lo que escribes solo llega a nuestro servidor si eliges buscar en la red (igual que hoy en 184) o abres un @usuario o un enlace (igual que hoy con Enter). 220 no cambia.

## 6. Ajustes

Ninguno.

## 7. Tests y criterio de aceptación

- Lógica pura (`lib/chat/new-chat.ts`): filtro de contactos sin distinguir mayúsculas ni acentos; qué texto da «Escribir a …» (las mismas reglas que hoy: `parseProfileLink`, dirección de 40 hexadecimales, `looksLikeUsername`); orden alfabético estable; lista vacía.
- Fuente: los cuatro sitios de «Nuevo chat» abren la hoja; Ctrl/⌘ K sigue en `ledger-new-chat-input`; no hay «New group»; «Persona verificada» solo junto a `GoldTickFor`; todo texto pasa por `t()`; nada depende del hover.
- Harness: `/chat?e2e=chatlist&sheet=new-chat`, captura a 390, 412 y 1440, claro y oscuro.
- Aceptación: desde «Nuevo chat» se llega a un chat con un contacto en dos toques, y nada de lo que se hacía antes desaparece.

## 8. Textos del tablero que cambian

- «Nuevo grupo»: fuera (no existe crear un grupo de chat).
- «Nombre de usuario o nombre»: busca en tus contactos; en la red, con «Buscar en Ledger Chat».
- «Persona verificada»: solo con la marca dorada.

## 9. Riesgos, lo que no se hace y decisiones

- **Decisión 1 (el operador):** A (retirar), B (la hoja) o C (sin hoja). Recomendación nuestra: B, porque es lo que dibuja el tablero y deja el buscador para buscar.
- Riesgo: quien ya usa «Nuevo chat» para escribir en el buscador encuentra una hoja; el campo de la hoja recibe el foco al abrirse, así que escribir sigue siendo lo primero.
- No se hace: un camino nuevo para crear grupos, búsqueda en la red mientras se escribe ni cambios en 184, 045 o 188.
