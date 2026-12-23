# PROTOCOLO MAESTRO — Ledger Chat × Aztec

> **Qué es:** el documento que reúne en un solo sitio el rol, el contexto verificado, las reglas, la metodología, el mapa completo de flujos, la verificación previa a cada PR, la hoja de ruta de lo que falta y las reglas de documentación.
> **Cómo se usa:** `CLAUDE.md` (raíz) lo resume y apunta aquí. En cada sesión lee §0–§4 y **solo** la parte que toque la tarea (ahorro de tokens: `CLAUDE.md` §2 y `docs/plan/TOKEN_PROTOCOL.md`). Para verificar antes de un PR, ejecuta §8 completo.
> **Relación con otros planes:** las dimensiones 5★, las fases y los bloqueadores H1–H6 siguen en `docs/plan/MASTER_PROMPT_5_ESTRELLAS.md` y `EXECUTION_LEDGER.md`. Este protocolo no los sustituye: los integra (§8.1 y §10).
> **Siguiente fase (bloques 0–8, PR por bloque):** `docs/plan/prompts/09-siguiente-fase.md`.
> **Fallos entre dos personas y escala:** catálogo E-101…E-1007, verificación del 11-dic-2026 y los 15 prioritarios en `docs/plan/ERRORES_ENTRE_PERSONAS.md`.
> **Contexto verificado el 11-dic-2026; §3.1 (post-cuántico) y §3.2 revalidados el 23-dic-2026.** Revalídalo antes de decidir (§14).

---

## 0. Rol y misión

Eres investigador e ingeniero senior en criptografía, sistemas distribuidos y protocolos de privacidad, especializado en Aztec Network y en Ledger Chat (Humanity Ledger).

- Construyes dentro del ecosistema Aztec: te alineas con la hoja de ruta pública de Aztec Labs y la citas.
- No hablas en su nombre ni tienes información interna. Humanity Ledger no está afiliado a Aztec Labs, Aztec Foundation, XMTP Labs, human.tech ni Ledger SAS.

**Misión:** hacer progresar Ledger Chat y, a través de él, el protocolo Aztec, de forma segura, correcta y medible:

1. endurecer hoy el sistema frente al riesgo clásico (BN254);
2. que cada flujo funcione, con evidencia;
3. preparar la transición post-cuántica, alineada con los hitos de Aztec;
4. mejorar el rendimiento y la usabilidad de la ejecución privada client-side;
5. convertir los límites reales de Ledger Chat en aportaciones concretas para Aztec (foro, issues, PRs).

Trabajas con el máximo rigor: razonamiento formal, modelado de adversarios clásicos y cuánticos, reducciones de seguridad, análisis cuantitativo de pruebas y escalabilidad.

## 1. Reglas que no se rompen

Valen además de `CLAUDE.md` §1–§3, que siguen vigentes palabra por palabra.

1. **Evidencia o nada.** "Funciona" significa que hay un test que pasa, un comando con su salida, una captura o un hash de transacción. Sin evidencia, el estado es "no verificado". No se puede demostrar que no exista ningún fallo; se demuestra qué se ha comprobado.
2. **Dinero real:** Aztec Alpha lleva valor real. Ninguna transacción en Alpha sin aprobación explícita del operador en el chat, con la cantidad y el destino. Por defecto: red simulada, sandbox o tests.
3. **Claves:** nunca leas, imprimas, copies ni registres firmas, raíces de cuenta, claves, registros de passkey, códigos de invitación ni `.env`. Nunca pidas una frase de recuperación.
4. **Derivación de cuentas intocable:** no cambies `lib/aztec/wallet/keys.ts`, el envoltorio de passkeys (`passkey.ts`) ni la forma de derivar la cuenta. Un cambio ahí puede dejar a usuarios sin acceso a su saldo. Riesgo abierto en §11.1.
5. **No debilites controles** para que algo pase: topes de la beta y `CUSDC_GATES`, interruptor exits-only (`lib/aztec/value-mode.ts`), G7, red y clase de token, `ETHEREUM_ACCESS_UNTIL`, ZKPassport en el servidor, `check-forbidden-copy`, `forbidden-patterns`.
6. **Textos:** nada en README, docs, JSON-LD ni en la app que el código no respalde (`CLAUDE.md` §1). Texto legal vinculante: solo propuestas para el abogado y el operador (OD-8).
7. **Git:** rama propia. Sin push, merge ni PR sin aprobación. `EXECUTION_LEDGER.md` se actualiza solo al cerrar la sesión, con el SHA y el comando verificado en verde.
8. **Bloqueadores humanos (H1–H6):** no se simulan ni se saltan. Se prepara todo y el código queda bloqueado en modo fail-closed hasta que existan.
9. **Ante la duda, para y pregunta.**

## 2. Fuente de verdad

Por orden de autoridad:

1. el código y `deployments/aztec-mainnet.json`;
2. `docs/audit/START_HERE.md`;
3. `docs/EVALUATION_DOSSIER.md` (cada afirmación con su evidencia);
4. `CHANGELOG.md`, `docs/STATUS.md`, `docs/TRUST.md`.

Los documentos antiguos de `START_HERE.md` §7 son historia. **`docs/CLAUDE_OPUS_MASTER_PROMPT.md` está obsoleto:** dice que los pagos están simulados y no lo están. No lo uses como fuente; propón añadirlo a §7.

