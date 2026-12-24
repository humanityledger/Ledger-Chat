# Qué hay en Redis

Sacado del código el 24-12-2026. **Todo caduca.** Comprobado tras una prueba de carga: la única clave sin fecha es `bull:stripe-webhook:meta`, la ficha de la cola de pagos.

| Clave | Para qué | Si se pierde |
|---|---|---|
| `jwt:revoked:*`, `jwt:ended:*` | Sesiones cerradas antes de tiempo | **Una sesión cerrada vuelve a valer** hasta que caduque |
| `siwe:used:*`, `g8:nonce:*`, `g8:hg:*`, `onion:replay:*`, `qr-claim:*`, `community-invite:used:*` | Cosas de un solo uso, ya usadas | Se podría usar otra vez dentro de su plazo |
| `rl:*`, `ratelimit:*`, `hl:edge_rl:*`, `quota:att:bytes:*` | Límites por persona y por IP | Empiezan de cero |
| `qr-session:*`, `qr-ephkey:*`, `ldev:*`, `lreq:*`, `lreqs:*`, `agentpair:*` | Vincular un ordenador o un agente, en curso | Hay que empezar otra vez |
| `hl:wq:*`, `community:join-requests:*`, `welcome:push:*` | Quién espera para entrar en una comunidad | Vuelve a pedirlo |
| `presence:*` | Quién está en línea | Se rehace en un minuto |
| `contacts:*`, `profile:pub:*`, `stories:*`, `updates:*`, `search:*`, `chat:queue:empty:*`, `block:pair:*`, `calls:cf_ice_cache:v1` | Copias para ir más deprisa | Se leen de la base de datos |
| `ops:*`, `status:*`, `stats:*`, `ph:new:*` | Contadores, avisos y latidos de las tareas (`lib/ops/`) | Un hueco en el historial de `/status` |
| `bull:stripe-webhook:*` | Cola de pagos con tarjeta | Stripe vuelve a enviar lo que no se confirmó |

**Con la memoria llena, Redis no debe echar claves** (`maxmemory-policy noeviction`): las dos primeras filas son seguridad y no se distinguen de una copia. Mejor un aviso al 70 % y subir el tamaño.
