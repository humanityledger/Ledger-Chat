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
