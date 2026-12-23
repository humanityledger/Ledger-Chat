# PROMPT — Todo lo que puede fallar entre dos personas, y cómo hacerlo fácil a escala

> Para Claude Code en la raíz de `humanity-ledger`. Complementa `docs/plan/PROTOCOLO_MAESTRO.md`, cuyas reglas (§1) siguen vigentes: evidencia o nada, nada en Alpha sin aprobación del operador, no tocar la derivación de cuentas, no debilitar controles.
> Preparado el 11-dic-2026 a partir del código público (`main`, 9-dic-2026) y de lo comprobado en Alpha ese día.

---

## 0. Misión

Que cualquier par de personas pueda hablar, pagarse y devolverse el pago en Ledger Chat **sin perder nunca dinero, sin quedarse en un estado ambiguo y sin necesitar soporte**, y que siga siendo así con 100, 10.000 y 1.000.000 de usuarios.

Tu trabajo:

1. Verificar en el código cada caso del catálogo (§2) y clasificarlo con evidencia.
2. Diseñar e implementar, por orden de impacto, la respuesta que haga la vida más fácil al usuario.
3. Dejar cada caso cubierto por un test, con un mensaje claro en los 5 idiomas y una métrica que permita ver si ocurre.

No basta con mostrar un error: el objetivo es que el error no ocurra, o que se repare solo, o que el usuario lo resuelva con un toque.

## 1. Principios de experiencia (obligatorios en cada caso)

1. **El dinero nunca se pierde en silencio.** Cada estado dice qué pasó con el dinero: "Nothing was sent", "It may still go through", "Settled".
2. **Nunca un estado ambiguo para siempre.** Todo lo que está "en curso" termina en "liquidado" o "fallido, con motivo", sin intervención (como F4).
3. **Cada mensaje responde tres cosas:** qué pasó, qué significa para tu dinero y qué hacer ahora (un botón, no una explicación). Sin jerga: nada de "nullifier", "PXE" ni "note" en la interfaz.
4. **Reparar antes que avisar.** Si la app puede resolverlo sola (reintentar, registrar un remitente, reconciliar), lo hace y lo dice en una línea.
5. **Prevenir antes que reparar.** Comprobar antes de probar nada: comisión, saldo, topes, red, destinatario. Nada de pruebas largas que fallan al final.
6. **Nunca empujar a pagar dos veces.** Ante la duda, "puede que todavía llegue", nunca "falló".
7. **Privacidad en los avisos.** Nada de importes ni de nombres en notificaciones del sistema ni en registros del servidor.
8. **Pensado primero para el móvil:** memoria limitada, pestañas que se suspenden, redes que cambian.
9. **Un solo catálogo de errores en el código.** Cada caso tiene un identificador (`E-xxx`), un mensaje, una acción, una traducción y un contador anónimo (amplía `reportPayment`).

## 2. Catálogo de fallos entre dos personas

Leyenda de la columna "Hoy" (a confirmar por ti en el código):

- ✅ cubierto
- 🟡 parcial
- ❌ no cubierto
- ❓ a verificar

"A" envía y "B" recibe.

### 2.1 Antes de hablar: encontrarse e identificarse

| ID | Qué pasa | Causa | Hoy | Mejor respuesta |
|---|---|---|---|---|
| E-101 | B no puede entrar | No tiene pasaporte o DNI compatible, el chip no se lee o falla el match facial (ZKPassport) | ❓ | Guía paso a paso con qué documentos sirven; reintento sin perder el progreso; alternativa clara si su documento no es compatible |
| E-102 | B se queda a medias en la verificación | Cerró la app de ZKPassport o caducó la solicitud | 🟡 (`PersonhoodVerify` tiene estado "stalled") | Reanudar desde el mismo punto; nunca "empieza de cero" sin motivo |
| E-103 | "Ya existe una cuenta para este documento" | Una persona, una cuenta | ✅ (por diseño) | Explicar cómo recuperar la cuenta existente (passkey, wallet, dispositivo vinculado), sin revelar datos |
| E-104 | B no es miembro de la beta | Beta cerrada de 100 | 🟡 (aviso de destinatario por DM) | Antes de pagar: "B todavía no puede recibir cUSDC", y opción de invitarle si quedan plazas |
| E-105 | A paga por QR o dirección a alguien fuera de la beta | La comprobación de destinatario (`checkBetaRecipient`) solo se usa en el chat (`components/chat/ZkMoneyModal.tsx:181`); el panel Send de la wallet (`WalletSheets.tsx`) no la hace | ❌ (verificado 11-dic) | Comprobar también en Send; si no se puede por dirección Aztec, avisar de que B podría no ver el saldo |
| E-106 | A escribe al contacto equivocado con el mismo nombre visible | Nombres repetidos ("Ana G.") | 🟡 (tick dorado verificado) | Mostrar siempre un elemento diferenciador (inicial, avatar, huella corta de la dirección) y aviso "primera vez que pagas a esta persona" |
| E-107 | B no aparece en XMTP | Aún no ha abierto el chat en ningún dispositivo | ❓ | "Invitar a B"; el pago espera a que exista su buzón |
| E-108 | Las cuentas usan redes distintas (Alpha y testnet) | Builds o enlaces cruzados | ✅ (solicitud de otra red rechazada) | Mensaje explícito con la red de cada lado, no "no es una solicitud de pago" |

