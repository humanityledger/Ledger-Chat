Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 081
Clase PROTOCOLO: (d) propuesta nuestra

# 081 · Hilo de respuestas

## 1. Hoy (comprobado con `git grep` en `main` c29ceb7)

- Respuesta citada (080): `LedgerChatV2.tsx` envía `__REPLY__<id>__SNIPPET__<texto>__::<cuerpo>`; `MessageBubble.tsx` dibuja la cita y salta al original (`revealMessage`).
- Respuesta en hilo: el menú del mensaje tiene «Responder en un hilo» (`setThreadParentId`), el cuadro de escribir enseña «Replying in a thread» y `executeSend` envía `__THREAD__<id>__::<cuerpo>`. La burbuja enseña «Responder en un hilo» encima del mensaje.
- No hay ninguna vista que junte el mensaje y sus respuestas: el hilo se envía, pero no se puede leer como hilo.
- Dos fallos de paso: la burbuja leía la cita antes que el hilo, y un mensaje enviado en hilo con cita (`__THREAD__` alrededor de `__REPLY__`) enseñaba el envoltorio en crudo; y en un chat con mensajes temporales el envoltorio del hilo quedaba fuera de `__BURN_`, así que ese mensaje no se borraba.

## 2. Qué hace

- **Hoja «Hilo»** (`components/chat/conversation/ReplyThreadSheet.tsx`): título «Hilo», debajo «N respuestas · <chat>»; el primer mensaje (quién · hora, texto); «Respuestas» con cada respuesta (nombre de quien la escribió; las tuyas a la derecha y sin nombre, como en el chat; hora); y abajo «Responder en un hilo».
- **Qué entra en el hilo** (`lib/chat/reply-thread.ts`): todo mensaje cargado que cita a otro (080) o que se envió en su hilo, y las respuestas a esas respuestas, hasta el primer mensaje. Si el primero no está cargado en el dispositivo, la hoja lo dice («El mensaje que abrió este hilo no está cargado en este dispositivo») y enseña las respuestas que sí lo están.
- **Cómo se abre:**
  - «N respuestas» bajo el mensaje que abre un hilo, siempre visible (nunca solo al pasar el ratón). Sale cuando hay una respuesta enviada en hilo o dos respuestas o más; con una sola cita no, porque la cita ya se ve justo debajo y se diría dos veces.
  - «Ver el hilo» en el menú del mensaje, solo si el mensaje tiene respuestas o responde a otro.
  - La línea «Responder en un hilo» de una respuesta en hilo, que ahora es un botón.
- **«Responder en un hilo»** cierra la hoja, arma la respuesta en hilo que ya existía para ese hilo y pone el foco en el cuadro de escribir. El mensaje sale como cualquier otro del chat.
- Cambiar de chat cierra la hoja y desarma la respuesta en hilo (antes seguía armada y podía salir con el id de un mensaje de otro chat).
- Casos límite: una cadena con un ciclo no cuelga (se corta al repetir); un mensaje sin fecha sale sin hora, nunca «Invalid Date»; los mensajes programados (aún no enviados) no cuentan; las reacciones, ediciones, lecturas y demás señales no son respuestas.

## 3. Datos

Nada nuevo. El hilo se calcula en el dispositivo a partir de los mensajes que el chat ya tiene cargados. Sin claves en `localStorage`, sin sincronización, sin servidor, sin Prisma.

## 4. API

Ninguna ruta nueva.

## 5. Privacidad

- Sale del dispositivo lo mismo que antes: la respuesta en hilo es un mensaje normal del chat, cifrado de extremo a extremo por XMTP, con el id del mensaje del que cuelga (ya se enviaba así).
- Nuestro servidor no ve nada nuevo. XMTP ve lo de siempre (mensajes cifrados). La otra persona ve el hilo con los mensajes que su dispositivo tiene.
- La pantalla 220 no cambia.

## 6. Ajustes

Ninguno.

## 7. Tests y criterio de aceptación

`test/unit/chat/reply-thread-board-081.test.ts`:
- lectura de envoltorios en cualquier orden (cita, hilo, temporal, reenviado, urgente) y sin envoltorio;
- el hilo junta citas, respuestas en hilo y respuestas a respuestas, en el orden del chat; un primer mensaje que no está cargado; un ciclo; una autocita;
- cuándo se enseña el número bajo el mensaje y cuándo «Ver el hilo»;
- la firma cambia al llegar una respuesta (las filas de la lista se redibujan);
- hora en ms, en ns y sin fecha; la regla de «mío» es la de la lista;
- la hoja: título, «N respuestas · chat», primer mensaje, respuestas (las tuyas sin nombre), aviso de primer mensaje no cargado, vacío, botón; sin hover, sin animación propia, sin verde;
- la burbuja lee el hilo antes que la cita; el envoltorio del hilo va dentro de `__BURN_`; el menú enseña «Ver el hilo» solo en un hilo; cambiar de chat cierra el hilo;
- los textos nuevos están en es, de, ru y zh.

Aceptación: con un mensaje y dos respuestas en un chat, bajo el mensaje sale «2 respuestas»; al tocarlo se abre «Hilo · 2 respuestas · <chat>» con las dos; «Responder en un hilo» deja el cuadro de escribir con «Replying in a thread» y el mensaje enviado aparece en la hoja al volver a abrirla.

## 8. Textos del tablero que cambian

- «Responder en el hilo» se queda como «Responder en un hilo», el texto que ya usa el menú.
- El tablero no dibuja cómo se abre el hilo: el número bajo el mensaje y «Ver el hilo» en el menú son nuestros.

## 9. Riesgos y lo que no se hace

- No es un canal nuevo ni lleva no leídos por hilo: es una vista.
- No carga mensajes antiguos para completar un hilo: enseña lo que el dispositivo tiene y lo dice.
- No hay cuadro de escribir propio dentro de la hoja: se vuelve al del chat, que ya cifra, programa, hace temporal y reintenta. Un segundo cuadro duplicaría todo eso.
- En las comunidades (canales MLS) no se toca nada: tienen su propio lector (`CommunityReader`).
