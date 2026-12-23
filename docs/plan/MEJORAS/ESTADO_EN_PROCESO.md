# X-20 · Estado que vive en la memoria de una instancia (23-dic-2026)

**Por qué importa.** Para pasar de 1 a varias réplicas en Railway (escalón E2 de `docs/plan/MEJORAS_100.md`), ninguna respuesta puede depender de lo que una sola instancia recuerda. Ya hoy hay dos instancias a la vez en cada despliegue: `railway.toml` tiene `overlapSeconds = 30`.

**Método.** Se siguieron las importaciones desde cada `app/api/**/route.ts` y `middleware.ts`: 417 ficheros del servidor. En ellos se buscó estado a nivel de módulo (`new Map`, `new Set`, `let`, listas y objetos mutables): salen 68 ficheros. Cada caso se clasificó leyendo su código.

## Corregido en este PR

| Dónde | Qué pasaba | Arreglo | Test |
|---|---|---|---|
| `app/api/chat/stories/route.ts` | Cada historia se guardaba en la base de datos **y** en la memoria de la instancia que la recibía. Al leer se juntaban las dos. Con dos instancias, una historia borrada en una seguía viéndose en la otra hasta 24 h | Solo se guarda en memoria si la base de datos no la acepta (modo sin base de datos, el mismo de antes) | `test/unit/chat/stories-replicas.test.ts`: con dos instancias, falla sin el arreglo y pasa con él |

## Para la auditoría (tocan seguridad: carril de `docs/plan/PROMPT_AUDITORIA_TOTAL_2026-12-24.md`, sin cambiar aquí)

| Dónde | Qué vive en memoria | Riesgo con varias instancias |
|---|---|---|
| `lib/chat/onionQueue.ts` | `seen`: nonces ya vistos, para rechazar repeticiones | La protección contra repetición solo vale por instancia: el mismo paquete se acepta en otra. Debería ser Redis `SET NX` con TTL |
| `app/api/auth/enclave-pin/route.ts` | `inMemoryPinStore`: hash del PIN, guardado en cada cambio y usado si la base de datos no tiene PIN | Un PIN puesto cuando falló la escritura en la base de datos existe en una sola instancia; el estado de autenticación difiere entre instancias |
| `lib/security/premium-security.ts` | `rateLimitStore`: límite de tasa propio en memoria (lo usan `auth/csrf`, `aztec/passkeys`, `forum/settings`, `provenance/log`, `user/pnl`) | Con N instancias el límite real es N veces el previsto. `lib/security/rateLimiter.ts` ya lo hace con Redis |
| `app/api/auth/enclave-pin-reset/route.ts` | `ipSendLog`: envíos de códigos por IP | Igual: N veces más envíos por IP |
| `lib/security/sessionRevocation.ts` | `notRevokedCache`: «no revocada» durante 15 s por instancia | Ya documentado: una sesión revocada puede valer hasta 15 s en otra instancia. Decisión consciente; se anota para que la auditoría la confirme |

## Seguro con varias instancias (cachés o respaldo de Redis)

| Dónde | Por qué es seguro |
|---|---|
| `lib/security/siweNonce.ts` (`consumedNonces`) | Redis decide; la memoria es una protección extra |
| `lib/g8/humanGate.ts` (`usedChallenges`, `usedReceipts`) | Un solo uso en memoria **y** en Redis (`SET NX`) |
| `lib/security/rateLimiter.ts` (`localWindows`) | Solo sin Redis (desarrollo) |
| `lib/communities/welcome-queue-store.ts` | Redis compartido; memoria solo si Redis falla (documentado el 1-dic) |
| `lib/events/hub.ts` | Un suscriptor de Redis por instancia reparte los eventos entre todas |
| `lib/session.ts`, `lib/jwt.ts`, `lib/security/verifiedCaller.ts` | Caché de secretos leídos del entorno: iguales en todas |
| `lib/moderation/raidStore.ts` | Caché de 5 s de los interruptores: se propagan en 5 s |
| `app/api/calls/ice/route.ts` | Caché de credenciales ICE con caducidad |
| `lib/aztec/node-relay.ts` | Cortacircuitos por instancia: cada una decide por su cuenta, sin error |
| `lib/sse/ledgerStreamHub.ts` | Caché de recuperación con caducidad |
| `lib/communities/open-posts.ts` (`lastTold`) | Frena a 1/s los avisos por comunidad e instancia; con N instancias, N/s: inofensivo |
| `lib/personhood/verifyQueue.ts` (`running`) | Tope de verificaciones a la vez por instancia; el total es N × tope. Aceptable |
| Constantes (`new Set([...])` de valores permitidos) | No cambian |

## Para más adelante (mejoras de este programa)

| Dónde | Qué | Cuándo |
|---|---|---|
| `lib/gifts/relay.ts` (`line`) | Pone en fila los envíos del relé de regalos **por instancia**. Con varias, dos envíos del mismo relé pueden chocar en el nonce | Cuando la edición en cadena esté encendida (hoy los regalos son la edición gratuita en la base de datos): un candado de Redis alrededor del envío |

## Siguiente paso de X-21

Levantar 3 réplicas en un sandbox de Railway y pasar la matriz de flujos (sesiones, eventos entre instancias, límites compartidos, colas) cuando la auditoría haya cerrado o decidido los cuatro casos de arriba.