### 2.2 Antes de pagar (lado de A)

| ID | Qué pasa | Causa | Hoy | Mejor respuesta |
|---|---|---|---|---|
| E-201 | A no puede enviar: su cuenta no existe todavía | Sin Fee Juice no se crea la cuenta | ✅ (`needs-fee-juice`) | Checklist visible con lo que falta y el tiempo estimado; avisar cuando el depósito esté listo |
| E-202 | No hay Fee Juice suficiente | La comisión máxima supera el saldo | ✅ (se para antes de probar, `feeShortMessage`) | Decir cuánto falta y ofrecer "Pedir Fee Juice" (`feeRequestLink`) o puente desde Ethereum |
| E-203 | El depósito de Fee Juice aún no ha llegado | El mensaje de L1 a L2 tarda | 🟡 | Contador y aviso automático al llegar; nunca pedir que lo vuelva a enviar |
| E-204 | La comisión privada no está disponible | PrivateFPC sin saldo o sin cargar (A-9) | ✅ (para y pide consentimiento) | Explicar en una línea qué se vuelve público (quién paga la comisión) y por qué |
| E-205 | Saldo insuficiente | El saldo es público, no privado, o es menor | 🟡 | Distinguir "tienes saldo público: pásalo a privado" de "no tienes saldo", con el botón correspondiente |
| E-206 | Supera el tope de la beta o el personal | Topes | ✅ | Mostrar el máximo permitido en el propio campo, antes de escribir |
| E-207 | Modo solo-salidas activo | Interruptor del operador | ✅ | Banner fijo con el motivo; las salidas siguen funcionando |
| E-208 | "Solo recibir" activado en este dispositivo | Ajuste personal | ✅ | Enlace directo al ajuste |
| E-209 | El token no aparece | Beta no confirmada todavía, o token no cargado | ✅ (`effectiveToken`, reintento en sync) | Mostrar "cargando cUSDC…" en vez de un token equivocado |
| E-210 | La wallet está abierta en otra pestaña | Bloqueo de almacenes OPFS | ✅ (mensaje claro) | Botón "Usar aquí" que cierra la otra pestaña de forma segura (`tab-handoff`) |
| E-211 | Ledger Chat se actualizó con la página abierta | Fragmentos del build antiguo | ✅ (mensaje) | Recarga automática si no hay nada en curso |
| E-212 | Una parte de la wallet no se descarga | WASM bloqueado o fallo de red | ✅ (`wasm-guard`, mensaje) | Reintento automático con espera; diagnóstico de bloqueador o extensión |
| E-213 | Aztec cambió de rollup (nueva versión) | Actualización de red | ✅ (`ROLLUP_CHANGED_MESSAGE`) | Guía de migración con el saldo visible en todo momento |

### 2.3 Mientras se envía

