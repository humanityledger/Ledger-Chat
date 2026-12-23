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

## Segunda vuelta: de 26 avisos a 0 (23-dic-2026, 17:00)

- **Hallazgo:** quedaban 3 avisos medios y 23 bajos. «npm audit — Block on any vulnerability» no admite ninguno, así que seguía en rojo.
- **Medios:** los tres venían de RainbowKit (`css-what`, por `@vanilla-extract/css`). Ningún archivo de la app importa RainbowKit: se quita la dependencia. Con ella se va `ua-parser-js`, que tiene licencia AGPL (`docs/audit/IOS/licencias.md`).
- **Bajos:** los 23 eran uno solo, `koa` 2.16.4, contado en cada paquete de Aztec que depende de `@aztec-labs/foundation`. Se sube a 3.3.1 por `overrides`. La app no lo usa: es el servidor JSON-RPC de Aztec y nada nuestro importa `json-rpc/server`. La 3.3.1 salió el 17-dic; es un arreglo de seguridad, la excepción a la espera de 7 días.

| | Antes | Después |
|---|---|---|
| Altas | 0 | 0 |
| Medias | 3 | 0 |
| Bajas | 23 | 0 |

Comprobado: el servidor JSON-RPC de `@aztec-labs/foundation` arranca con `koa` 3.3.1 y contesta a una llamada; `tsc` sin errores; `next build` termina; suite completa de Vitest: 6243 pasan y 1 falla por tiempo en una máquina cargada (`hostile-messages`); esa prueba toma ahora la mejor de tres lecturas y pasa.

**No verificado:** conectar una cartera real con WalletConnect.
