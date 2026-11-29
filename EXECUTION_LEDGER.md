# EXECUTION LEDGER — HUMANITY LEDGER 5★ UPGRADE

Regla: actualizar SOLO al cerrar cada sesión con commit SHA + comando exacto verificado en verde. Prohibido marcar DONE sin test real ejecutado tras la última edición.
Plan completo: docs/plan/MASTER_PROMPT_5_ESTRELLAS.md · Protocolo de tokens: docs/plan/TOKEN_PROTOCOL.md

## Bloqueadores humanos externos (no cerrables por código)
- [ ] H1: Constitución S.L. + taxId + postalAddress (lib/constants/legalEntity.ts)
- [ ] H2: Informe de auditoría externa (deployments/aztec-mainnet.json → audit)
- [ ] H3: Multisig 4-de-7 TREASURY real en Aztec Alpha
- [ ] H4: Firma letrada de lib/docs/pages/legal.ts (OD-8)
- [ ] H5: Respuesta human.tech + seguro RC/cyber + CASP (CUSDC_GATES)
- [ ] H6: Pruebas físicas iPhone Safari + Android Chrome MetaMask + DATABASE_URL_UNPOOLED + TURN Railway

## Estado por sesión
- [~] SESIÓN 29-Nov (Claude, petición directa): passkey en iOS, añadir dispositivo, enlazar móvil desde el PC, landing ZKPassport | commit: este PR (rama claude/zkpassport-passkeys-device-linking)
  - HECHO: iOS Safari pedía un segundo toque de Face ID tras crear la passkey (sin PRF al crear) → createPasskeyCredential + botón "One more touch"; módulos y sal precargados antes del toque. Persona que vuelve sin passkey en ese dispositivo → AddThisDevice: passkey nueva + código de emparejamiento + confirmación en el dispositivo que tiene la passkey (DeviceKeyApprover); raíz sellada ECDH P-256/HKDF/AES-GCM y envuelta bajo el PRF de la nueva passkey (lib/g8/deviceKey.ts, DeviceKeyRecord + migración 20261129100000). Enlace PC → móvil por QR de un solo uso (PhoneLinkQr, PhoneLinkScanner, /connect#link=…), con la tarjeta de identidad sellada en el mismo canal. Landing: sección de registro ZKPassport contada al deslizar con tarjeta de ejemplo (IdentityShowcase), fondo inmersivo (AmbientField), aparición al deslizar (ScrollMotion), caja ZKPassport en el diagrama, diagramas Mermaid de docs actualizados; textos "tu wallet es tu cuenta" corregidos (chapters, content FAQ, claims 'identity').
  - VERIFICADO: simulaciones node del protocolo completo (autenticadores falsos PC/iPhone, sin red se detiene), relay de invitaciones (un solo uso, secreto erróneo no lo gasta), 58 diagramas sin solapes, cobertura i18n messages + docs en 4 idiomas por script, palabras prohibidas del registro, tsc acotado de los archivos nuevos/cambiados (ConnectPage/ConnectView no, por tiempo).
  - PENDIENTE: `npx vitest run test/unit/g8 test/unit/connect test/unit/i18n test/unit/auth test/unit/landing test/unit/docs test/unit/personhood` en Windows; prueba física iPhone (iOS 18) + Windows Hello; prisma migrate deploy en Railway.
- [~] SESIÓN 0 (Ajustes nativos — petición directa 26-Nov): Public tip token + sync de todos los ajustes | commit: — (pendiente, working tree)
  - HECHO: lib/settings/schema.ts (SSOT de ajustes), 8 claves sin default añadidas, /api/chat/settings deriva allowlist + guarda last_synced_at, sanitizador tipado; PublicTipTokenPicker (radiogroup, saldos mainnet reales, toast, aviso si pagos off); lista única lib/payments/publicTipTokens.ts compartida con NativeCryptoSendModal (DAI incluido); estado/modales muertos eliminados de LedgerSettingsFull.
  - VERIFICADO: test/unit/settings/settings-sync.test.ts 8/8 (shim node, ver §4 CLAUDE.md); tsc estricto acotado 0 errores; check:patterns, check:copy PASS.
  - PENDIENTE: `npx vitest run test/unit/settings` en Windows; prueba manual en /chat → Ajustes → Pagos.
- [~] SESIÓN 1 (Seguridad P0 Auth/Billing/XSS): SEG-C1, SEG-C2, SEG-C3, SEG-H4 | commit: —
  - HECHO SEG-C1: tier normalizado, HMAC para cualquier 'elite', hex 64 + timestamp entero finito, DEV_INTERNAL_WAC sólo NODE_ENV=development + ALLOW_DEV_INTERNAL_WAC=1, IP por getClientIP, whitelist con CIDR (net.BlockList); keys/update: SSRF (https, 443, sin credenciales, ssrfGuard + DNS todo-público), ipWhitelist IPv4/IPv6/CIDR ≤32, tier case-insensitive.
  - HECHO SEG-C2/H4: payment/{confirm,create-subscription,portal}, payments/{checkout,provision-owner,customer-portal}, dev/deploy, admin/{launch-checklist,logout} → stubs 410 + retiredRoutes; /api/payments/checkout fuera de PUBLIC_PREFIXES; CSP-Report-Only eliminado; Permissions-Policy unificada (geolocation=(self) usado por chat).
  - HECHO SEG-C3: contentHtml del cliente ignorado; columna = texto escapado (lib/communities/postBody.ts); CommunityReader ya no lo envía; scripts/purge-community-contenthtml.ts (dry-run por defecto) para filas antiguas. PIN_MESSAGE revisado: no invertido.
  - VERIFICADO: test/unit/security/session1-critical.test.ts 30/30 (shim node); tsc estricto acotado 0 errores.
  - PENDIENTE: R2-6 (estrechar connect-src/frame-src de middleware.ts) — requiere inventario en navegador real de WalletConnect/Aztec/XMTP/RPC; ejecutar purge-community-contenthtml.ts --apply tras backup; borrar físicamente los stubs (requiere permiso de borrado); vitest real en Windows; commit.
- [~] MISIÓN 26-Nov-B (Delete≠Block · Ajustes nativos · RAM) | commit: — (working tree)
  - FASE A HECHO: lib/chat/incoming-revival.ts (marca de agua con tiempos de red vistos, snapshot de 64 ids persistido, decideIncoming único) en los 6 caminos de entrada de LedgerChatV2; Delete nunca toca consentimiento XMTP. Bloqueo en 4 capas (lib/chat/blockActions.ts): vault canónico (+migración ledger_blocklist_*), `blocked:<peer>` en LWW, XMTP consent Denied/Allowed (setPeerConsent), servidor ChatBlock + /api/chat/blocks (solo lista propia) + isMutuallyBlocked/blockedCounterparties en contacts/request (+accept), presence, direct, queue. Banner «Desbloquear», envío/llamada fail-closed, 403 neutro en UI. deriveAztecAddress eliminado de contact requests.
  - FASE B HECHO: @ts-nocheck fuera de LedgerSettingsFull (0 errores strict); 13 footers + modales + plurales + wallpaperScope traducidos; 78+25 claves nuevas en es/de/ru/zh; lib/chat/fonts.ts (solo caras reales: Inter/Plex Mono self-hosted + pilas nativas, alias de ids viejos); lib/chat/autoDelete.ts (6 opciones ofrecidas = aceptadas = aplicadas); text_size único 0..4; copyText cross-browser; storage medido async (lib/storage/usage.ts). Bug crítico: /api/settings sustituía la fila UserSettings del chat → ahora lib/settings/store.ts (merge vs replace) con requireWallet y Prisma tipado en las 4 rutas.
  - FASE C HECHO: EphemeralKernelProver (Barretenberg.new + destroy en finally, hilos por RAM, wake lock, DecompressionStream nativo) cableado en EmbeddedWallet; IndexedDB v2 con índice compuesto + cursor 'prev' O(limit); BoundedLRU en vault (256 entradas/256 KB, nada >16 KB), xmtp dm caches (500), activeDm (24), profileCache (64), glyphCache (48), callSignals (8×200); base64 por trozos; listeners de actividad sin timers; AntiTamperCore y AztecProvider fuera del layout (CON-08); MemoryObservatory.
  - MEDIDO (node --expose-gc, scripts/benchmark-ram.ts): caché perfiles 10k → 78,00 MB vs 0,52 MB; hilo 10k filas 4,58 MB vs ventana 50 → 0,02 MB; base64 5 MB: spread revienta la pila, troceado OK 230 ms.
  - VERIFICADO: 81 tests (delete-vs-block 21, settings-completeness 9, settings-sync 8, session1 30, ram 13) con shim node; tsc strict acotado sin errores salvo prisma.chatBlock (pendiente generate); check:patterns + check:copy PASS.
  - PENDIENTE OPERADOR (Windows): `npx prisma generate` + `npx prisma migrate deploy` (20261126120000_chat_block); `npx vitest run test/unit/chat test/unit/settings test/unit/perf test/unit/security`; `npm run build`; prueba física de una prueba Aztec midiendo memoria antes/después; 254 claves i18n fuera de Ajustes (trinquete en test); PXE completo en Worker (Invention #2) no hecho.
- [~] MISIÓN HYPERION V3 (⊇ Stellar V2) | commit: — (working tree)
  - F0 HECHO: csp-wasm.test sin Report-Only; .env.example regenerado (check exit 0); blockFirewall falla-abierto sin warnings con mocks parciales; ClientLayout `isChat` antes de uso + listener de batería estable.
  - F1 HECHO: GET /api/chat/blocks al arrancar (hydrateServerBlocks, tombstones LWW ganan); snapshot 256 digests FNV-1a + historial IDB/XMTP (≤300 ms) y corte elevado al último tiempo persistido; /api/calls/preflight (403 neutro, 1,5 s, fail-open) + búsqueda filtrada; consentimiento XMTP por inbox sin DM.
  - F2 HECHO: streamChonk (orden idéntico a AztecClientBackend.prove, test de secuencia), proverProfile (iPadOS/Android≤4 GB → SRS 2^18 + techo 1,5 GiB, reintento 2^19), hibernate() + purga CRS; @aztec/bb.js 5.3.0 sin imports en app (test). NO HECHO: PXE completo en Worker (riesgo sobre pagos reales sin navegador; pendiente con prueba física).
  - F3 HECHO: ChatSurface dinámico; MobileLanding fuera; un solo Inter; minificación cliente ON (Terser Safari-safe si existe, si no SWC; HL_DISABLE_MINIFY=1 rollback); observer <head> acotado; reloj compartido por visibilidad (burn solo con mensajes efímeros, vídeo Safari-only, reuniones, solicitudes); IdleStorageWriter (7 escrituras calientes); contentText memo; createChatMessageRecord en ingestión del poll; frameBudget(8 ms) en el bucle de sync; working set 1 chat + 1–2 recientes (80); previews O(n); MediaBlobArena (avatares); 5 módulos más en next/dynamic; CSS will-change/blur/contain/content-visibility (sin iOS); SW navigation preload + application/wasm; liberación WebKit de media.
  - F4 HECHO: i18n 0/0/0/0 (4.528 claves por idioma; 257 traducidas + 40 muertas eliminadas); useLedgerSettings en lib/hooks; MemoryDiagnostics + «Hibernar nodo privado».
  - MEDIDO (--expose-gc): prover 12 pasos 40,05 → 1,68 MB; working set 2,14 → 0,15 MB; 500 avatares 3,87 → 0,12 MB; 100 escrituras → 1 flush; (previos: perfiles 78 → 0,52 MB; hilo 4,58 → 0,02 MB).
  - VERIFICADO: 105 tests con shim node (hyperion 17, ram 13, completeness 9, sync 8, delete-vs-block 21, session1 30, csp 1/2 — el otro necesita alias @/middleware de vitest real); tsc strict por lotes sin errores nuevos; check:patterns, check:copy, env --check PASS.
  - PENDIENTE (Windows): prisma generate + migrate deploy; vitest real; npm run build + workflows WebKit (TDZ con minificación); Playwright /chat?e2e=settings; medir prueba Aztec real en iPhone/Android.
- [~] MISIÓN 26-Nov-C (Mensajería wallet↔wallet) | commit: ver rama fix/wallet-to-wallet-delivery
  - EVIDENCIA: log Railway 26-Nov 13:05–13:09: Chrome escritorio `publish_pending "Sync failed to wait for intent"` → `publish_debug epoch=6` / `epoch=0` → `publish_retrying attempt 4`; Safari móvil publica. libxmtp v1.6.6 (motor de browser-sdk 5.2.0): `create_dm_and_insert` (época 0, solo nosotros) + `add_members_by_inbox_id`; `findGroupById`→`stitched_group` elige el duplicado con `last_message_ns` más nuevo, que cada envío optimista (incl. TYPING/READ/DELIVERED) refresca.
  - HECHO: getXMTPClient un solo cliente por cuenta y pestaña (in-flight + reanudar Client.create tras watchdog, adoptar el tardío, cerrar tras logout); DM single-flight por conversación; getMessages ya no crea DMs al leer; lib/xmtp/dm-health.ts (DM sin el otro miembro: señales no se escriben, mensajes reparan con dm.sync + conversations.sync y pasan al DM legible); señales efímeras no se encolan tras publicaciones pendientes; reintentos sincronizan bienvenidas y reportan pausedForVersion / miembro ausente; peerRegistration tri-estado (un fallo de red ya no da «no registrado»); streamGate único sobre decideIncoming en el stream (revive solo con mensaje, nunca con recibos); sync global sin solapes (lib/chat/poll-runner.ts); nuevos kinds en delivery-report.
  - VERIFICADO: 31 tests nuevos (dm-delivery 10, single-client 4, incoming-gate 17) en verde y en rojo contra el client.ts anterior; 276 pass en 54 specs relacionadas con shim node, mismos 23 fallos de entorno que la línea base (paquetes ausentes: react, prisma, @xmtp/browser-sdk sin mock); tsc strict acotado sin errores nuevos; LedgerChatV2 sintaxis OK.
  - PENDIENTE (Windows/producción): `npx vitest run test/unit/xmtp test/unit/chat`; `npm run build`; prueba con dos wallets (ver PR); vigilar en Railway `dm_peer_missing`, `dm_healed`, `publish_paused`, `receive_suppressed`.
- [~] MISIÓN 27-Nov (Estabilidad de despliegue ante avalancha) | commit: ver rama stability/2026-11-27
  - EVIDENCIA Railway 24 h: 1 de 11.584 peticiones 5xx (502 intencionado de apps/generate: validación); CPU media 0,005 vCPU, pico 0,24; RAM pico 1,47 GB de 17; 1 réplica. Deploy 18:16: P1002 por bloqueo de migración filtrado (sesión PgBouncer), liberado a los 50 s; `npm error signal SIGTERM` al parar el contenedor anterior.
  - HECHO: scripts/serve.js (Next.js hijo directo, SIGTERM → 15 s sirviendo + 10 s hasta SIGKILL, crash → salida ≠ 0); start.sh lo usa (fallback npx); railway.toml restartPolicyType ALWAYS (antes ON_FAILURE ×3: el 4.º crash dejaba la web caída), overlapSeconds 30, drainingSeconds 30.
  - VERIFICADO: test/unit/ops/serve-graceful.test.ts 3/3 (proceso real: sigue respondiendo tras SIGTERM, sale limpio; crash propaga código); migration-inspect 14/14, first-code 3/3 con shim node.
  - PENDIENTE OPERADOR: DATABASE_URL_UNPOOLED → ${{Postgres.DATABASE_URL}} (fin del bloqueo filtrado); réplicas ≥2 de humanity-ledger + PRISMA_CONNECTION_LIMIT acorde a PgBouncer; vaciar el buildCommand heredado del servicio (incluye `prisma migrate deploy`); prueba de carga en staging.
- [~] MISIÓN 28-Nov (Communities: nadie puede publicar) | commit: ver rama fix/community-group-access
  - EVIDENCIA: captura iPhone, community «LOL» (2 miembros): «Not sent. This device has not received access to the encrypted group yet» para todos. Código: createCommunityGroup → newGroupOptimistic (libxmtp 1.6.6: grupo solo en la base local hasta publicar algo) con publicación en segundo plano; si el almacenamiento de ese navegador desaparece (Safari iOS), el grupo no existe en ningún dispositivo: nadie publica ni añade miembros.
  - HECHO: error codificado GROUP_NOT_REACHABLE (mismo texto); publicación del grupo nuevo esperada (acotada 15 s); PATCH REPLACE_CHANNEL_GROUP (solo owner/admin, compare-and-set sobre el id antiguo, 409 con el id vigente); restoreChannelGroup (grupo nuevo con todos los miembros del servidor); botón «Restore the channel» en el post fallido solo para owner/admin, aviso a los demás.
  - VERIFICADO: restore-channel-group.test.ts 7/7; 16 specs de communities/grupos sin fallos nuevos frente a la línea base (shim node); tsc strict acotado sin errores nuevos.
  - PENDIENTE: vitest/build en CI; owner de «LOL» pulsa «Restore the channel»; traducciones de las 4 frases nuevas.
- [ ] SESIÓN 2 (Zombis/Aztec/OFAC/IP/Cookies): SEG-C4, SEG-H1, SEG-H2, SEG-H3, SEG-M1 | commit: —
  - Nota: 20+ lecturas directas de x-forwarded-for siguen fuera de api-guard; Resend 're_dummy_key' en rutas ya retiradas (news/share, newsletter, notifications/email).
- [ ] SESIÓN 3 (Build estricto, TS, poda DB/deps): CON-08, CON-09, CON-10, III.1, III.3, III.4 | commit: —
- [ ] SESIÓN 4 (Refactor LedgerChatV2): III.2 | commit: —
- [ ] SESIÓN 5 (PC+Móvil, /prove Worker/COOP, WebRTC/XMTP): IV.1–IV.4, CON-11 | commit: —
- [ ] SESIÓN 6 (Contratos D-4, PrivateFPC, Portal, R17): V.1–V.4, CON-01, CON-07 | commit: —
- [ ] SESIÓN 7 (SSOT, RGPD/DSA, legal diff, gate final): CON-02..06, VI, VII | commit: —

## 2026-11-26 — G8 ZKP-SP + Titan V4 (8 stacked PRs on feat/hyperion-v3)
| PR | Branch | What | Tests |
|---|---|---|---|
| 1 | g8/01-spec | Spec + constants | — |
| 2 | g8/02-circuit | Noir circuit + CI | 4 Noir tests (CI) |
| 3 | g8/03-core | TS reference, admission, invites | 6 |
| 4 | g8/04-server | Migration, /api/g8/*, fail-closed verifier | 4 |
| 5 | g8/05-quarantine | Privacy shield (opt-in) | 4 |
| 6 | g8/06-passkey-account | Passkey account on /connect (flag off) | 5 |
| 7 | g8/07-ui | Verification center, Requests, invites, i18n | 3 + i18n 9 |
| 8 | g8/08-titan-v4 | SCAN, getClientIP, L2 rails | 3 |
| 9 | g8/09-human-gate | HumanGate on /connect (avatar mosaic), Zero-Passport Level 2 | 13 + SIWE 5 |

Open: Level 2 (Zero-Passport: bounded ZK vouches + in-browser zkTLS/DKIM proof of a long-lived account; no documents, no NFC) needs its issuer service and the reviewed circuit pinned in `G8_CIRCUIT`. `lib/prisma.ts(284)` type error is pre-existing (regenerate Prisma client).

## 27/11/2026 — Communities: settings, security and community creation (fix/communities-settings)
- Creating a community no longer fails with "The group may still be on its way": the first group (creator only) is made on the device (newGroupOptimistic).
- Security: role hierarchy on the members API (an admin can no longer demote/remove another admin; nobody but the owner makes admins); POST no longer overwrites roles; settings writes no longer answer ok on failure; main channel protected; changeInfo honoured; retired join-by-id route refuses in its handler; owner's app makes community admins XMTP admins so their removals reach the encrypted group.
- Every setting works and explains itself: defaults shown, help line per row and switch, MLS-aware texts, posting rules + slow mode + spam filter applied by every app, encrypted pins, moderators, join approval (requests in Redis), es/de/ru/zh.
- Tests: test/unit/communities/settings-and-security.test.ts.

## 27/11/2026 — Communities V1+V2 integrated upgrade (uncommitted, on top of a4dc218ce)
Precedence applied: repository invariants > V2 > V1 (V1 items that broke an invariant were replaced by their V2 form: sandbox stays `allow-scripts`, no `#6366f1`/dark mode, BrandedQr not qrcode.react, Nemi host-side not in a frame, existing `lib/aztec/*` and `components/zk/*` extended, no forum auto-posting).
- Messaging: reader resolves groups case-insensitively and promotes consent; channel bar opens every channel (MLS group per channel); "Check encrypted access now"; posts API `?channelId=`.
- Manage: Apps full screen, Analytics/Governance 1160 px; Channels with slug validation, 2-step progress, per-channel X/Y sync + repair, Open; Invite with BrandedQr, PNG, code, Share, personal signed invites; ZK-verified badge (User.isZkVerified).
- Apps: extension-noise filter (frame + host), V2 base CSS, hl.patch/remove/pick/formatDate, 3-block system prompt (fits 8k TPM), validated `PATCH { html }`, code + live preview (frame route `?preview=1`, creator only), 3 new templates.
- Governance: no "For ("/"Against ("/"Consensus Engine"; Abstain, quorum, roles, duration, forum Markdown draft; pure rules in lib/communities/governance.ts.
- Analytics: pure helpers, server V2 fields, on-device MLS metrics, SVG charts, CSV.
- Aztec: AztecFeeBadge, wallet-sdk discovery, NemiDexPanel, zkpassport interface (unwired), detectNoteReceipts (pure, not wired until after the audit), treasury panel (no balances). Docs: docs/aztec/ECOSYSTEM_LAUNCH_POST.md, docs/TWITTER_ANNOUNCEMENT.md rewritten to code-true claims.
- Tests: test/unit/apps/apps-v2.test.ts, test/unit/communities/v2-upgrade.test.ts. Verified on the Linux shell with tsc per touched-file closure and a vitest stand-in; run `npx tsc --noEmit` and `npx vitest run` from Windows before committing.