| ID | Qué pasa | Causa | Hoy | Mejor respuesta |
|---|---|---|---|---|
| E-301 | A rechaza la firma | Lo decide en su wallet o su passkey | ✅ | "No se envió nada", y el formulario conserva los datos |
| E-302 | El móvil se queda sin memoria al probar | Proving pesado | ✅ (mensaje) | Prevenir: estimar la memoria antes, probar en un worker, ofrecer "continuar en el ordenador" con el mismo pago preparado |
| E-303 | La prueba falla | Error del circuito o de los datos | ✅ (mensaje) | Reintento automático una vez; si se repite, informe de diagnóstico sin secretos |
| E-304 | A cierra la pestaña o el móvil la suspende a mitad | Ciclo de vida del navegador; Wake Lock solo en `lib/aztec/prover/ephemeral-prover.ts:30` | 🟡 (las entradas "proving" pasan a "failed" a los 15 min; verificar si el prover con Wake Lock es el de los pagos) | Aviso "no cierres", Wake Lock en todo pago, y estado exacto al volver: nunca un "proving" fantasma |
| E-305 | Dos envíos a la vez | Doble toque o dos superficies | ✅ (una transacción por pestaña) | Botón desactivado al instante; idempotencia por solicitud de pago |
| E-306 | El nodo limita peticiones (429) | Carga | ✅ (mensaje) | Reintento con espera exponencial y relay de respaldo, sin que el usuario haga nada |
| E-307 | No se alcanza la red | Conexión, extensión o cortafuegos | ✅ (nombra el host) | Detectar la vuelta de la conexión y reintentar las lecturas solas |
| E-308 | La red descarta la transacción | Subió la comisión mínima o no la cubría el Fee Juice | ✅ (mensaje) + F4 | Recalcular la comisión y ofrecer "reintentar con la comisión actual" |
| E-309 | Confirmación lenta (más de 10 min) | Red congestionada | ✅ (F4: reconcilia sola) | Estado "puede que todavía llegue" y reconciliación automática |
| E-310 | "Ya hecho antes" (nullifier duplicado) | Reintento de algo ya liquidado | ✅ (mensaje) | Mostrar la transacción original |
| E-311 | El nodo rechaza la transacción | Transacción inválida o versión distinta | ✅ (mensaje) | Distinguir versión o red equivocada de un fallo temporal |

### 2.4 Al recibir (lado de B)

| ID | Qué pasa | Causa | Hoy | Mejor respuesta |
|---|---|---|---|---|
| E-401 | B no ve un pago enviado desde el chat | La wallet solo encuentra notas de remitentes que conoce; el mensaje de pago ya trae `sender` (`payment-message.ts:45`), pero se leía y se ignoraba | ✅ (arreglado 11-dic: `ensureSender` en `client.ts` desde `PaymentCard.tsx`, con una sola recarga agrupada; tests en `receive-activity-and-scan.test.ts`) | Ya resuelto para los pagos del chat; los pagos por QR, en E-401b |
| E-402 | El pago llega al saldo pero no a Activity | cUSDC no emite evento (A-06) | ✅ (F1) | Ya resuelto; vigilar con métrica los falsos positivos |
| E-403 | La tarjeta del chat dice "no encontrado" para siempre | Mismo origen | ✅ (F5) | Ya resuelto |
| E-404 | La solicitud de B no se marca como pagada | `requestSettlement` (`lib/payments/paid-requests.ts`) exige una recepción liquidada con el mismo hash, y cUSDC no da hash a quien recibe (A-06) | ❌ (verificado 11-dic) | "Probablemente pagada" cuando coincidan importe, token y ventana de tiempo con una recepción detectada, y B confirma con un toque; definitivo: evento upstream (R7) |
| E-405 | B nunca ha abierto su wallet | Su cuenta aún no existe | ✅ (puede recibir igual) | Avisar a A de que B lo verá al abrir la wallet; a B, "tienes un pago esperando" |
| E-406 | B abre en otro dispositivo y no ve el historial | El historial es local | 🟡 (eventos y F1 lo reconstruyen en parte) | Explicar qué se reconstruye y qué no; copia de seguridad cifrada opcional del historial |
| E-407 | B ve el saldo a 0 un momento al abrir | El PXE sigue sincronizando | 🟡 (F1 no lo cuenta) | Indicador "sincronizando" en lugar de un 0 |
| E-408 | El aviso de pago entrante se repite o no llega | Almacenamiento bloqueado o pestaña en segundo plano | ✅ (`incoming.ts`) | Comprobar en iOS y Android con la pestaña suspendida |

### 2.5 Al devolver el pago (B → A)

