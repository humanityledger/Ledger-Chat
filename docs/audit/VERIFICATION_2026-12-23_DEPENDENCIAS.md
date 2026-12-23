# Dependencias: las 16 vulnerabilidades «high» de npm · 23-dic-2026

- **Hallazgo:** AT-007 (medio). `npm audit` daba 16 «high», pero la causa eran dos paquetes; los otros 14 los arrastraban (wagmi, WalletConnect, Reown).
- **Arreglo:** `axios` 1.20.0 → 1.22.0 y `es-toolkit` 1.45.1 → 1.53.1 (por `overrides`). No se baja ninguna biblioteca de cartera, que es lo que proponía `npm audit fix --force`.
- **Por qué esas versiones:** corrigen los avisos y llevan semanas publicadas (2-dic y 30-oct). `axios` 1.23.0 salió el 22-dic: se deja madurar.

| | Antes | Después |
|---|---|---|
| Altas | 16 | 0 |
| Medias | 3 | 3 |
| Bajas | 23 | 23 |

## Evidencia
Suite completa de Vitest con las versiones nuevas y con las de `main`: los mismos fallos en las dos, ninguno nuevo. 12 son del entorno (falta el cliente de Prisma) y 1 es la autenticación de XMTP apagada, que arregla #686.

## No verificado
- `next build` y conectar una cartera real con WalletConnect.

## Queda
- Las 3 medias vienen de `css-what` 6.2.2, que usa `@vanilla-extract/css` a través de RainbowKit. Pide un salto de versión mayor (8.1.0).
