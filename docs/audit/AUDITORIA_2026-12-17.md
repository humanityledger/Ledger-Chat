# Auditoría de Ledger Chat · 17-12-2026

**Qué hay, qué funciona, qué llega a la interfaz y qué no.**

- **Base:** `main` en `563cfae`, el mismo commit que corre en producción (Railway, desplegado el 17-12-2026 a las 08:49 UTC).
- **Clasificación de cada afirmación (PROTOCOLO_MAESTRO):** (a) en producción · (b) anunciada · (c) no verificada · (d) propuesta.
- **Cómo se hizo:** con herramientas reproducibles, sin leer secretos ni variables de Railway:
  - un grafo de imports desde todas las entradas de Next.js (`app/**/page|layout|route…`, `middleware.ts`), comprobado contra archivos que se sabe que se usan;
  - el cruce de las 500 rutas de API con todo el código que podría llamarlas;
  - el estado de `deployments/aztec-mainnet.json`, la CI de GitHub sobre `563cfae` y el estado de los servicios en Railway.

---

## 1. Resumen en una pantalla

| | Cifra | Lectura |
|---|---|---|
| Archivos de `lib/`, `components/`, `hooks/` y `context/` | 1.055 | |
| …que la app web carga | **936 (89 %)** | Conectados de verdad |
| …solo desde scripts, relay o herramientas | 8 | Correcto |
| …que nada usa | **111 (21.541 líneas)** | Ver §4: 18 a propósito, 53 retirados por decisión, 40 restos |
| Rutas de API | 500 | |
| …retiradas (responden 410) | 312 | Bloqueadas por `lib/security/retiredRoutes.ts` |
| …vivas y llamadas por la app | 146 | Conectadas |
| …vivas que la app no llama | 42 | 39 sin ninguna referencia y 3 solo desde scripts; ver §5 |
| Pantallas (`page.tsx`) | 41 | 12 son redirecciones; `/studio` está cerrada |
| Producción (Railway) | 8 de 8 servicios en SUCCESS | `humanity-ledger` y `ledger-relay` en `563cfae` |
| CI sobre `main` | 26 en verde, 5 en rojo | Los 5 rojos esperan decisiones tuyas (§7) |
| Tests en local | 557 archivos, 0 fallidos | Medido el 17-12 sobre la rama fusionada como #586 |
| Idiomas | es, de, ru, zh: 6.978 claves cada uno, 0 faltan | Entre 31 y 47 textos largos siguen iguales al inglés por idioma, revisar |

**En una frase:** el núcleo (chat cifrado, identidad con ZKPassport, pagos privados en DM, llamadas, comunidades, historias, moderación y soporte) está conectado a la interfaz y en producción. Lo que no está conectado es, sobre todo, código de funciones cerradas o sustituidas (Studio y la landing antigua, unas 13.000 líneas) y unas pocas piezas que esperan revisión.

---

## 2. Con qué contamos: funciones del producto

| Función | Interfaz | Estado en producción | Evidencia |
|---|---|---|---|
| Mensajes cifrados (XMTP 5.2.0, MLS) | Chat completo (`LedgerChatV2`) | (a) en producción | Alcanzable desde `/chat` mediante `ChatKeepAlive` → `ChatSurface`; versión fijada y probada (MLS.1) |
| Identidad: una persona, una cuenta (ZKPassport) | `components/personhood` (7/7 conectados) | (a) obligatoria si `PERSONHOOD_REQUIRED` (valor en producción no leído) | `lib/personhood` 11/11 conectados; `middleware.ts` exige el pase |
| Pagos privados en un DM (Aztec Alpha) | Botón en la cabecera (≥ 1024 px), botón junto a «+» (375–1023 px), menú «+», ficha del contacto, `/pay` | (a) limitado por topes, G7 y avisos; red Aztec Alpha v6 «Tierra» | `ZkMoneyModal`, `direct-private.ts`; check `payments` en verde en la CI |
| Pedir un pago y tarjetas de pago | Tarjetas en el chat | (a) | `payment-message.ts`, `PaymentRequestCard` |
| Beta cerrada de cUSDC | `/beta` | (a) **activada** hasta el 23-02-2027, como mucho 100 personas | `cusdcBeta.enabled: true` |
| cUSDC para todos | — | Apagado | `cusdcPublic.enabled: false` |
| Alpha cerrada (acuerdos, escrow, streams) | `/alpha` | **Apagada**; sin contratos propios desplegados en mainnet | `closedAlpha.enabled: false`, `contracts: []`, `audit: null` |
| Oxide | — | Apagado (fase *spike*) | `oxide.enabled: false`; `oxide/receive.ts` sin conectar |
| Llamadas de voz y vídeo | En el chat | (a); servicio `peerjs-server` en SUCCESS | `lib/calls` 11/11 conectados |
| Comunidades | `/communities`, `/communities/[slug]` | (a); las nuevas con MLS si `COMMUNITY_MLS_NEW` | `lib/communities` 23/23, `components/communities` 8/8 |
| Grupos desde el chat | — | Retirados (tu decisión del 11-12) | `CreateGroupModal` sin conectar, coherente |
| Historias («estados») | Pestaña de novedades y visor | (a) | `/api/chat/stories*` llamadas desde `LedgerUpdatesTab` y `StoryViewer` |
| Moderación y soporte | `/operator`, `/support` | (a) | `lib/moderation` 6/6, `components/operator` 2/2 |
| Borrado de cuenta | `/account/delete` | (a); desde el 17-12 cubre suspensiones y tickets | `lib/account/deletion.ts` y su test |
| Copias y avisos push | En ajustes | (a) | `lib/backup` 2/2, `lib/push` 3/3 |
| Escudo G8 (cuarentena de desconocidos) | En el chat | (a); desde el 17-12 también en llamadas sin pista | `g8Hold`, test G8 |
| Wallet de Ethereum | `/wallet` | (a) hasta el 31-12-2026 (`ETHEREUM_ACCESS_UNTIL`) | `EthereumWalletLoader` |
| Landing | `/` | (a) `SiteLanding`, la nueva | `app/page.tsx` |
| Indicador de latencia | — | Retirado (tu decisión del 29-11) | `LiveLatency` y `liveRtt` sin conectar, coherente |
| «Aztec Alpha · Ethereum mainnet» en la private wallet | — | Retirado (tu decisión del 16-12) | El texto solo queda en `NetworkStatusPill`, que nada usa |

