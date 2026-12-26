# Una firma o un compromiso, un solo uso

26 de diciembre de 2026. Qué lleva dentro cada cosa que se firma o se compromete para que no valga en otro sitio. Lo vigila `test/unit/security/domain-separation.test.ts`: lee los números del código, y pone cada firma de una cuenta en el sitio de todas las demás.

## Lo que firma la clave de la cuenta

| Para qué | Dónde | Red | Contrato | Versión | Un solo uso |
|---|---|---|---|---|---|
| Entrar | EIP-4361, `app/api/siwe/verify` | `chainId` | Dominio y URI de la web | `Version: 1` | Número del servidor |
| Invitación | `lib/g8/invite.ts` | — | Dirección de quien invita | `hl-invite-v1` | `jti`, con caducidad |
| Vincular el agente de un ordenador | `lib/agents/pairing.ts` | — | Dirección y clave del ordenador | Texto fijo | La clave es de una vez |
| Abrir la cartera privada | EIP-712 `PrivateWallet`, `lib/aztec/wallet/keys.ts` | En el texto: pruebas o real | **No lo lleva** | `1` | No: tiene que salir siempre igual |
| Entrar en la red de mensajes | Lo escribe el SDK de XMTP | — | Buzón y aparato, por su nombre | De XMTP | Hora |
| Pasar un regalo | EIP-712 `PassOn` | Sí | Sí | `1` | Turno del regalo, y fecha límite |
| Poner precio a un regalo | EIP-712 `SetPrice` | Sí | Sí | `1` | Turno, y fecha límite |
| Pagar o comprar un regalo | EIP-3009, de USDC | Sí | USDC, y quien cobra | `2` | El número es el hash del regalo, de quien lo recibe y, al comprar, del vendedor y del turno |
| Rescatar un depósito | EIP-712 `Rescue`, `HLReceiver.sol` | Sí | Sí | `1` | Contador, y fecha límite |

**La excepción.** El texto que abre la cartera privada no lleva red ni contrato en su dominio, solo en el mensaje. No se puede cambiar: de esa firma sale la cuenta, y con otra se abriría una cuenta vacía (`PROTOCOLO_MAESTRO.md` §1.4). Lo que la protege es que nadie más la pida: el teléfono solo la firma palabra por palabra.

## Los separadores de los hashes

Poseidon2 con un número delante. Uno por uso, sin repetir entre nuestros contratos ni con los del protocolo de Aztec.

| Número | Para qué | Contrato o circuito |
|---|---|---|
| 718293041 | Secreto de una reclamación | Escrow |
| 718293042 | Escrow liquidado | Escrow |
| 718293043 | Depósito de un escrow | Escrow |
| 718293051 | Estado de un pago continuo | Streams |
| 718293052 | Creación de un pago continuo | Streams |
| 718293061 | Bóveda de solvencia | SolvencyVault |
| 120938471 | Compromiso de identidad | Identity |
| 120938472 | Secreto de identidad (solo en el teléfono) | `lib/aztec/credential-tree.ts` |
| 120938473 | Ámbito de una credencial | Identity |
| 238471092 | Hoja del árbol de credenciales | Identity |
| 349582103 | Nodo del árbol de credenciales | Identity |
| 461728390 | Lista de sanciones | Identity |
| 471829301 a 306 | Persona, hoja, nodo, ámbito, etiqueta y sanciones | G8 |
| 1801812021 | Sal de una comisión privada | `lib/aztec/private-fees.ts` |
| 3952304070 | Secreto del puente de comisiones | Del contrato PrivateFPC, que no es nuestro |

**Lo que se encontró.** La bóveda de solvencia, escrita el 25 de diciembre, usaba el 718293051 de Streams. No se podía aprovechar: Aztec guarda aparte los anuladores de cada contrato, y la bóveda no está desplegada en ninguna red. Ahora tiene el suyo. Cambia su artefacto, y con él su clase: hay que contarlo si alguien la había anotado.

## Los mensajes entre Ethereum y Aztec

| Mensaje | Qué lleva | Dónde se repite el cálculo |
|---|---|---|
| Depósito privado | Función e importe. Ni quién ni para quién, a propósito: la red ya ata el mensaje a su contrato, a su versión y a un secreto | `lib/portal/receivers.ts`, `AztecMessaging.sol`, `portal_token` |
| Salida | Función, destinatario, importe, quién la puede ejecutar y si es ETH o WETH | Los mismos |

Los tres lenguajes leen los mismos ejemplos: `test/vectors/portal-content.json`. Los de Poseidon2, en TypeScript y en Noir, están en `test/vectors/commitments.json`.

## Al añadir algo que se firma o se compromete

1. Red, contrato, versión y uso, dentro. Si falta uno, el porqué va en esta tabla.
2. Un separador nuevo: el siguiente libre de su decena. El test dice si está cogido.
3. Un ejemplo en `test/vectors` si lo calculan dos lenguajes, con el cero y el mayor valor posible.
4. Una fila en `domain-separation.test.ts`.
