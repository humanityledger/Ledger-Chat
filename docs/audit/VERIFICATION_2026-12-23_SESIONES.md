# Sesiones: dispositivos vinculados, pases firmados y borrado de cuenta · 23-dic-2026

| ID | Gravedad | Qué | Arreglo |
|---|---|---|---|
| AT-002 | Alto | La renovación de la sesión no conservaba la marca de ordenador vinculado | Un ordenador vinculado no se renueva: su sesión dura lo que su token (7 días), como ya decía `lib/auth/linkedDevices.ts` |
| AT-003 | Alto si las sesiones se firman con HS256; sin efecto con EdDSA | Los pases de personhood y de la beta servían como sesión | `isSessionPayload` rechaza todo token que declare un propósito propio (`kind`) |
| AT-004 | Medio | Al borrar la cuenta seguían abiertas las sesiones de los demás dispositivos, hasta 7 días | `revokeWalletSessions`: un corte por cuenta que termina todo lo emitido hasta ese segundo |
| AT-005 | Bajo | Cuatro rutas aceptaban un token sin mirar si estaba revocado | Lo comprueban todas, y un test falla si aparece otra |

## Evidencia
- `test/unit/security/linked-session-escalation.test.ts`: 6 de sus 9 pruebas fallaban antes del arreglo; ahora pasan las 9.
- `test/unit/{security,auth,account,personhood,chat,beta,access}`: 2.218 en verde y 7 en rojo. Esos 7 fallan igual en `main` en este entorno, porque no se puede descargar el cliente de Prisma (`Cannot find module '.prisma/client/default'`).
- eslint sin avisos en los ficheros tocados. `tsc` solo da errores por la falta de ese mismo cliente.

## No verificado
- Con dos dispositivos reales: vincular, abrir `/connect` en el ordenador, desvincular desde el teléfono.
- Qué firma usa producción (EdDSA o HS256). Depende de `JWT_EDDSA_PRIVATE_JWK` y `JWT_EDDSA_PUBLIC_JWK` en Railway.

## Límites
- Si Redis no responde, la revocación deja pasar, igual que antes. El corte por cuenta tarda como mucho 15 s en llegar a las demás instancias.
- Una sesión renovada antes de este arreglo no se distingue de una normal y puede renovarse hasta 30 días desde su último inicio de sesión. Cambiar la clave de firma las termina todas.

## Decisión del operador
- ¿Puede un ordenador vinculado borrar la cuenta entera? Hoy sí, con la confirmación escrita. Propuesta: solo desde el teléfono.
