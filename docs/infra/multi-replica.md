# Varias instancias

Hoy hay **una**, y dos durante cada despliegue. Comprobado el 24-12-2026 con tres en local (`docs/audit/VERIFICATION_2026-12-24_DATOS_Y_FALLOS.md`): entrar en una y seguir en otra, avisos en directo, solicitudes, ajustes, límites y tareas periódicas funcionan entre ellas. Cerrar sesión en una la cierra en todas en 15 segundos como mucho.

## Antes de pasar a dos

- [ ] `REDIS_URL` puesta y `REDIS_REQUIRED_IN_CLUSTER=true`: sin Redis, cada instancia contaría los límites por su cuenta, y así no se da por sana.
- [ ] Todos los secretos puestos y `STRICT_START=1` (`docs/DEPLOYMENT.md`): uno inventado al arrancar sería distinto en cada una.
- [ ] Migraciones fuera del arranque: `MIGRATIONS_IN_PREDEPLOY=1` y `node scripts/railway-pre-deploy.js` como orden previa al despliegue.
- [ ] Conexiones: instancias × `connection_limit`, por dos durante un despliegue, por debajo del 60 % del máximo de Postgres.
- [ ] Los cuatro casos de seguridad de `docs/plan/MEJORAS/ESTADO_EN_PROCESO.md`, cerrados por la auditoría.
