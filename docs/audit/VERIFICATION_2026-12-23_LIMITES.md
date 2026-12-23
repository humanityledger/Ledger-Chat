# Límites que se podían saltar: regalos gratis y Ledger Relay · 23-dic-2026

| ID | Gravedad | Qué | Arreglo |
|---|---|---|---|
| AT-006 | Medio | Los 3 regalos gratis al día se contaban fuera del bloqueo. Enviando las peticiones a la vez, una persona podía acaparar una edición pequeña | Un bloqueo por persona en la misma transacción, y se vuelve a contar dentro |
| AT-008 | Medio | Con `RELAY_TRUST_PROXY=1`, el relé contaba el límite por el primer valor de `X-Forwarded-For`, que escribe el cliente | Se cuenta desde el final. `RELAY_PROXY_HOPS` dice cuántos proxies hay delante (1 por defecto) |
| AT-009 | Bajo | Las ofertas de llamada a destinatarios inventados se guardaban sin un tope común de memoria | Tope de 32 MB en total |

## Evidencia
- PostgreSQL 16 real, 30 regalos de una persona a la vez en tres series:

| | Antes | Después |
|---|---|---|
| Aceptados | 30 | 3 |

- 20 personas dando 3 cada una a la vez, con el arreglo: 60 de 60 aceptados y ningún bloqueo mutuo.
- `test/unit/gifts/free.test.ts`: la prueba nueva fallaba antes (12 aceptados de 12) y ahora pasa.
- `relay/`: `npm test`, 12 de 12. Las dos pruebas nuevas fallaban antes: de 260 peticiones con cabeceras distintas pasaban todas; ahora se rechazan 20.

## No verificado
- Si producción usa `RELAY_TRUST_PROXY=1`.
- Cuántos proxies hay delante de `relay.ledgerchat.org`. Si Cloudflare está delante de Railway, hay que poner `RELAY_PROXY_HOPS=2` **antes** de desplegar; con 1, todas las personas detrás del mismo nodo de Cloudflare compartirían 240 peticiones por minuto.

La misma duda vale para la app: `getClientIP` usa el último valor. Si Cloudflare está delante, los límites por IP cuentan nodos de Cloudflare y no personas (AT-010, por comprobar).
