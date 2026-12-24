# Qué queda en los registros y cuánto

Corregido el 24-12-2026: esta página describía un borrado automático (`scripts/cleanup-logs.sh`) que nunca existió.

- **Dónde:** el registro de Railway. No se copia a ningún otro sitio ni a terceros.
- **Cuánto dura:** lo que marque el plan de Railway. **Sin comprobar**; lo ve el operador.
- **Qué lleva:** todo lo que escribe el servidor pasa por un filtro (`lib/ops/scrub.ts`, puesto en la consola por `lib/ops/console.ts`): direcciones recortadas, y fuera correos, teléfonos, IP, tokens, cookies y firmas. Lo comprueba `test/unit/ops/scrub.test.ts`.
- **Qué no pasa por el filtro:** lo que se escribe antes de arrancar (`start.sh`, migraciones), los registros propios de Postgres y Redis, y los del servidor de delante, que sí ve la IP.