---

## 3. Con qué no contamos (todavía)

| Función | Situación | Qué falta para la interfaz |
|---|---|---|
| Pruebas de atributos en el chat («mayor de 18», «residente en la UE») | (d) Protocolo hecho y probado (`lib/attest`), **sin conectar** | Generar la prueba con ZKPassport dentro del chat, verificarla en el dispositivo y ampliar el límite de 4 KB de `agreement-message.ts` |
| Pruebas de solvencia | (d) Solo ADR 006 | Tu decisión y la respuesta de Aztec Labs a Q11–Q15 (no enviadas) |
| Capa post-cuántica en los mensajes | (d) Código y tests (`lib/crypto/pq-envelope`), **sin conectar** | Contrastar X-Wing con los vectores oficiales y revisión externa; ML-KEM propio sin revisión (`CLAUDE.md`) |
| Backend propio de XMTP (SDK 8, fase M3) | (c) Servicio `xmtp-backend-staging` en Railway; los 6 archivos de `lib/xmtp/v8` **sin conectar** | Tu decisión de migrar (`docs/xmtp/SELF_HOSTED_MIGRATION.md`) |
| Pruebas de admisión G8 | (c) `lib/g8/verifier.ts` sin conectar, cerrado por defecto hasta que exista el circuito compilado; rutas `/api/g8/challenge` y `/api/g8/blocks` sin llamadas | Circuito `circuits/g8_admission` compilado y fijado |
| Ledger Studio (IA) | Cerrado a propósito (`/studio` lo dice); 21 archivos y 5.600 líneas sin conectar | Decisión de reabrir o borrar |
| WalletConnect | 5 archivos sin conectar | Decidir si vuelve o se borra |
| Pago de nivel 2 (entre personas independientes) | Pendiente (PROTOCOLO_MAESTRO §12) | Tu prueba con importe mínimo |

---

## 4. Código sin conectar: 111 archivos, 21.541 líneas

| Grupo | Archivos | Líneas | Qué hacer |
|---|---|---|---|
| A. Sin conectar a propósito (pruebas, sobre PQ, ML-KEM, XMTP v8, G8, Oxide, documentación de ajustes) | 18 | 1.998 | Mantener: cada uno tiene su motivo y su test |
| B1. Ledger Studio | 21 | 5.600 | Decidir: reabrir o borrar (está cerrado) |
| B2. Landing antigua (immersive, v2, mobile, `ClientRootRouter`), sustituida por `SiteLanding` | 24 | 7.645 | Borrar (queda en git) |
| B3. Retirado por decisión (`CreateGroupModal`, `LiveLatency`, `liveRtt`, `AntiTamperCore`, `AztecContext`, `tokenomics`, `l2Rails`, `wallet/blocklist`) | 8 | 788 | Borrar |
| C. Restos sin uso: WalletConnect, ZkSettingsPanel, ZkSequencerDashboard, ZkShieldModal, `lib/zk/zkIdentity` y `ZKProofAuthenticator` (legado de zk.money), motor de feature flags, analítica, Neo4j, Forge, `vip-store`, `leaderboard-service` (Polymarket), divisas, buscador e historial de llamadas antiguos, OnboardingFlow, ZKBiometricGate, BSV, `canary`, `sanitizeRichText`, `eip191-verify`, `circuit-breaker`… | 40 | 5.510 | Revisar uno a uno y borrar lo que no vuelva |

