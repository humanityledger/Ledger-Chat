# La base de datos

Comprobado el 24-12-2026 apagándola en local. Es lo único que no se arregla reiniciando la app.

**Grave si** `/api/health?strict=1` dice `db`. La gente ve errores claros y conserva lo que tenía en pantalla; los mensajes ya enviados no dependen de ella.

## No responde

1. Railway → Postgres. ¿Caído, reiniciándose o sin disco?
2. Caído: reinícialo. La app vuelve sola en un segundo; no hay que desplegar.
3. Vivo: mira **Conexiones** abajo.
4. ¿Empezó justo después de un despliegue? `rollback.md`.
5. Sin disco: `db-size-alert.md`. No borres nada con prisa.
6. Datos dañados: para, no escribas más, y `backup.md`.

## Conexiones agotadas

Síntoma: todo lento y `Timed out fetching a new connection`.

```sql
SELECT state, count(*), max(now() - state_change) AS desde FROM pg_stat_activity GROUP BY 1;
SELECT pid, now() - query_start AS lleva, left(query, 80) FROM pg_stat_activity WHERE state = 'active' ORDER BY 2 DESC LIMIT 10;
```

Una consulta que lleva minutos se corta con `SELECT pg_cancel_backend(<pid>);`. Para que no se repita, `docs/db/connection-limit.md`.

## Va lenta

```sql
SELECT calls, round(mean_exec_time) AS ms, rows, left(query, 100) FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10;
```

Una consulta que lee una tabla entera suele buscar una dirección sin distinguir mayúsculas (`ILIKE`) o contar todo para enseñar un poco: `test/unit/scale/no-full-scans.test.ts` tiene los casos conocidos. Un índice nuevo va en su propia migración y con `CONCURRENTLY`.

## Una migración a medias

`MIGRATIONS.md`. Nunca `prisma db push --accept-data-loss`.

## Está resuelto cuando

`/api/health?strict=1` da 200 y la primera consulta de arriba no enseña nada que lleve más de un minuto.
