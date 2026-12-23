# Prompt 09 — Siguiente fase: del PR actual al ida y vuelta sin fricción entre dos personas

> Para Claude Code en la raíz de `humanity-ledger`, en Windows: PowerShell para Vitest, Next y tsx (`CLAUDE.md` §4). Usa el nivel de razonamiento más alto disponible.
> **Lee, en este orden y solo esto al empezar:**
> 1. `CLAUDE.md`;
> 2. `docs/plan/PROTOCOLO_MAESTRO.md` §0–§5;
> 3. `docs/plan/ERRORES_ENTRE_PERSONAS.md` §1 y §2.12.
>
> El resto, por tramos y cuando la tarea lo pida (`CLAUDE.md` §2).
> Preparado el 11-dic-2026. Fecha que lo condiciona todo: **31-12-2026 23:59:59 UTC** (`ETHEREUM_ACCESS_UNTIL`).

---

## 0. Objetivo de la fase

Que **dos personas cualesquiera puedan pagarse y devolverse el pago sin atascos, sin pagar dos veces y sin perder el acceso a su dinero el 31 de diciembre**, con evidencia de cada paso, y dejarlo listo para el nivel 2 (personas independientes) y para abrir la beta a más gente.

**Al terminar la fase, cada cosa está:**

- hecha, con test y evidencia;
- o en propuesta, para que el operador decida;
- o bloqueada, con su motivo.

Nada queda "en curso" sin estado.

## 1. Punto de partida (compruébalo con git; no lo supongas)

El PR en preparación es `ledger-chat-pr-completo.patch` sobre `main` (9-dic-2026). Contiene:

| Pieza | Estado |
|---|---|
| F1: los pagos cUSDC recibidos salen en Activity (`trackNoteReceipts`) | Hecho, con tests |
| F2: el QR de recibir funciona (`QrScanner.tsx`) | Hecho, con tests |
| F3: el token cUSDC se conserva al escanear (`decodePaymentRequest`) | Hecho, con tests |
| F4: un pago no queda "Waiting" para siempre (`reconcilePending`, `pendingOutcome`) | Hecho, con tests |
| F5: la tarjeta de quien recibe muestra "Payment included" (`txIncluded`) | Hecho, con tests |
| E-401: la tarjeta del chat registra a quien paga (`ensureSender`) | Hecho, con tests |
| `CLAUDE.md` §5, `PROTOCOLO_MAESTRO.md`, `ERRORES_ENTRE_PERSONAS.md`, prompts 08 y 09 | Documentación |
| `docs/PERSONHOOD.md` alineado con la decisión del 8-dic (E-112) | Documentación |

**Resultado en el entorno de análisis:** 4.183 tests aprobados, con los 10 fallos previos de un entorno sin motor de Prisma (lista en `PROTOCOLO_MAESTRO.md` §8.1); tipos y lint limpios en los archivos tocados; `check:copy` y `check:patterns` pasan.

**Evidencia en Alpha (nivel 1):** bloques L2 #87.158 y #87.163 del 11-dic-2026, más al menos 8 transferencias anteriores entre cuentas distintas.

## 2. Reglas de la fase

Además de `CLAUDE.md` §1–§5 y `PROTOCOLO_MAESTRO.md` §1:

1. **Una rama y un PR por bloque.** PR 1 = el parche actual, sin mezclar nada nuevo. PR 2 en adelante = los bloques de §4. Nada de push, merge ni PR sin el visto bueno del operador.
2. **Test rojo → arreglo → test verde → `npm run test:run`, `tsc` y lint.** Commits pequeños.
3. **Textos nuevos:** en el catálogo de errores, en los 5 idiomas, y que pasen `npm run check:copy`. Sin jerga ante el usuario.
4. **Marcados como [EL OPERADOR]:** propuesta escrita, sin código, hasta que él decida.
5. **Dinero real:** cualquier comprobación en Alpha la prepara Claude y la ejecuta el operador, dentro de los topes de la beta.

## 3. Bloque 0 — Cerrar el PR 1 (hoy)