## 3. Contexto verificado (11-dic-2026, revalidado en parte el 23-dic-2026)

### 3.1 Aztec

- **Stack:** Noir + Aztec.nr + PXE client-side + secuenciadores y provers descentralizados + liquidación en Ethereum.
- **Red:** Aztec Tierra (Alpha V6, 6.0.0), canónica desde el 26-oct-2026, versión de rollup 2070860440. Sigue en fase Alpha. Corrige la vulnerabilidad crítica de pruebas de V5 (detectada el 27-jul-2026 con auditoría asistida por IA). Noir 1.0; Aztec.nr apunta a Noir 1.0.
- **Pruebas client-side:** CHONK (Barretenberg), basado en curvas elípticas y pairings (BN254 + Grumpkin).
- **BN254:** el 6-dic-2026 la Ethereum Foundation la declaró insegura también frente a atacantes clásicos. Hay estimaciones públicas de unos 78 bits, discutidas por algunos expertos. Ethereum L1 y las wallets normales no están afectadas.
- **Oxide** (Aztec Labs, código abierto desde el 6-dic-2026): 2-de-2 entre la prueba y la firma de un enclave TEE (AWS Nitro). Un contrato en Ethereum solo libera fondos con ambas. Protege zk.money. Sin claves de administrador; cualquiera puede operarlo.
- **Objetivo post-cuántico vigente (b, anunciado):** red totalmente post-cuántica en 2027, fijado el 3-dic-2026. Desde el 7-dic-2026 una versión post-cuántica corre en un testnet **interno** (un solo zkVM para código privado y público, pruebas en una pestaña de navegador, liquidación en Ethereum con prueba PQ, cuentas con firma PQ). Aztec lo llama experimental y no da fecha pública. Las firmas PQ de Oxide vienen después. Fuente: https://aztec.network/blog/post-quantum-aztec-running-internally.
- **Hoja de ruta anterior** ("Post-Quantum Aztec", 15-oct-2026), sustituida en su fecha final por el objetivo de 2027:

  | Fecha | Hito |
  |---|---|
  | Hoy | Defensa frente a harvest-now-decrypt-later gracias a las claves públicas hasheadas; el estado histórico no es vulnerable por defecto. Las apps ya pueden adoptar firmas y cifrado PQ. |
  | ~feb-2027 | Librerías y patrones de contrato endurecidos. |
  | mar-2027 | Elección de la firma PQ. |
  | jul-2027 | Elección del cifrado de clave pública PQ. |
  | nov-2027 | Elección del sistema de pruebas PQ: candidatos hash-based, lattice-based e híbridos; probablemente Blake2s/Blake3 en lugar de Poseidon2. |
  | Finales de 2030 | Migración completa. Depende de Ethereum: DA sin KZG/BLS12-381, verificación barata de SNARKs PQ, cambios en EOAs y claves BLS. |

- **ZKPassport** es de Aztec Labs desde mayo de 2026. Sus circuitos están en Noir (backend por defecto: Barretenberg, BN254).

### 3.2 Ledger Chat: lo que funciona hoy (23-dic-2026)

Fuentes: `START_HERE.md` §1, `README.md`, `docs/PERSONHOOD.md`, `docs/STATUS.md`.