**Riesgo del código muerto:** no se ejecuta, pero se revisa, se audita, aparece en búsquedas y confunde a quien trabaja en el repo (también a los agentes). Borrar B2, B3 y C reduciría el repo en unas 13.900 líneas sin tocar nada de lo que ven los usuarios.

**Ojo con `sanitizeRichText.ts`, que nada usa:** se revisó que ningún código en ejecución inserte HTML sin limpiar. Los únicos `dangerouslySetInnerHTML` activos son scripts propios con nonce, JSON-LD estático y fórmulas de KaTeX 0.19.1 con `trust: false`.

---

## 5. Rutas de API vivas que la app no llama: 42

39 sin ninguna referencia literal y 3 llamadas solo desde scripts (`/api/portal/artifact`, `/api/security/csp-report`, `/api/webhooks/stripe`). Puede haber URLs construidas a mano: revisar antes de borrar.

| Tipo | Rutas | Valoración |
|---|---|---|
| Entran desde fuera (webhooks firmados) | `/api/webhooks/{alchemy,ledger-transfers,moonpay,stripe,sumsub}`, `/api/payments/webhook` | Correcto: verifican firma o HMAC |
| Tareas internas o cron | `/api/internal/{audit,cleanup,etherscan,moonpay/sign}`, `/api/network/getblock-health`, `/api/notifications/ingest`, `/api/ledger/alerts/check`, `/api/security/csp-report` | Correcto: secreto interno, comparación en tiempo constante o clave de API |
| API pública v1 | `/api/v1/ledger`, `/api/v1/ledger/export`, `/api/v1/user/keys/update` | Con clave de API y HMAC; confirmar que sigue siendo producto |
| Herramientas de administración | `/api/admin/{clean-posts,emails,enclave-emergency-unlock,purge-forum}`, `/api/forum/settings`, `/api/alpha/fee-juice-grants` | Protegidas (`isAdmin`, `requireAdmin` o `getVerifiedCaller`); `/api/admin/emails` exporta todos los correos: confirmar quién es admin |
| Restos sin protección y sin uso | `/api/bots/command`, `/api/network/[...slug]` (proxy a mempool.space), `/api/wallet/history` (Polymarket), `/api/geo`, `/api/scanner/status`, `/api/aztec/deploy`, `/api/siwe/session`, `/api/auth/siwe/*` | Entradas validadas y sin datos de usuarios, pero abiertas a cualquiera: **retirar** (añadir a `retiredRoutes.ts`) |
| Otros sin llamada literal | `/api/user/search`, `/api/registry/real-users`, `/api/chat/avatars/[id]`, `/api/wallet/tokens`, `/api/network/ledger/watch`, `/api/portal/artifact` (la usan scripts) | `/api/user/search` lee la cabecera de sesión directamente en vez de usar `requireWallet` (`CLAUDE.md` §3): sesiones revocadas siguen pudiendo buscar. Comprobar si la app las usa con URLs dinámicas |

`/api/chat/communities/posts` y `/api/auth/qr-session-key` ya responden 410.

---

## 6. Producción

