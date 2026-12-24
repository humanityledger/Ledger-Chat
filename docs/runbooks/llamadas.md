# Las llamadas fallan

24-12-2026. Sustituye a `livekit.md`: Ledger Chat no usa LiveKit. Una llamada va **directa de un dispositivo a otro**, y el servidor solo entrega la lista de servidores de paso (TURN) en `/api/calls/ice`.

| Pasa | Casi siempre es | Mira |
|---|---|---|
| Suena y no conecta, en unas redes sí y en otras no | Falta el servidor de paso | Con sesión abierta, `/api/calls/ice` tiene que devolver alguna dirección que empiece por `turn:` o `turns:` |
| No suena en el otro lado | Avisos o mensajes | `/status`, partes «avisos» y «mensajes» |
| Falla para todo el mundo | Un despliegue | `rollback.md` |
| Se oye mal | La red de una de las dos personas | Nada en el servidor |

## El servidor de paso

- **Cloudflare**: `CLOUDFLARE_TURN_KEY_ID` y `CLOUDFLARE_TURN_API_TOKEN`. La app guarda las credenciales en Redis, así que un corte corto de Cloudflare no se nota.
- **Propio (coturn)**: `TURN_URLS` y `TURN_SECRET`.

Sin ninguno, mucha gente con datos móviles no podrá llamar, y «Ocultar mi IP en las llamadas» no puede funcionar.

**No comprobado hoy:** una llamada real entre dos teléfonos en redes distintas. Está en `docs/COMPATIBILIDAD.md`, prueba 6.
