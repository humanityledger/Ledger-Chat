# Ficha 158: respuestas a tu historia

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas, no fija texto legal, no modera a nadie y no guarda nada nuevo en el servidor (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 158
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 73 (23-dic-2026), antes del código.

## 1. Hoy

Comprobado con `git grep` sobre `main` 9e25d71:
- Responder a una historia (151, ola 69) manda un mensaje normal del chat privado con la cita de la historia en el envoltorio de la respuesta citada (080): `__REPLY__story-<tipo>-<id de la historia>__SNIPPET__<texto>__::<cuerpo>` (`lib/chat/story-reply.ts`, `parseStoryReplyId`). La ficha 151 deja 158 para su ola, apoyada en ese id.
- Ese envoltorio puede ir dentro de un mensaje temporal (`__BURN_<s>__::`) o de un hilo (`__THREAD__<id>__::`), como cualquier respuesta (`LedgerChatV2`, envío normal y nota de voz).
- Los mensajes descifrados se guardan en el dispositivo, en IndexedDB (`lib/chat/indexeddb.ts`, `chatDB`, almacén `messages`): uno recibido lleva `senderAddress` = quien lo manda y `conversationId` = `dm-<esa dirección>`; uno enviado lleva tu dirección y `dm-<la otra persona>`.
- En tu propia historia, el visor (`components/chat/status/StoryViewer.tsx`) enseña «N visualizaciones» y la lista de quién la vio (150), que sí sale del servidor (`/api/chat/stories/[id]/views`). No hay ninguna lista de respuestas.
- Las historias no tienen «me gusta» ni reacciones: ni en `app/api/chat/stories` ni en el visor. La fila «Le ha gustado» del tablero no tiene código detrás.

## 2. Qué hace

- En tu historia, junto a «N visualizaciones», un segundo botón «N respuestas» (icono de respuesta y palabra; «Respuestas» mientras se cuenta). Al tocarlo, la historia se pausa y se abre la hoja «Respuestas a tu historia»:
  - debajo del título, de qué historia se trata: el principio del texto (historia de texto) o «Foto»/«Vídeo»;
  - una fila por respuesta, la más reciente arriba: avatar, nombre y, debajo, «texto de la respuesta» · hace N min. Una nota de voz se lee «Mensaje de voz»; cualquier otra cosa, «Mensaje»;
  - tocar una fila cierra el visor y abre el chat privado con esa persona (la respuesta está allí);
  - la nota: «Cada respuesta llega a vuestro chat privado. Nadie más la ve.» y «Solo salen las respuestas que hay en los chats de este dispositivo.»;
  - vacío: «Todavía no hay respuestas.»; cargando: «Cargando».
- Se cuenta y se lista al abrir tu historia, leyendo los mensajes guardados en este dispositivo. Nada se pide a la red.

Casos límite: respuesta enviada por ti (otra cuenta tuya en el mismo navegador, o tú respondiendo a tu propia historia) → no cuenta; cita de una historia que no es tuya o que ya caducó → no sale (el visor solo enseña tus historias activas); mensaje temporal ya caducado → no sale; respuesta con hilo o temporal → sale igual; mensaje repetido (mismo id) → una sola fila; cuerpo vacío → «Mensaje»; texto largo → una línea, cortado a 120 caracteres con «…»; base de datos que no abre (navegación privada en Firefox antiguo) → «Todavía no hay respuestas.», sin error; contacto sin nombre → la dirección corta, como en el resto de la pestaña.

## 3. Datos

- Nada nuevo en el dispositivo, en la sincronización, en el servidor ni en Prisma. Ninguna migración.
- Se leen los mensajes que ya están en `chatDB` (`getAll('messages')`) y se filtran en memoria con lógica pura (`lib/chat/story-replies.ts`). No se guarda el resultado.

## 4. API

Ninguna ruta nueva ni cambiada.

## 5. Privacidad

- Sale del dispositivo: nada. La lista se calcula aquí.
- Nuestro servidor: no ve nada nuevo. Sigue sin saber quién responde a qué historia.
- XMTP: lo de siempre.
- La otra persona: no se entera de que miras la lista.
- «Nadie más la ve» lo respalda 151: la respuesta es un mensaje de extremo a extremo entre las dos personas (y sus dispositivos).
- 220 no cambia.

## 6. Ajustes

Ninguna clave nueva en `lib/settings/schema.ts`.

## 7. Tests y criterio de aceptación

`test/unit/chat/story-replies-board-158.test.ts`:
- `readStoryReply`: lee la cita sola, dentro de `__BURN_…__::` y de `__THREAD__…__::`; no lee una respuesta citada normal ni un mensaje reenviado;
- `storyRepliesFrom`: solo recibidas (remitente distinto de ti y `conversationId` = `dm-<remitente>`), solo de tus historias, sin repetidos, sin temporales caducados, de la más nueva a la más antigua, texto en una línea y cortado, «voz» y «otro» bien clasificados, mayúsculas y minúsculas en las direcciones;
- `groupStoryReplies` agrupa por historia sin perder ninguna;
- fuente: el visor solo enseña el botón en tu historia, pausa al abrir, la fila es un botón de 44 px o más que llama a `onOpenReply`; la pestaña Historias usa `useStoryReplies` y abre el chat; el hook no llama a `fetch` ni guarda nada; textos por `t()` y en es, de, ru y zh; nada solo en hover ni nada que palpite; harness `sheet=story-replies` y su captura.
- render con `renderToStaticMarkup` del visor con la hoja abierta.

Criterio: con dos respuestas de Sara y Marc a tu historia de texto «Domingo de lectura» en este dispositivo, al abrir tu historia el botón dice «2 respuestas» y la hoja enseña a Marc arriba (la más reciente) y a Sara debajo, con su texto; tocar a Sara abre vuestro chat.

## 8. Textos del tablero que cambian

- «Le ha gustado · hace 40 min» se quita: las historias no tienen «me gusta» (`gen/s3.py` corregido: la segunda fila es otra respuesta).
- Se añade a la nota «Solo salen las respuestas que hay en los chats de este dispositivo»: una respuesta que solo tiene otro de tus dispositivos no se cuenta aquí.

## 9. Riesgos y lo que no se hace

- No hay «me gusta» en las historias ni se añaden.
- No hay una bandeja fuera del visor, ni respuestas de historias ya caducadas: la lista va con la historia que estás viendo.
- No se salta al mensaje concreto dentro del chat: se abre el chat (hoy la pestaña solo sabe abrir un chat por dirección).
- Leer todos los mensajes guardados al abrir tu historia cuesta lo mismo que la copia de seguridad (`snapshotChatHistory`); se hace una vez por apertura, no en cada fotograma.