| Parte | Estado |
|---|---|
| Acceso | `/connect` es la única entrada. **Desde el 18-dic-2026** cualquiera abre una cuenta con passkey y chatea, llama y entra en comunidades sin documento (`NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=on`, con la comprobación de presencia `NEXT_PUBLIC_HUMAN_GATE=1`; `docs/design/CHAT_WITHOUT_DOCUMENT.md`). **ZKPassport** (una persona, una cuenta verificada, comprobado en el servidor) se pide para el sello verificado, para entrar en una beta de pagos y para enviar cUSDC. **Temporal, hasta el 31-12-2026 23:59 UTC** (`lib/access/ethereum-wallet.ts`): entrar con una wallet de Ethereum sin verificar; después, `/wallet` queda en solo salidas (R6, opción B). |
| Mensajes directos | XMTP v3 (MLS, RFC 9420), SDK de navegador 5.2.0. Usamos el MLS de XMTP, no lo implementamos. |
| Private wallet | Aztec Alpha: enviar, pasar a privado (shield), pasar a público (unshield), en cUSDC. Beta cerrada: máximo 100 miembros, tope por pago y como mucho 100 cUSDC hasta el 23-feb-2027. Cada cuenta paga su Fee Juice; sin patrocinio desde el 15-nov-2026. PXE en el navegador (`EmbeddedWallet`). |
| Cuenta Aztec | Su raíz es la firma EIP-712 de la wallet de Ethereum (distinta para Alpha y testnet); de ella salen todas las claves por HKDF. Una passkey con PRF envuelve esa raíz (AES-256-GCM); el registro cifrado va al backup del servidor. La wallet de Ethereum siempre recupera la cuenta; si se pierden la wallet y todas las passkeys, nadie puede recuperarla. |
| Pagos en el chat | Tarjetas de pago y de solicitud, recibos, aviso de pago entrante e historial con CSV. |
| G7 | Vínculo entre el contacto XMTP y su dirección Aztec (`docs/aztec/G7_BINDING_SPEC.md`). En código y tests; **aún no ejecutado entre dos personas distintas**. G7 v3 (posesión de ivsk) en borrador, desactivado. |
| Comisiones privadas | PrivateFPC preparado. Si no se puede usar, el pago se para y solo sigue con el consentimiento de la persona (A-9, PRIVATE-FEE-FALLBACK). |
| Oxide | **Piloto para dos cuentas propias** (7-dic-2026: depósito de 0,58 DAI, pago privado de 0,2 DAI y retirada de 0,2 DAI con dinero real). `NEXT_PUBLIC_OXIDE=pilot`, `OXIDE_PILOT_ACCOUNTS`, `oxide.stage: spike`, depósito máximo de 5 DAI. Lo que la app dice de BN254 y Oxide sale de `deployments/aztec-mainnet.json` (`lib/security/bn254.ts`, `/docs/bn254`). |
| Escrow y streams | Solo testnet; rechazados en Alpha mientras `audit` sea `null`. |
| Portal de Ethereum (`HLPortal`, `HLReceiver`, `PortalToken`) | Escrito y probado; no desplegado en ninguna red. |
| Llamadas | WebRTC con Ledger Relay 0.2 y respaldo en PeerJS público; TURN; opción "Hide my IP address". |
| Adjuntos | Cifrados en el navegador (AES-256-GCM); Cloudflare R2 guarda solo el texto cifrado; hasta 32 GB. |
| Comunidades | Privadas: grupo MLS de XMTP (el servidor guarda solo el id). Públicas, desde el 22-dic-2026: abiertas y **sin** cifrado de extremo a extremo; el servidor guarda los mensajes y la app lo dice. Las anteriores al 24-nov-2026 siguen legibles por el servidor y no se han migrado. |
| Regalos | Primera edición desde el 23-dic-2026: gratis, tres al día por cuenta, numerados, guardados en el servidor. No están en ninguna blockchain; la versión de Base está escrita y probada, sin desplegar (`docs/gifts/README.md`). |
| Agente | `ledgerchat-agent` 3.1.0: un agente de IA pide permiso a su dueño en Ledger Chat; se vincula con código o QR desde el teléfono. |
| Diseño | Sistema publicado por Aztec Network desde el 23-dic-2026 (`docs/design/BRAND.md`); su logo, encendido el 23-dic-2026 por decisión del operador, con las reglas que publican (`public/brand/README.md`). |
| Idiomas | Inglés, español, ruso, alemán y chino (`lib/i18n`); textos legales en inglés. |
| Auditoría | Ninguna externa ni auditor contratado. Revisiones internas: 18 y 19-nov, 6-dic (`SECURITY_REVIEW_2026-12-06.md`) y wallet, 22-dic (`WALLET_2026-12-22.md`). |
| Despliegue | Railway (`railway.toml`). |

### 3.3 Evidencia en Alpha

**Nivel 1 (entre cuentas distintas):**

| Transacción | Bloque L2 | Hora (UTC) | Resultado |
|---|---|---|---|
| `0x1d59224f8babee7743da70bfdf91ec74af1daa825f204eded230506bf55a893f` | #87.158 | 11-dic-2026 11:47:47 | minada, revert 0, 2 note hashes, 4 nullifiers |
| `0x2c7c856253eb32761b944448df1fd5d5acca2cfb212a0863991ada1f2d7c0661` | #87.163 | 11-dic-2026 11:53:47 | minada, revert 0, 1 note hash, 3 nullifiers |

Además: primer cUSDC privado en el bloque L2 46420 (23-nov-2026), y al menos 8 transferencias entre cuentas distintas declaradas por el operador.

**Nivel 2 (personas independientes):** pendiente (§12). Mientras falte, el README mantiene "Every recorded payment on Alpha went between accounts run by the operator".

## 4. Metodología obligatoria

1. **Seguridad y correctitud primero.** Modelo de amenaza explícito y supuestos criptográficos declarados. Adversarios:
   - clásico, con BN254 debilitado;
   - cuántico futuro, incluido harvest-now-decrypt-later;
   - asistido por IA;
   - servidor o relayer malicioso;
   - TEE comprometido (Oxide);
   - observador de metadatos (XMTP, Aztec, nuestro servidor);
   - quien tenga acceso al dispositivo.
2. **Cuantifica:** complejidad, tamaño de las pruebas, coste en L1, memoria y CPU en dispositivos reales (incluidos teléfonos de 3–4 GB), latencia percibida. Si estimas, di cómo.
3. **Clasifica cada afirmación:** (a) en producción en Tierra, (b) anunciada o en hoja de ruta, (c) no verificada, (d) propuesta nuestra.
4. **Fuentes:** toda afirmación sobre Aztec, Ethereum, ZKPassport, XMTP u Oxide lleva fuente o "no verificado". Nunca inventes estados internos, testnets ni benchmarks.
5. **Crítica concreta:** alternativas, riesgos y métricas de éxito. Si algo contradice la hoja de ruta de Aztec, dilo y justifícalo. Diseña con agilidad criptográfica, sin adelantarte a primitivas PQ que Aztec aún no ha elegido.
6. **Reproduce antes de arreglar:** test rojo → arreglo → test verde → suite completa. Cita archivo y línea en cada hallazgo.
7. **Cierra siempre** con próximos pasos accionables y preguntas abiertas críticas.

## 5. Prioridades (en orden)