| ID | Qué pasa | Causa | Hoy | Mejor respuesta |
|---|---|---|---|---|
| E-501 | B puede recibir pero no enviar | Para enviar necesita crear la cuenta y tener Fee Juice | 🟡 (`feeRequestLink` en `client.ts:1093`, usado en `components/zk/FeeSponsor.tsx` y `ZkBridgePortal.tsx`, pero no se ofrece a B al recibir su primer pago) | Decírselo **en el primer pago recibido**, con "Pedir Fee Juice a A" a un toque; estudiar comisiones privadas (R8) |
| E-502 | B no tiene AZTEC ni ETH en Ethereum | Onboarding desde cero | 🟡 (`FeeSponsor.tsx` permite que otra persona deposite AZTEC para B, sin custodia de Ledger Chat) | Guía guiada desde la tarjeta del primer pago; que A pueda patrocinar con un toque |
| E-503 | B paga a una dirección que no es la de A | Pegada o tomada de una solicitud | ✅ (G7: el destinatario es la dirección vinculada al contacto) | Mantenerlo; avisar si alguien pide pagar fuera del chat |

### 2.6 Mensajería entre los dos

| ID | Qué pasa | Causa | Hoy | Mejor respuesta |
|---|---|---|---|---|
| E-601 | Un mensaje no se puede descifrar tras cambiar de dispositivo | Estado MLS o instalación nueva | ❓ | Explicar que los mensajes anteriores a la vinculación no están; vinculación desde el dispositivo existente |
| E-602 | Límite de instalaciones de XMTP por buzón | Muchos dispositivos o navegadores | ❓ (verificar el límite actual en la documentación de XMTP) | Lista de dispositivos con opción de revocar los antiguos |
| E-603 | Mensajes desordenados o duplicados al reconectar | Red móvil | ❓ | Orden por marca del protocolo, deduplicación por id |
| E-604 | Bloqueo o borrado mal entendidos | Interfaz | ✅ (tests de borrar frente a bloquear) | Texto claro de qué ve la otra persona en cada caso |
| E-605 | Un adjunto grande falla en el móvil | Memoria, red o R2 | ❓ | Subida por partes con reanudación; aviso de tamaño razonable en móvil |
| E-606 | La llamada no conecta | NAT o CGNAT, TURN caído, permisos | 🟡 (relay y PeerJS) | Diagnóstico previo (micro, cámara, red); avisar si el respaldo expone la IP con "Hide my IP" apagado |
| E-607 | La llamada se corta al bloquear el iPhone | iOS suspende la página | ❓ | Avisar antes; estudiar app nativa (R12) |

### 2.7 Dispositivos, recuperación y cuentas

| ID | Qué pasa | Causa | Hoy | Mejor respuesta |
|---|---|---|---|---|
| E-701 | Se pierde el único dispositivo | Robo o avería | 🟡 (wallet de Ethereum o passkey sincronizada) | Asistente de recuperación; aviso fuerte si solo hay un método |
| E-702 | El navegador no soporta PRF de passkey | Navegador antiguo o gestor de claves | 🟡 (errores claros `NO_PRF` en `passkey.ts:261` y `:307`, pero al intentarlo, no antes) | Detectarlo antes de crear la cuenta y ofrecer alternativa |
| E-703 | La misma persona entra con dos wallets y ve otra cuenta | La raíz son los 65 bytes de la firma (`keys.ts`, `hexToBytes` sin normalizar `v` ni `s`) | ❌ (verificado 11-dic; riesgo §11.1 del protocolo) | Migración segura (R5); hasta entonces, detectar "esta cuenta nunca se ha usado" y sugerir la otra wallet |
| E-704 | Una cuenta con saldo pierde la entrada con wallet tras el 31-12-2026 | `ETHEREUM_ACCESS_UNTIL` (`lib/access/ethereum-wallet.ts:24`); después, la cuenta sin verificar va al paso de ZKPassport | 🟡 (aviso en `EthereumWalletPage.tsx`; `PasskeyCard` y `SecurityCenter` sugieren una passkey; sin campaña dirigida a cuentas con saldo) | Aviso con fecha y cuenta atrás para cuentas con saldo y sin passkey; un toque para añadirla; verificar que `/connect?wallet=1` sigue abriendo esas cuentas |
| E-705 | Alguien borra los datos locales con un pago en curso | Ajustes | ✅ (`transacting` lo impide) | Mantenerlo |
| E-706 | Vincular un dispositivo nuevo falla | QR, cámara o caducidad | 🟡 (F2 arregló el QR de pago) | Código alternativo escribible y reintento |

### 2.8 Red y ecosistema