1. Rama `fix/private-wallet-receive-and-docs`; `git apply ledger-chat-pr-completo.patch`.
2. Verificación de `PROTOCOLO_MAESTRO.md` §8.1 en PowerShell, con y sin el parche. Bloqueante: cualquier fallo nuevo.
3. **Lista para el operador en Alpha** (dentro de los topes):
   - A→B: en B el pago sale en Activity (F1) y su tarjeta dice "Payment included" (F5);
   - B escanea el QR de A desde otro dispositivo (F2, F3);
   - B→A, con hash y bloque;
   - ninguna entrada "Waiting" atascada (F4).
4. **Documentación coherente con la evidencia** (`PROTOCOLO_MAESTRO.md` §13.1):
   - dossier (#87.158, #87.163 y los tests);
   - CHANGELOG (F1–F5, E-401);
   - `AZTEC_ALIGNMENT_AUDIT.md` (A-06 mitigado en cliente);
   - README: la línea de "not yet as activity", solo si F1 se verificó en Alpha.
5. **Borrador de la descripción del PR 1:** qué arregla, cómo se verificó, evidencia, riesgos (A-06 upstream, firma raíz sin normalizar, nivel 2 pendiente, sin auditoría).

## 4. Bloques de la fase, por prioridad

Orden de `ERRORES_ENTRE_PERSONAS.md` §2.12. Cada bloque es un PR.

### Bloque 1 — E-704: nadie pierde el acceso el 31-12 (P0, quedan 20 días)

- **Qué:** en `/wallet` y en el panel de la wallet, si la entrada con Ethereum está abierta (`ethereumAccessOpen()`), la cuenta no tiene passkey y su saldo privado o público es mayor que 0, un aviso con cuenta atrás y "Añadir passkey" a un toque (`PasskeyCard`, `enrollPasskey`).
  - El saldo solo lo conoce el dispositivo, así que la decisión es del cliente.
  - El servidor solo sabe si existe un registro de passkey (`api/aztec/passkeys`).
- **Comprobar:**
  - que después de la fecha `/connect?wallet=1` sigue abriendo una cuenta anterior a ZKPassport hasta su dinero (`docs/PERSONHOOD.md`);
  - que el dinero sigue accesible: test con el reloj antes y después de las 23:59:59 UTC.
- **Aceptación:**
  - test de la condición del aviso (con y sin passkey, saldo 0 y mayor que 0, antes y después de la fecha);
  - textos en 5 idiomas;
  - ninguna regla de acceso cambiada.
- **[EL OPERADOR]:** ¿enviar también un aviso dentro del chat a esas cuentas? ¿Ampliar la fecha?

### Bloque 2 — E-412: nunca pagar dos veces la misma solicitud (P0)

- **Qué:** antes de pagar una solicitud (`PaymentRequestCard.tsx` y el formulario de pago con `prefill.requestId`), buscar en el historial local del chat (`chatDB`, `lib/chat/indexeddb.ts`) un mensaje de pago con ese `requestId`, aunque su tarjeta no se haya renderizado.
  - Si existe: "Esta solicitud ya se pagó (desde este u otro dispositivo)", con enlace a la transacción.
  - Mostrarlo también en la tarjeta de la solicitud.
- **Aceptación:** test de pagado en el dispositivo 1, solicitud vista en el dispositivo 2 con el mensaje de pago sin renderizar → no se ofrece pagar sin aviso.

### Bloque 3 — E-401b: un pago por QR también se ve (P0)

- **Qué:**
  1. Tras un pago por QR o dirección (Send en `WalletSheets.tsx`), ofrecer a A "Avisar a quien recibe": un enlace `https://ledgerchat.org/wallet?payer=<dirección de A>` para compartir.
  2. En B, ese enlace llama a `ensureSender` y sincroniza.
  3. En Receive, el texto de "¿No ves un pago?" explica que puede pedir ese enlace.
- **Aceptación:**
  - test del enlace: dirección válida, no la propia, sin datos personales;
  - el enlace nunca paga ni muestra importes.

### Bloque 4 — E-501 y E-502: quien recibe puede devolver (P0)

- **Qué:** en la tarjeta de pago de B (estado `received` o `included`), si B no tiene cuenta creada o le falta Fee Juice (`state.phase === 'needs-fee-juice'` o `feeRunway` igual a 0), mostrar "Para devolver pagos necesitas Fee Juice", con "Pedir a <A>". Eso publica en el chat el enlace de `feeRequestLink()`, que A abre en `FeeSponsor.tsx`.
- **Aceptación:**
  - tests de las condiciones;
  - el enlace contiene solo lo que ya contiene hoy (`lib/aztec/fund-links.ts`);
  - Ledger Chat no custodia nada.

### Bloque 5 — E-404: solicitudes cUSDC marcadas como pagadas (P1)

- **Qué:** en `paid-requests.ts`, un estado nuevo `probable`: hay una recepción detectada (F1, `note-sync:`) del mismo token, por al menos el importe pedido, entre la creación y la caducidad de la solicitud, y nadie más la ha reclamado. La tarjeta dice "Probablemente pagada" con "Confirmar". Al confirmar queda como pagada (registro `confirmed`).
- **Aceptación:**
  - tests: una recepción no puede confirmar dos solicitudes;
  - otro token o un importe menor no cuentan;
  - fuera de la ventana no cuenta;
  - todo lo que ya pasaba en `paid-requests` sigue pasando.

### Bloque 6 — E-314, E-105, E-111 (P1)

- **E-314:** verificar qué pasa si `executeSend` (`LedgerChatV2.tsx:7722`) falla después de un pago liquidado (`ZkMoneyModal.tsx`, `posted()`). Si no hay reintento: bandeja de salida con reintento para los mensajes de pago, y tarjeta local "pago hecho, aviso pendiente".
- **E-105:** en Send, si el token es cUSDC y el destinatario no es un contacto con estado de beta conocido, aviso "puede que esta persona no vea cUSDC todavía". `checkBetaRecipient` hoy pregunta por la dirección de Ethereum del contacto.
- **E-111:** en el formulario de pago del chat, si el contacto no tiene vínculo de ZKPassport (`usePersonhoodIdentity`), el texto "Esta persona no ha verificado su identidad".

### Bloque 7 — Catálogo único de errores y centro de estado (P1, transversal)

- `lib/errors/catalog.ts` con `{ id, match, message, action, severity, retry }`; `humanError` lo consulta, sin cambiar textos que ya pasan `check:copy`. Contador anónimo por id ampliando `reportPayment`.
- Vista "Estado" en la wallet: todo lo que está en curso o falló, con su id y su acción.
- Diagnóstico exportable sin secretos: versión, red, fase, últimos ids de error.

### Bloque 8 — Propuestas para el operador (sin código)

- **E-703 / R5:** informe de qué wallets devuelven `v` 0/1 o `s` alta, y diseño de una migración que pruebe ambas variantes sin mover a nadie.
- **E-110:** política de @username liberados: carencia, aviso de cambio de dueño.
- **Nivel 2** (`PROTOCOLO_MAESTRO.md` §12): guion de la sesión con otra persona, con la plantilla de consentimiento.
- **R3** (Oxide fuera del piloto) y **R2** (análisis de BN254 por flujo): plan con criterios.

## 5. Métricas de la fase

Se miden en tests o en la telemetría anónima existente; nunca con importes ni direcciones.

- 0 entradas "Waiting" o "Proving" más de 30 min.
- 0 solicitudes pagables después de estar pagadas.
- Más del 99 % de los pagos del chat vistos por quien recibe en menos de 2 min (con remitente registrado).
- 100 % de las cuentas con saldo y sin passkey avisadas antes del 31-12.
- Cada id del catálogo con texto en 5 idiomas.

## 6. Entregables

1. **PR 1 listo** (bloque 0), y un PR por bloque con su descripción en borrador.
2. **`ERRORES_ENTRE_PERSONAS.md` actualizado:** cada caso tocado pasa a ✅ con evidencia, o queda en propuesta.
3. **Informe** `docs/audit/VERIFICATION_<fecha>.md` (`PROTOCOLO_MAESTRO.md` §8.5).
4. **`EXECUTION_LEDGER.md`** actualizado al cerrar la sesión (SHA y comando en verde).
5. **Resumen en el chat** de un máximo de 10 líneas:
   - qué quedó hecho con evidencia;
   - qué espera al operador;
   - qué riesgo es el mayor ahora.

## 7. Cuándo parar y preguntar

- Algo exige tocar la derivación de cuentas, los topes, `CUSDC_GATES`, exits-only, G7, ZKPassport en el servidor, `ETHEREUM_ACCESS_UNTIL` o un texto legal.
- Una comprobación necesita dinero real.
- Dos fuentes de verdad se contradicen.
- Un bloque crece más allá de un PR revisable: pártelo y pregunta.
