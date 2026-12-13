# R6 — Cierre de la entrada sin verificar el 31-12-2026

Estado: propuesta para Stefan. 13-dic-2026, cuenta 1 del relevo (`docs/plan/prompts/12-relevo-3-cuentas.md`, pista B).
Nada de este documento cambia la fecha ni las reglas: eso lo decide Stefan.

## 1. Qué pasa hoy y qué pasa el 1 de enero

Fuente: `lib/access/ethereum-wallet.ts`, `lib/personhood/config.ts` y `test/unit/access/ethereum-wallet.test.ts`.

| Cuenta | Hasta el 31-12-2026 23:59:59 UTC | Desde el 1-1-2027 |
|---|---|---|
| Verificada con ZKPassport | Todo, con el sello dorado | Igual |
| Sin verificar (wallet de Ethereum **o** passkey) | Todo el chat sin sello, más `/wallet` | La envía al paso de ZKPassport; **no abre ni el chat ni `/wallet`** |

Dos hechos que condicionan el plan:

1. **El servidor no puede saber quién tiene saldo.** Los saldos son notas privadas de Aztec: solo el dispositivo de la persona los ve. Por eso el plan no puede ser «avisar a las cuentas con saldo». Hay que avisar a **todas** las cuentas sin verificar. Tampoco es posible un inventario de cuentas con saldo, por diseño.
2. **El dinero no se mueve, pero tras la fecha Ledger Chat no lo enseña a quien no se verifique.** Las claves de la private wallet de una cuenta de Ethereum se derivan de una firma de esa wallet (`WALLET_TYPED_DATA_ALPHA`, sin cambios desde el 10-nov-2026). El saldo sigue en Aztec, pero la única interfaz para usarlo es Ledger Chat. Quien no pueda verificarse se queda sin interfaz. Ejemplos: sin pasaporte con chip, un país excluido o un móvil sin NFC.

## 2. Hecho en esta cuenta

- **Aviso en el chat en los últimos 14 días** (desde el 18-dic): `components/personhood/EthereumAccessNotice.tsx`. Hasta ahora solo `/wallet` lo decía, y quien usa el chat no abre `/wallet`. El aviso:
  - sale una vez al día por cuenta;
  - solo si el servidor responde `verified: false`;
  - nunca con «chat sin documento» activo.
- **Evidencia:** commit `cb10b82`. `vitest test/unit/access` más la cobertura de i18n, 31 de 31. El test nuevo falla sin el cambio. `check:copy` y `check:patterns` pasan.
- **Traducciones:** es revisada; de, ru y zh son traducción automática.

## 3. Lo que decides tú

| Opción | Qué es | A favor | En contra |
|---|---|---|---|
| **A. Mantener la regla** | El 1-ene todo se cierra para quien no se verifique | Es lo decidido el 28-nov y el 7/8-dic; código y tests ya lo hacen | Quien no pueda verificarse pierde la interfaz de su saldo |
| **B. `/wallet` solo para salidas** (recomendada) | Tras la fecha, una cuenta sin verificar abre solo `/wallet` en modo `exits`: puede **sacar** lo suyo, no enviar a otros ni recibir. El chat sigue cerrado | Nadie se queda sin su dinero; no abre el chat ni dinero nuevo; reutiliza el modo `exits` que ya existe (`visibilityWithoutDocument`) | Cambia la decisión del 8-dic para `/wallet`. Necesita tests nuevos del middleware y una revisión de seguridad |
| **C. Aplazar la fecha** | Mover `ETHEREUM_ACCESS_UNTIL` | Más margen | Solo retrasa el problema; contradice «una persona, una cuenta» |
| **D. Herramienta de salida independiente** | Página o script de código abierto que deriva las mismas claves con la misma firma y solo permite retirar | Independiente de Ledger Chat; útil también ante una caída | Código que toca claves: auditoría propia y riesgo de phishing con imitaciones |

**Recomendación:** B, con un texto que diga la verdad y la fecha. Si eliges B, la siguiente cuenta la implementa detrás de tu aprobación:

- `isEthereumAccessPath` añade una ventana de salidas tras la fecha;
- `ZkWalletPanel` fuerza `exits`;
- los tests del middleware cubren antes y después de la fecha, más el caso de `/chat` cerrado.

## 4. Lo que no se ha hecho y por qué

- **Inventario de cuentas con saldo:** imposible por diseño (punto 1). Se podría contar cuántas cuentas no tienen `PersonhoodBinding`, pero es una consulta a la base de datos de producción y queda para ti.
- **Migración a passkey:** no resuelve el 1-ene. Una cuenta con passkey sin verificar también queda cerrada (`personhoodEnforced` no distingue entre las dos). Lo que resuelve es verificarse, o la opción B.
