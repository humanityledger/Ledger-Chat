# Operaciones: si pasa esto, abre esto

| Pasa | Abre |
|---|---|
| **Algo va mal y no sé qué** | [`runbooks/oncall.md`](../runbooks/oncall.md) |
| Un despliegue ha roto algo | [`runbooks/rollback.md`](../runbooks/rollback.md) |
| La base de datos falla o va lenta | [`runbooks/database.md`](../runbooks/database.md) |
| Redis falla | [`runbooks/redis.md`](../runbooks/redis.md) |
| Hay que recuperar datos | [`runbooks/backup.md`](../runbooks/backup.md) |
| Un secreto se ha filtrado o hay que cambiarlo | [`runbooks/secrets.md`](../runbooks/secrets.md) |
| Una migración a medias | [`runbooks/MIGRATIONS.md`](../runbooks/MIGRATIONS.md) |
| Los mensajes no llegan | [`runbooks/xmtp.md`](../runbooks/xmtp.md) |
| Las llamadas fallan | [`runbooks/llamadas.md`](../runbooks/llamadas.md) |
| La base de datos se llena | [`runbooks/db-size-alert.md`](../runbooks/db-size-alert.md) |
| Una persona manda un código de error | [`error-tracking.md`](error-tracking.md) |
| Viene mucha gente | [`docs/infra/capacity.md`](../infra/capacity.md) |
| El operador no está | [`runbooks/continuidad.md`](../runbooks/continuidad.md) |
| Es 1 de enero de 2027 | [`runbooks/acceso-1-enero-2027.md`](../runbooks/acceso-1-enero-2027.md) |

Para entender: [qué hay y dónde](MAPA_OPERATIVO.md) · [quién avisa de qué](alerts.md) · [medidas](metrics.md) · [objetivos](slo.md) · [simulacros](../runbooks/gameday.md) · [aparatos](../COMPATIBILIDAD.md) · [averías pasadas](../postmortems/2026-12-24-tres-averias.md) · [registro de mejoras](REGISTRO_OPERACIONES.md).

**Regla de esta carpeta:** cada página lleva la fecha en que se comprobó. Lo que no se ha comprobado lo dice. Un test falla si una página cita un archivo que no existe.
