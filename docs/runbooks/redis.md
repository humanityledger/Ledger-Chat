# Redis

Comprobado el 24-12-2026 apagándolo y congelándolo en local.

**Grave si** `/status` dice que Redis no responde. **La app sigue funcionando sin él:** más despacio, con los límites contados por instancia y sin avisos entre dispositivos al momento.

## No responde

1. `https://ledgerchat.org/api/health?strict=1` → `degraded: ["redis"]`.
2. Railway → Redis → registros. Si está caído, reinícialo. La app se reconecta sola en un segundo; no hay que desplegar.
3. Si está vivo pero no contesta, míralo igual: la app deja de esperarle a la primera llamada que tarda más de 1,5 segundos y prueba otra vez cada 3.
4. ¿Cambió `REDIS_URL`? Tiene que empezar por `redis://` o `rediss://`.

**Mientras no hay Redis, una sesión que alguien cerró puede volver a valer** hasta que caduque, y un código de un solo uso podría aceptarse en otra instancia. Con `REDIS_REQUIRED_IN_CLUSTER=true` la instancia no se da por sana.

## Memoria llena

Síntoma: `OOM command not allowed`. **No pongas `allkeys-lru`** (esta página lo recomendaba): echaría sesiones cerradas y límites como si fueran copias. Sube el tamaño, o busca qué crece con la tabla de `docs/db/redis-keys.md`.

## Cambiar la contraseña

`docs/runbooks/secrets.md`. Vaciar Redis no pierde datos de nadie, pero reabre lo de arriba: hazlo solo si hace falta.

## Está resuelto cuando

`/api/health?strict=1` da 200 y `/status` vuelve a verde.
