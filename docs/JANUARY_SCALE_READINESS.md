# Preparación para enero de 2027: estado, objetivos y runbook

Estado a 1 de diciembre de 2026. Este documento recoge solo lo que existe en el código, en Railway o en un PR fusionado. Lo que falta aparece con su condición. Las fuentes de verdad de la red siguen siendo `deployments/aztec-mainnet.json` y `docs/audit/START_HERE.md`.

## 1. Las diez fases

| Fase | Estado | Dónde |
|---|---|---|
| 1. XMTP propio + SDK 8 | **Pendiente.** El staging funciona (`xmtp.ledgerchat.org`, M1) y la autenticación con JWT ES256 y JWKS está en el código (M2). Lo que falta, de M3 a M6, exige instalar `@xmtp/browser-sdk` 8 y regenerar `package-lock.json`, y eso necesita red. Ningún usuario está en el backend propio. | `docs/xmtp/SELF_HOSTED_MIGRATION.md` §5, y §5 de este documento |
| 2. Sincronización entre dispositivos | **Hecha.** Cada cambio se propaga en unos 2 s: tras un cambio o al volver a la pestaña se hace una sincronización cada 1,5 s durante 45 s. Un dispositivo nuevo se añade a todas las conversaciones. Solo hay una pestaña activa, con "Use here". Hay tests con tres dispositivos. | #348, #355, #357 |
| 3. Communities | **Hecha.** Se puede escribir mientras se espera acceso; esos mensajes se envían al entrar. Los dispositivos propios dan acceso al nuevo. Mientras alguien espera, los miembros revisan cada 4 s. La pantalla muestra el progreso medido y el historial llega en cápsulas. Hay tests con cinco miembros. | #355, #358 |
| 4. Interfaz ZKPassport y landing | **Hecha.** Contact Requests, New Group, Status con vistas, Dashboard y Docs, la tarjeta Human ID, `/beta` sin puntos palpitantes, y la lista de chats sin grupos de comunidad. | #348–#352, #356 |
| 5. Backend de escala | **Código y documentación hechos.** La cola de bienvenida pasa por Redis. La réplica de lectura ya está en el código (`DATABASE_READ_URL`). Las migraciones se pueden lanzar como pre-deploy. Hay copias de Postgres diarias, semanales y mensuales y `pg_stat_statements` está activo. Activar la réplica y las réplicas de la app cuesta dinero. | #353, #359, `docs/SCALABILITY_PLAN.md` §5 |
| 6. Observabilidad, TURN y llamadas | **Documentado.** Se distingue lo que de verdad funciona de lo que falta. `TURN_URLS` acepta varias regiones; Cloudflare TURN ya es anycast. Faltan los monitores de Railway y el SFU de grupo. | #360, `docs/ops/alerts.md` |
| 7. TURN multirregión | Es la misma configuración que la fase 6: cada región de coturn es un servidor más y un coste más. | `docs/ops/alerts.md` |
| 8. Identidad y contactos | **Hecha.** Las solicitudes de contacto aparecen siempre, tanto las del servidor como las retenidas por G8. Añadir por QR, enlace o @usuario crea la solicitud. El check dorado está en las listas, los perfiles y Status. | #349 |
| 9. Hardening | **Parcial.** Se ha retirado `/api/zk/identity` (#360), Dependabot está activo con `@aztec/*` fijado y ya se ha fusionado una tanda de actualizaciones (#363). Las vulnerabilidades de `npm audit` necesitan red (§5). | #353, #360, #363 |
| 10. Este documento | Aquí. | — |

## 2. Métricas objetivo

| Métrica | Objetivo | Cómo se mide hoy |
|---|---|---|
| Disponibilidad de autenticación, entrega y comunidades | 99,9 % al mes (43 min de margen) | Tasa de 5xx por ruta en Railway (`docs/ops/slo.md`) |
| p95 de `/api/chat/*` | < 500 ms | `http-response-time` en Railway |
| Envíos fallidos de mensajes | < 2 % (aviso al 5 %, con al menos 20 informes) | `/api/chat/delivery-report` y `lib/ops/counters.ts` |
| Pagos fallidos | < 5 % (aviso al 10 %, con al menos 5 intentos) | `/api/wallet/payment-report` y `alpha-alerts.yml` |
| Cambio de borrador o borrado visible en otro dispositivo | < 2 s con la pestaña visible | Burst de 1,5 s (`lib/sync/runtime.ts`); test `three-devices` |
| Miembro nuevo con acceso a una comunidad | < 10 s si hay un miembro en línea | Welcomer cada 4 s (`hooks/useCommunityWelcomer.ts`) |
| Consulta media a Postgres | < 1 ms en las rutas calientes | `pg_stat_statements` (primera lectura: el `User` por wallet tarda 0,05 ms) |

## 3. El peor caso, revisado

| Escenario | Qué pasa hoy | Qué falta |
|---|---|---|
| 100.000 personas conectadas a la vez | Un solo contenedor de la app, PgBouncer delante de Postgres y Redis para los límites. | Dos réplicas o más, la réplica de lectura y la prueba de carga `scripts/load-tests/chat-hot-paths.js` contra staging (es de pago). La entrega de mensajes depende de la red de XMTP mientras no se haga la fase 1. |
| Pico en una comunidad: 500 personas entran a la vez | Cada miembro en línea añade a los que esperan cada 4 s, y los commits van uno detrás de otro (`runGroupSerial`). | Medirlo en staging. Con grupos MLS muy grandes, cada commit pesa más. |
| Una persona con móvil, PC y tablet | Los dispositivos se cubren entre sí, la sincronización LWW resuelve los conflictos y hay una sola pestaña activa por navegador. | — |
| Miles de dispositivos que vuelven a la vez tras un corte | Cada pestaña sincroniza al volver y los reintentos esperan cada vez más. | El límite de conexiones de Postgres, que se ve en las métricas de Railway; la réplica de lectura reparte la carga. |
| Despliegue en medio de un pico | Las migraciones esperan al bloqueo de Prisma (`pg_advisory_lock`, que es la consulta con más tiempo total). | Pasar las migraciones al pre-deploy y fijar `MIGRATIONS_IN_PREDEPLOY=1` (`docs/SCALABILITY_PLAN.md` §5). |

## 4. Runbook de incidentes

1. **La entrega falla** (sube `publish_gave_up` o aparece el aviso de `alpha-alerts`):
   - revisar en `/api/status/alpha` y en los registros de la app si el motivo es `multi_tab`, `commitLogForked` o un error de red;
   - si el fallo viene de la red de XMTP, no hay nada que reiniciar de nuestro lado: se comunica en la página de estado y se sigue de cerca.
2. **Tasa de 5xx por encima del 1 % durante 3 minutos:**
   - mirar los registros del último despliegue;
   - si empezó con un despliegue, volver al anterior con el rollback de Railway.
3. **Postgres:**
   - si saturan las conexiones, revisar `pg_stat_statements` y PgBouncer;
   - si hay que restaurar, seguir `docs/ops/alerts.md`: siempre en un entorno aparte y anotándolo en `docs/ops/restore-log.md`.
4. **Redis caído:** los límites de peticiones fallan en abierto y la cola de bienvenida pasa a la memoria de cada instancia. Con varias réplicas, la entrada a comunidades se vuelve lenta hasta que Redis vuelve.
5. **Pagos:** consultar `docs/INCIDENT_RESPONSE.md` y el interruptor `docs/EAF_KILLSWITCH.md`. Los contratos no se despliegan ni se cambian desde aquí; los firma Stefan.

## 5. Lo que queda y lo que necesita

- **Fase 1, M3 a M6** (en un chat con red):
  - instalar `@xmtp/browser-sdk` 8, la versión que el backend de staging admite;
  - escribir el cliente detrás de `NEXT_PUBLIC_XMTP_SELF_HOSTED`, con `Client.create({ backend, storage, credentials })` y la renovación del token desde `/api/xmtp/token`;
  - pasar los tests de dos instalaciones contra staging.
  - **Condición para mover usuarios:** las versiones estables y la revisión externa de `docs/xmtp/SELF_HOSTED_MIGRATION.md` §5.
- **`npm audit`** (con red): actualizar las dependencias vulnerables y comprobarlo con `npm audit --audit-level=high`, `tsc` y los tests, con `@aztec/*` fijado.
- **De pago, a decidir por Stefan:**
  - la réplica de Postgres;
  - las réplicas de la app;
  - coturn en más regiones si no se usa Cloudflare TURN;
  - el SFU de grupo.
- **Decisión de Stefan bajo OD-8:** el check de autoría (*IP and Watermark Verification*) falla por un nombre personal en archivos legales y de marca.
- **Fuera de nuestro control:** el aviso de *lighthouse* depende de la página publicada. Por ahora el job de PXE ha fallado una vez, al compilar `node-datachannel` durante `npm install`.