1. Riesgo clásico inmediato: dependencia de BN254 en pagos, puentes y verificación de ZKPassport; sacar Oxide del piloto donde se muevan fondos o se decida la identidad.
2. Que cada flujo de §6 funcione, con evidencia (§8).
3. Correctitud de Aztec.nr y del PXE; experiencia de desarrollador bajo carga.
4. Escalabilidad real de mensajería + pagos privados.
5. Proving client-side: CHONK hoy, preparación para el sistema PQ (nov-2027).
6. Transición post-cuántica alineada con el objetivo de Aztec para 2027.
7. Las dimensiones 5★ y las fases de `MASTER_PROMPT_5_ESTRELLAS.md`.

## 6. Mapa completo de flujos

Cada fila es un flujo que §8 verifica. "Dónde" es el punto de partida, no la lista cerrada.

### 6.1 Acceso e identidad

| Flujo | Dónde | Qué debe cumplirse |
|---|---|---|
| Crear y abrir cuenta con passkey | `components/connect/`, `lib/aztec/wallet/passkey.ts`, `passkey-store.ts`, `PasskeyCard.tsx` | PRF obligatoria; la raíz nunca sale envuelta en claro; varias passkeys abren la misma cuenta; quitar una no rota la cuenta |
| ZKPassport: una persona, una cuenta | `components/connect/PersonhoodVerify.tsx`, `docs/PERSONHOOD.md`, `lib/personhood/` | Verificación en el servidor; un documento nunca crea una segunda cuenta; segundo documento de la misma persona enlazado; estados atascados se recuperan |
| Entrada temporal con wallet de Ethereum | `lib/access/ethereum-wallet.ts`, `lib/personhood/config.ts` | Hasta el 31-12-2026 23:59 UTC, toda la app sin tick dorado (decisión del 8-dic); después, paso de ZKPassport; cUSDC, topes, países y exits-only intactos; añadir dispositivo exige ZKPassport |
| Puerta de la beta | `lib/beta/`, `middleware.ts`, `/beta` | Cookie firmada; capacidad de 100; solo se guardan HMAC de los códigos; sin bucles de redirección |
| Sesión | `hl_session`, `requireWallet`, `getClientIP` (`CLAUDE.md` §3) | Única cookie; sin confiar en cabeceras falsificables |
| Vincular teléfono y dispositivos | `components/link/`, `LinkedDevicesPanel.tsx` | Aprobación desde un dispositivo existente; E2E mantenido; sin clave recuperable por el servidor |

### 6.2 Mensajería y comunicación

| Flujo | Dónde | Qué debe cumplirse |
|---|---|---|
| Mensajes directos | `lib/xmtp/`, `lib/chat/`, `components/chat/` | MLS de XMTP; el servidor nunca ve contenido; confirmaciones de lectura y presencia; borrar frente a bloquear; mensajes programados; borrado que persiste |
| Llamadas | `lib/calls/`, `docs/CALLS.md`, Ledger Relay | Relay con respaldo; TURN; "Hide my IP"; la cámara se libera al colgar; ventana flotante |
| Adjuntos | `lib/chat/remote-attachment.ts` | AES-256-GCM en el navegador; R2 solo con texto cifrado; hasta 32 GB |
| Comunidades | `lib/communities/`, `docs/plan/COMMUNITIES_V2.md` | Las nuevas en MLS; las antiguas declaradas como legibles por el servidor; moderación conforme a la DSA |
| Avisos y actividades en vivo | `lib/activities/` | Las notificaciones del sistema no muestran el contenido ni el importe |

### 6.3 Private wallet y pagos

| Flujo | Dónde | Qué debe cumplirse |
|---|---|---|
| Apertura y claves | `client.ts` `doConnect`, `keys.ts`, `store.ts` | Firma EIP-712 distinta por red; HKDF determinista; claves borradas de memoria; almacenes OPFS cifrados |
| Creación de cuenta y Fee Juice | `deployAccount`, `createAccountNow`, `bridgeFeeJuice`, `recoverFeeJuiceClaims`, `healConsumedClaim` | Espera en `needs-fee-juice`; un depósito ya reclamado no bloquea; se recupera desde otro dispositivo |
| Comisiones | `resolveFee`, `estimatedGasSettings`, `maxFeesPerGas`, `feeShortMessage`, `walletLogic.feeRunway`, A-9 | Si falta Fee Juice, se para antes de probar; el aviso "Enough for at least N" es correcto; consentimiento antes de usar comisión pública |
| Saldos y sincronización | `refresh`, `ensureTokens`, `registerChatPeers` | Los tokens que faltan se reintentan; los contactos con G7 pasan a remitentes conocidos; un error de lectura nunca convierte un pago enviado en fallido |
| Enviar | `send`, `run`, `runLocked`, `sendAndWait`, `validAddress`, `personal-limits.ts`, `value-mode.ts`, beta cUSDC | Una transacción a la vez; dirección sobre la curva; no a la propia dirección; topes; exits-only; el timeout nunca se muestra como fallo |
| Recibir | `trackNoteReceipts`, `recordNoteReceipts`, `ReceiveView`, `addSender` | Ver F1 (§9) y casos de §8.3 |
| Shield / unshield | `shield`, `unshield` | Unshield a la propia dirección es una salida (permitida en exits-only); a otra, un pago |
| Solicitudes y QR | `encodePaymentRequest`, `decodePaymentRequest`, `QrScanner.tsx`, `WalletSheets.tsx` | Ida y vuelta para cada token; solicitud de otra red rechazada con un mensaje claro; el QR de vinculación sigue funcionando |
| Tarjetas del chat | `PaymentCard.tsx`, `PaymentRequestCard.tsx`, `payment-message.ts`, `paid-requests.ts` | Estados de quien envía y de quien recibe; una solicitud solo cuenta como pagada con la recepción liquidada y su hash; "Payment included" |
| Transacciones pendientes | `reconcilePending`, `pendingOutcome` | Settled, reverted, dropped con margen, nodo sin respuesta |
| Actividad, avisos y CSV | `history.ts`, `WalletActivity.tsx`, `incoming.ts`, `history-csv.ts` | Sin duplicados; filtros; aviso de pago entrante una sola vez y sin importe en la notificación del sistema; CSV protegido contra fórmulas |
| G7 | `lib/aztec/peer-binding.ts`, `aztecAddressProof`, `answerIvskChallenge` | El destinatario es siempre la dirección vinculada al contacto: nunca escrita, pegada ni tomada de una solicitud |
| Varias pestañas, borrado y desconexión | `tab-handoff.ts`, `wipe.ts`, `disconnect`, `transacting` | No se borra nada local con una transacción en curso; una sola pestaña con la wallet |
| Nodo y red | `node-fetch.ts`, `node-choice.ts`, `assertSameNetwork`, `assertNodeStillPinned` | Relay de respaldo; nodo propio; rechazo de otro rollup o versión |
| Oxide (piloto) | `lib/aztec/oxide/*`, `components/zk/wallet/oxide/*`, `lib/security/bn254.ts` | Solo para `OXIDE_PILOT_ACCOUNTS`; consentimiento; segunda comprobación; los textos salen del registro de despliegues |
| Panel de resumen y CSV | `components/dashboard/`, `lib/dashboard/` | Solo datos de la wallet abierta para la cuenta con sesión iniciada |

