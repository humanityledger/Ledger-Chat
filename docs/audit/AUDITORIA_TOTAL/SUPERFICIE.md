# Superficie de la API

Generada con `node scripts/audit/surface.mjs` el 23-dic-2026: 258 métodos en 184 rutas, 13 ya retirados (410).

**Cómo leerla.** Una pista no es un fallo: es algo que una persona tiene que mirar.
- **Límite propio: no.** La ruta no tiene un límite suyo. Sí tiene el general de `middleware.ts`: 600 peticiones por minuto y cuenta.
- **Identidad: ninguna.** Muchas son públicas a propósito. `test/unit/security/route-perimeter.test.ts` demuestra que ninguna da datos ni escribe sin sesión, salvo las de su lista.

`test/unit/security/surface.test.ts` falla si aparece una pista nueva. Las 91 de hoy están en `surface-leads.json`.

## Pistas revisadas en la sesión 1

| Pista | Resultado |
|---|---|
| GET que escribe (6) | Sin riesgo: un nonce, marcar mensajes propios como entregados, limpiar lo propio con más de 7 días, crear la fila propia y sumar uso a la clave de API. `user/settings` es un aviso falso: la escritura es de su `PATCH` |
| Escritura sin extractor (15) | Leídas `v1/user/keys/update` (exige clave de API), `user/profiles` (identidad del middleware), `wallet/tokens`, `security/csp-report`, `auth/refresh` y `siwe/verify`. Quedan 9 |
| Devuelve el texto del error (1) | `webhooks/stripe`: el texto es de la verificación de la firma. Bajo |
| Sin límite propio (69) | Leídas las de `admin`, `internal`, `operator`, webhooks y PIN. Queda el resto |

## Reglas propias
`semgrep --config scripts/audit/semgrep --metrics=off app lib components hooks middleware.ts` da hoy 20 avisos, ninguno explotable en la revisión de esta sesión. El único control que falla abierto es la cuota de subida de adjuntos cuando Redis no responde (`lib/storage/chat-attachment-store.ts`), y es a propósito.

## Tabla

