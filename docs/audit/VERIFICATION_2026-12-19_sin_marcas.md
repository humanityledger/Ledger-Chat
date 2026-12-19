# Verificación 19-dic-2026: fuera los puntos que laten y la palabra "Live"

Rama: `claude/sin-marcas-ia` (encima de `claude/landing-rail-hero`, PR #616) · A petición de Stefan.

## Qué cambia
- `/protocol` (`ProtocolSummary.tsx`): se quita el anillo verde que latía (`animate-ping`) junto al estado de la red. El punto queda quieto.
- Landing, `/brief` y docs: el registro de afirmaciones conserva la palabra `Live` (los tests y los tonos dependen de ella), pero el lector ve «Available» (`labelText()` en `lib/landing/claims.ts`). En la landing ya no es una píldora verde con punto: es texto neutro. «Closed alpha», «Not enabled yet» e «In design» no cambian. `Figures.tsx` (mapa del ecosistema de docs) igual; claves nuevas en docs es/de/ru/zh.

## No cambia, a propósito
- `IdentityShowcase` (punto dorado del rótulo de la escena): forma parte de la inmersión de la tarjeta de identidad, que Stefan pidió no tocar.
- «Live» de ubicación en vivo (`MessageBubble`): es un indicador funcional que dice que se está compartiendo la ubicación ahora.
- Puntos de espera de pago y cartera (`paymentCardUi`, `WalletUI`, `PadlockLoader`) y esqueletos de carga: indican trabajo en curso.

## Evidencia
`check:copy` y `check:patterns` en verde. JSON de docs válidos. No verificado: vitest, tsc, eslint, next build, render en navegador.
