# El 1 de enero, con los interruptores de producción (25-12-2026)

Revisión interna. El ensayo del 24-12 (`VERIFICATION_2026-12-24_CIERRE_31_DIC.md`) se hizo con `NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT` apagado, y producción lo lleva encendido desde el 18-12. Este se hizo con él: `NEXT_PUBLIC_HUMAN_GATE=1`, `NEXT_PUBLIC_PASSKEY_ACCOUNTS=1`, red Alpha, cUSDC en la beta cerrada y `NEXT_PUBLIC_OXIDE=pilot`.

**Cómo.** La app compilada, con Postgres 16 y Redis, sobre `9f1876d`. El reloj del servidor y el del navegador se movieron desde fuera del proceso, sin tocar el código, y cruzaron la medianoche UTC con las cuentas dentro. Chromium con llaves de acceso virtuales, una wallet de prueba sin fondos y la comprobación de presencia de verdad. Postgres y Redis se quedaron en la hora real.

## Qué le pasa a cada quien

| Cuenta | Con la app abierta al dar la hora | Al volver a abrir | Al salir y entrar otra vez |
|---|---|---|---|
| Llave de acceso, sin documento | Sigue: las API del chat contestan 200 | Chat, comunidades y ajustes | La misma cuenta |
| Wallet de Ethereum, sin verificar | Igual | Igual, y `/wallet` | Firma y llega al chat |
| Verificada | Igual | Igual, y `/beta` | La misma cuenta |
| Edición de Android (`?source=twa`) | Igual | Chat; `/wallet` y `/fees` vuelven al chat | — |
| Teléfonos y ordenadores vinculados | `scripts/ui/device-keys.mjs` cruzando la hora: 25 de 25 | | |
| Cuenta nueva el 1 de enero | | Se crea y abre el chat | |

`/beta` manda a verificarse a las que no lo están: es lo decidido.

## Lo que se encontró

| Id | Qué veía la persona | Ahora |
|---|---|---|
| C3-001, alto | Desde el 1 de enero, a quien chatea sin documento se le tapaba el chat con «Entrar sin verificarse ha terminado», sin forma de cerrarlo. Bastaba abrir la private wallet dentro del chat, que pregunta por el piloto de Oxide para todas las cuentas, o elegir cUSDC al pagar: esas dos rutas sí piden el documento, y el aviso no miraba si la página lo pedía | El aviso sale solo sobre una página que pide el documento (`accessEndedCovers`) |
| C3-002, alto | A quien entra con wallet de Ethereum se le decía que había perdido el chat: en `/connect`, «Solo tu private wallet, sin el chat» y «El chat necesita ZKPassport»; en `/wallet`, «Aquí solo se abre tu private wallet» | Se le dice que se abren los dos, antes y después de la fecha. La regla del servidor no cambia |
| C3-003, alto | La hoja de operaciones daba respuestas falsas para copiar | Corregida |
| C3-004, medio | `scripts/release-unverified-usernames.mjs --apply` habría quitado el nombre a todas las cuentas sin documento | Se niega mientras se chatee sin documento |
| C3-005, medio | Dos páginas de `/docs` decían que el chat pide ZKPassport desde esa fecha | Dicen lo que pasa, en los cinco idiomas |

Antes y después, con la misma prueba: `test/unit/access/after-the-date-chat-open.dom.test.ts`, 9 fallos sobre `9f1876d` y 9 de 9 con el arreglo; en el navegador, el aviso salía en tres de las cuatro cuentas y no sale en ninguna.

## No verificado

- La private wallet abierta de verdad dentro del chat: el laboratorio no llega a los nodos de Aztec. Se comprobó la petición que hace al abrirse (`lib/aztec/wallet/client.ts`), lanzada desde la página del chat.
- Qué valores hay hoy en Railway: se han tomado de `EXECUTION_LEDGER.md` (18 y 7 de diciembre).
- Un teléfono real.
