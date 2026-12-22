# Verificación, 22-dic-2026: wallet, comunidades y vincular un agente

Rama `claude/v8-wallet-communities-agent-link`, sobre `main` en `e982af3`. Plan: `docs/plan/PROMPT_V8.md`. Hallazgos de la wallet: `docs/audit/WALLET_2026-12-22.md`.

| Qué | Evidencia | Clase |
|---|---|---|
| El tope por pago se aplica en todas las pantallas | `test/unit/aztec/wallet-hardening-2026-12-22.test.ts`. Antes del arreglo, 5.000 cUSDC pasaban | Test, con la red simulada |
| La comprobación de acceso a una comunidad termina en 8 s como máximo | `test/unit/communities/reader-waiting.dom.test.ts` monta la pantalla real con una red que nunca contesta. Falla con el código anterior | Test, con la red simulada |
| Lo escrito mientras se espera sobrevive a cerrar la app y sale una sola vez | El mismo test, y falla con el código anterior | Test, con la red simulada |
| Vincular un agente por código | `test/unit/agents/pairing.test.ts`: el programa real del agente contra las rutas reales | Test, con base de datos y Redis simulados |
| Pantalla `/agent` en 390 y 320 px | Build de producción en Chromium, con las respuestas del servidor simuladas | Captura local |
| QR del terminal | 65 de 65 códigos leídos con OpenCV | Comando |
| Contraste de la portada en móvil | axe-core: 6 fallos antes, 0 después | Comando |

## No verificado

- Nada de esto se ha probado en un iPhone, un Android ni entre dos personas reales.
- El tiempo real de entrada a una comunidad. Los arreglos quitan esperas inútiles, pero **sigue haciendo falta un miembro conectado** para entrar en el cifrado.
- `ledgerchat-agent link` en Windows y contra producción.
- Abrir la wallet con Safe u otras cuentas inteligentes reales (probado con firmas simuladas).
- La velocidad de la portada en móvil sigue fuera del límite de Lighthouse.

## Tarde del 22-dic: perímetro de las rutas (fase D)

- **Antes:** 489 rutas en el repo, 309 de ellas con su código detrás de un 410 del middleware. **Ahora:** 180, y 23.020 líneas menos.
- **Prueba nueva** (`test/unit/security/route-perimeter.test.ts`, unos 3 s): llama a cada método de cada ruta sin sesión, haciéndose pasar por otra persona. Solo contestan las de una lista corta, cada una con su motivo, y solo dos escriben.
- **Encontró un fallo:** `GET /api/user/privacy` daba las opciones de privacidad de cualquier dirección, y su última conexión si era «Todos», sin iniciar sesión. Ahora pide sesión.
- **Límite de la prueba:** la base de datos simulada está vacía. Comprueba que se pregunta quién llama, no qué recibe una persona con sesión que pide lo de otra.

### Rutas que responden y nadie llama desde la app (decisión del dueño)
`admin/clean-posts`, `admin/emails`, `admin/enclave-emergency-unlock`, `admin/purge-forum`, `forum/settings`, `internal/etherscan`, `internal/moonpay/sign`, `ledger/alerts/check`, `market/ticker`, `network/getblock-health`, `network/ledger/watch`, `user/privacy`, `user/privacy/invite`, `v1/ledger`, `v1/ledger/export`, `v1/user/keys/update`, `wallet/tokens`, `zk/sequencer`. Los webhooks y las tareas programadas no están en esta lista porque los llama alguien de fuera.

### Texto que ya no coincide con el código
La app, la documentación y la página de seguridad dicen que, si XMTP falla, un mensaje puede pasar por nuestro servidor. Hoy el servidor **no acepta** mensajes nuevos (`chat/direct` y `chat/queue` responden 410); solo entrega los antiguos. Corregirlo favorece a Ledger Chat, pero toca también el texto legal, así que queda propuesto y sin cambiar.
