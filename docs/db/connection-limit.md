# Conexiones a Postgres

`lib/prisma.ts` añade a `DATABASE_URL` el tope de conexiones y 15 segundos de espera si no los trae. PgBouncer va delante, en modo transacción.

**La cuenta:** instancias × `connection_limit` × 2 (durante un despliegue conviven dos versiones) + las tareas que se conectan directas ≤ 60 % de `max_connections`.

Los dos números de producción no se conocen desde el repositorio. El operador los ve con `SHOW max_connections;` y `SELECT count(*) FROM pg_stat_activity;`.

**Falta un tope por consulta.** Una consulta que no termina ocupa una conexión para siempre. Con PgBouncer no se puede poner en la dirección; se pone en el usuario de la base de datos, y lo hace el operador:

```sql
ALTER ROLE <usuario de la app> SET statement_timeout = '20s';
ALTER ROLE <usuario de la app> SET idle_in_transaction_session_timeout = '30s';
```

Las migraciones usan otra conexión; si alguna tarda más, necesita su propio `SET statement_timeout = 0;`.
