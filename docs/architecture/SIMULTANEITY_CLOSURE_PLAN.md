# Plan de cierre: simultaneidad multidispositivo, alineación con Aztec y escala

Estado: 2 de diciembre de 2026.

Este documento integra en un solo plan los dos encargos del 2 de diciembre:

- el **prompt de continuación**: SDK + `requestHistory`, SSE, prueba de 40k, cierre de simultaneidad y alineación Aztec continua;
- el **prompt de perfección**: los criterios 1–7.

Cada fila remite a un criterio de uno de los dos prompts (C = continuación, P = perfección) o al estado verificado en el repositorio. La arquitectura base sigue en `docs/architecture/MULTI_DEVICE_INTEGRATION.md`. Cómo funciona por dentro está en `docs/sync/HOW_SYNC_WORKS.md`.

## 0. Estado de partida (verificado en `main` y en ramas publicadas)

| Pieza | Dónde | Estado |
|---|---|---|
| Presupuesto de sondeos (≈0,19 pet./s por pestaña visible) | #369, `test/unit/scale/polling-budget.test.ts` | En `main` |
| Arquitectura A–D, modelo cuenta/dispositivo, fases | #370 | En `main` |
| `DeviceSyncService` y telemetría anónima (p50/p95 en `/api/status/alpha`) | #371 | En `main` |
| Historial nativo preparado (detecta el SDK; flag), aviso al llegar al límite de instalaciones, runbook de PR-1 | #372, `docs/xmtp/SDK_UPGRADE_PR1.md` | En `main` |
| Fase 3: un stream SSE por pestaña con vuelta a sondeos | rama `claude/phase3-sse-events` | Publicada, CI en curso. Flag apagado por defecto |
| Fase 4: escenario k6 de 40k pestañas y calculadora | rama `claude/phase4-load-test` | Publicada. Sin ejecutar (necesita staging de pago) |
| Este plan, guía de sincronización, tramo de 8 s, test de frontera con Aztec | rama `claude/simultaneity-closure-plan` | Este PR |
| SDK de XMTP ≥ 7 (`sendSyncRequest`) | PR-1 | **Bloqueado**: la subida necesita una sesión con acceso a npm |

## 1. Mapa de integración

Leyenda: ✅ hecho y verificado por tests · 🟡 mecanismo hecho, falta medir o activar · ⛔ bloqueado o fuera del alcance de la tecnología actual.

