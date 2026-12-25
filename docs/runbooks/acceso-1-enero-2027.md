# 1 de enero de 2027: cinco minutos por la mañana

A las 23:59:59 UTC del 31 de diciembre termina, sola, la entrada temporal con wallet de Ethereum. No hay que desplegar nada. Conviene **no fusionar nada desde las 18:00 UTC del 31 hasta esta comprobación**.

**El chat no se cierra a nadie.** Desde el 18 de diciembre se chatea sin documento (`NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=on`), y esa fecha no lo cambia. Lo que pasa a exigir ZKPassport es entrar en la beta de pagos (`/beta`); enviar cUSDC ya lo exigía. Ensayado el 25-12-2026 con el reloj movido y los interruptores de producción: [`VERIFICATION_2026-12-25_UNO_DE_ENERO.md`](../audit/VERIFICATION_2026-12-25_UNO_DE_ENERO.md).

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
| Una persona no puede entrar | Que recargue la página. Si sigue, que cierre sesión y entre como siempre, con su llave de acceso o su wallet. No pierde nada |
| El chat pide el documento a personas sin verificar | En Railway, mira que `NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=on` y `NEXT_PUBLIC_HUMAN_GATE=1` sigan puestas; hacen falta las dos y se leen al compilar. Mientras se compila, `PERSONHOOD_REQUIRED=off` deja de pedirlo a todo el mundo; quítalo al terminar |
| Alguien sin verificar entra en `/beta` o envía cUSDC | Es un fallo de seguridad: apunta la hora y la página, y no lo publiques |

**No ejecutes `scripts/release-unverified-usernames.mjs`.** Libera los nombres de todas las cuentas sin documento, que hoy son cuentas en uso, y no se puede deshacer. Desde el 25-12-2026 se niega mientras se chatee sin documento.

## Respuestas para copiar

**«No puedo entrar».** Entra como siempre: con tu llave de acceso, o con tu wallet en ledgerchat.org/connect → «Otras formas de entrar» → «Entrar con una wallet de Ethereum». Para chatear no hace falta ningún documento. Si no te deja, dinos qué teléfono y qué navegador usas y qué pone la pantalla.

**«¿Y mi dinero?»** Sigue en tu cuenta de Aztec; Ledger Chat no lo tiene ni puede moverlo. Entra en ledgerchat.org/wallet con la misma llave o la misma wallet que usaste siempre. Para sacarlo no hace falta verificarse; para enviar cUSDC, sí.

**«No tengo pasaporte ni DNI con chip».** Puedes chatear, llamar y entrar en comunidades igual. Sin documento no tienes el sello de verificada y no puedes enviar cUSDC.
