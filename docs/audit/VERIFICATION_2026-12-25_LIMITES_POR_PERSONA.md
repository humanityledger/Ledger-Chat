# Los límites cuentan personas · 25-dic-2026

Revisión interna (cuenta 2). En laboratorio, con la app compilada, Postgres 16 y Redis reales. De producción solo se leyeron recuentos de sus registros.

## Qué cambia
- En Railway, la dirección de quien pide es `X-Real-IP`, que escribe su entrada en cada petición. El último valor de `X-Forwarded-For` es allí una máquina compartida. Fuera de Railway la regla es la de antes.
- Una línea IPv6 cuenta como una (su /64), y las redes de un mismo contrato (/48) tienen también un límite juntas, cuatro veces el de una.
- El límite de una cuenta va por cuenta, venga de donde venga.
- El registro de cambios de ajustes ya no guarda la dirección.
- `ledger-relay` sigue la misma regla.

## Evidencia
Cabeceras con la forma que llega a producción, límite de 30 por minuto en la prueba humana:

| | `a3a206d` | Esta rama |
|---|---|---|
| 100 personas, cada una con su línea, por la misma entrada | 30 dentro, 70 fuera | 100 dentro |
| 1 persona, o 1 línea IPv6, pide 100 veces | | 30 aceptadas, 70 rechazadas |

- `test/unit/security/client-address.test.ts`: 20 casos. `relay/`: `npm test`.
- Batería completa: los archivos que no cargan son los que piden el cliente de Prisma del entorno, los mismos que en `main`.

## No verificado
- En producción, hasta que se publique. Cómo se comprueba: en los registros de Railway, `http{http_status=429}` agrupado por `path` no debe subir con más gente.
- Railway no confirma qué pone en `X-Real-IP` cuando Cloudflare conecta con él por IPv6. En las últimas 22 horas, 20 de 11.096 peticiones venían con una dirección de Cloudflare.
