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
- Partes no empezadas: B en la interfaz (tarjetas, ZKPassport, registro en `agreement-message.ts` con un límite de tamaño adecuado), C.1 y siguientes (esperan al operador y a Aztec), D.1 (inventario en `/docs/post-quantum`, que necesita traducciones), D.4 y D.5, E.
- `CLAUDE.md` §5 todavía dice «migración completa a finales de 2030»; Aztec anunció el 3-12-2026 el objetivo de finales de 2027. Propuesta de cambio para el operador, no aplicada.

## Segunda verificación (17-12-2026, 09:10–09:45)

### Fallo visual encontrado y corregido
Se midió el compositor real en Chrome (`/usr/bin/google-chrome`), con el CSS de la app compilado por Tailwind y el marcado de `LedgerChatV2`. El botón tal como se subió dejaba al campo 42 px a 320 px y 62 px a 340 px, menos de los 64 px que ocupa «Mensaje»: el texto se partía en dos líneas («Mens / aje»). En ruso, «Сообщение» (91 px) no cabía entre 360 y 374 px. El botón aparece ahora de 375 a 1023 px (`hidden min-[375px]:flex lg:hidden`); por debajo, el pago sigue en «+», y desde 1024 px está en la cabecera. Medido de nuevo: cabe en los cinco idiomas en todos los anchos de 320 a 1440 px y la fila no desborda. Capturas: `docs/evidence/2026-12-17-compositor/compositor-anchos.png`. Los iconos de la réplica son círculos genéricos; la fuente de la sandbox no es SF ni Inter (los anchos reales serán parecidos o menores).

### Seguridad: endurecimientos
- `matchResponse` exige que el remitente autenticado por XMTP de la respuesta sea el otro participante. Antes bastaba con el campo `prover`, que escribe el propio remitente.
- X-Wing rechaza un X25519 de orden bajo y una clave ML-KEM fuera de rango (comprobación de módulo de FIPS 203). Hay tests para ambos.
- Sobre PQ: nueva regla de conexión documentada (la cadena la elige el remitente autenticado por MLS, nunca el campo `from`) y test de concurrencia al recibir.

### Pruebas de mutación
Se desactivó, una a una, cada comprobación de seguridad del código nuevo (30 mutantes en `lib/attest`, `lib/crypto/pq-envelope`, `lib/payments/pay-entry.ts` y la clase del botón).
- 27 mutantes los mataron los tests desde el principio.
- Los otros 3 se analizaron. El filtro de `__proto__` de `lib/attest` ahora se prueba directamente (`safeParse`) y queda muerto. La cola de recepción del sobre ahora la mata el test de concurrencia.
- Quedan 2 equivalentes, con su motivo:
  - la cola de **envío**: el índice se asigna antes de cualquier `await`, así que sin la cola el resultado es el mismo;
  - el filtro de `__proto__` del sobre: la lista cerrada de claves ya rechaza esos mensajes.

### Compilación y extremo a extremo
- `next build --no-lint` con `NEXT_PUBLIC_E2E_HARNESS=1`, stub local de Prisma y fuentes simuladas: **pasa**. El chunk compilado contiene `data-testid="composer-pay"` con `hidden min-[375px]:flex lg:hidden`, y el CSS compilado contiene la regla `min-[375px]:flex`.
- `scripts/ui/payments-e2e.mjs` en local no llega a ejecutarse: esa compilación no tenía la configuración de testnet que exige el script, y el botón «Send request» queda desactivado. En la CI de GitHub, con esa configuración, el check **«payments» (dos navegadores: pedir, pagar, tarjetas, aviso) pasa en `f97bd75`**.

### CI de GitHub: base `0a41df1` frente a rama `f97bd75`
- Fallan las mismas 11 comprobaciones en las dos; ninguna es nueva.
- En «Unit Tests (Vitest)», la base da 6 archivos fallidos y 548 aprobados; la rama, los mismos 6 archivos y 551 aprobados (los 3 nuevos pasan).
- En la rama pasan además «payments», «settings», «TypeScript & Lint», Foundry, Halmos y Slither + Aderyn.

### Lint
`eslint` sobre `LedgerChatV2.tsx` y todos los archivos nuevos: 0 errores. Los 31 avisos están en líneas anteriores a este PR; ninguno en las líneas cambiadas.

### Sigue sin verificar
- El botón en un iPhone o Android físico y en la app Capacitor. Lo de arriba se midió en Chrome de escritorio, con la vista de móvil emulada.
- X-Wing contra los vectores oficiales.
- Las partes B y D siguen sin conectarse a la interfaz, a propósito (ver arriba).