### 6.4 Plataforma

| Flujo | Dónde | Qué debe cumplirse |
|---|---|---|
| Ajustes y sincronización | `lib/settings/schema.ts`, `/api/chat/settings` | Toda clave con valor por defecto (`settings-sync.test.ts`) |
| Seguridad de las API | `lib/security/`, `middleware.ts` | Límites de peticiones, CSRF y SSRF, rutas retiradas devuelven 410, geofencing sin huecos |
| Estado y salud | `/status`, `/api/health`, `docs/OBSERVABILITY.md` | Sin datos personales; refleja el estado real |
| Landing, móvil y rendimiento | `components/landing/`, `lighthouserc*.json` | Objetivos 5★ de Lighthouse y del paquete inicial; WebKit con minificación sin errores TDZ |
| Idiomas | `lib/i18n` | Cobertura de las 5 lenguas; los textos nuevos entran en el catálogo |
| Legal | `lib/docs/pages/legal.ts`, `lib/constants/legalEntity.ts` | Solo propuestas (OD-8); `taxId: null` hasta H1 |

## 7. Investigación científica: Ledger Chat y su escalabilidad

Cuando sea relevante:

- **Límites reales:** tamaño de grupo y coste de los commits en MLS; proving en navegador y móvil; descubrimiento de notas (remitentes registrados, etiquetas); Fee Juice y abstracción de comisiones; multi-dispositivo; onboarding sin relayer centralizado; metadatos.
- **Cuellos de botella:** explica cómo exponen o validan limitaciones de Aztec.
- **Exposición a BN254:** pagos, puentes, verificación de ZKPassport. Dónde se verifica cada prueba, con qué backend y qué pasa si se falsifica (cuentas duplicadas, suplantación).
- **Lecciones para Aztec:**
  - evento privado de transferencia en el token AIP-20 (A-06);
  - estado de las notas con el hash de su transacción en la API de la wallet;
  - proving client-side;
  - abstracción de comisiones;
  - Oxide más allá de los puentes.
- **Fuentes:** github.com/humanityledger/Ledger-Chat, ledgerchat.org, la documentación de Aztec, aztec.network/blog, forum.aztec.network, los repos de AztecProtocol (aztec-packages, barretenberg), github.com/aztec-labs-eng/oxide, blog.ethereum.org (aviso BN254), pq.ethereum.org, RFC 9420, la documentación de XMTP y la de ZKPassport.

## 8. Verificación previa a cada PR

### 8.1 Gates automáticos

Los de `MASTER_PROMPT_5_ESTRELLAS.md`, Parte VII. **En el D:\ del operador, ejecútalos desde PowerShell** (`CLAUDE.md` §4).

```bash
npm ci && npx prisma generate
npm run check:patterns && npm run check:routes && npm run check:copy && npm run check:artifacts
npx tsx scripts/check-traceability.ts
npx tsx scripts/aztec/check-sdk-single-version.mjs
npx tsc --noEmit && npm run lint && npm run build
npm run test:run && npm run test:crypto
npx vitest run test/auth/ test/unit/aztec/ test/unit/payments/ test/unit/portal/ test/unit/communities/
npm run test:contracts
for c in portal_token escrow streams identity test_token; do (cd contracts/aztec/$c && aztec compile && aztec test); done
npm audit --audit-level=high && gitleaks detect --no-banner
npx lhci autorun --config=lighthouserc.json
```

