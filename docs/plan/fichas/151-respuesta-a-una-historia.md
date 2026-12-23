# Ficha 151: responder a una historia con la historia citada

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas, no fija texto legal, no modera a nadie y no guarda nada nuevo en el servidor (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 151
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 69 (23-dic-2026), antes del código.

## 1. Hoy

Comprobado con `git grep` sobre `main` 2bc5e08:
- El visor de historias (`components/chat/status/StoryViewer.tsx`, 147) tiene «Responder en el chat» en las historias de otra persona, con la nota «Tu respuesta va a tu chat privado con <nombre>». El botón cierra el visor y llama a `onReply()`, y la pestaña Historias (`components/chat/LedgerUpdatesTab.tsx`) abre el chat privado con esa persona (`onOpenChat`). El chat se abre vacío: la respuesta no dice a qué historia contesta.
- Las historias viven 24 h en nuestro servidor, sin cifrado de extremo a extremo (`app/api/chat/stories/route.ts`, `lib/chat/story-expiry.ts`, `STORY_TTL_MS`). Modelo `Story` de Prisma: `id` (cuid), `mediaType` (`text`, `image` o `video`) y `contentUrl` (el texto, o la referencia del medio cifrado en reposo).
- La respuesta citada ya existe (080): el chat envía `__REPLY__<id>__SNIPPET__<texto>__::<cuerpo>` (`LedgerChatV2`, envío normal y envío de nota de voz), `MessageBubble` dibuja la cita encima del mensaje y, al tocarla, salta al mensaje citado (`revealMessage`). Los hilos (081, `lib/chat/reply-thread.ts`) se calculan a partir de esa misma marca.

## 2. Qué hace

- «Responder en el chat» en el visor abre el chat privado con la persona, como hoy, y además deja la historia citada encima del cuadro de escribir: «Respondiendo a la historia de <nombre>», el principio del texto (historia de texto) o «Foto»/«Vídeo», y la nota «La historia desaparece a las 24 horas. Tu respuesta se queda en este chat como cualquier otro mensaje, con una cita breve de la historia.». La cruz (44 px) quita la cita.
- Al enviar, el mensaje lleva la cita en el envoltorio de 080. En el chat, encima del mensaje: una pieza con el tipo de historia (icono y palabra) y «Historia de <nombre>» en quien responde, o «Tu historia» en quien la publicó; debajo, el texto citado o «Foto»/«Vídeo».
- La cita no es un botón: la historia caduca y el chat no puede abrirla, así que no se finge.
- Los hilos (081) no cuentan la cita de una historia como mensaje padre.

Casos límite: historia sin id válido (no es un cuid) → el chat se abre como hoy, sin cita; texto de más de 80 caracteres → se corta con «…»; texto con `__` o saltos de línea → se quitan y queda una línea; historia caducada mientras se escribe → la respuesta se envía igual y la cita queda (es un mensaje del chat); versión antigua de la app en el otro lado → ve una respuesta citada normal con el texto (o vacía si era foto o vídeo); en un grupo no se puede llegar a este camino (la respuesta va siempre al chat privado), y si llegara una cita así se lee «Historia».

## 3. Datos

- Nada nuevo en el dispositivo, en la sincronización, en el servidor ni en Prisma. Ninguna migración.
- La cita viaja dentro del mensaje: `__REPLY__story-<tipo>-<id de la historia>__SNIPPET__<hasta 80 caracteres del texto, o nada>__::<cuerpo>`. Lógica pura en `lib/chat/story-reply.ts`.

## 4. API

Ninguna ruta nueva ni cambiada. La respuesta sale por XMTP como cualquier mensaje.

## 5. Privacidad

- Sale del dispositivo: el mensaje de respuesta, cifrado de extremo a extremo por XMTP, solo hacia la persona que publicó la historia. Lleva el id de su propia historia y, si era de texto, hasta 80 caracteres de ese texto, que esa persona ya tiene. Ninguna imagen ni vídeo de la historia viaja en el mensaje.
- Nuestro servidor: no ve nada nuevo. No sabe quién responde a qué historia.
- XMTP: ve lo de siempre (un mensaje cifrado entre dos instalaciones).
- La otra persona: ve tu respuesta y la cita de su historia. La cita se queda en el chat cuando la historia caduca, como cualquier mensaje: la pantalla lo dice antes de enviar («con una cita breve de la historia»).
- 220 no cambia.

## 6. Ajustes

Ninguna clave nueva en `lib/settings/schema.ts`.

## 7. Tests y criterio de aceptación

`test/unit/chat/story-reply-board-151.test.ts`:
- `storyReplyId` da `story-<tipo>-<id>` para los tres tipos y `null` para ids que no son cuid (vacío, con `__`, con espacios, demasiado largo); `parseStoryReplyId` es su inverso y no reconoce ids de mensajes normales;
- `storyQuoteSnippet`: texto en una línea, sin `__`, cortado a 80 con «…»; vacío en foto y vídeo;
- ida y vuelta: el envoltorio que arma el chat con ese contexto lo leen igual `MessageBubble` (id y texto), `threadLinkOf` (no cuenta como padre) y `formatMessagePreview` (solo el cuerpo);
- `storyQuoteOwner`: la respuesta mía cita la historia de la otra persona; la recibida, la mía;
- fuente: el visor pasa la historia a `onReply`; la pestaña Historias usa `onReplyToStory`; el chat pone el contexto con `storyReplyContext` y dibuja `StoryReplyBanner`; la burbuja dibuja `StoryQuote` y no un botón; los textos pasan por `t()` y están en es, de, ru y zh; nada depende del hover; el harness `state=story` y su captura existen.

Criterio: tras tocar «Responder en el chat» en una historia de texto de Sara y enviar «Qué bien», el chat de las dos personas muestra el mensaje con «Historia de Sara»/«Tu historia» y el principio del texto, y la lista de chats enseña solo «Qué bien».

## 8. Textos del tablero que cambian

- «Vuestros mensajes se quedan en el chat» pasa a «Tu respuesta se queda en este chat como cualquier otro mensaje, con una cita breve de la historia»: con los mensajes temporales activados, la respuesta se borra como cualquier otro mensaje, y la cita se queda aunque la historia caduque.
- La miniatura del tablero es un recuadro con el icono del tipo de historia: no se envía ninguna imagen de la historia (`gen/batchB.py` corregido).
- La nota va sobre el cuadro de escribir mientras se responde, no fija al final del chat.

## 9. Riesgos y lo que no se hace

- No se envía miniatura: haría falta sacar la imagen descifrada al mensaje. Si un día se quiere, va en otra ficha.
- No se puede abrir la historia desde la cita.
- 158 (respuestas a tu historia) puede apoyarse en el id que lleva la cita; queda para su ola.