| Ruta | Método | Identidad | Límite propio | Escribe | `prisma as any` | Red | Pista |
|---|---|---|---|---|---|---|---|
| `/api/admin/clean-posts` | POST | requireAdmin, getSession | no | sí | 7 |  | sin límite propio |
| `/api/admin/emails` | GET | getSession | no |  |  |  |  |
| `/api/admin/enclave-emergency-unlock` | POST | requireAdmin, getSession | no | sí |  |  | sin límite propio |
| `/api/admin/enclave-emergency-unlock` | GET | requireAdmin, getSession | no |  |  |  |  |
| `/api/admin/purge-forum` | POST | requireAdmin, getSession | no | sí | 2 |  | sin límite propio |
| `/api/agents/[id]` | DELETE | requireWallet | no |  |  |  | sin límite propio |
| `/api/agents/pair/approve` | POST | requireWallet | sí |  |  |  |  |
| `/api/agents/pair/lookup` | POST | requireWallet | sí |  |  |  |  |
| `/api/agents/pair/poll` | POST | ninguna | sí |  |  |  | escritura sin extractor de identidad |
| `/api/agents/pair/start` | POST | ninguna | sí |  |  |  | escritura sin extractor de identidad |
| `/api/agents` | GET | requireWallet | sí |  |  |  |  |
| `/api/agents` | POST | requireWallet | sí |  |  |  |  |
| `/api/agents/xmtp-token` | POST | ninguna | sí |  |  |  | escritura sin extractor de identidad |
| `/api/alpha/fee-juice-grants` | GET | getVerifiedCaller | no |  |  |  |  |
| `/api/alpha/fee-juice-grants` | POST | getVerifiedCaller | no | sí |  |  | sin límite propio |
| `/api/alpha/gate` | GET | getVerifiedCaller | no |  |  |  |  |
| `/api/alpha/redeem` | POST | getVerifiedCaller | sí | sí |  |  |  |
| `/api/alpha/status` | GET | getVerifiedCaller | no |  |  |  |  |
| `/api/alpha/status` | POST | getVerifiedCaller | no | sí |  |  | sin límite propio |
| `/api/auth/csrf` | GET | getSession | no |  |  |  |  |
| `/api/auth/device-key/approve` | POST | callerSession | sí |  |  |  |  |
| `/api/auth/device-key/invite` | POST | callerSession | sí |  |  |  |  |
| `/api/auth/device-key/invite` | GET | callerSession | sí |  |  |  |  |
| `/api/auth/device-key/pending` | GET | callerSession | no |  |  |  |  |
| `/api/auth/device-key/poll` | GET | ninguna | sí |  |  |  |  |
| `/api/auth/device-key/record` | GET | resolveVerifiedCaller | sí |  |  |  |  |
| `/api/auth/device-key/record` | POST | resolveVerifiedCaller | sí | sí |  |  |  |
| `/api/auth/device-key/request` | POST | ninguna | sí |  |  |  | escritura sin extractor de identidad |
| `/api/auth/enclave-pin-reset` | POST | getSession, signature | no |  |  |  | sin límite propio |
| `/api/auth/enclave-pin` | POST | getSession, signature | sí | sí |  |  |  |
| `/api/auth/enclave-pin` | GET | getSession, signature | sí |  |  |  |  |
| `/api/auth/enclave-pin` | PUT | getSession, signature | sí | sí |  |  |  |
| `/api/auth/enclave-pin` | DELETE | getSession, signature | sí | sí |  |  |  |
| `/api/auth/export-jwt` | GET | verifyJWT | no |  |  |  |  |
| `/api/auth/kyc-verify` | POST | getSession | sí | sí |  |  |  |
| `/api/auth/link` | GET | 410 |  |  |  |  |  |
| `/api/auth/link` | POST | callerSession | sí |  |  |  |  |
| `/api/auth/logout` | POST | callerSession | no |  |  |  | sin límite propio |
| `/api/auth/nonce` | GET | ninguna | sí | sí |  |  | GET que escribe |
| `/api/auth/qr-hydrate` | POST | verifyJWT | no |  |  |  | sin límite propio |
| `/api/auth/qr-init` | POST | ninguna | sí |  |  |  | escritura sin extractor de identidad |
| `/api/auth/qr-mobile-link` | POST | callerSession | sí |  |  |  |  |
| `/api/auth/qr-poll` | GET | ninguna | no |  |  |  |  |
| `/api/auth/qr-session-key` | GET | 410 |  |  |  |  |  |
| `/api/auth/refresh` | POST | ninguna | no |  |  |  | sin límite propio; escritura sin extractor de identidad |
| `/api/auth/session-heal` | GET | getSession, verifyJWT | no |  |  |  |  |
| `/api/auth/session-heal` | POST | getSession, verifyJWT | no |  |  |  | sin límite propio |
| `/api/auth/session` | GET | verifyJWT | no |  |  |  |  |
| `/api/auth/system-verify` | POST | 410 |  |  |  |  |  |
| `/api/auth/system-verify` | GET | 410 |  |  |  |  |  |
| `/api/auth/verify-session` | GET | getSession, verifyJWT | no |  |  |  |  |
| `/api/aztec/account` | GET | ninguna | no |  |  |  |  |
| `/api/aztec/airdrop` | POST | 410 |  |  |  |  |  |
| `/api/aztec/identity-status` | GET | getVerifiedCaller | no |  |  |  |  |
| `/api/aztec/node` | POST | ninguna | sí |  |  |  | escritura sin extractor de identidad |
| `/api/aztec/passkeys` | GET | getVerifiedCaller | sí |  |  |  |  |
| `/api/aztec/passkeys` | PUT | getVerifiedCaller | sí | sí |  |  |  |
| `/api/aztec/passkeys` | DELETE | getVerifiedCaller | sí | sí |  |  |  |
| `/api/aztec/transactions` | GET | getSession | no |  |  |  |  |
| `/api/aztec/value-mode` | GET | ninguna | no |  |  |  |  |
| `/api/beta/cusdc/apply` | POST | getVerifiedCaller | sí |  |  |  |  |
| `/api/beta/cusdc/member` | GET | getVerifiedCaller | sí |  |  |  |  |
| `/api/beta/cusdc/redeem` | POST | getVerifiedCaller | sí |  |  |  |  |
| `/api/beta/cusdc/request` | POST | getVerifiedCaller | sí |  |  |  |  |
| `/api/beta/cusdc/status` | GET | getVerifiedCaller | no |  |  |  |  |
| `/api/beta/cusdc/status` | POST | getVerifiedCaller | no |  |  |  | sin límite propio |
| `/api/bridge/generate` | POST | getSession | no |  |  |  | sin límite propio |
| `/api/bridge/generate` | GET | getSession | no |  |  |  |  |
| `/api/calls/ice` | GET | requireWallet, signature | no |  |  |  |  |
| `/api/calls/preflight` | POST | requireWallet | sí |  |  |  |  |
| `/api/chat/attachments/[id]` | GET | getVerifiedCaller | sí |  |  |  |  |
| `/api/chat/attachments/presign` | POST | getVerifiedCaller | sí |  |  |  |  |
| `/api/chat/attachments` | POST | getVerifiedCaller | sí |  |  |  |  |
| `/api/chat/avatars/[id]` | GET | ninguna | no |  |  |  |  |
| `/api/chat/blocks` | GET | requireWallet | sí |  |  |  |  |
| `/api/chat/blocks` | POST | requireWallet | sí |  |  |  |  |
| `/api/chat/blocks` | DELETE | requireWallet | sí |  |  |  |  |
| `/api/chat/communities/[id]/analytics` | GET | requireWallet | no |  | 5 |  |  |
| `/api/chat/communities/[id]/members` | GET | resolveVerifiedCaller | no |  | 4 |  |  |
| `/api/chat/communities/[id]/members` | POST | resolveVerifiedCaller | no | sí | 4 |  | sin límite propio |
| `/api/chat/communities/[id]/members` | PATCH | resolveVerifiedCaller | no | sí | 1 |  | sin límite propio |
| `/api/chat/communities/[id]/members` | DELETE | resolveVerifiedCaller | no | sí | 1 |  | sin límite propio |
| `/api/chat/communities/[id]/posts` | GET | requireWallet | no |  | 4 |  |  |
| `/api/chat/communities/[id]/posts` | POST | requireWallet | no | sí | 6 |  | sin límite propio |
| `/api/chat/communities/[id]/posts` | DELETE | requireWallet | no |  | 1 |  | sin límite propio |
| `/api/chat/communities/[id]` | GET | resolveVerifiedCaller | no |  | 3 |  |  |
| `/api/chat/communities/[id]` | PATCH | resolveVerifiedCaller | no | sí | 5 |  | sin límite propio |
| `/api/chat/communities/[id]` | DELETE | resolveVerifiedCaller | no | sí | 4 |  | sin límite propio |
| `/api/chat/communities/join` | POST | resolveVerifiedCaller | sí | sí | 12 |  |  |
| `/api/chat/communities/posts` | POST | requireWallet | sí | sí | 5 |  |  |
| `/api/chat/communities/posts` | GET | requireWallet | sí |  | 2 |  |  |
| `/api/chat/communities` | GET | requireWallet | no |  | 3 |  |  |
| `/api/chat/communities` | POST | requireWallet | no | sí | 4 |  | sin límite propio |
| `/api/chat/communities` | PATCH | requireWallet | no | sí | 24 |  | sin límite propio |
| `/api/chat/communities` | DELETE | requireWallet | no | sí | 4 |  | sin límite propio |
| `/api/chat/communities/welcome-queue` | POST | resolveVerifiedCaller | sí |  | 2 |  |  |
| `/api/chat/communities/welcome-queue` | GET | resolveVerifiedCaller | sí |  | 2 |  |  |
| `/api/chat/contacts/request/[action]` | POST | getVerifiedCaller | no | sí |  |  | sin límite propio |
| `/api/chat/contacts/request` | POST | getVerifiedCaller | sí | sí |  |  |  |
| `/api/chat/contacts/request` | GET | getVerifiedCaller | sí |  |  |  |  |
| `/api/chat/contacts` | GET | requireWallet | no |  |  |  |  |
| `/api/chat/contacts` | POST | requireWallet | no | sí |  |  | sin límite propio |
| `/api/chat/delivery-report` | POST | requireWallet | sí |  |  |  |  |
| `/api/chat/devices/announce` | POST | requireWallet | sí |  |  |  |  |
| `/api/chat/direct` | GET | requireWallet | no | sí |  |  | GET que escribe |
| `/api/chat/direct` | POST | 410 |  |  |  |  |  |
| `/api/chat/events` | GET | requireWallet | no |  |  |  |  |
| `/api/chat/onion/register` | GET | verifyJWT | no |  |  |  |  |
| `/api/chat/onion/register` | POST | verifyJWT | no |  |  |  | sin límite propio |
| `/api/chat/onion/register` | DELETE | verifyJWT | no |  |  |  | sin límite propio |
| `/api/chat/onion/relay` | POST | verifyJWT | sí |  |  |  |  |
| `/api/chat/onion/relay` | GET | verifyJWT | sí |  |  |  |  |
| `/api/chat/presence` | POST | requireWallet | no |  |  |  | sin límite propio |
| `/api/chat/queue` | GET | requireWallet | no | sí |  |  | GET que escribe |
| `/api/chat/queue` | POST | 410 |  |  |  |  |  |
| `/api/chat/queue` | DELETE | requireWallet | no | sí |  |  | sin límite propio |
| `/api/chat/settings` | GET | requireWallet | no |  |  |  |  |
| `/api/chat/settings` | POST | requireWallet | no |  |  |  | sin límite propio |
| `/api/chat/stories/[id]/views` | POST | getVerifiedCaller | sí | sí |  |  |  |
| `/api/chat/stories/[id]/views` | GET | getVerifiedCaller | sí |  |  |  |  |
| `/api/chat/stories/media/[id]` | GET | getVerifiedCaller | sí |  |  |  |  |
| `/api/chat/stories/media` | POST | getVerifiedCaller | sí | sí |  |  |  |
| `/api/chat/stories` | GET | resolveVerifiedCaller | no |  |  |  |  |
| `/api/chat/stories` | POST | resolveVerifiedCaller | no | sí |  |  | sin límite propio |
| `/api/chat/stories` | DELETE | resolveVerifiedCaller | no | sí |  |  | sin límite propio |
| `/api/chat/sync-report` | POST | requireWallet | sí |  |  |  |  |
| `/api/chat/username/link` | POST | getVerifiedCaller | sí |  |  |  |  |
| `/api/chat/username/lookup` | GET | getVerifiedCaller | sí |  |  |  |  |
| `/api/chat/username` | GET | getVerifiedCaller | sí |  |  |  |  |
| `/api/chat/username` | PUT | getVerifiedCaller | sí |  |  |  |  |
| `/api/chat/username` | POST | getVerifiedCaller | sí |  |  |  |  |
| `/api/chat/username` | DELETE | getVerifiedCaller | sí |  |  |  |  |
| `/api/chat/users/search` | GET | getVerifiedCaller | sí |  |  |  |  |
| `/api/communities` | GET | ninguna | no |  | 2 |  |  |
| `/api/communities` | POST | 410 |  |  |  |  |  |
| `/api/docs/whats-new` | GET | requireWallet | sí |  |  |  |  |
| `/api/forum/settings` | GET | validateSecureRequest | no | sí | 3 |  | GET que escribe |
| `/api/forum/settings` | POST | validateSecureRequest | no | sí | 6 |  | sin límite propio |
| `/api/g8/blocks` | GET | requireWallet | sí |  |  |  |  |
| `/api/g8/blocks` | POST | requireWallet | sí |  |  |  |  |
| `/api/g8/blocks` | DELETE | requireWallet | sí |  |  |  |  |
| `/api/g8/challenge` | POST | requireWallet | sí |  |  |  |  |
| `/api/g8/humangate/challenge` | GET | ninguna | sí |  |  |  |  |
| `/api/g8/humangate/verify` | POST | ninguna | sí |  |  |  | escritura sin extractor de identidad |
| `/api/g8/invite` | GET | requireWallet | sí |  |  |  |  |
| `/api/g8/invite` | POST | requireWallet | sí |  |  |  |  |
| `/api/gifs` | GET | ninguna | no |  |  | sí |  |
| `/api/gifts/free` | GET | requireWallet | sí |  |  |  |  |
| `/api/gifts/free` | POST | requireWallet | sí |  |  |  |  |
| `/api/gifts/meta/[id]/image` | GET | ninguna | no |  |  |  |  |
| `/api/gifts/meta/[id]` | GET | ninguna | no |  |  |  |  |
| `/api/gifts/relay` | POST | requireWallet | sí |  |  |  |  |
| `/api/health` | GET | ninguna | no |  |  |  |  |
| `/api/internal/audit` | POST | signature | no |  |  |  | sin límite propio |
| `/api/internal/cleanup` | POST | signature | no | sí | 2 |  | sin límite propio |
| `/api/internal/etherscan` | GET | getVerifiedCaller | sí |  |  | sí |  |
| `/api/internal/moonpay/sign` | POST | getVerifiedCaller, signature | sí |  |  |  |  |
| `/api/ledger-stream` | GET | ninguna | no |  |  |  |  |
| `/api/ledger/alerts/check` | GET | getSession | no |  |  |  |  |
| `/api/link-preview` | GET | ninguna | sí |  |  |  |  |
| `/api/market/ticker` | GET | ninguna | no |  |  |  |  |
| `/api/metrics/users` | GET | ninguna | no |  |  |  |  |
| `/api/moderation/report` | POST | getVerifiedCaller | sí | sí |  | sí |  |
| `/api/network/getblock-health` | GET | ninguna | no |  |  |  |  |
| `/api/network/ledger/watch` | GET | getSession | no |  |  |  |  |
| `/api/network/ledger/watch` | POST | getSession | no | sí |  |  | sin límite propio |
| `/api/notifications/inbox` | GET | getVerifiedCaller | no |  |  |  |  |
| `/api/notifications/inbox` | POST | getVerifiedCaller | no | sí |  |  | sin límite propio |
| `/api/notifications/ingest` | POST | signature | no |  |  |  | sin límite propio |
| `/api/operator/actions` | GET | requireOperator | no |  | 1 |  |  |
| `/api/operator/communities/[id]` | POST | requireOperator | no |  |  |  | sin límite propio |
| `/api/operator/communities/bulk` | POST | requireOperator | no |  |  |  | sin límite propio |
| `/api/operator/communities` | GET | requireOperator | no |  |  |  |  |
| `/api/operator/me` | GET | ninguna | no |  |  |  |  |
| `/api/operator/reports` | GET | requireOperator | no |  |  |  |  |
| `/api/operator/reports` | POST | requireOperator | no | sí |  |  | sin límite propio |
| `/api/operator/suspensions/[id]` | DELETE | requireOperator | no |  |  |  | sin límite propio |
| `/api/operator/suspensions` | GET | requireOperator | no |  |  |  |  |
| `/api/operator/suspensions` | POST | requireOperator | no |  |  |  | sin límite propio |
| `/api/operator/switches` | GET | requireOperator | no |  |  |  |  |
| `/api/operator/switches` | POST | requireOperator | no |  |  |  | sin límite propio |
| `/api/operator/tickets/[id]` | GET | requireOperator | no |  |  |  |  |
| `/api/operator/tickets/[id]` | POST | requireOperator | no |  |  |  | sin límite propio |
| `/api/operator/tickets/[id]` | PATCH | requireOperator | no |  |  |  | sin límite propio |
| `/api/operator/tickets` | GET | requireOperator | no |  |  |  |  |
| `/api/oxide/pilot` | GET | getVerifiedCaller | no |  |  |  |  |
| `/api/payments/webhook` | POST | signature | no | sí |  |  | sin límite propio |
| `/api/personhood/challenge` | POST | resolveVerifiedCaller | sí |  |  |  |  |
| `/api/personhood/claim` | POST | resolveVerifiedCaller | no |  |  |  | sin límite propio |
| `/api/personhood/credential/path` | GET | resolveVerifiedCaller | sí |  |  |  |  |
| `/api/personhood/credential` | GET | resolveVerifiedCaller | sí |  |  |  |  |
| `/api/personhood/credential` | POST | resolveVerifiedCaller | sí |  |  |  |  |
| `/api/personhood/names` | GET | resolveVerifiedCaller | sí |  |  |  |  |
| `/api/personhood/status` | GET | resolveVerifiedCaller | no |  |  |  |  |
| `/api/personhood/verify` | POST | resolveVerifiedCaller | sí |  |  |  |  |
| `/api/ping` | GET | ninguna | no |  |  |  |  |
| `/api/portal/artifact` | GET | ninguna | no |  |  |  |  |
| `/api/protocol/metrics` | GET | ninguna | no |  |  |  |  |
| `/api/provenance/log` | POST | validateSecureRequest | no |  |  |  | sin límite propio |
| `/api/push/send` | POST | requireWallet | sí | sí | 2 |  |  |
| `/api/push/subscribe` | POST | requireWallet | no | sí | 1 |  | sin límite propio |
| `/api/qds/earn` | POST | 410 |  |  |  |  |  |
| `/api/security/csp-report` | POST | ninguna | no |  |  |  | sin límite propio; escritura sin extractor de identidad |
| `/api/security/integrity` | GET | ninguna | no |  |  |  |  |
| `/api/session-logs` | GET | 410 |  |  |  |  |  |
| `/api/session-logs` | POST | 410 |  |  |  |  |  |
| `/api/settings` | POST | requireWallet | no |  |  |  | sin límite propio |
| `/api/settings` | GET | requireWallet | no |  |  |  |  |
| `/api/siwe/logout` | POST | ninguna | no |  |  |  | sin límite propio; escritura sin extractor de identidad |
| `/api/siwe/nonce` | GET | ninguna | sí |  |  |  |  |
| `/api/siwe/session` | GET | verifyJWT | no |  |  |  |  |
| `/api/siwe/verify` | POST | ninguna | sí | sí |  |  | escritura sin extractor de identidad |
| `/api/stats/live` | GET | ninguna | no |  |  |  |  |
| `/api/stats/visit` | POST | ninguna | sí | sí |  |  | escritura sin extractor de identidad |
| `/api/status/alpha` | GET | ninguna | no |  |  |  |  |
| `/api/status/summary` | GET | ninguna | no |  |  |  |  |
| `/api/support/tickets/[id]` | GET | getVerifiedCaller | sí |  |  |  |  |
| `/api/support/tickets/[id]` | POST | getVerifiedCaller | sí |  |  |  |  |
| `/api/support/tickets/[id]` | PATCH | getVerifiedCaller | sí |  |  |  |  |
| `/api/support/tickets` | GET | getVerifiedCaller | sí |  |  |  |  |
| `/api/support/tickets` | POST | getVerifiedCaller | sí |  |  |  |  |
| `/api/user/account` | DELETE | requireWallet | sí |  |  |  |  |
| `/api/user/export` | GET | requireWallet | no |  |  |  |  |
| `/api/user/pnl` | GET | validateSecureRequest | no |  |  |  |  |
| `/api/user/privacy/invite` | GET | requireWallet | no |  |  |  |  |
| `/api/user/privacy` | GET | requireWallet | no |  |  |  |  |
| `/api/user/profile` | GET | validateSecureRequest | no |  |  |  |  |
| `/api/user/profile` | PUT | validateSecureRequest | no | sí | 3 |  | sin límite propio |
| `/api/user/profiles` | POST | ninguna | no |  |  |  | sin límite propio; escritura sin extractor de identidad |
| `/api/user/register` | POST | requireWallet | sí | sí | 2 |  |  |
| `/api/user/settings/apply` | POST | requireWallet | no | sí |  |  | sin límite propio |
| `/api/user/settings` | GET | requireWallet | no | sí |  |  | GET que escribe |
| `/api/user/settings` | PATCH | requireWallet | no |  |  |  | sin límite propio |
| `/api/user/settings` | PUT | requireWallet | no |  |  |  | sin límite propio |
| `/api/v1/ledger/export` | GET | ninguna | no |  | 1 |  |  |
| `/api/v1/ledger` | GET | ninguna | no | sí | 2 |  | GET que escribe |
| `/api/v1/user/keys/update` | POST | ninguna | no | sí | 1 |  | sin límite propio; escritura sin extractor de identidad |
| `/api/wallet/address-book` | GET | getSession | no |  |  |  |  |
| `/api/wallet/address-book` | POST | getSession | no |  |  |  | sin límite propio |
| `/api/wallet/address-book` | PATCH | getSession | no |  |  |  | sin límite propio |
| `/api/wallet/address-book` | DELETE | getSession | no |  |  |  | sin límite propio |
| `/api/wallet/payment-report` | POST | requireWallet | sí |  |  |  |  |
| `/api/wallet/tokens` | GET | ninguna | no |  |  |  |  |
| `/api/wallet/tokens` | POST | ninguna | no |  |  |  | sin límite propio; escritura sin extractor de identidad |
| `/api/wallets/sync` | POST | validateSecureRequest | no | sí |  |  | sin límite propio |
| `/api/wallets/sync` | GET | validateSecureRequest | no |  |  |  |  |
| `/api/webhooks/alchemy` | POST | signature | no | sí | 2 |  | sin límite propio |
| `/api/webhooks/ledger-transfers` | POST | signature | no | sí |  |  | sin límite propio |
| `/api/webhooks/moonpay` | POST | signature | no | sí |  |  | sin límite propio |
| `/api/webhooks/moonpay` | GET | signature | no |  |  |  |  |
| `/api/webhooks/stripe` | POST | signature | no |  |  |  | sin límite propio; devuelve el texto del error |
| `/api/webhooks/sumsub` | POST | signature | no | sí |  |  | sin límite propio |
| `/api/xmtp/jwks` | GET | ninguna | no |  |  |  |  |
| `/api/xmtp/jwks/staging` | GET | ninguna | no |  |  |  |  |
| `/api/xmtp/token` | POST | requireWallet | sí |  |  |  |  |
| `/api/zk/balance` | GET | 410 |  |  |  |  |  |
| `/api/zk/balance` | POST | 410 |  |  |  |  |  |
| `/api/zk/sequencer` | GET | ninguna | no |  |  | sí |  |