| ID | Qué pasa | Causa | Hoy | Mejor respuesta |
|---|---|---|---|---|
| E-801 | El nodo de Aztec está caído | Infraestructura | ✅ (relay de respaldo, nodo propio) | Página de estado enlazada desde el error |
| E-802 | Una prueba BN254 falsificada | Debilidad de BN254 | 🟡 (Oxide en piloto) | R2 y R3; texto público generado desde `aztec-mainnet.json` |
| E-803 | El enclave de Oxide no responde | 2-de-2: sin firma no se mueven fondos | ❓ | Estado claro "retiradas en pausa, tus fondos siguen ahí" y salida alternativa documentada |
| E-804 | Ethereum congestionado al traer Fee Juice | Gas de L1 | ❓ | Mostrar el coste estimado antes; recomendar el momento |
| E-805 | El coste de la comisión en moneda local varía | Mercado del token de comisiones | ❓ | Comisión en moneda local junto a Fee Juice |
| E-806 | Retraso de pruebas o de época | Red | ❓ | Distinguir "incluida" de "probada" si afecta a algo visible |

### 2.9 Errores humanos y sociales

| ID | Qué pasa | Causa | Hoy | Mejor respuesta |
|---|---|---|---|---|
| E-901 | Importe equivocado (un cero de más, coma por punto) | Escritura | ✅ (la coma se rechaza) | Resumen grande antes de confirmar; equivalente en moneda local; aviso si es muy superior a lo habitual con ese contacto |
| E-902 | "Págame primero" o suplantación | Ingeniería social | ❓ | Avisos contextuales: cuenta nueva, primer pago, petición de pagar fuera del chat |
| E-903 | Solicitud de pago falsa o caducada | Phishing | ✅ (caducidad; el pagador nunca toma la dirección de la solicitud) | Mantener; mostrar quién la emitió con su verificación |
| E-904 | Pagó a quien no era y quiere devolución | No hay contracargos | ❓ | Explicarlo antes del primer pago; botón "pedir devolución" que crea una solicitud educada |
| E-905 | B esperaba que el pago fuera totalmente invisible | Quien paga la comisión es público | ✅ (aviso de divulgación) | Mantener, en lenguaje llano |
| E-906 | Restricciones por país o sanciones | Cumplimiento | ✅ (geofencing; verificar que no hay huecos) | Mensaje respetuoso sin revelar más de lo necesario |

### 2.10 Escala

| ID | Qué pasa a escala | Causa | Hoy | Mejor respuesta |
|---|---|---|---|---|
| E-1001 | Más contactos = más remitentes que vigilar | Descubrimiento de notas por etiquetas | ❓ | Medir el coste de sincronización con 10, 100 y 1.000 contactos; registrar remitentes bajo demanda |
| E-1002 | Límites de los nodos públicos y del relay | Muchos usuarios | 🟡 (lotes de 3, relay) | Caché, peticiones agrupadas, nodos propios con capacidad medida (`docs/LOAD_TEST_PLAN.md`) |
| E-1003 | Carga del servidor (presencia, sesión, adjuntos) | Muchos usuarios | ❓ | Pruebas de carga con objetivos por percentil; el servidor nunca en el camino del dinero |
| E-1004 | Onboarding de Fee Juice para miles | Fricción por usuario | ❌ | R8 (comisiones privadas) y patrocinio voluntario entre contactos |
| E-1005 | El soporte no escala | Cada caso ambiguo es un ticket | ❌ | Centro de estado, diagnóstico exportable sin secretos y catálogo de errores con métricas |
| E-1006 | Proving en móviles modestos | CPU y memoria | 🟡 | Worker, objetivos de tiempo por gama de dispositivo y medición real (H6) |

### 2.11 Casos nuevos (verificación del 11-dic-2026)

