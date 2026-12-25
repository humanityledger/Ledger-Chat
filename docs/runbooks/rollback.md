# Volver a la versión anterior

Úsalo si la versión nueva rompe algo que la gente nota y el arreglo no va a estar en 10 minutos.

**Primer paso, 30 segundos:** mira `https://ledgerchat.org/api/health?strict=1`. Si dice `db` o `redis`, no es la versión: abre `database.md` o `redis.md`.

1. Railway → el servicio de la app → **Deployments**.
2. Busca el último despliegue que funcionaba. Su commit sale en GitHub, en la lista de `main`.
3. Menú de ese despliegue → **Rollback** (o **Redeploy**).
4. Espera a que diga *Active*. La versión que falla sigue sirviendo hasta entonces.
5. Comprueba, desde un ordenador con el repositorio: `node scripts/ops/smoke.mjs https://ledgerchat.org <commit>`. Sin ordenador: abre la app, entra y manda un mensaje.
6. **No fusiones nada** hasta tener el arreglo: cada fusión en `main` se despliega sola y pisaría esta vuelta atrás.

## ¿Y la base de datos?

No se toca. Las migraciones solo añaden; lo que quita algo va en una migración posterior, cuando ninguna versión en uso lo lee (`test/unit/db/migrations-two-steps.test.ts` lo exige desde el 24-12-2026). Por eso la versión anterior funciona con la base de datos nueva.

La excepción es una migración con una línea `-- contract:`. Antes de volver atrás a través de una, míralas:

```bash
git grep -l '^-- contract:' -- prisma/migrations
```

## Lo que cambia para la gente

- Quien tenga la versión nueva abierta puede ver un aviso para recargar.
- Un ajuste que solo existe en la versión nueva se ignora hasta que vuelva.

## La web no sigue a `main` (The site does not follow main)

Fusionas y no pasa nada. Cada dos horas, `.github/workflows/site-follows-main.yml` compara la versión que sirve la web con `main`, y te llega un aviso si algo lleva más de dos horas sin publicarse.

1. Railway → el servicio de la app → **Deployments**. Si el último ha fallado, su registro dice por qué.
2. Si no hay ninguno nuevo, Railway ya no ve el repositorio: **Settings → Source** → vuelve a conectar `ledgerchatapp/Ledger-Chat`, rama `main`. Si no sale en la lista, da acceso a la app de Railway en GitHub → la organización → Settings → GitHub Apps. Haz lo mismo con `ledger-relay`.
3. **Deploy**. Comprueba: `node scripts/ops/behind.mjs https://ledgerchat.org`.

Pasó el 25-12-2026: la organización de GitHub cambió de nombre y Railway dejó de publicar sin decirlo, desde las 07:28 UTC. Volvió a publicar #815, #817 y #819, pero a las 10:47 UTC seguían sin salir #818 y #820, y los dos servicios seguían apuntando a `humanityledger/Ledger-Chat`: no está arreglado hasta que el paso 2 se hace en los dos. `humanity-ledger` se reconectó a las 10:56 y los nueve PR siguientes (#821 a #829) se publicaron solos. `ledger-relay` seguía con el nombre antiguo a las 11:38. Si vuelves a cambiar un nombre en GitHub, mira esto el mismo día.

## Medido

En local, 24-12-2026: 60 clientes pidiendo sin parar mientras el servidor se apaga. 2.413 peticiones, ninguna perdida durante el margen de 15 segundos; el proceso termina a los 25, antes de los 30 que da Railway (`drainingSeconds`). **El tiempo de una vuelta atrás en Railway está sin medir.**