- **Railway**, proyecto `brave-acceptance`, entorno `production`: 8 servicios en SUCCESS (`humanity-ledger`, `ledger-relay`, `Postgres`, `PgBouncer` ×3, `Redis`, `peerjs-server`, `xmtp-postgres`, `xmtp-backend-staging`).
- `humanity-ledger` y `ledger-relay` corren `563cfae` (incluye #586 y #587).
- Hay un *patch* preparado desde el 16-12 con 0 cambios, sin aplicar: inofensivo, se puede descartar.
- Los valores de los interruptores de producción (`PERSONHOOD_REQUIRED`, `AZTEC_VALUE_MODE`, `COMMUNITY_MLS_NEW`, `NEXT_PUBLIC_PASSKEY_ACCOUNTS`, `NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT`…) **no se leyeron**, para no traer secretos a la conversación. (c) Si quieres el cuadro exacto, se pueden leer solo esos nombres con la CLI de Railway en tu ordenador.

---

## 7. Seguridad: lo abierto

| Punto | Gravedad | Quién decide |
|---|---|---|
| 15 vulnerabilidades moderadas en dependencias; su arreglo exige subir de versión mayor AppKit, BullMQ, Cheerio, PM2 o Ledger, y RainbowKit no tiene arreglo. Hacen fallar 2 checks. | Moderada | El operador |
| `findSuspensionForWallet` deja pasar si falla la base de datos (*fails open*, documentado) | Diseño | El operador |
| Tu nombre completo en `CLAUDE.md` hace fallar «IP and Watermark Verification» | Privacidad | The operator |
| `new Function()` en `docs/design/canvas/verify/dcshim.js` (no se publica) hace fallar «Static Security Analysis» | Baja | El operador |
| 9 rutas de API viejas, abiertas y sin uso (§5) | Baja: superficie innecesaria | Retirarlas es seguro |
| `/api/user/search` sin `requireWallet` | Baja | Corregible |
| Lighthouse: presupuesto de rendimiento | Calidad | — |
| Auditoría externa | `audit: null` | Pendiente |
| X-Wing sin vectores oficiales; ML-KEM propio sin revisión | No protegen datos todavía | Revisión externa |

Corregido hoy (#586, en producción): el timbre de un contacto bloqueado o retenido por G8, el borrado de cuenta incompleto, `vite` (crítica), el pin de XMTP y `matchResponse` con remitente autenticado.

---

## 8. Siguientes pasos recomendados, por orden

1. **Probar en tus móviles** el botón de pago (375–430 px) y una llamada normal.
2. **Retirar las 9 rutas viejas abiertas** y pasar `/api/user/search` a `requireWallet`. Cambio pequeño y seguro.
3. **Borrar la landing antigua y lo retirado por decisión** (B2 y B3: 32 archivos, 8.433 líneas).
4. **Decidir sobre Studio, WalletConnect y XMTP v8** (reabrir, migrar o borrar).
5. **Decidir los 4 puntos de §7** que tienen la CI en rojo.
6. **Para las pruebas de atributos:** conectar ZKPassport dentro del chat antes de enseñar ninguna pantalla.

---

### Reproducir
Los scripts usados están en la conversación del 17-12-2026. Se pueden pasar a `scripts/audit/` para repetir esta auditoría en cada versión.

- **Grafo de imports:** todo archivo `.ts`, `.tsx`, `.js` o `.mjs` versionado; alias `@/`; `import`, `export … from`, `import()`, `require()` y `new URL()`.
- **Rutas:** cruce con `retiredRoutes.ts` y búsqueda de cada ruta con sus segmentos dinámicos.

---

## 9. Hecho el mismo día, tras la auditoría (rama `claude/cleanup-studio-dead-code`)

Con permiso del operador («Studio lo eliminamos… borra código viejo inservible»):

| Cambio | Detalle | Evidencia |
|---|---|---|
| **Ledger Studio eliminado** | Página, API (46 archivos con `lib/studio`) y, en la interfaz, el botón de la cabecera de chats, «Preguntar a Ledger Studio» del menú de mensaje, `/studio` y su atajo; textos públicos que lo daban por disponible. `/studio` redirige a `/chat`; `/api/studio/*` sigue en 410. | `retired-routes-2026-12-17.test.ts`; arrancado en local: `/studio` → 308 `/chat` |
| **Datos de Studio en el navegador** | El borrado local sigue eliminando su IndexedDB y sus tokens (GitHub incluido) | `deleteLegacyStudioData` en `lib/settings/localWipe.ts` |
| **Código muerto borrado** | 81 archivos más: landing antigua, lo retirado por decisión, restos | Grafo de imports y búsqueda por nombre en todo el código vivo. La CI detectó que `lib/aztec/token-meta.ts` lo usaba un script `.mts` (extensión que el grafo no leía): restaurado. También se quitó `scripts/studio-check.mjs` |
| **10 rutas retiradas** | Incluye `/api/user/search` (ignoraba la privacidad, sin límite) y `/api/registry/real-users` (listaba direcciones). El proxy abierto a mempool.space se borra sin retirar las rutas `/api/network/*` vivas | 410 comprobado en local |
| **7 dependencias fuera** | Sin ninguna mención en el código; 76 paquetes menos en el lockfile | `package-lock.json` |
| **Landing** | Ya no muestra un chat de ejemplo llamado «Studio» | `curl /` sin «Studio» |
| **Tests de veracidad** | Apuntan ahora a la landing que está en producción | `immersive-claims.test.ts`, `honest-landing.test.ts` |

**Verificación:** `vitest run` completo da 537 archivos aprobados y 0 fallidos (4.861 tests). `next build` pasa. `tsc` no da errores nuevos frente a `main`. `eslint` da 0 errores y ningún aviso nuevo. `check:copy`, `check:patterns`, `check:routes` y `check:traceability` pasan.

**Sigue sin integrar, por los motivos de §3:** pruebas de atributos, solvencia, sobre post-cuántico, XMTP v8, pruebas de admisión G8 y pago de nivel 2.

**Nota:** `NEXT_PUBLIC_STATUS_NOTICE` (la franja de avisos bajo la navegación de la landing) solo la leían las landings antiguas, así que la landing actual nunca la mostraba. Si se quiere un aviso de incidencia en la landing, hay que añadirlo a `SiteLanding`.
