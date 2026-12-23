# Ficha 052: carpetas de chats

```
Estado: Propuesta
Pantallas: 052 (Carpetas de chats)
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 22 de diciembre de 2026 en la ola 59, sobre `main` en 9d2ea8a. La ejecución programada del 14-dic del operador («integrar todas, con su backend y sus APIs») pide la ficha y luego el código; esta función no toca dinero, claves, identidad, moderación ni textos legales y no necesita ningún dato que decida el operador, así que se implementa en la misma ola. El operador puede rechazarla en el PR.

## 1. Hoy (comprobado con `git grep`)

- La lista tiene cuatro filtros fijos: Todos, No leídos, Grupos y Pagos (`components/chat/list/ChatListChrome.tsx`, `CHAT_FILTERS`; el filtro se aplica en `components/terminal/LedgerChatV2.tsx`, estado `chatFilter`). «Pagos» enseña los chats cuyo último mensaje es un pago (`isPaymentChat`).
- No hay carpetas: nada en `lib/`, `components/` ni en el esquema de sincronización.
- El estado que debe verse igual en todos tus dispositivos (archivar, silenciar, fijar…) vive en `DeviceStateStore` (`lib/sync/deviceState.ts`) y viaja por el canal de sincronización (`lib/sync/runtime.ts`, `setSynced`): un grupo de XMTP cuyo único miembro es tu propia cuenta (`lib/sync/xmtpSyncChannel.ts`), cifrado de extremo a extremo con MLS. Solo se aceptan las claves de `KEY_RULES` (`lib/sync/lww.ts`).

## 2. Qué hace

- **Entrada:** un chip «Carpetas» (icono de carpeta y palabra) al final de la fila de filtros. Si tienes carpetas, cada una sale como un chip más, después de Pagos y antes de «Carpetas».
- **Hoja «Carpetas»** (`LdSheet`): «Ordena tus chats a tu manera». Una fila por carpeta, con su nombre y «N chats» (los chats de tu lista que están en ella); tocarla filtra la lista por esa carpeta. Cada fila tiene «Editar» siempre visible (no depende del ratón). Debajo, la fila automática «Pagos · Chats cuyo último mensaje es un pago · automática», que activa el filtro de siempre. Botón «Nueva carpeta». Nota: «Las carpetas se guardan en este dispositivo y llegan a tus otros dispositivos cifradas de extremo a extremo. Las personas de tus chats no ven tus carpetas.»
- **Crear o editar** (`LdSheet`): campo «Nombre» (hasta 40 caracteres) y la lista de tus chats como casillas (`role="checkbox"`). «Crear carpeta» o «Guardar». Al editar, «Eliminar carpeta», que pregunta antes con `ConfirmDialog`: los chats se quedan en tu lista; solo desaparece la carpeta, en todos tus dispositivos.
- **Con una carpeta elegida:** la lista enseña solo sus chats (los archivados siguen en Archivados, como con cualquier filtro). Sin ninguno: «No hay chats en esta carpeta» y el botón «Añadir chats», que abre la edición.
- **Casos límite:** nombre vacío o solo espacios → no se guarda y se dice por qué; nombre repetido (sin distinguir mayúsculas) → «Ya tienes una carpeta con ese nombre»; hasta 20 carpetas (límite técnico del canal de sincronización: cada chat de cada carpeta es una clave), con la razón al llegar; un chat borrado o que ya no está en la lista no cuenta en «N chats»; si la carpeta elegida se elimina desde otro dispositivo, la lista vuelve a «Todos»; dos dispositivos que añaden chats distintos a la misma carpeta a la vez conservan los dos (una clave por chat, la última escritura gana por clave); las direcciones se comparan en minúsculas; un chat cuya clave no acepta el canal de sincronización no se ofrece.

## 3. Datos

Solo en tus dispositivos, por el canal de sincronización que ya existe. Dos claves nuevas en `KEY_RULES` (`lib/sync/lww.ts`):
- `folder:<id>` → el nombre (texto de 1 a 40 caracteres) o `null` (eliminada). `<id>` son de 6 a 24 letras minúsculas y cifras, creado en el dispositivo (tiempo en base 36 y 4 caracteres al azar), y ordena las carpetas por creación.
- `infolder:<id>:<chat>` → `true` o `null`.

Nada en el servidor, nada en Prisma, ninguna migración.

## 4. API

Ninguna ruta nueva.

## 5. Privacidad

- Sale del dispositivo: los nombres de tus carpetas y qué chats hay en cada una, solo hacia tus propios dispositivos, por el grupo de sincronización de XMTP (cifrado de extremo a extremo; el nodo de XMTP no ve el contenido).
- Nuestro servidor: no ve nada nuevo. No cambia la pantalla 220.
- La otra persona: no sabe en qué carpeta está.
- En este dispositivo, el estado sincronizado se guarda en `localStorage` sin cifrar, como el resto de ese estado (archivados, silenciados…). Por eso la nota no dice «cifradas en tus dispositivos», que es lo que ponía el tablero.

## 6. Ajustes

Ninguno.

## 7. Tests y criterio de aceptación

- `lib/chat/chat-folders.ts` (puro): leer las carpetas del estado (con y sin tumbas `null`, chats de carpetas que no existen, mayúsculas, ids inválidos), limpiar el nombre (espacios, control, 40 caracteres), nombre vacío o repetido, el tope, crear, renombrar, cambiar los chats (solo las diferencias), eliminar (la carpeta y cada chat), contar solo los chats de la lista, el filtro `folder:<id>` de ida y vuelta, y que cada clave que escribe la acepta `isValidOp`.
- Test de fuente y de marcado (`test/unit/chat/folders-board-052.test.ts`): la hoja con título, nota y «Nueva carpeta»; la fila automática de Pagos; casillas con `aria-checked`; eliminar por `ConfirmDialog`; sin `window.confirm`, sin acciones solo con hover, sin animación ni colores heredados; textos en es/de/ru/zh; harness y captura.
- Harness `/chat?e2e=chatlist&state=folders` (la hoja abierta con dos carpetas) y `&state=folder-edit` (la edición), con sus capturas.
- **Aceptación:** en el harness, la fila de filtros enseña «Trabajo», «Familia» y «Carpetas»; la hoja dice «Trabajo · 2 chats», «Familia · 1 chat» y la fila automática de Pagos; la edición marca los chats de la carpeta.

## 8. Textos del tablero que cambian

- «Las carpetas se guardan cifradas en tus dispositivos» → «se guardan en este dispositivo y llegan a tus otros dispositivos cifradas de extremo a extremo» (ver §5).
- «Pagos · Chats con pagos recientes» → «Chats cuyo último mensaje es un pago», que es lo que hace el filtro.
- «Los demás no saben en qué carpeta están» → «Las personas de tus chats no ven tus carpetas».

## 9. Riesgos y lo que no se hace

- No hay carpetas automáticas nuevas (solo Pagos, que ya existía), ni reordenar carpetas, ni iconos o colores por carpeta, ni contadores de no leídos por carpeta: el tablero no los pide o la app no tiene el dato.
- Eliminar una carpeta no borra ningún chat ni mensaje; no tiene «Deshacer», y por eso pregunta.
- Las comunidades y sus canales no entran en carpetas: no están en la lista de chats.
