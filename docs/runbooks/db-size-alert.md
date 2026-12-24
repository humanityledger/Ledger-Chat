# La base de datos se llena

24-12-2026. Avisa `OPS_DB_ALERT_GB` (`docs/ops/alerts.md`): ponla al 75 % del disco. Railway puede avisar además del disco entero, si creas la alarma. Al 75 %, esta semana; al 85 %, hoy.

1. Qué ocupa, sin cambiar nada:

   ```sql
   SELECT relname, pg_size_pretty(pg_total_relation_size(relid)) AS ocupa, n_live_tup AS filas, n_dead_tup AS muertas
   FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 15;
   ```

2. Si es lo caducado (estados, sesiones, retos), pon `OPS_JOBS=on` después de ver lo que contaría en `/api/status/alpha`.
3. Después de borrar mucho, el espacio se reutiliza pero el disco no baja. Es normal. No ejecutes `VACUUM FULL` con gente dentro: bloquea la tabla entera.
4. Si no es lo caducado, amplía el volumen en Railway y busca después la causa.

**Con el disco lleno** nada lo dice al principio, y un rato después Postgres se para. Ampliar el volumen lo arregla en segundos y no se pierde lo guardado (`gameday.md`). No borres archivos de Postgres a mano para hacer sitio.