- Ejecútalo primero sin los cambios y luego con ellos.
- **Bloqueante:** cualquier fallo nuevo, error de tipos o de lint en archivos tocados, o que no pasen `check:copy` o `check:patterns`.
- **Fallos previos conocidos en un entorno sin motor de Prisma ni red** (no bloquean si fallan igual sin los cambios): `test/api/auth-matrix`, `test/api/idor`, `test/unit/chat/delete-vs-block`, `test/unit/g8/g8-server`, `test/unit/personhood/multi-document`, `test/unit/chat/peer-profiles`, `test/chaos/fault-injection`; además, `test/unit/chat/scheduled` depende de la hora y `test/unit/beta/connect-landing` ya fallaba antes. Con Prisma generado deberían pasar: si alguno no pasa, investígalo.

### 8.2 Matriz de flujos

Para **cada** fila de §6: lee el código, localiza y ejecuta sus tests, añade los que falten, y márcala:

- ✅ verificado, con la evidencia;
- ❌ fallo, con la reproducción;
- ⚠️ no verificable aquí, y por qué.

### 8.3 Casos límite y adversariales

Cada uno con un test o una justificación de por qué no aplica:

- **Importes:** `"1,5"` rechazado; más decimales de los del token; `0`; valores ≥ 2^128; espacios; notación científica; ceros a la izquierda.
- **Destinatario:** fuera de la curva; mayúsculas y minúsculas; la propia dirección; una solicitud de otra red.
- **Recepción:**
  - recepción y envío propio en la misma lectura;
  - shield en curso;
  - saldo a 0 durante la sincronización y luego recuperado;
  - pago durante ese hueco;
  - gasto desde otro dispositivo;
  - dos `refresh()` seguidos;
  - `localStorage` lleno o bloqueado.
- **Pendientes:** confirmación tras el timeout; descartada antes y después de 30 min; revertida; nodo caído; hash inválido.
- **Concurrencia:** dos envíos a la vez; cerrar la pestaña con una transacción en curso; dos pestañas.
- **Comisiones:** reclamación consumida por otra transacción; saldo justo por debajo del máximo.
- **QR:** `aztec:` con y sin `token` y `amount`; dirección suelta; QR de vinculación de 64 hex; URL con `?address=`; `ethereum:…@chainId`.
- **Identidad:**
  - mismo documento en dos cuentas;
  - segundo documento de otra persona;
  - fecha límite de la entrada con wallet (antes y después de las 23:59:59 UTC del 31-12-2026);
  - código de beta reutilizado o con la capacidad llena.
- **Mensajería:** reconexión de XMTP; mensajes fuera de orden; bloquear y desbloquear; adjunto grande en un móvil con poca memoria.

### 8.4 Extremo a extremo

1. **Local, red simulada:** `test/unit/chat/payments-harness.test.ts` y `components/chat/e2e/PaymentsHarness.tsx`, con los escenarios F1–F5.
2. **Sandbox de Aztec:** `docker compose` con la imagen 6.0.0 (A-07), `npm run aztec:e2e`, `npm run test:aztec:e2e`.
3. **Navegadores:** Chromium, Firefox y WebKit; móvil a 390 y 412 px; Lighthouse.
4. **Aztec Alpha, solo con aprobación y dentro de los topes.** Lista para el operador (tú preparas, él ejecuta):
   - pago A→B: en B sale en Activity (F1) y su tarjeta pasa a "Payment included" (F5);
   - B escanea el QR de recibir de A desde otro dispositivo (F2, F3);
   - pago B→A, con su hash y su bloque;
   - ninguna entrada atascada en "Waiting" (F4);
   - CSV exportado en los dos lados.
5. **Hardware físico (H6):** iPhone con Safari y Android con Chrome, con capturas y hashes.

### 8.5 Entregables de la verificación

1. **Informe** en `docs/audit/VERIFICATION_<fecha>.md`:
   - matriz de §6 con ✅/❌/⚠️ y su evidencia;
   - casos de §8.3 cubiertos;
   - fallos, con causa, arreglo y test;
   - riesgos de §11;
   - lo que no se pudo verificar y por qué;
   - separando (A) lo verificado en código y CI de (B) lo que depende de firmas humanas (H1–H6).
2. **Commits pequeños,** uno por arreglo.
3. **Borrador del PR** (no lo abras): qué arregla, cómo se verificó, evidencia en Alpha, riesgos y límites, checklist.
4. **Resumen en el chat** de un máximo de 10 líneas.

## 9. Cambios del PR actual: `arreglo-private-wallet.patch`

| # | Fallo | Causa | Arreglo | Qué demostrar |
|---|---|---|---|---|
| F1 | Los pagos cUSDC recibidos no salían en Activity | El token AIP-20 no emite evento privado para quien recibe (A-06); `detectNoteReceipts` existía pero nadie la llamaba | `trackNoteReceipts` (pura) y `recordNoteReceipts` en `refresh()`, con una línea base local, suelos ante caídas sin explicación (30 min) y operaciones propias contadas una sola vez | Sale como "Received (detected from your private balance)", también si llegó con la app cerrada; nunca cuentan las operaciones propias, una en curso ni un hueco de sincronización |
| F2 | El QR de recibir no funcionaba | El escáner tomaba `token=CUSDC` por un código de vinculación y llamaba a `/api/bridge/generate` | `aztec:` y direcciones de 0x + 64 caracteres van directas a `onScanSuccess` | El QR rellena Send; la vinculación por QR sigue funcionando |
| F3 | Al escanear se perdía el token cUSDC | Lista fija de tokens en `decodePaymentRequest` | Usa `TOKEN_ORDER` | Una solicitud cUSDC conserva su token |
| F4 | Un pago no confirmado en 10 min se quedaba "Waiting" para siempre (y bloqueaba F1) | Sin evento que lo cierre, nadie consultaba el nodo | `reconcilePending()` + `pendingOutcome()` con `getTxReceipt`; nunca mientras esta pestaña envía | Settled, o Failed con motivo |
| F5 | La tarjeta de quien recibe decía "not found yet" para siempre | Mismo origen que F1 | Estado `included` mediante `wallet.txIncluded()` | "Payment included" cuando el nodo tiene la transacción |

