# Licencias que podrían acabar dentro de la app de iPhone

15-dic-2026, sobre `main` 566b6a0, sin `node_modules` (solo `package-lock.json` y el código). Es un análisis de riesgo, no el informe final: el informe final sale del paquete compilado de la app en F1 (puerta P1).

## Cómo se hizo

1. Paquetes de producción del `package-lock.json` (sin `dev`) con licencia GPL, AGPL, LGPL o SSPL.
2. Para cada uno, la dependencia directa del proyecto que lo trae (recorriendo el árbol hacia arriba).
3. Si el código de la interfaz (`app`, `components`, `lib`, `hooks`, `context`) importa esa dependencia directa.

## Resultado

| Paquete | Licencia | Lo trae | ¿Lo importa la interfaz? | Riesgo para la app |
|---|---|---|---|---|
| `snarkjs`, `ffjavascript`, `wasmcurves`, `wasmbuilder`, `r1csfile`, `fastfile`, `@iden3/bigarray`, `@iden3/binfileutils` | GPL-3.0 | `snarkjs` (dependencia directa) | No. Además está en `serverExternalPackages` de `next.config.js`: solo lo carga el servidor. | Bajo, si el paquete de F1 lo confirma. |
| `ua-parser-js` | AGPL-3.0-or-later | `@rainbow-me/rainbowkit` | No hay ningún `import` de RainbowKit en la interfaz (solo un comentario en `components/providers/WalletConnectionBridge.tsx`). | Bajo, si el paquete lo confirma. RainbowKit sobra cuando se cierre la entrada con Ethereum (31-12-2026): quitarlo entonces. |
| `rpc-websockets` | LGPL-3.0-only | `@solana/web3.js`, `alchemy-sdk` | `alchemy-sdk` sí, pero solo en el servidor: `app/api/ledger/*` y `lib/blockchain/LedgerFlowService.ts`, que solo usa `app/api/ledger/activities` e importa `@/lib/server/provider-keys`. `@solana/web3.js` no se importa. | Bajo, si el paquete lo confirma. |
| `web3-utils` | LGPL-3.0 | `solidity-coverage`, `@nomicfoundation/hardhat-toolbox` | No (herramientas de contratos). | Ninguno para la app. Debería estar en `devDependencies`. |
| `pm2` | AGPL-3.0 | `pm2` (dependencia directa) | No (gestor de procesos del servidor). | Ninguno para la app. |
| `@img/sharp-*` | LGPL-3.0 y otras | `sharp` (imágenes del servidor) | No. | Ninguno para la app. |

## Qué queda para F1

- Generar la lista de módulos de cada paquete de la interfaz que va dentro de la app y cruzarla con las licencias. Una prueba de CI falla si aparece una GPL, AGPL o LGPL sin una decisión escrita.
- Si algo GPL o AGPL termina dentro: quitarlo, sustituirlo o pedir permiso al titular. La decisión es del abogado, porque las condiciones del App Store y la GPL chocan según la FSF y varios titulares.
- La página de licencias (pantalla 224) se genera de esa misma lista.
