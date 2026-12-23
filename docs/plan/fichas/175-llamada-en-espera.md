# Ficha 175: llamada en espera

```
Estado: Aprobada por delegación del operador (16-12-2026), en su forma más estrecha: no mueve dinero, no toca claves ni la derivación de cuentas, no fija texto legal, no guarda nada nuevo en el servidor y no da ningún poder sobre otros (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 175
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 23 de diciembre de 2026 en la ola 82, sobre `main` en b69c7d9. Se revierte con una palabra del operador.

## 1. Hoy (comprobado con `git grep`)

- Las llamadas son de dos personas: PeerJS + WebRTC en `components/terminal/LedgerChatV2.tsx`, con una sola conexión de medio (`activeConnectionRef`) y un solo flujo de micrófono (`localStreamRef`). La señal (llamar, responder, colgar, rechazar) va como mensajes XMTP cifrados (`lib/calls/signals.ts`).
- Quien llama marca directamente el id de PeerJS de la otra persona (`derivePeerId`) con `metadata.from` (su dirección) y `metadata.callType`.
- Si llega una llamada de otra persona **durante una llamada**, `peer.on('call')` cae en la rama «estado inesperado»: la conexión se cierra al momento y `noteBusyDialRef` la apunta como perdida en el historial, con el aviso «{name} te llamó mientras estabas en una llamada.» (B18). La oferta XMTP de esa llamada se descarta en `ringForOffer` (solo suena con la línea libre).
- Mientras suena una llamada, la marcación de otra persona también se cierra (B04); eso no cambia.

## 2. Qué hace

- Durante una llamada **activa** (`callState === 'active'`), la primera marcación de otra persona no se cierra: se queda abierta mientras su llamada suena en su lado (`WAITING_RING_MS` = `RING_MS`, 35 s) y sobre la llamada sale una tarjeta: «{nombre} te llama», «Llamada de voz» o «Videollamada», y dos botones:
  - **«Colgar a {nombre actual} y responder»**: cuelga la llamada en curso igual que la tecla roja (se apunta en el historial y la otra persona recibe el colgado), y responde la nueva con el mismo camino que una llamada que suena (`answerCall`, con la conexión que ya llegó).
  - **«Rechazar»**: manda `__CALL_DECLINE__` a quien llama (su app dice «Llamada rechazada») y se apunta como rechazada.
- Si nadie elige y quien llama deja de llamar (cuelga, se acaba su tiempo o se cierra la conexión), queda como hoy: perdida, con el mismo aviso.
- Si la llamada en curso termina antes (cualquiera de los dos cuelga) y la otra sigue esperando, esa pasa a sonar como cualquier llamada, el tiempo que le quede.
- Casos límite:
  - **Una sola en espera:** una tercera marcación se cierra como hoy (perdida y aviso).
  - **Bloqueados y el escudo G8:** no esperan; se cierran como hoy, sin aviso (la regla de `noteBusyDial`).
  - **La misma persona de la llamada** (una segunda marcación suya): no es una llamada en espera.
  - **Pantalla compartida, reanudación de red, marcación de respuesta:** se tratan antes y no llegan aquí.
  - **Llamando, conectando o sonando:** sin cambios.
  - **Pestaña oculta:** el aviso del sistema de llamada entrante de siempre (`notifyIncomingCallRef`, con sus reglas de No molestar, chats silenciados y contenido oculto).
  - **Doble toque:** la tarjeta desactiva los dos botones tras el primero.

## 3. Datos

Nada nuevo: ni en el servidor, ni en Prisma, ni en la sincronización. La llamada en espera vive en memoria (`waitingCallRef`) y desaparece al recargar. El historial de llamadas guarda lo que ya guardaba: perdida, rechazada o respondida.

## 4. API

Ninguna ruta nueva. Las señales son las que ya existen (`__CALL_DECLINE__`, `__CALL_HANGUP__`).

## 5. Privacidad

- Sale del dispositivo lo mismo que hoy al rechazar o colgar, cifrado de extremo a extremo por XMTP.
- Quien llama no sabe que estás en otra llamada ni con quién: su app solo ve que la llamada suena, se responde o se rechaza. (Qué veía hasta hoy cuando la conexión se cerraba sin responder depende de PeerJS y no está verificado.)
- Nuestro servidor no ve nada nuevo; la pantalla 220 no cambia.

## 6. Ajustes

Ninguno.

## 7. Tests y criterio de aceptación

- `test/unit/chat/call-board-175.test.ts`: la lógica pura (`lib/calls/call-waiting.ts`): solo en llamada activa, una sola, dirección que coincide con el id de PeerJS (también `-r<n>`), ni bloqueados, ni escudo, ni la misma persona, ni pantalla, reanudación o respuesta; voz o vídeo; caducidad. La tarjeta en el servidor (textos por `t()`, iconos y palabra, sin hover ni bucles). El cableado en el chat: la rama del estado inesperado pregunta antes de cerrar, «Rechazar» manda la señal y apunta «declined», «Colgar y responder» pasa por `endCallRef` y `answerCallRef`, una señal de fin de quien espera la deja en perdida, y la línea libre la hace sonar. Los cuatro diccionarios, el harness y el tablero corregido.
- Aceptación (pendiente, dos cuentas en Alpha y una tercera): A llama a B; durante la llamada, C llama a B. B ve la tarjeta; «Rechazar» hace que C vea «Llamada rechazada» y A siga hablando con B; repetido, «Colgar y responder» deja a A con «Llamada finalizada» y a B hablando con C. Con captura y el registro de las tres.

## 8. Textos del tablero que cambian

- Fuera «Poner a Sara en espera y responder»: la app lleva una sola llamada a la vez (una conexión de medio, un micrófono). En el tablero queda como [FUNCIÓN PROPUESTA].
- «Marc Vidal te llama · Llamada de audio» pasa a «Llamada de voz», la palabra de la app.

## 9. Riesgos y lo que no se hace

- No se pone ninguna llamada en espera ni se mezclan dos llamadas.
- Si durante la llamada cambiaste «Ocultar mi IP en las llamadas», al colgar se rehace PeerJS (`peerNeedsRebuild`) y la llamada que esperaba se pierde; responder entonces marca a quien llama por la vía de respaldo de `answerCall`.
- Mientras se pide el micrófono para responder, se ve un instante la pantalla de llamada entrante de la persona nueva.
- No probado de extremo a extremo con tres cuentas: es la primera prueba del criterio de aceptación.