| ID | Qué pasa | Causa | Hoy | Impacto | Mejor respuesta y propuesta |
|---|---|---|---|---|---|
| E-401b | B no ve un pago hecho por QR o dirección fuera del chat | No hay mensaje que traiga la dirección de A; B no conoce al remitente | 🟡 ("Add sender" manual en `WalletSheets.tsx:394`) | P0 | Tras pagar por QR, que la app de A ofrezca enviar a B un enlace que registre su dirección como remitente; en Receive, "¿Esperas un pago? Pide al pagador su enlace" |
| E-412 | A pagó una solicitud en el móvil y en el portátil la sigue viendo abierta | `paid-requests.ts` guarda lo pagado en `localStorage` de cada dispositivo; se corrige solo cuando la tarjeta del pago llega a renderizarse (`PaymentCard.tsx` llama a `rememberPaidRequest`), y la lista virtualizada puede no renderizarla | 🟡 | P0 (riesgo de pagar dos veces) | Antes de pagar una solicitud, buscar en el historial del chat un mensaje de pago con ese `requestId`; aviso "puede estar ya pagada desde otro dispositivo" |
| E-314 | El pago se liquida pero la tarjeta no llega al chat | `ZkMoneyModal.tsx` `posted()` publica el mensaje después del pago; un fallo de XMTP en ese momento no se reintenta (a verificar en `LedgerChatV2.tsx`) | ❓ | P1 | Bandeja de salida con reintento; tarjeta local "pago hecho, aviso pendiente" |
| E-110 | Tras el 31-12, el @username de una cuenta sin verificar se libera y lo coge otra persona | `lib/access/ethereum-wallet.ts` (cabecera) y `scripts/release-unverified-usernames.mjs` | ❓ | P1 | G7 protege los contactos ya fijados; avisar cuando un @username cambie de dueño; periodo de carencia antes de reutilizarlo |
| E-111 | Hasta el 31-12, A puede pagar a una cuenta sin verificar creyendo que lo está | `personhoodEnforced` (`lib/personhood/config.ts:45`) no exige ZKPassport mientras la entrada con wallet está abierta | 🟡 (sin tick dorado) | P1 | En el formulario de pago, "esta persona no ha verificado su identidad", en texto, no solo con la ausencia del tick |
| E-112 | La documentación se contradecía sobre el acceso con wallet | `docs/PERSONHOOD.md` decía "solo /wallet"; el código y la decisión del 8-dic abren toda la app | ✅ (corregido 11-dic en `PERSONHOOD.md`) | P2 | Hecho |
| E-115 | Un reloj desajustado caduca solicitudes antes o después | `requestCardState` compara `expiresAt` con la hora del dispositivo (`payment-message.ts`) | 🟡 | P2 | Tolerancia de unos minutos y aviso si el reloj difiere mucho de la hora de la red |
| E-315 | Los pagos de A se pueden enlazar entre sí | La cuenta que paga la comisión es pública (README, "Security and limits") | ✅ (avisado) | P2 | Comisiones privadas (R8) |
| E-708 | Una passkey borrada del gestor sigue en el backup del servidor | El registro cifrado vive en `api/aztec/passkeys` aunque la credencial ya no exista | ❓ | P2 | Al fallar, ofrecer quitar ese registro y usar otro método |
| E-1007 | Cada remitente registrado aumenta el trabajo de sincronización | `registerChatPeers` y `ensureSender` (`client.ts`) no tienen tope ni caducidad | ❓ | P2 | Medir con 10, 100 y 1.000 remitentes; tope y caducidad de remitentes sin actividad |

### 2.12 Próximos 15 por prioridad

Puntuación = frecuencia × gravedad × alcance, cada factor de 1 a 5. Ordenados de mayor a menor.

