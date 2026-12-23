# Auditoría de seguridad · 23 de diciembre de 2026

Petición del operador: buscar fallos y vías de explotación en ledgerchat.org y blindar lo que haga falta. Una sesión, por orden de riesgo. Clasificación: (a) en producción, (b) anunciado, (c) no verificado, (d) propuesta.

## Alcance: las piezas en producción

| # | Pieza | Qué se revisó |
|---|---|---|
| 1 | Web y API Next.js (`humanity-ledger`) | `middleware.ts`: limpieza de cabeceras de identidad, matcher, rutas retiradas |
| 2 | Rutas de escritura vivas | Inventario automático de todo `app/api/**/route.ts` con POST/PUT/PATCH/DELETE frente a sus comprobaciones de identidad |
| 3 | Verificación ZKPassport (`/api/personhood/verify`) | Nonce de un solo uso ligado a la cookie, sesión, huellas con clave, qué se revela en un 409 |
| 4 | Vinculación PC–móvil (`/api/auth/link`) | Peticiones ligadas al dispositivo, solo texto cifrado, CSRF |
| 5 | Vistas previas de enlaces (`/api/link-preview`) | SSRF: IP resueltas al conectar, redirecciones revalidadas, puertos y límites |
| 6 | Sincronización entre dispositivos (`lib/sync`) | Grupo propio `hl.device-sync.v1`, aceptación por grupo e inbox |
| 7 | Relevo de historial (`lib/sync/history-relay*`, nuevo hoy) | Exfiltración y falsificación por un dispositivo de la propia cuenta |
| 8 | Caché local de mensajes (`HumanityLedgerChatDB`) | Mezcla entre cuentas en un mismo navegador |
| 9 | Beta cUSDC (`/api/beta/cusdc/*`) | Identidad del llamante y códigos con HMAC |
| 10 | Postgres, PgBouncer y Redis | Solo por sus rutas de acceso (no hay SQL crudo inseguro en `app` ni en `lib`) |
| 11 | XMTP | Red de XMTP Labs con SDK 5.2; backend propio en pruebas (M1) |
| 12 | Monedero privado Aztec | Fuera del alcance de hoy; aislado de la sincronización (`aztec-boundary.test.ts`) |

## Resultado

**Hallazgo 1 (alto, corregido en este PR): el relevo de historial podía filtrar el historial a un dispositivo añadido por engaño.** Un dispositivo nuevo de la propia inbox pedía el historial y cualquier otro dispositivo abierto se lo mandaba sin preguntar. Si alguien consiguiera añadir una instalación a la cuenta (por ejemplo, haciendo que la persona apruebe su QR), se llevaba hasta 5 000 mensajes antiguos en silencio, y podía repetirlo con peticiones nuevas.
- Arreglo: el dispositivo que responde **pregunta a la persona** (Enviar / No enviar). El silencio o cerrar la pregunta es un no y antes de un sí no se lee nada. **Cada instalación lo recibe una sola vez**.

**Hallazgo 2 (medio, corregido en este PR): un dispositivo comprometido de la propia cuenta podía inventar mensajes antiguos atribuidos a otra persona.**
- Arreglo: solo se aceptan copias **anteriores al primer mensaje que el dispositivo descifró él mismo** en esa conversación (la regla de `lib/communities/mls-history-backfill.ts`). Lo anterior a unirse sigue sin poder comprobarse, igual que con el historial nativo de XMTP o con WhatsApp. Si no se puede comprobar, no se aplica nada.

**Sin hallazgos** (revisado, se mantiene):
- `middleware.ts` borra `x-verified-session-address`, `x-session-ts`, `x-wallet-address` y `x-web3-address` en toda petición, también en rutas públicas, y el matcher cubre todo `/api/:path*`.
- Las 24 rutas de escritura sin ayudante de sesión son retiradas (410), webhooks con firma, cierre de sesión o el propio inicio de sesión. 348 rutas retiradas responden 410 en el borde.
- ZKPassport: nonce de un solo uso ligado a cookie HttpOnly, sesión comprobada antes de enlazar, y la cartera de otra persona solo se muestra enmascarada y solo cuando coincide el documento.
- Vinculación: un ordenador solo lee las respuestas a sus propias peticiones y solo el móvil responde.
- Vistas previas: `fetchPublicUrl` + `ssrfGuard`.
- Sin `$queryRawUnsafe`/`$executeRawUnsafe`.

## No verificado (c)

- Prueba con dos dispositivos reales del relevo blindado (`docs/sync/TWO_DEVICE_VALIDATION.md`).
- Los servicios `ledger-relay` y `peerjs-server`, el monedero Aztec y la configuración de Railway más allá de las rutas: quedan para otra pasada.
- No hay prueba de intrusión externa. `audit` sigue en `null` hasta que haya un informe firmado (CLAUDE.md §1).

## Evidencia

vitest (entorno independiente): `history-relay` 20/20, `aztec-boundary` 10/10, `device-sync-service` 9/9, `deviceSync` 23/23, `three-devices` 4/4, `channelAndRuntime` «runtime end to end» en verde, i18n `coverage` 6/6, `g8-ui` 3/3. Un test de `channelAndRuntime` no carga aquí por un paquete ausente (`@noble/hashes`), sin relación con el cambio: lo ejecuta la CI.