| # | Criterio (origen) | Estado | Qué lo cierra | Depende de |
|---|---|---|---|---|
| 1 | Todos los chats (1:1, vacíos, grupos, comunidades) en el dispositivo nuevo en < 8 s (P1; C pedía < 10 s) | 🟡 | `bootstrap` (DM con cada contacto del servidor) y `cover`. Se mide con `full_lt2s` + `full_lt8s` ≥ 95 % (tramo de 8 s añadido aquí). Validación B4 | B3 opcional; B4 |
| 2 | Mensaje, reacción, edición, borrado, leído y escritura en el otro dispositivo: p50 < 2 s, p95 < 3 s (P1 "2–3 s"; C "< 3 s") | 🟡 | Son mensajes XMTP (stream). El estado leído/archivado/silenciado de mis dispositivos va por el canal device-sync (`read:`, `archived:`, `muted:`; ráfaga cada 1,5 s). Validación B4 | B4 |
| 3 | Funciona con el otro dispositivo cerrado, en segundo plano o con red intermitente (P1, C) | 🟡 / ⛔ | Chats 1:1 y mensajes nuevos: sí (`bootstrap` no necesita otro dispositivo). Grupos: en cuanto **cualquier** miembro en línea añade la instalación (cola de bienvenida, `cover`). Historial anterior al dispositivo: solo con otro dispositivo propio en línea (XMTP; §6 R1) | B3, B4 |
| 4 | Invisible para la persona y el interlocutor (P1, C) | ✅ | Las señales `__SIGNAL_` se filtran (test `own-installations`). XMTP une los DM duplicados, así que el interlocutor ve un solo chat. La telemetría no tiene contenido | — |
| 5 | Sin chats fantasma, duplicados ni estados incoherentes (P1) | 🟡 | Unión de DM y lista por dirección del interlocutor. El borrado y la reaparición de chats se sincronizan por device-sync. Validación B4 (punto F6 del checklist) | B4 |
| 6 | PXE, cuenta, G7 y pagos idénticos en todos los dispositivos (P2, C5) | 🟡 | Por diseño: misma raíz → misma cuenta. Cada PXE redescubre sus notas; el vínculo G7 es por cuenta; los secretos de Fee Juice se derivan de la raíz. `test/unit/sync/aztec-boundary.test.ts` impide que la sincronización toque Aztec. Falta la prueba con un pago real desde un dispositivo nuevo (B6) | B6 |
| 7 | Sondeos ≤ 0,18–0,19 pet./s sin SSE; ≤ 0,06 con SSE (P3) | ✅ / 🟡 | Tests de presupuesto (fase 0 en `main`; la cifra con SSE, en la rama de fase 3) | B1 |
| 8 | SSE implementado con vuelta elegante a sondeos (P3, C2) | 🟡 | Rama de fase 3: estados `off`/`connecting`/`live`/`degraded`/`down`, reconexión con espera creciente, 70 s de silencio cuentan como caída, recuperación tras una caída, interruptor del servidor | B1, B5 |
| 9 | Validado para 40k pestañas (P3, C3) | 🟡 | Rama de fase 4: escenario, umbrales y calculadora. Falta ejecutarlo (B5) | B5 (staging de pago) |
| 10 | Sin fugas, temporizadores huérfanos ni sondeos innecesarios (P3) | 🟡 | Cada temporizador nuevo se limpia al desmontar (`stop()` probado en tests). Criterio de memoria en la prueba de carga | B5 |
| 11 | SDK con history sync nativo, flag operativo, alternativa sólida, historial con otro dispositivo en línea, vuelta atrás probada (P4, C1) | ⛔ → 🟡 | El código está listo (#372). Falta la subida del SDK (PR-1) y ensayar la vuelta atrás en staging (B3) | Sesión con red |
| 12 | Flujos de añadir dispositivo, recuperación de red y primer inicio claros; /connect con los dos paneles redondeados y diseño ZKPassport sin animaciones molestas (P5) | ✅ / 🟡 | /connect: #368 (cristal, sello dorado, guilloché, sin giros ni pulsos). Falta revisar en dispositivo real que no queden esperas infinitas (checklist U1–U3) | B7 |
| 13 | Telemetría con p50/p95 útiles (P5) | ✅ | `/api/status/alpha` → `sync.newDeviceFull`, `contactsOpened`; tramo de 8 s | — |
| 14 | Casos límite: límite de instalaciones, revocación, mucho tiempo sin conexión, cierre durante la sincronización, red mala, varias pestañas (P6, C4) | ✅ / 🟡 | Ver §2, bloque B4, y la tabla de §3.4 | B4 |
| 15 | Logs `[hl-sync]` y telemetría que permitan diagnosticar (P6) | ✅ | `[hl-sync]` en el servicio, la cobertura y el cliente de eventos; detalle con `hl.debug.sync = 1` | — |
| 16 | El servidor sigue sin ver contenido ni montos (P6, C) | ✅ | Telemetría con lista cerrada de códigos; eventos SSE sin datos; tests de frontera | — |
| 17 | Documentación que refleja la realidad, guía para desarrolladores, flags con criterios de activación y vuelta atrás (P7) | ✅ | Este documento, `docs/sync/HOW_SYNC_WORKS.md` (§4, flags), `MULTI_DEVICE_INTEGRATION.md` actualizado | — |

## 2. Secuencia maestra (orden único)

**Decisión de orden.** El prompt de continuación pone primero la subida del SDK. La subida está bloqueada (sin acceso a npm en esta sesión) y es el único cambio con riesgo de romper el envío. Lo más seguro es fusionar antes lo que no cambia nada con los flags apagados (B1, B2), y hacer la subida en su propio PR con todo lo demás ya en `main`. Así, si el SDK hay que revertirlo, no arrastra nada más.

| Bloque | Objetivo | Entradas | Salidas verificables | Aceptación | Riesgo → mitigación | PR |
|---|---|---|---|---|---|---|
| **B1** | Fusionar la fase 3 con el flag apagado | Rama `claude/phase3-sse-events` | CI en verde. En producción no se abre ningún stream (`events_live` = 0) | Sin fallos nuevos en CI; `send_failed` igual que el día anterior | Un productor lento → `publishUserEvent` tiene un tope de 800 ms y nunca lanza error | "phase 3: one SSE event stream per tab…" |
| **B2** | Fusionar la fase 4 | Rama `claude/phase4-load-test` | `node scripts/load-tests/budget.mjs 40000` coincide con §7 de `SCALABILITY_PLAN` | Test `load-test-spec` en verde | Ninguno: no se despliega nada | "phase 4: executable 40k-tab load test spec" |
| **B3** | PR-1: subir el SDK y activar el historial nativo | Sesión con npm; `docs/xmtp/SDK_UPGRADE_PR1.md` | Versión anotada; métodos comprobados en el bundle; `sdk_native` > 0 con el flag apagado | Runbook §4: sin subida de `send_failed`, `stream_failed` ni `receive_unresolved` en 24 h; con el flag, `history_failed`/`history_sent` < 5 % | Cambios incompatibles de enums → sitios ya localizados en el runbook §2.3; vuelta atrás = flag a 0 o revertir. **Ensayar ambas en staging antes de producción** | "xmtp: upgrade browser-sdk to <x.y.z> (PR-1)" |
| **B4** | Validación real de simultaneidad con dos dispositivos | B3 en producción (para el historial; el resto vale sin B3) | Checklist §5, F1–F10 y R1–R6, con capturas y cifras | Criterios 1–5 y 14 de §4 | Medir con un solo par de dispositivos no basta → se repite con iPhone + PC y con Android + PC | Solo documentación: anotar resultados aquí |
| **B5** | Prueba de carga y activación del SSE | B1, B2; staging de pago aprobado por el operador | Informe de k6 de los pasos 1–6 de `LOAD_TEST_40K.md`; memoria por stream | `LOAD_TEST_40K.md` §6; después `NEXT_PUBLIC_EVENTS_SSE=1` en producción con `events_fallback` < 2 % de `events_live` | Falta de capacidad de streams → `MAX_EVENT_STREAMS` y réplicas. Corte inmediato con `EVENTS_SSE_DISABLED=1` | "ops: enable event stream (results of LOAD_TEST_40K)" |
| **B6** | Aztec de extremo a extremo en un dispositivo recién añadido | Cuenta de prueba con saldo en Alpha | Checklist §5, A1–A6 | Criterio 6 de §4 | Doble gasto entre dos dispositivos → la cadena rechaza el nullifier repetido; el segundo intento muestra un error claro (A5) | Solo si A5 falla: "wallet: clear message when a note was spent on another device" |
| **B7** | Pulido final de la experiencia | B4 | U1–U3 del checklist | Ninguna espera sin texto ni salida; /connect sin animaciones | Cambios de texto → un solo PR de i18n para no chocar con otros | Solo si U1–U3 fallan |
| **B8** | Cierre documental | B3–B7 | Resultados en `LOAD_TEST_40K.md` §7, `SDK_UPGRADE_PR1.md` y la tabla §1 de este documento | Todos los puntos de §4 en ✅ | — | "docs: simultaneity closed (evidence)" |

## 3. `DeviceSyncService`: especificación del estado final

### 3.1 Máquina de estados (por instalación)

```
                 client listo
                     │
                     ▼
   ┌──────────── BOOTSTRAP ───────────┐  DM con cada contacto del servidor (≤ 1 vez por minuto)
   │                 │ boot_*          │
   │                 ▼                 │
   │   ┌────────── COVER ◀─────────────┼── visibilidad, red de vuelta, dispositivo nuevo descubierto
   │   │   (20 s si falta algo;        │   por el canal device-sync (al instante)
   │   │    120 s en reposo)           │
   │   │             │ missing = 0 y waiting = 0
   │   │             ▼                 │
   │   └──────────── FULL ─────────────┘  full_* (una vez); sigue en COVER cada 120 s
   │
   └─ solo con flag ∧ sendSyncRequest:
        H0 ──sendSyncRequest──▶ H1 REQUESTED (sentAt) ──5/15/45/120 s──▶ H2 PULLING ──archivo──▶ H3 PULLED (pulledAt)
         ▲                                      │ sin archivo y > 10 min
         └────────── siguiente apertura ────────┘
      Además, como dispositivo antiguo: syncAllDeviceSyncGroups como mucho cada 30 s dentro de COVER.
```

### 3.2 Flags

| Flag | Por defecto | Activa | Vuelta atrás |
|---|---|---|---|
| `NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC` | apagado | H0–H3 y el aviso del dispositivo antiguo, solo si el SDK tiene las funciones | `0` y redeploy (variable de build) |
| `NEXT_PUBLIC_EVENTS_SSE` | apagado | Stream de eventos por pestaña; sondeos lentos mientras está `live` | `EVENTS_SSE_DISABLED=1` (inmediato, sin deploy) o `0` y redeploy |
| `MAX_EVENT_STREAMS` | 4000 | Tope de streams por instancia | Por encima → 503 y la pestaña sigue sondeando |

### 3.3 SSE frente a sondeos

El SSE solo transporta avisos del **servidor**: `devkey`, `contacts`, `inbox`, `settings` y `welcome`. Los mensajes, la cobertura y el historial van por **XMTP** y no pasan por el SSE. Un dispositivo nuevo se descubre por el canal device-sync de XMTP, que lanza `cover` al momento (`lib/sync/runtime.ts`). Si el SSE cae, cada sondeo vuelve a su cadencia de §6 de `SCALABILITY_PLAN` en menos de 70 s. Al volver, se dispara una vez cada tipo de evento para recuperar lo perdido.

### 3.4 Casos límite

| Caso | Comportamiento | Dónde |
|---|---|---|
| Límite de 10 instalaciones | Se revocan las más antiguas y se mantienen las recientes; código `installations_revoked` | `lib/xmtp/client.ts` |
| Revocación | La instalación revocada desaparece del estado de la inbox, así que `cover` deja de añadirla | `own-installations.ts` |
| Mucho tiempo sin conexión | Al volver: `syncAll`, `cover` al momento (eventos `online` y de visibilidad) y nueva petición de historial si pasaron > 10 min sin archivo | hook y servicio |
| Pestaña cerrada durante la sincronización | La marca DONE solo se guarda si no falta nada; el historial guarda `sentAt`/`pulledAt` y retoma | `own-installations.ts`, servicio |
| Red mala | Las llamadas fallidas no marcan nada como hecho; reintento a 20 s; espera creciente del SSE de 15 s a 5 min | hook, `lib/events/client.ts` |
| Varias pestañas | Concesión de pestaña: la que queda en pausa va a `/open-elsewhere`; una sola instancia de XMTP por navegador | `watchTabLease` |

### 3.5 Garantías respecto a Aztec

1. Ningún archivo de sincronización o eventos importa nada de `lib/aztec` ni de G7, y `lib/aztec` no importa XMTP, sincronización ni eventos. Lo comprueba `aztec-boundary.test.ts`.
2. Ningún código de sincronización maneja claves, notas, nullifiers, saldos ni montos (mismo test).
3. Cada dispositivo deriva la misma cuenta de la misma raíz (`docs/ACCOUNT_MODEL.md` §1). La raíz nunca sale del dispositivo; un dispositivo nuevo la obtiene por la firma de la wallet o por la device key G8 (aprobación cifrada).
4. Las notas se redescubren desde la cadena en cada PXE. Un nullifier gastado en un dispositivo lo ve el otro al sincronizar. Un doble gasto simultáneo lo rechaza la red.
5. Los secretos de Fee Juice se derivan de la raíz (`hl/aztec/v1/fee-juice-claim/<i>`): un dispositivo nuevo encuentra los mismos.
6. El vínculo G7 es por cuenta y se vuelve a verificar en cada pago: un dispositivo nuevo no necesita uno nuevo.

## 4. Criterios de "sistema perfecto" (lista cerrada)

Solo se declara terminado cuando **todos** pasan. Se mide en producción durante 7 días con al menos 50 dispositivos nuevos, o con la validación de B4 si aún hay menos.

1. **Chats en un dispositivo nuevo**: p95 < 8 s (`full_lt2s + full_lt8s` ≥ 95 % de `full_*`). Incluye chats vacíos, grupos y comunidades con algún miembro en línea.
2. **Contactos abiertos en un dispositivo nuevo**: p95 < 8 s (`boot_*`).
3. **Mensajes entre mis dispositivos abiertos**: p50 < 2 s y p95 < 3 s en 20 envíos por sentido (sonda B4). Lo mismo para reacción, edición, borrado, leído y escritura.
4. **Historial anterior** con otro dispositivo propio en línea: < 2 min; `history_failed` < 5 % de `history_sent`.
5. **Fiabilidad de entrega**: `send_failed` < 2 % y `publish_gave_up` = 0 en 24 h (umbrales de `docs/ops/alerts.md`).
6. **Sin duplicados ni fantasmas**: 0 chats duplicados o reaparecidos tras borrar, en la validación de B4.
7. **Aztec en un dispositivo nuevo**: saldo correcto, pago enviado y recibido, G7 verificado y Fee Juice visible (A1–A6).
8. **Carga**: ≤ 0,2 pet./s por pestaña visible sin SSE y ≤ 0,06 con SSE (tests). Prueba de 40k pestañas que cumple `LOAD_TEST_40K.md` §6.
9. **Vuelta a sondeos**: tras cortar el SSE, toda pestaña vuelve a la cadencia normal en < 70 s.
10. **Privacidad**: tests de frontera, de lista de códigos y de eventos sin datos en verde.
11. **Vueltas atrás ensayadas** en staging: flag de historial, SDK revertido y `EVENTS_SSE_DISABLED`.
12. **Documentación**: tabla §1 sin ninguna fila en 🟡 y resultados anotados.

## 5. Checklist de cierre

**Funcional (PC + móvil reales; repetir con iPhone y con Android)**

- [ ] F1. Móvil sin datos e inicio por QR con el PC abierto: todos los chats (también los vacíos) en < 8 s.
- [ ] F2. Igual con el PC **cerrado**: los chats 1:1 aparecen; los grupos, en cuanto hay un miembro en línea.
- [ ] F3. 20 mensajes PC → móvil y 20 móvil → PC con los dos abiertos: todos llegan, p95 < 3 s.
- [ ] F4. Reacción, edición, borrado y respuesta en un dispositivo: se ven en el otro en < 3 s.
- [ ] F5. Leer un chat en el PC: el contador de no leídos del móvil baja en < 3 s.
- [ ] F6. Borrar un chat en el PC: desaparece en el móvil y no reaparece sin un mensaje nuevo.
- [ ] F7. Archivar y silenciar en el móvil: se refleja en el PC.
- [ ] F8. Un contacto escribe mientras el móvil está en segundo plano: al abrirlo, el mensaje está.
- [ ] F9. Comunidad: un miembro nuevo puede escribir en < 30 s si hay otro miembro en línea.
- [ ] F10. Con el flag de historial y el SDK nuevo: mensajes antiguos en el móvil en < 2 min con el PC abierto.

**Rendimiento**

- [ ] P1. Pestaña de red del navegador, 10 min en un chat: device-key cada 30 s (o 5 min con SSE), settings como mucho cada 30 s.
- [ ] P2. Con SSE: un solo `/api/chat/events` abierto, `ping` cada 25 s y rotación a los ≈ 10 min.
- [ ] P3. `node scripts/load-tests/budget.mjs 40000` coincide con `SCALABILITY_PLAN` §6–§7.
- [ ] P4. La prueba de carga cumple `LOAD_TEST_40K.md` §6 y sus resultados están anotados en §7.

**Privacidad y Aztec**

- [ ] A1. En el móvil recién añadido, la wallet abre la misma dirección Aztec que el PC.
- [ ] A2. El saldo privado coincide en los dos tras sincronizar el PXE (anotar cuánto tarda).
- [ ] A3. Pago desde el móvil a un contacto: el contacto lo recibe y el PC ve el saldo nuevo.
- [ ] A4. El vínculo G7 con ese contacto se verifica en el móvil sin pedir uno nuevo.
- [ ] A5. El mismo pago lanzado casi a la vez desde los dos dispositivos: uno se rechaza con un mensaje comprensible y nada se pierde.
- [ ] A6. Fee Juice reclamado en el PC: visible en el móvil.
- [ ] A7. `/api/chat/sync-report` y `/api/chat/events`, con las herramientas del navegador: solo hay códigos y tipos de evento; ni direcciones, ni ids, ni contenido.

**Recuperación ante fallos**

- [ ] R1. Modo avión 2 min con un chat abierto: al volver, los mensajes llegan sin recargar.
- [ ] R2. Cerrar la pestaña del móvil a los 2 s de iniciar sesión y volver a abrir: todo se completa.
- [ ] R3. `EVENTS_SSE_DISABLED=1` en staging: las pestañas siguen funcionando con sondeos (< 70 s).
- [ ] R4. Reiniciar Redis en staging: el stream informa `degraded` y nada se queda sin actualizar más de un sondeo normal.
- [ ] R5. Cuenta con 10 instalaciones: al entrar en la 11.ª, se revocan las antiguas y siguen activos el PC y el móvil recientes.
- [ ] R6. Dos pestañas del mismo navegador: una pasa a `/open-elsewhere` y la otra sigue sincronizando.

**Observabilidad**

- [ ] O1. `/api/status/alpha` muestra `sync.newDeviceFull.p50/p95` y `contactsOpened`.
- [ ] O2. Con `localStorage hl.debug.sync = 1`, la consola muestra `[hl-sync] boot`, `full`, `history-*` y `events-*`.
- [ ] O3. `events_live` y `events_fallback` aparecen en `sync.counts` cuando el SSE está activo.

**Documentación**

- [ ] D1. Tabla §1 sin filas en 🟡, cada una con su evidencia.
- [ ] D2. `SDK_UPGRADE_PR1.md` con la versión elegida y el resultado de la validación.
- [ ] D3. `LOAD_TEST_40K.md` §7 con la fecha, el commit y las cifras.
- [ ] D4. Revisión del código de las ramas B1–B3 por una persona que no las escribió.

## 6. Riesgos residuales aceptados

| # | Límite | Por qué no se puede eliminar | Mitigación y dónde se documenta |
|---|---|---|---|
| R1 | Los mensajes anteriores a un dispositivo solo llegan con otro dispositivo propio **en línea** | Es el diseño de MLS y del history sync de XMTP: una instalación nueva no tiene las claves de épocas pasadas, y el archivo lo crea otra instalación | El dispositivo nuevo repite la petición cada vez que se abre (si pasaron > 10 min) y el antiguo la atiende al abrirse. Opción C (copia cifrada en servidor) descartada por privacidad (`MULTI_DEVICE_INTEGRATION.md` §2) |
| R2 | Un grupo solo aparece en un dispositivo nuevo cuando algún miembro (o un dispositivo propio) en línea lo añade | MLS: solo un miembro puede añadir instalaciones a un grupo | `cover` desde los dispositivos propios, cola de bienvenida de comunidades y eventos `welcome` con SSE |
| R3 | 10 instalaciones activas por inbox y 256 actualizaciones de inbox en total | Límite de XMTP | Revocación de las antiguas; `installations_revoked` para vigilar las cuentas que rotan mucho |
| R4 | Los navegadores móviles congelan las pestañas en segundo plano | Política del sistema operativo | Al volver: `syncAll`, `cover` y recuperación del SSE. Las notificaciones push (VAPID) avisan con la app cerrada |
| R5 | El PXE de un dispositivo nuevo tarda en mostrar el saldo | Aztec redescubre las notas desde la cadena; no se copian entre dispositivos por diseño | Se mide en A2. Si durante la sincronización la wallet muestra 0 en lugar de "sincronizando", se abre un PR solo para ese texto (B7) |
| R6 | Las latencias por debajo de los tramos (p. ej. 2,4 s frente a 2,9 s) no se distinguen en la telemetría | Los tramos son a propósito: los tiempos exactos ayudarían a reidentificar | La sonda de B4 mide con precisión en dispositivos de prueba |

## 7. Declaración final

La declaración **no se puede firmar todavía**. Los criterios 1–4, 6, 7, 8 (ejecución de 40k), 11 y 12 de §4 necesitan evidencias que solo dan B3–B6, que requieren dispositivos reales, una sesión con npm y un staging de pago. Cuando el checklist de §5 esté completo y la tabla §1 no tenga filas en 🟡, se escribirá aquí, con fecha y enlaces a las evidencias:

> "Tras la ejecución de este plan integrado, Ledger Chat cumple todos los criterios de simultaneidad multidispositivo, alineación con Aztec Network, escalabilidad y robustez definidos en los prompts de continuación y de perfección. El sistema queda en estado de producto pulido."

Partes ya terminadas que no necesitan más trabajo:

- el presupuesto de sondeos;
- la telemetría anónima y su lista cerrada;
- la frontera con Aztec;
- la gestión del límite de instalaciones;
- la invisibilidad de las señales de sincronización;
- el diseño de /connect (#368);
- la sincronización entre dispositivos de leído, archivado, silenciado y borrado.
