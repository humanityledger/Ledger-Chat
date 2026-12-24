# Ledger Agent en el móvil: comprobaciones del 24-12-2026

Diseño: `docs/design/AGENT_ON_PHONE.md`. Apagado por defecto (`NEXT_PUBLIC_AGENT_CHAT`).

## Demostrado

- **Contra la API real de Anthropic, sin clave válida:** acepta llamadas desde un navegador (CORS y versión `2026-10-21`). Con una clave inventada, la página real en Chrome recibe su 401 en `/v1/models` y en `/v1/messages`, y lo explica con una salida.
- **Tests** (`test/unit/assistant/`): precios contra el ejemplo resuelto de Anthropic, límite mensual, respuesta cortada por cualquier byte, búsqueda en pausa, red que se corta o se queda muda, doce errores distintos, conversación borrada o abandonada a mitad de una respuesta, almacén cifrado, política de la página y mensajes de otro origen. Se rompió el código a propósito en 12 puntos, y los tests lo detectaron.
- **Navegador:** 390, 320, 360 y 1280 px en español, alemán, ruso, chino e inglés. Nada se sale de la pantalla y los botones miden 44 px o más.
- **Sobre el chat:** en el banco de pruebas del chat, el mensaje llega a la hoja y el borrador vuelve entero. Si la hoja no carga, lo dice y se puede cerrar.
- **La página no puede hablar con nadie más:** `fetch`, XHR, WebSocket, `sendBeacon` y un formulario hacia nuestro servidor, bloqueados por el navegador.

## Mejoras de la misma mañana

- Fotos y PDF recibidos en un chat, mensajes anteriores, calendario, correo, memoria con permiso y lectura en voz alta.
- **Lo que sale hacia Anthropic, leído en el navegador:** sin añadir los mensajes anteriores va solo el elegido; al añadirlos van cercados y sin nombres. La foto sale reducida y en JPEG.
- El archivo de calendario se descarga con la fecha y el recordatorio correctos.
- Peso de la página en español: de 816 KB a 65 KB (comprimida, de 250 KB a 17 KB).
- Encontrado y corregido al mirar: en 320×568, la tarjeta del mensaje tapaba la conversación.

## No verificado

- **Una respuesta de pago con una clave real.** Es la prueba que falta y la hace el operador.
- iPhone y Android reales: teclado, cámara, pegar la clave, volver atrás, abrir el archivo de calendario y el correo, y la voz (el navegador de pruebas no tiene ninguna).
- La opción del menú de un mensaje y la fila de la lista dentro de una sesión con XMTP.
- Un lector de pantalla.

## Prueba del operador (unos cinco minutos)

La clave se pega solo en la página. No se manda por ningún chat.

0. En Railway: `NEXT_PUBLIC_AGENT_CHAT` = `pilot` y `AGENT_PILOT_ACCOUNTS` = la dirección de la cuenta con la que se entra en Ledger Chat. Volver a desplegar. Lo ve solo esa cuenta, en todos sus dispositivos. Para apagarlo, vaciar la primera y desplegar.

1. En la Consola de Anthropic, crear una clave solo para esto, con un límite bajo.
2. Abrir el agente desde la lista de chats, aceptar y pegar la clave.
3. Preguntar algo. La respuesta aparece poco a poco, con su precio debajo.
4. Añadir la foto de una carta y tocar «Explicar una carta o un contrato».
5. En un chat, mantener pulsado un mensaje → «Preguntar a Ledger Agent» → «Escribir una respuesta» → «Ponerlo en el chat».
6. Encender «Buscar en internet» y preguntar por el tiempo: debe citar sus fuentes.
7. Parar una respuesta larga a la mitad.
8. Mantener pulsada una foto recibida → «Preguntar a Ledger Agent». Con una carta que tenga una fecha, pedirle que la ponga en el calendario.
9. Comparar el gasto de la pantalla con el de la Consola.
10. «Borrarlo todo» y comprobar que vuelve a pedir la clave.