## Tercera ronda (17-12-2026, 10:00–10:40): fallos de seguridad que ya estaban en `main`

En la CI de `main` fallaban 6 archivos de test y 11 comprobaciones. Se investigó cada uno.

| Hallazgo | Tipo | Qué se hizo |
|---|---|---|
| Una conexión de llamada PeerJS sin pista `from` sonaba sin consultar la lista de bloqueo ni el escudo G8. La oferta firmada solo ponía el nombre, así que **un contacto bloqueado o retenido podía hacer sonar el móvil**. Además, la oferta de otra persona renombraba la llamada que estaba sonando. | Seguridad, real | Corregido en `ringForOffer`: si la oferta nombra a alguien bloqueado o retenido, el timbre se corta en local sin enviar nada. El test G8 está al día. |
| El borrado de cuenta no cubría `PersonSuspension`, `SupportTicket` ni `SupportMessage` (tablas del 16-12), así que **quedaban datos tras borrar la cuenta**. | Privacidad, real | `PersonSuspension` se conserva (borrar la cuenta no levanta una suspensión). Los tickets de abuso o de menor en riesgo se quedan sin la dirección; el resto se borra. Test de orden y contenido. **A nombrar en la Política de Privacidad (OD-8).** |
| `vite` < 6.4.6: ejecución remota en el servidor de desarrollo (GHSA-p4f5-76q4-ffq7, crítica, solo dependencia de desarrollo). | Dependencia | Subido a 6.4.6. `npm audit` queda en 0 críticas y 0 altas; 15 moderadas, todas de arreglo mayor o sin arreglo. |
| El test MLS.1 exigía `/5.2.0/` en todo paquete de XMTP: fallaba con el alias 8.0.0 que aprobaste el 13-12 y habría aceptado `^5.2.0`. | Control obsoleto y débil | Lista cerrada de versiones exactas más comprobación del lockfile. Se verificó que un rango hace fallar el test. |
| El guardián R17 confundía un `select` de lectura con una escritura de `communityMls: true`. | Falso positivo | Se cambió el código (el `select` en la misma línea), no el guardián. |
| Fila de chips del panel del operador sin `ScrollRow`: los últimos chips se cortaban sin aviso. | Visual | Ahora es `ScrollRow`, con difuminado y flechas. |
| `bubble-meta`: el test era anterior a `metaHidden`. | Test obsoleto | Al día, y además fija que nunca se esconde un aviso. |
| `scheduled`: fallaba fuera de UTC (también en Bucarest). | Test frágil | Hora fija a las 06:00 UTC; pasa en UTC−12, UTC−8, UTC, UTC+2, UTC+9 y UTC+14. |

**Resultado:** `vitest run` completo en local da **557 archivos aprobados y 0 fallidos** (5.164 tests), frente a 6 archivos fallidos en `main`. `tsc` no da errores nuevos: el único distinto sale de `.next/types`, que genera la compilación local y no está en git. `eslint` no da errores en los archivos tocados.

### Hallazgos que se dejan para el operador (no se cambian)
- `lib/moderation/store.ts` deja pasar a la persona si falla la consulta de suspensiones (*fails open*, documentado en el código). Cambiarlo a bloquear haría que un fallo de la base de datos bloqueara a todo el mundo. Es una decisión de producto.
- «Static Security Analysis» marca `new Function()` en `docs/design/canvas/verify/dcshim.js`, una herramienta del lienzo de diseño que no se publica. Opciones: excluir `docs/` del escaneo o mover la herramienta fuera del repo.
- «IP and Watermark Verification» marca tu nombre completo en `CLAUDE.md` como dato personal en un archivo versionado. Opciones: añadir `CLAUDE.md` a las excepciones o escribir allí solo «el operador».
- 15 vulnerabilidades moderadas que solo se arreglan subiendo de versión mayor (AppKit, BullMQ, Cheerio, PM2, Ledger) o que no tienen arreglo (RainbowKit).
- Lighthouse: presupuesto de rendimiento que ya fallaba en `main`.

### Lo que se deja sin conectar a la interfaz, a propósito
- **Pruebas de atributos (B):** para conectarlas hace falta generar la prueba con ZKPassport dentro del chat y verificarla, y ampliar el límite de 4 KB de los mensajes estructurados. Una interfaz que pida pruebas que nadie puede dar todavía sería una función a medias.
- **Sobre post-cuántico (D):** no puede proteger datos hasta contrastar X-Wing con los vectores oficiales y tener revisión externa (`CLAUDE.md` y el guardián de `ml-kem-768.test.ts`).
