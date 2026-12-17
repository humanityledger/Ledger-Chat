# Verificación · 17-12-2026 · pagos en el chat, protocolo de pruebas y sobre post-cuántico

Rama `claude/private-value-and-pq`, sobre `0a41df1`. Prompt: `docs/plan/PROMPT_PAGOS_SOLVENCIA_Y_POSTCUANTICO.md` (v3). Hecho en la sandbox Linux en una sesión de una hora. **No se ha movido valor, no se ha desplegado nada y no se ha tocado mainnet.** No se tocaron `keys.ts`, `passkey.ts`, la derivación de cuentas, `deployments/aztec-mainnet.json` ni texto legal.

## A.1 Diagnóstico: por qué no se veía el pago en el chat

| Entrada | Dónde | Visible en el móvil (< 1024 px) |
|---|---|---|
| Botón «Pay» de la cabecera | `ConversationHeader.tsx` | **No**: la clase `hidden lg:flex` lo oculta por debajo de 1024 px |
| «Private payment» en el menú «+» | `LedgerChatV2.tsx`, grupo Pay, solo si el contacto es una dirección 0x | Sí, pero dos toques y dentro de un menú de adjuntos |
| Ficha del contacto y panel de detalles | `onPay` | Sí, escondido |
| Menú contextual de un mensaje | `setShowZkModal(true)` | Sí, escondido |
| Comando `/pay` | `commandCtx` | Solo si se conoce |

Causa: en un teléfono no había ninguna entrada visible en la conversación. La política de pago (`direct-private.ts`) y los bloqueos (`payBlocker`) ya estaban bien y no se han cambiado.

## Cambios

| Parte | Qué | Evidencia | Clase |
|---|---|---|---|
| A | Botón de pago redondo junto a «+» en el compositor de un DM, solo `lg:hidden` (complementa al de la cabecera; ningún ancho muestra dos). Se aparta mientras se escribe o se graba. Abre el mismo `ZkMoneyModal`, así que se aplica la misma política. Usa la cadena ya traducida «Send a private payment». | `lib/payments/pay-entry.ts`, `test/unit/payments/pay-entry.test.ts` (12 tests) | (d) |
| B | Protocolo `hl.attestation_request` / `hl.attestation`: parsers cerrados, claves de prototipo rechazadas, escalera de umbrales, contexto con longitudes prefijadas, respuesta válida solo para una petición mía en la conversación (vale en cualquiera de mis dispositivos), con su nonce, a tiempo, del otro participante y una vez. **No conectado al chat.** | `lib/attest/messages.ts`, `test/unit/attest/messages.test.ts` (24 tests, incluido fuzz de 2.000 entradas) | (d) |
| C.0 | ADR 006 con cinco opciones para la solvencia y recomendación provisional. Preguntas Q11 a Q15 para Aztec Labs (no enviadas). | `docs/ADR/006-pruebas-de-solvencia-privada.md`, `docs/AZTEC_DECISIONS.md` | (d) |
| D | X-Wing (construcción draft-06) con ML-KEM inyectado; sobre con cadena por instalación, una clave por mensaje, AES-256-GCM de WebCrypto, `MAX_SKIP` 1000 y 7 días, estado intacto ante un mensaje falsificado, detección de degradación. **No conectado y no protege datos.** | `lib/crypto/pq-envelope/*`, `test/unit/crypto/pq-envelope.test.ts` (17 tests) | (d) |

## Comprobaciones

| Comprobación | Resultado |
|---|---|
| Tests nuevos | 53 en verde |
| `test/unit/{payments,crypto,security,aztec,attest,settings,i18n}` | 171 archivos, 1.631 tests: todo en verde tras la corrección de abajo |
| 80 archivos de test que leen `LedgerChatV2.tsx` | 77 en verde; 3 fallan **igual sin estos cambios** (comprobado con `git stash`): `chat/delete-vs-block`, `chat/bubble-meta`, `chat/peer-profiles` |
| `tsc --noEmit` | 584 errores, **idénticos** a la rama base (diff vacío). Todos vienen de que en la sandbox no se puede generar el cliente de Prisma (`binaries.prisma.sh` bloqueado). Repetir en Windows o en CI. |
| `eslint` en archivos nuevos | limpio |
| `check:copy`, `check:patterns` | pasan |

**Corrección por un guardián existente.** `test/unit/crypto/ml-kem-768.test.ts` falló porque `xwing.ts` importaba el ML-KEM propio, que no puede usarse fuera de sus tests hasta la revisión externa. No se relajó la regla: X-Wing recibe ML-KEM como parámetro (`createXWing(kem)`), y solo los tests le pasan la implementación del repo. Además, `pq-envelope.test.ts` añade su propio guardián: falla si algo fuera de los tests importa `lib/crypto/pq-envelope` (se probó con un import falso y lo detecta).

## No verificado o pendiente

- El botón del compositor no se ha visto en un navegador ni en los dispositivos reales: aquí no se puede compilar Next sin el cliente de Prisma. Falta la lista §12B: capturas en 320 a 1920 px, teclado iOS, Capacitor, texto grande.
- X-Wing no está contrastado con los vectores oficiales del draft-06 (sin red en la sandbox). Es la condición previa a cualquier uso.
- El prompt v3 pedía aceptar coma decimal según el idioma. El código lo rechaza a propósito (IR-03, revisión del 18-11-2026) y se mantiene así: manda el código.
- Partes no empezadas: B en la interfaz (tarjetas, ZKPassport, registro en `agreement-message.ts` con un límite de tamaño adecuado), C.1 y siguientes (esperan a Stefan y a Aztec), D.1 (inventario en `/docs/post-quantum`, que necesita traducciones), D.4 y D.5, E.
- `CLAUDE.md` §5 todavía dice «migración completa a finales de 2030»; Aztec anunció el 3-12-2026 el objetivo de finales de 2027. Propuesta de cambio para Stefan, no aplicada.