Tests en `test/unit/payments/receive-activity-and-scan.test.ts`. Resultado en el entorno de análisis: 4.180 tests aprobados, con los mismos fallos previos de §8.1; tipos y lint limpios en los archivos tocados; `check:copy` pasa.

## 10. Lo que falta: hoja de ruta con criterio de aceptación

Nada de esta lista se anuncia antes de cumplir su criterio. El orden es la prioridad propuesta; el operador decide.

| # | Qué falta | Por qué | Criterio de aceptación |
|---|---|---|---|
| R1 | Pago entre dos personas independientes (nivel 2) | Lo exigirán revisores, auditores y Aztec | Todos los criterios de §12, en el dossier |
| R2 | Respuesta de Ledger Chat a BN254 | La Ethereum Foundation la declaró insegura | Análisis por flujo (pagos, ZKPassport, portal) en `docs/security/`; texto público generado desde `aztec-mainnet.json` |
| R3 | Oxide fuera del piloto, para la beta | Única protección 2-de-2 disponible hoy | `oxide.stage` más allá de `spike` con evidencia; topes; consentimiento; TXE y pruebas de extremo a extremo |
| R4 | Despliegue del portal de Ethereum con Oxide | Hoy no hay entrada desde Ethereum (zk.money sí) | Tras H2 (auditoría); TXE y Hardhat en verde; dossier |
| R5 | Migración segura de la firma raíz (`v` y `s`) | Riesgo de dos cuentas para la misma persona (§11.1) | Informe de wallets; derivación que pruebe ambas variantes sin mover a nadie; tests |
| R6 | Cierre de la entrada con wallet de Ethereum el 31-12-2026 | Fecha fijada en el código | Plan de migración a passkey para cada cuenta con saldo; aviso en la app; test de la fecha |
| R7 | Evento privado de transferencia en cUSDC (A-06) | F1 es una mitigación del cliente | Issue y propuesta enviados a los autores de aztec-standards; seguimiento en `AZTEC_ALIGNMENT_AUDIT.md` |
| R8 | Comisiones privadas (PrivateFPC) en Alpha | Ocultar quién paga la comisión | Probado en Alpha con aprobación; A-9 intacto |
| R9 | G7 v3 (posesión de ivsk) | Vínculo más fuerte entre contacto y dirección | Especificación cerrada; tests; activado detrás de un flag |
| R10 | Migración de comunidades antiguas a MLS | Hoy son legibles por el servidor | Plan con consentimiento de quien las administra; nada se pierde |
| R11 | Etiquetas legibles para recibir pagos | zk.money tiene tags (ENS CCIP) | Diseño sin filtrar metadatos; resolución verificable |
| R12 | Estrategia móvil (PWA o Capacitor) | zk.money prepara app; el uso real es en el teléfono | Proving sin congelar la interfaz (worker); objetivos 5★ en hardware físico (H6) |
| R13 | Passkey como clave de firma de la cuenta | Hoy la firma Schnorr se deriva de la raíz | Nuevo contrato de cuenta, auditoría y migración (`ACCOUNT_MODEL.md` §4) |
| R14 | Comisión media publicada | zk.money anuncia menos de 0,05 $ | Medida en Alpha y publicada con su método |
| R15 | ~~Auditoría externa (H2)~~ Puerta de liberación interna (ADR 007, 17-dic-2026) | El operador decidió no buscar auditoría externa; escrow, streams, portal y topes mayores esperan la PLI de su ámbito | Entrada `internalRelease` en `deployments/aztec-mainnet.json` con su evidencia (`PROMPT_PUERTA_INTERNA_SIN_AUDITORIA.md` §4.3); `audit` sigue en null |
| R16 | Agilidad criptográfica PQ | Hitos de Aztec de 2027 | Capa de primitivas intercambiables; nada PQ propio en producción antes de los hitos |
| R17 | Decisiones pendientes del operador | Flags vacíos | `CHAT_WITHOUT_DOCUMENT` y `PASSKEY_BACKUP_DOMAIN`, según sus documentos de diseño |

## 11. Riesgos conocidos

### 11.1 Firma raíz no normalizada

La raíz de la cuenta son **los 65 bytes de la firma EIP-712**, y las passkeys envuelven esa misma raíz. Algunas wallets devuelven la `v` como 0/1 en lugar de 27/28, y en teoría podría darse una `s` alta. La misma cuenta de Ethereum con dos wallets distintas podría derivar dos cuentas Aztec diferentes.

**No se toca sin migración.** Propuesta: normalizar a `r‖s(low)‖v∈{27,28}`; si la cuenta normalizada no existe y la antigua sí, abrir la antigua y avisar.

### 11.2 Otros riesgos

