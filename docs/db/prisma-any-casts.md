# `(prisma as any)`

> **Corregido el 24-12-2026.** Esta página decía que ya no quedaba ninguno. Quedan unos 150 (`git grep -c '(prisma as any)' -- app lib`).

Cada uno quita la comprobación de que el modelo y las columnas existen, y eso ha escondido fallos: la limpieza de datos caducados borraba de `emailVerificationCode`, que no existe, y contestaba «0 borrados». Hoy quedan dos modelos inexistentes, `apiSubscription` y `apiUsageLog` (`lib/api-guard.ts`, claves de la API v1): sus rutas no pueden funcionar.

Se quitan por zonas, con `node node_modules/typescript/bin/tsc --noEmit` detrás. Ninguno nuevo.
