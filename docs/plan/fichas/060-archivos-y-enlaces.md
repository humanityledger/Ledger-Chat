# Ficha 060: archivos y enlaces de un chat

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 060
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 22 de diciembre de 2026 en la ola 57, sobre `main` en acdc001. Se revierte con una palabra del operador.

## 1. Hoy (comprobado con `git grep`)

- Información del contacto (`components/chat/ContactInfoPanel.tsx`, `ContactInfoSections`, en la hoja del móvil y en la columna de escritorio de `ChatDetailsPanel`) tiene el grupo «Multimedia y archivos» con tres filas: «Fotos y archivos», «Pagos» y «Enlaces». Solo cuentan (`countShared`). «Fotos y archivos» abre un diálogo que repite la cifra; «Enlaces» no abre nada.
- Las comunidades ya tienen la pieza completa: `components/communities/CommunityMediaSheet.tsx` (pestañas, búsqueda, miniaturas que se descifran al verse, visor, descarga) sobre `lib/communities/media-index.ts` (`buildMediaIndex`, `searchMedia`), que clasifica cada mensaje por su propio texto: `hl.attachment`, `hl.largefile`, los formatos antiguos `[ATTACHMENT:…]` y `__AUDIO__`, `[GIF]`, encuestas y enlaces. Es el mismo formato que usan los chats privados.
- Las miniaturas y las descargas pasan por `loadAttachment` (`components/chat/RemoteAttachmentBubble.tsx`): baja el archivo cifrado de `/api/chat/attachments/<id>` (mismo origen) y lo descifra en el dispositivo, igual que la burbuja del chat.

## 2. Qué hace

- «Fotos y archivos» y «Enlaces» abren la pantalla «Archivos y enlaces» del chat (título, y debajo el nombre del chat), en la pestaña que toca: fotos y vídeos (o archivos, si no hay fotos), o enlaces.
- Tres pestañas, como el tablero: **Fotos y vídeos** (cuadrícula de tres columnas, agrupada por mes; cada miniatura se descifra cuando entra en pantalla; el vídeo lleva el icono de reproducir; tocar abre el visor de las comunidades), **Archivos** (filas con el tipo en letras, PDF, ZIP, XLS…, el nombre y «Tú · 2,4 MB · 12 dic»; botón de descarga cuando el archivo es un adjunto cifrado) y **Enlaces** (filas con el enlace sin `https://`, quién lo mandó y cuándo; se abre en el navegador).
- Un buscador filtra la pestaña abierta por nombre de archivo o por enlace.
- Quién lo mandó: «Tú» o el nombre del contacto en un chat de dos. En un grupo solo «Tú»; de los demás no se pone nombre (la lista de miembros no está en este componente).
- Estados: vacío por pestaña («Todavía no hay fotos ni vídeos», «Todavía no hay archivos», «Todavía no hay enlaces»); búsqueda sin resultados («Nada coincide con tu búsqueda»); sin conexión, la miniatura que no se puede bajar se queda con el icono de foto. No hay estado de carga: la lista sale de los mensajes que ya están en memoria.
- Escape, el botón Volver y el gesto de atrás (`useBackLayer`) cierran el visor primero y luego la pantalla.
- Casos límite: los mensajes que se borran al leerlos (`__BURN_…`) y los mensajes de control no entran; una respuesta o un reenvío cuentan por lo que llevan; un mismo enlace repetido en un mensaje sale una vez; una fecha que no se puede leer deja la fila sin fecha.

## 3. Datos

Ninguno nuevo. Todo sale de los mensajes de ese chat que ya están cargados en el dispositivo. Nada en Prisma, en el canal de sincronización ni en XMTP. No se guarda nada.

## 4. API

Ninguna nueva. Las miniaturas y descargas usan la ruta de adjuntos que ya usa la burbuja.

## 5. Privacidad

- Hacer la lista no envía nada: se construye en el dispositivo.
- Ver una miniatura o descargar un archivo pide a nuestro servidor el archivo **cifrado**, como al verlo en el chat; el servidor no puede abrirlo.
- Abrir un enlace lo abre el navegador: esa web ve tu IP, como en cualquier visita. La pantalla lo dice.
- Nada nuevo que contar en la pantalla 220.

## 6. Ajustes

Ninguno nuevo.

## 7. Tests y criterio de aceptación

`test/unit/chat/chat-files-board-060.test.ts`:
- `buildChatFiles()` reparte fotos, vídeos, archivos y enlaces en sus tres pestañas, lo más nuevo primero, con «tú» o «la otra persona» según la misma regla de la lista de mensajes; deja fuera lo que se borra al leerlo, los controles, las notas de voz, los GIF y las encuestas.
- `fileBadge()`: la extensión en mayúsculas (como mucho cuatro letras) o, sin extensión, la del tipo MIME; si no, «FILE».
- `groupByMonth()`: un grupo por mes en el orden de la lista; el año solo cuando no es el actual.
- `firstChatFilesTab()`: fotos, o archivos si no hay fotos, o fotos si no hay nada.
- La pantalla: un `h1`, textos por `t()`, las tres pestañas, la búsqueda con etiqueta, el aviso del enlace y el de «en este dispositivo», nada que dependa del hover, nada en bucle, `rel="noopener noreferrer"` en los enlaces, `useBackLayer`.
- `ContactInfoSections` abre la pantalla desde «Fotos y archivos» y desde «Enlaces», y ya no tiene el diálogo que solo contaba.

## 8. Textos del tablero que cambian

- «Las vistas previas las pide nuestro servidor, así esas webs no ven tu IP»: no es verdad del todo (la imagen y el icono de la vista previa se cargan desde la web, `app/api/link-preview/route.ts` y `LinkPreviewCard`) y esta pantalla no dibuja vistas previas. Se cambia por «Un enlace se abre en tu navegador. Esa web ve tu IP, como en cualquier visita.».
- «Guardado cifrado en este dispositivo · 1,7 GB · Liberar»: no hay una cifra de almacenamiento por chat. Se cambia por «Sale de los mensajes que ya están en este dispositivo.».
- La duración del vídeo en la miniatura: el adjunto no la lleva. Fuera.

## 9. Riesgos y lo que no se hace

- Solo se ve lo cargado en el dispositivo: un chat largo puede tener archivos más antiguos que no salen. La pantalla lo dice.
- No se salta a la conversación desde un archivo (haría falta otra conexión con `LedgerChatV2`).
- Los archivos grandes (`hl.largefile`) se listan sin botón de descarga, como en las comunidades: se descargan desde el chat.