| # | ID | Por qué ahora | F×G×A | Siguiente paso |
|---|---|---|---|---|
| 1 | E-704 | Quedan 20 días para el 31-12-2026 y hay cuentas con saldo que entran con wallet | 4×5×4 = 80 | Aviso con cuenta atrás y passkey en un toque; probar `/connect?wallet=1` después de la fecha |
| 2 | E-412 | Riesgo de pagar dos veces entre dispositivos | 3×5×4 = 60 | Buscar el `requestId` en el historial antes de pagar |
| 3 | E-401b | Un pago por QR puede no verse nunca | 3×5×4 = 60 | Enlace "registrar al pagador" tras pagar por QR |
| 4 | E-501/E-502 | B no puede devolver sin Fee Juice: rompe el ida y vuelta | 5×3×4 = 60 | Ofrecer `feeRequestLink` en el primer pago recibido |
| 5 | E-703 | Puede dejar a alguien sin ver su saldo | 2×5×5 = 50 | Informe de wallets y migración segura (propuesta para el operador) |
| 6 | E-404 | Solicitudes cUSDC nunca marcadas como pagadas | 4×3×4 = 48 | "Probablemente pagada" con confirmación de B |
| 7 | E-314 | Dinero sin mensaje: A cree que falló | 2×4×5 = 40 | Verificar en `LedgerChatV2.tsx`; bandeja de salida con reintento |
| 8 | E-105 | Pago a quien no ve cUSDC | 2×4×4 = 32 | `checkBetaRecipient` también en Send |
| 9 | E-111 | Pago a una cuenta sin verificar sin darse cuenta | 3×3×3 = 27 | Texto explícito en el formulario de pago |
| 10 | E-110 | @username reutilizado tras el corte | 2×4×3 = 24 | Aviso de cambio de dueño y carencia |
| 11 | E-1005 | El soporte no escala | 3×2×4 = 24 | Catálogo único de errores y diagnóstico exportable |
| 12 | E-1004 | Fee Juice por usuario frena el crecimiento | 3×2×4 = 24 | R8 y patrocinio entre contactos |
| 13 | E-304 | Pagos que quedan "probando" al suspender el móvil | 3×3×2 = 18 | Wake Lock en todo pago; estado exacto al volver |
| 14 | E-1007 | Coste de sincronización con muchos remitentes | 2×2×4 = 16 | Medirlo |
| 15 | E-115 | Caducidad de solicitudes con reloj desajustado | 2×2×3 = 12 | Tolerancia y aviso |

Prompt para seguir verificando y ampliando: `docs/plan/prompts/08-errores-entre-personas.md`.

## 3. Mejoras transversales (proponer, implementar por fases, medir)

1. **Catálogo único de errores:** `lib/errors/catalog.ts` con `{ id, match, message, action, severity, retry }`, consumido por `humanError`. Traducido a los 5 idiomas y con contador anónimo.
2. **Centro de estado de la wallet:** una vista con todo lo que está en curso y su estado real; nada "atascado".
3. **Autocorrección:**
   - registrar remitentes de pagos del chat;
   - reintentos con espera;
   - reconciliación de pendientes (F4);
   - recarga tras una actualización si no hay nada en curso;
   - reanudar la verificación.
4. **Prevención antes de probar:** un único `preflight()` (red, comisión, saldo privado o público, topes, destinatario, memoria del dispositivo) que devuelve la lista de problemas con su acción.
5. **Idempotencia:** cada solicitud de pago se paga una vez, con lo que ya existe (`paid-requests`, `requestId`), reforzado en el envío.
6. **Diagnóstico exportable:** versión, red, estado de la wallet, últimos errores con su id. Nunca claves, importes ni direcciones completas.
7. **Onboarding del par:** cuando A paga por primera vez a B, B recibe una guía de lo que necesita para devolver el pago (cuenta y Fee Juice), con "Pedir Fee Juice".
8. **Métricas de salud por par** (anónimas): tiempo hasta "visto por el receptor", porcentaje de pagos atascados, fallos por id. Objetivos: 0 atascados más de 30 min y más del 99 % visto por el receptor en menos de 2 min.

## 4. Cómo trabajar

1. **Plan:** lista de tareas por bloques de §2. Primero los ❓ (verificar) y los ❌ de mayor impacto: E-401, E-404, E-501, E-502, E-703, E-704, E-1004, E-1005.
2. **Para cada caso:**
   - localiza el código (archivo y línea);
   - reprodúcelo con un test;
   - clasifícalo con evidencia;
   - propón la mejor respuesta según §1;
   - impleméntala si es de ingeniería y no toca reglas intocables;
   - si toca dinero real, identidad o derivación de cuentas, solo propuesta.
3. **Mensajes nuevos:** al catálogo, a los 5 idiomas, y que pasen `npm run check:copy`.
4. **Verificación:** `PROTOCOLO_MAESTRO.md` §8 completa antes del PR.
5. **Nada de afirmaciones en el README** sin evidencia (protocolo §13).

## 5. Entregables

1. `docs/audit/ERRORES_ENTRE_PERSONAS_<fecha>.md`: la tabla de §2 con "Hoy" confirmado (✅/🟡/❌), la evidencia (test, archivo y línea) y la decisión de cada caso.
2. El catálogo de errores en código, con sus tests.
3. Commits pequeños por bloque; borrador de PR (sin abrirlo) con casos resueltos, métricas y riesgos que quedan.
4. Resumen en el chat de un máximo de 10 líneas: los 5 cambios que más facilitan la vida al usuario y los 3 riesgos mayores pendientes.
