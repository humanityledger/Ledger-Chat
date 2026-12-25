# 1 de enero de 2027: cinco minutos por la mañana

A las 23:59:59 UTC del 31 de diciembre termina, sola, la entrada temporal con wallet de Ethereum. No hay que desplegar nada. Conviene **no fusionar nada desde las 18:00 UTC del 31 hasta esta comprobación**.

**El chat no se cierra a nadie.** Desde el 18 de diciembre se chatea sin documento (`NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=on`), y esa fecha no lo cambia. Lo que pasa a exigir ZKPassport es entrar en la beta de pagos (`/beta`); enviar cUSDC ya lo exigía. Ensayado el 25-12-2026 con el reloj movido y los interruptores de producción: [el ensayo](../audit/VERIFICATION_2026-12-25_UNO_DE_ENERO.md).

| Quién | El chat | La private wallet | `/beta` |
|---|---|---|---|
| Entra con llave de acceso, sin documento | Abre | Abre | Pide ZKPassport |
| Entró con wallet de Ethereum y no se verificó | Abre | Abre | Pide ZKPassport |
| Verificada | Abre | Abre | Abre |
| Tiene un ordenador vinculado | Abre en los dos | Abre | Según la cuenta |
| Usa la app de Android | Abre | No la lleva | No la lleva |

## Comprobar

1. **`/status`** en verde.
2. **Tu cuenta verificada**, en el teléfono: abre la app sin recargar, manda un mensaje y recibe otro.
3. **Una cuenta sin verificar**, si tienes una de prueba: el chat abre, y al abrir la private wallet dentro del chat no sale ningún aviso encima.
4. **Correo de soporte:** mira si hay «no puedo entrar».

## Si algo va mal

| Lo que pasa | Qué hacer |
|---|---|
| Una persona no puede entrar | Que recargue la página. Si sigue, que mire que usa la misma llave o la misma wallet de siempre. **No le digas que cierre sesión** sin avisarla: borra de ese dispositivo los datos de la private wallet y desvincula el ordenador. Su dinero no se pierde, pero los pagos que recibió pueden no verse hasta que vuelva a añadir la dirección de quien pagó (en la wallet, «Recibir») |
| El chat pide el documento a personas sin verificar | En Railway, mira que `NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=on` y `NEXT_PUBLIC_HUMAN_GATE=1` sigan puestas; hacen falta las dos y se leen al compilar, así que tras ponerlas hay que volver a desplegar. **No uses `PERSONHOOD_REQUIRED=off` para esto:** quita también la comprobación de los pagos, y una cuenta sin verificar que esté en la beta podría enviar cUSDC |
| Alguien sin verificar entra en `/beta` o envía cUSDC | Es un fallo de seguridad: apunta la hora y la página, y no lo publiques |

**No ejecutes `scripts/release-unverified-usernames.mjs --apply`.** Libera los nombres de todas las cuentas sin documento, que hoy son cuentas en uso, y no se puede deshacer. Se niega si no se le dice, en la misma orden, `NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=off`.

## Respuestas para copiar

**«No puedo entrar».** Entra como siempre: con tu llave de acceso, o con tu wallet en ledgerchat.org/connect → «Otras formas de entrar» → «Entrar con una wallet de Ethereum». Para chatear no hace falta ningún documento. Si no te deja, dinos qué teléfono y qué navegador usas y qué pone la pantalla.

**«¿Y mi dinero?»** Sigue en tu cuenta de Aztec; Ledger Chat no lo tiene ni puede moverlo. Si tu cuenta se abre con llave de acceso, entra primero en el chat y después abre ledgerchat.org/wallet. Si se abre con una wallet de Ethereum, ve directamente a ledgerchat.org/wallet y elige **la misma** wallet de siempre: con otra se abre otra cuenta, vacía. Para sacarlo no hace falta verificarse; para enviar cUSDC, sí.

**«No tengo pasaporte ni DNI con chip».** Puedes chatear, llamar y entrar en comunidades igual. Sin documento no tienes el sello de verificada y no puedes enviar cUSDC.
