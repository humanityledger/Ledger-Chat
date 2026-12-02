# B6: pago Aztec desde un dispositivo recién añadido

Estado: 2 de diciembre de 2026. Comprueba el criterio 7 del plan de cierre (`docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md` §4): en un dispositivo nuevo de la misma cuenta, la cuenta Aztec, el saldo, los pagos, el vínculo G7 y el Fee Juice funcionan igual que en el antiguo.

## 1. Cómo encaja con la sincronización

| Pieza | En el dispositivo nuevo viene de | Necesita otro dispositivo en línea |
|---|---|---|
| Cuenta Aztec (dirección) | La misma raíz: firma de la wallet, o device key G8 aprobada por el antiguo (`docs/ACCOUNT_MODEL.md` §1) | Solo para aprobar la device key |
| Saldo privado y notas | El PXE propio del dispositivo, que las redescubre en la cadena | No |
| Secretos de Fee Juice | Derivados de la raíz (`hl/aztec/v1/fee-juice-claim/<i>`) | No |
| Vínculo G7 con un contacto | La prueba es por cuenta y se vuelve a verificar en cada pago (`docs/aztec/G7_BINDING_SPEC.md`) | No |
| Burbujas de pago nuevas en el chat | Mensajes XMTP por el stream | No |
| Burbujas de pago anteriores al dispositivo | Historial nativo de XMTP (PR-1 y flag) | **Sí** (riesgo R1) |
| Avisos del servidor (SSE) | No intervienen: ningún evento se refiere a pagos (lo comprueba `aztec-boundary.test.ts`) | — |

Un pago lanzado a la vez desde los dos dispositivos con la misma nota lo rechaza la red, por nullifier repetido. La persona ve: "Already done: this was settled or sent before. Nothing new was sent." (`lib/aztec/wallet/client.ts`), y la telemetría lo cuenta como `failed_spent_elsewhere` en `/api/status/alpha` → `payments.failedByReason.spent_elsewhere`, sin montos ni direcciones.

## 2. Pasos (cuenta de prueba con saldo en Alpha y un contacto de prueba)

Preparación, para que el protocolo se repita igual cada vez:

| # | Antes de A1 | Por qué |
|---|---|---|
| R1 | B4 V1–V2 hechos con este mismo par de dispositivos | A1 parte de un dispositivo nuevo ya enlazado |
| R2 | La cuenta de prueba tiene saldo privado en **una sola nota** (un único *shield* pequeño, sin otros pagos pendientes) | En A5 los dos dispositivos tienen que gastar la misma nota; con varias notas los dos pagos podrían salir |
| R3 | El contacto de prueba tiene el vínculo G7 hecho desde el dispositivo antiguo | A4 comprueba que el nuevo no pide otro |
| R4 | Los dos dispositivos con la pestaña de red de DevTools abierta y el filtro `payment-report\|sync-report\|chat/events` | A7 |
| R5 | `node scripts/closure/new-evidence.mjs b6 --pair <par>` | Crea el archivo con todo a `null`; se rellena mientras se avanza |

| Paso | Acción | Criterio | Anotar |
|---|---|---|---|
| A1 | En el dispositivo nuevo (tras B4 V1–V2), abrir la wallet | Misma dirección Aztec que en el antiguo | `a1SameAddress` |
| A2 | Cronometrar desde que se abre la wallet hasta que el saldo privado coincide con el del antiguo | Coincide; no muestra 0 como si fuera definitivo mientras sincroniza | `a2PxeSyncS` (segundos, > 0), `a2BalanceMatches` |
| A3 | Pagar una cantidad pequeña al contacto desde el nuevo | El contacto la recibe; el antiguo ve el saldo nuevo tras sincronizar | `a3Sent`, `a3OldSeesBalance` |
| A4 | Comprobar el vínculo G7 con ese contacto en el nuevo | Verificado sin pedir uno nuevo | `a4G7Verified` |
| A5 | Con la nota única de R2: preparar el mismo pago en los dos y confirmar en los dos con menos de 1 s de diferencia | Uno sale y el otro muestra "Already done…"; `payments.failedByReason.spent_elsewhere` sube en 1 en `/api/status/alpha` (mirarlo antes y después) | `a5OneRejectedClearly` |
| A6 | Reclamar Fee Juice en el antiguo y mirarlo en el nuevo | Visible en el nuevo | `a6FeeJuiceVisible` |
| A7 | Herramientas del navegador durante A3: `/api/wallet/payment-report`, `/api/chat/sync-report` y `/api/chat/events` | Solo etapas, códigos y tipos de evento: ni montos, ni direcciones, ni ids | `a7NoAmountsOrIds` |

## 3. Evidencia

```bash
node scripts/closure/new-evidence.mjs b6 --pair iphone15-safari+mbp-chrome   # crea b6-<fecha>-<par>.json con A1–A7 a null
# rellenar cada campo con true o false, y a2PxeSyncS con los segundos medidos
node scripts/closure/verify-evidence.mjs                                      # K8
```

No se copia la plantilla a mano. K8 pasa solo con A1–A7 a `true`, `a2PxeSyncS` > 0 y `network: "alpha"`. Las notas son texto libre sin direcciones, ids ni montos: el verificador bloquea el cierre si un archivo los parece contener.

## 4. Si falla

| Fallo | Qué hacer |
|---|---|
| A1: otra dirección | Parar. Indica una raíz distinta: revisar la aprobación G8 del dispositivo (`docs/ACCOUNT_MODEL.md`) antes de cualquier pago |
| A2: muestra 0 como saldo definitivo | PR pequeño solo de texto: estado "sincronizando saldo" (B7) |
| A3 o A6 | Ver `/api/status/alpha` → `payments.failedByReason` y el runbook de pagos (`docs/ops/alerts.md`) |
| A5: los dos salen o ninguno da un mensaje claro | Bloqueante: se abre una incidencia antes de cerrar B6. Primero confirmar R2 (una sola nota): con dos notas, que salgan los dos es correcto y la prueba se repite |
| A5: el mensaje sale pero `spent_elsewhere` no sube | Mirar el log `[payment] stage=failed … reason=` en el servidor: si dice `other`, el texto del error de la red ha cambiado y hay que añadirlo a `paymentReason` (`lib/aztec/wallet/payment-report.ts`) con su test en `aztec-boundary.test.ts` |