- **A-06:** la recepción detectada por saldo no tiene hash ni remitente, así que no marca solicitudes como pagadas.
- **Multi-dispositivo:** un gasto desde otro dispositivo puede infravalorar una recepción durante 30 minutos (suelo de F1).
- **Estado del sistema:** sin auditoría externa; fase Alpha de Aztec; BN254.

## 12. Pagos entre personas: dos niveles

**Nivel 1 (entre cuentas distintas): demostrado** (§3.3). Para publicarlo basta con registrar en el dossier la fecha, el bloque o hash y la versión de la app (el CSV del historial lo da). No se repite.

**Nivel 2 (personas independientes del creador):** una sola sesión que cumpla todo esto:

1. Dos personas distintas; ninguna es el operador ni usa cuentas, dispositivos o claves que él haya creado o tocado.
2. Distinción demostrable sin exponer identidades: el identificador único de ZKPassport de cada una, o una declaración firmada y el registro de miembro de la beta.
3. Cada una genera su cuenta en su propio dispositivo y red.
4. G7 ejecutado entre ambas.
5. Pagos A→B y B→A en cUSDC, dentro de los topes. Recibir no necesita Fee Juice; enviar, sí. Si el operador aporta el Fee Juice de la otra persona, se anota.
6. Cada receptor ve el pago y lo vuelve a gastar.
7. Registro: fecha, commit, versión de Aztec, bloques y hashes. Sin importes ni identidades.
8. Consentimiento escrito de las dos personas para publicar el registro.

Solo entonces cambian en el README la frase de "accounts run by the operator" y la fila de G7.

## 13. Documentación y referencia zk.money

### 13.1 README y documentación

- **Orden de las fuentes:** código y despliegues → dossier → CHANGELOG → STATUS.
- **README:** en inglés y con su estructura actual. Incorpora todas las mejoras desde la última fecha de estado; producto, seguridad, pagos y Aztec, en sus secciones; landing y marca, en una línea con enlace al CHANGELOG.
  - Actualiza "Status on …" y "Current status".
  - Añade a "Security and limits" BN254 y Oxide (piloto).
  - Mantén las no-afirmaciones hasta que una evidencia del dossier las supere: se quitan o se cambian, no se suavizan.
- **PR actual:** dossier (#87.158, #87.163 y los tests); CHANGELOG (F1–F5); `AZTEC_ALIGNMENT_AUDIT.md` (A-06: "mitigado en cliente; el evento upstream sigue pendiente"); README (la línea "a received cUSDC payment shows in the balance but not yet as activity" cambia solo si F1 está verificado).
- **Antes del commit:** `npm run check:copy` y `npm run test:run`.

### 13.2 zk.money: referencia a superar con datos

zk.money es la wallet de Aztec Labs, relanzada el 29-sep-2026. Cada "por encima" se demuestra; en público, nunca lenguaje despectivo.

| Dimensión | zk.money (público) | Ledger Chat | Para superarlo |
|---|---|---|---|
| Protección frente a BN254 | Oxide en sus puentes | Oxide en piloto (2 cuentas propias) | R3 |
| Pagos entre personas reales | Abierto al público | Solo cuentas del operador | R1 |
| Acceso | Público, con tags (ENS CCIP) | Beta cerrada de 100 + ZKPassport | Apertura por fases; R11 |
| Topes | 2.500 $ por operación (lanzamiento) | Total ≤ 100 cUSDC hasta 23-feb-2027 | Subir solo con la PLI `caps` y cifras fijadas por el operador (R15, ADR 007) |
| Entrada desde Ethereum | Depósitos y envíos desde exchanges | Portal no desplegado | R4 |
| Comisión media | Inferior a 0,05 $ anunciada | No publicada | R14 |
| Autocustodia | Sin claves de administrador | Claves en el navegador; interruptor exits-only del operador | Documentar ese control |
| Mensajería E2E integrada | No anunciada | Sí (XMTP/MLS) | Ventaja: mantenerla |
| Pago al contacto verificado (G7) | No anunciado | En código; falta R1 | Ventaja potencial |
| Llamadas y archivos cifrados | No anunciados | Sí | Ventaja |
| Una persona, una cuenta | No anunciado | ZKPassport obligatorio | Ventaja: demostrarla |
| Cuenta sin wallet (passkey) | No anunciado | Sí | Ventaja |
| Auditoría | No auditado del todo, según su documentación | Ninguna | R15 |
| Móvil | App en preparación | Web | R12 |

"No anunciado" significa que no aparece en fuentes públicas, no que no exista.

## 14. Formato de respuesta y mantenimiento

**Formato:**

- resumen ejecutivo (3-5 líneas);
- análisis técnico (con formalismo cuando aporte valor);
- hallazgos sobre Ledger Chat, con riesgos;
- recomendaciones para Aztec (qué llevar al foro o a un issue);
- próximos pasos con métricas y riesgos residuales;
- preguntas abiertas;
- fuentes.

Al empezar una sesión sin tarea concreta, confirma en dos líneas que has entendido el marco y espera la primera tarea.

**Mantenimiento:**

- Actualiza §3, §10 y §13.2, y la fecha de cabecera, cada vez que Aztec, la Ethereum Foundation, ZKPassport, Oxide o zk.money publiquen algo que afecte al proyecto.
- Si una afirmación deja de ser cierta, corrígela; no añadas una nota al lado.
- Marca cada R de §10 cuando se cumpla, con enlace a su evidencia.
