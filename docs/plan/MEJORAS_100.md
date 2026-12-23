# 100 mejoras para que Ledger Chat escale y sea más fácil de usar

> 12-dic-2026. Complementa `PROTOCOLO_MAESTRO.md`, `ERRORES_ENTRE_PERSONAS.md` y `JANUARY_SCALE_READINESS.md`; no los sustituye. Cuando una mejora ya tiene identificador en esos documentos (E-…, R-…, A-…), se cita.
>
> **Reglas que esta lista no cambia** (`CLAUDE.md` y `PROTOCOLO_MAESTRO.md` §1): la beta de cUSDC sigue en 100 personas y sus topes; ninguna mejora desactiva `CUSDC_GATES`, exits-only, G7, `ETHEREUM_ACCESS_UNTIL`, ZKPassport en el servidor, `check:copy` ni `check:patterns`; nada toca `keys.ts`, `passkey.ts` ni la derivación de cuentas sin una migración aprobada; no hay transacciones en Alpha sin la aprobación del operador.

## Cómo se lee

- **Estado:**
  - ✅ PR: hecho en `perf/motion-and-scale-100`;
  - ✅ repo: ya existe (con referencia);
  - 🔜: siguiente, con su criterio de aceptación;
  - ⛔: depende de Aztec, de una auditoría o de un tercero;
  - 🧑‍⚖️: decisión del operador.
- **Aztec:** cómo encaja con lo que publica Aztec Labs. "Neutral" significa que no toca la red.
- **Criterio:** cuándo se puede dar por hecha. Nada se anuncia antes de cumplirlo.

## Camino a cientos de miles de personas

Ledger Chat no pasa de 100 a 100.000 personas con un cambio de código. Cada escalón exige cumplir su criterio, y la decisión de abrirlo es del operador.

| Escalón | Personas | Condición para abrirlo |
|---|---|---|
| E0 (hoy) | Beta cerrada, 100 (`MAX_BETA_TESTERS`) | Vigente hasta el 23-feb-2027 |
| E1 | 1.000 | Auditoría externa (H2, R15); M-071 a M-074 en verde; tasa de pagos atascados > 30 min = 0 durante 4 semanas (M-085) |
| E2 | 10.000 | XMTP propio en producción (fase 1 de `JANUARY_SCALE_READINESS.md`); prueba de carga de 10k concurrentes superada (M-075); comisiones privadas (R8) en Alpha |
| E3 | 100.000+ | Capacidad de la red de Aztec medida y suficiente; soporte que escala (M-081 a M-090); plan post-cuántico aplicado (M-091 a M-095) |

## A. Movimiento e interfaz (M-001 a M-010)

| # | Mejora | Por qué | Aztec | Estado | Criterio |
|---|---|---|---|---|---|
| M-001 | Todas las animaciones en el compositor (transform y opacity) | Una animación de sombra o fondo repinta en cada fotograma, siempre | Neutral | ✅ PR | `test/unit/ui/motion-budget.test.ts` |
| M-002 | La isla en vivo respira con opacidad, no con su sombra | Era un repintado de una sombra difuminada 60 veces por segundo durante la llamada | Neutral | ✅ PR | Test M-001 |
| M-003 | Reduce Motion del sistema en todas las animaciones de framer-motion | Accesibilidad y batería | Neutral | ✅ PR | `<MotionConfig reducedMotion="user">` en `Providers.tsx` |
| M-004 | Barras de progreso que escalan en vez de cambiar de ancho | El ancho fuerza un nuevo layout en cada fotograma | Neutral | ✅ PR | Beta y escudo Turing |
| M-005 | Más de 170 líneas de animaciones decorativas sin uso fuera de `globals.css` | Menos CSS que descargar y analizar en el primer pintado | Neutral | ✅ PR | Test M-001 |
| M-006 | Hojas tipo iOS: subida en móvil, fundido en escritorio, reduce motion | Coherencia en todas las pestañas | Neutral | ✅ repo (PR5, pendiente de subir) | `lib/ui/sheet-motion.ts` |
| M-007 | Medir INP y la tasa de fotogramas en un Android de gama media al abrir chat, wallet y hojas | Sin medida no hay objetivo | Neutral | 🔜 | Trazas guardadas en `docs/perf/`; INP p75 < 200 ms |
| M-008 | Las 85 `transition-all` restantes, por componente | Transiciones de propiedades que no cambian | Neutral | 🔜 (rutas calientes del chat ✅ PR) | 0 `transition-all` en `components/chat` y `components/zk` |
| M-009 | `content-visibility` en filas de la lista también en iOS, con una prueba en Safari real | Hoy se excluye iOS por un fallo antiguo de scroll | Neutral | 🔜 | Probado en un iPhone y un iPad sin saltos |
| M-010 | Presupuesto de movimiento en la revisión de PR | Que no vuelvan las animaciones caras | Neutral | ✅ PR | El test falla con un keyframe nuevo que repinte |

## B. Escala del cliente: listas, memoria, arranque (M-011 a M-020)

| # | Mejora | Por qué | Aztec | Estado | Criterio |
|---|---|---|---|---|---|
| M-011 | Ventana de mensajes (se montan 60 y luego 40 más) | Miles de burbujas en un móvil | Neutral | ✅ repo | `MESSAGE_WINDOW` en `VirtualizedMessageList.tsx` |
| M-012 | Ventana también en la lista de chats a partir de 200 conversaciones | Hoy se montan todas las filas | Neutral | 🔜 | 1.000 chats sin caída de fotogramas al hacer scroll |
| M-013 | Partir `LedgerChatV2.tsx` (11.379 líneas) por pantallas con carga diferida | Arranque, memoria y riesgo de regresiones | Neutral | 🔜 | Primer chunk del chat −30 % (bundle analyzer) |
| M-014 | Cargar el SDK de Aztec y el PXE solo al abrir la wallet o un pago | El chat no debe pagar el peso del proving | Alineado (PXE en navegador) | 🔜 | Sin chunks de `@aztec-labs/*` en la carga del chat |
| M-015 | Presupuesto de bundle en CI | Que no crezca sin que nadie lo vea | Neutral | 🔜 | El CI falla si el primer chunk supera el umbral |
| M-016 | Prefetch de la wallet cuando el usuario está inactivo | La primera apertura más rápida sin coste en el arranque | Alineado | 🔜 | Abrir la wallet < 1 s tras 10 s de inactividad |
| M-017 | Límite de memoria del historial local por conversación | IndexedDB y localStorage crecen sin tope | Neutral | 🔜 | Tope documentado; los mensajes antiguos se recargan de XMTP |
| M-018 | Imágenes y adjuntos con `decoding="async"` y tamaños fijos | Saltos de layout y decodificación en el hilo principal | Neutral | 🔜 | CLS < 0,05 en un chat con 50 imágenes |
| M-019 | Prueba de 40.000 pestañas de chat repetida tras cada fase | Regresiones de escala | Neutral | ✅ repo (fase 4, `LOAD_TEST_PLAN.md` §9) | Repetida antes de E1 |
| M-020 | Modo de datos reducidos (sin stickers animados ni previsualizaciones) | Redes lentas y planes limitados | Neutral | 🔜 | Ajuste en Settings; respeta `Save-Data` |

## C. Wallet privada y notas a escala (M-021 a M-030)

| # | Mejora | Por qué | Aztec | Estado | Criterio |
|---|---|---|---|---|---|
| M-021 | Medir la sincronización con 10, 100 y 1.000 remitentes registrados | El descubrimiento de notas crece con los remitentes (E-1001, E-1007) | Alineado (etiquetas y remitentes del PXE) | 🔜 | Tabla en `docs/PROOF_BENCHMARKS.md` |
| M-022 | Tope y caducidad de remitentes sin actividad | Lo mismo, una vez medido | Alineado | 🔜 tras M-021 | Tope basado en la medida; tests |
| M-023 | Registro del pagador tras un pago por QR (E-401b) | Un pago por QR puede no verse nunca | Alineado | 🔜 | Enlace "registrar al pagador"; test |
| M-024 | Evento privado de transferencia en cUSDC (A-06, R7) | Hoy la recepción se infiere por saldo | ⛔ aztec-standards | 🔜 propuesta | Issue enviado; seguimiento en `AZTEC_ALIGNMENT_AUDIT.md` |
| M-025 | Proving en un worker en todos los flujos | No congelar la interfaz (R12) | Alineado (proving en el cliente) | 🔜 | Ningún frame > 100 ms durante una prueba |
| M-026 | Objetivos de tiempo de proving por gama de dispositivo | Saber a quién podemos servir | Alineado | 🔜 | Medido en 3 gamas físicas (H6) |
| M-027 | Wake Lock durante todo el pago, no solo el proving (E-304) | El móvil suspendido deja pagos "probando" | Neutral | 🔜 (proving ✅ repo, `ephemeral-prover.ts`) | Test con suspensión simulada |
| M-028 | Centro de estado de la wallet (mejora 2 de `ERRORES_ENTRE_PERSONAS.md` §3) | Nada "atascado" sin explicación | Neutral | 🔜 | Cada operación con estado real y acción |
| M-029 | `preflight()` único antes de probar (mejora 4) | Los problemas se dicen antes del proving | Neutral | 🔜 | Una lista de problemas con su acción; tests |
| M-030 | Reconciliación de pendientes tras reabrir en otro dispositivo | Multi-dispositivo (§11.2 del protocolo) | Neutral | 🔜 | Test con dos dispositivos |

## D. Pagos entre personas: facilidad (M-031 a M-040)

| # | Mejora | Por qué | Aztec | Estado | Criterio |
|---|---|---|---|---|---|
| M-031 | Aviso antes de pagar una solicitud ya pagada desde otro dispositivo (E-412) | Riesgo de pagar dos veces | Neutral | ✅ PR | `test/unit/payments/request-paid-elsewhere.test.ts` |
| M-032 | Margen de 5 min en la caducidad de solicitudes (E-115) | Un reloj adelantado cerraba la solicitud antes de tiempo | Neutral | ✅ PR | `REQUEST_EXPIRY_GRACE_MS`; test |
| M-033 | "Probablemente pagada" en solicitudes cUSDC con confirmación de quien pidió (E-404) | A-06 impide marcarlas solas | Alineado | 🔜 | Test; nunca automática |
| M-034 | Bandeja de salida con reintento para la tarjeta del pago (E-314) | Dinero sin mensaje | Neutral | 🔜 | El fallo de XMTP se reintenta; tarjeta local |
| M-035 | Texto "esta persona no ha verificado su identidad" en el formulario de pago (E-111) | La ausencia del tick no basta | Neutral | 🔜 | Solo hasta el 31-12; test |
| M-036 | Aviso cuando un @username cambia de dueño (E-110) | Usernames liberados tras el corte | Neutral | 🔜 | G7 protege lo fijado; aviso en el chat |
| M-037 | Pedir Fee Juice en el primer pago recibido (E-501/E-502) | Sin Fee Juice no hay ida y vuelta | Alineado (Fee Juice) | 🔜 | `feeRequestLink` ofrecido; test |
| M-038 | Guía del par: lo que B necesita para devolver (mejora 7) | Onboarding entre personas | Neutral | 🔜 | Una tarjeta con los pasos y su estado |
| M-039 | Importes en la moneda local del usuario, a título informativo | Facilidad | Neutral | 🔜 | Fuente y hora del cambio visibles; nunca en el importe firmado |
| M-040 | Etiquetas legibles para recibir pagos (R11) | zk.money tiene tags | ⛔ diseño sin filtrar metadatos | 🔜 | Diseño revisado; resolución verificable |

## E. Comisiones y onboarding (M-041 a M-050)

| # | Mejora | Por qué | Aztec | Estado | Criterio |
|---|---|---|---|---|---|
| M-041 | Comisiones privadas en Alpha (R8) | Ocultar quién paga; menos fricción | Alineado (PrivateFPC, A-9) | 🧑‍⚖️ aprobación de la prueba | Probado en Alpha con aprobación |
| M-042 | Patrocinio de Fee Juice entre contactos | Fricción por usuario (E-1004) | Alineado (Fee Juice) | 🔜 | Voluntario, con tope y consentimiento |
| M-043 | Comisión media publicada con su método (R14) | Transparencia frente a zk.money | Alineado | 🔜 | Medida en Alpha |
| M-044 | Estimación de la comisión antes de probar | Sin sorpresas | Alineado | 🔜 | En el formulario; tolerancia documentada |
| M-045 | Onboarding en 3 pantallas para quien llega por invitación | Facilidad | Neutral | 🔜 | Tiempo medio hasta el primer mensaje < 2 min |
| M-046 | Passkey en un toque antes del 31-12 (E-704, R6) | Cuentas con saldo que entran con wallet | Neutral | 🔜 urgente | Cuenta atrás y prueba de `/connect?wallet=1` después de la fecha |
| M-047 | Recuperación guiada con un dispositivo enlazado | Menos tickets de soporte | Neutral | 🔜 | Test con dos dispositivos |
| M-048 | Explicar Alpha y sus riesgos en una línea, no en un muro de texto | Comprensión | Neutral | 🔜 | Propuesta de texto (OD-8) |
| M-049 | Invitaciones con caducidad y uso único visibles | Control de la beta | Neutral | 🔜 | Sin cambiar los topes |
| M-050 | Lista de espera con posición honesta | Expectativas | Neutral | 🧑‍⚖️ | Texto aprobado |

## F. Mensajería XMTP/MLS a escala (M-051 a M-060)

| # | Mejora | Por qué | Aztec | Estado | Criterio |
|---|---|---|---|---|---|
| M-051 | XMTP propio con SDK 8 (fase 1) | Entrega sin depender de terceros | Neutral | ⛔ red para instalar dependencias | M3 a M6 de `SELF_HOSTED_MIGRATION.md` |
| M-052 | Medir el coste de los commits MLS con 50, 200 y 500 miembros | Comunidades grandes | Neutral | 🔜 | Tabla en `docs/` |
| M-053 | Migrar comunidades antiguas a MLS (R10) | Hoy son legibles por el servidor | Neutral | 🧑‍⚖️ consentimiento de administradores | Nada se pierde |
| M-054 | Sincronización en ráfagas solo con la pestaña visible | Batería y servidor | Neutral | ✅ repo (`lib/sync/runtime.ts`) | — |
| M-055 | Reintentos con espera exponencial y fluctuación en todas las llamadas de red | Tormentas tras un corte | Neutral | 🔜 | Auditoría de llamadas; tests |
| M-056 | Previsualizaciones de enlaces sin filtrar la IP | Privacidad | Neutral | 🔜 | Proxy o desactivadas por defecto |
| M-057 | Búsqueda local en el historial, indexada | Facilidad | Neutral | 🔜 | 10.000 mensajes < 100 ms |
| M-058 | Borradores sincronizados entre dispositivos | Ya existe | Neutral | ✅ repo (fase 2) | — |
| M-059 | Cola de bienvenida de comunidades en Redis | Escala | Neutral | ✅ repo (fase 5) | — |
| M-060 | SFU para llamadas de grupo | Llamadas de más de dos | Neutral | 🔜 | Coste y diseño en `docs/CALLS.md` |

## G. Identidad, cuentas y recuperación (M-061 a M-070)

| # | Mejora | Por qué | Aztec | Estado | Criterio |
|---|---|---|---|---|---|
| M-061 | Migración segura de la firma raíz (`v` y `s`, R5, E-703) | Dos cuentas para la misma persona | Neutral | 🧑‍⚖️ | Informe de wallets; derivación que pruebe ambas variantes |
| M-062 | G7 v3: posesión de ivsk (R9) | Vínculo más fuerte contacto-dirección | Alineado (claves de Aztec) | 🔜 | Especificación cerrada; flag |
| M-063 | Passkey como clave de firma de la cuenta (R13) | Hoy se deriva de la raíz | Alineado (abstracción de cuentas) | ⛔ contrato y auditoría | `ACCOUNT_MODEL.md` §4 |
| M-064 | Quitar el registro de una passkey borrada (E-708) | Backups huérfanos | Neutral | 🔜 | Acción al fallar |
| M-065 | ZKPassport con reintento guiado | Menos abandonos | Alineado (ZKPassport, Aztec Labs) | 🔜 | Tasa de éxito medida |
| M-066 | Varios dispositivos con una sola pestaña activa | Ya existe | Neutral | ✅ repo (fase 2) | — |
| M-067 | Aviso de sesión en un dispositivo nuevo | Seguridad | Neutral | 🔜 | Notificación en los otros dispositivos |
| M-068 | Exportación de datos del usuario | Ya conectada | Neutral | ✅ repo (#484) | — |
| M-069 | Decisiones `CHAT_WITHOUT_DOCUMENT` y `PASSKEY_BACKUP_DOMAIN` (R17) | Flags vacíos | Neutral | 🧑‍⚖️ | Según sus documentos de diseño |
| M-070 | Cierre de la entrada con wallet el 31-12 probado de punta a punta | Fecha fijada en el código | Neutral | 🔜 urgente | Test de la fecha y plan de migración |

## H. Servidor e infraestructura (M-071 a M-080)

| # | Mejora | Por qué | Aztec | Estado | Criterio |
|---|---|---|---|---|---|
| M-071 | Dos réplicas de la app o más | Un contenedor es un punto único de fallo | Neutral | 🧑‍⚖️ coste | Activado y probado con caída de una réplica |
| M-072 | Réplica de lectura de Postgres activada | Carga de lectura | Neutral | 🧑‍⚖️ coste (código ✅ repo) | `DATABASE_READ_URL` en producción |
| M-073 | Migraciones en pre-deploy (`MIGRATIONS_IN_PREDEPLOY=1`) | Despliegues en pico | Neutral | 🔜 | Fijado en Railway |
| M-074 | Monitores y alertas de Railway | Detectar antes que el usuario | Neutral | 🔜 | `docs/ops/alerts.md` aplicado |
| M-075 | Prueba de carga de 10k concurrentes contra staging | Base para E2 | Neutral | 🧑‍⚖️ coste | p95 de `/api/chat/*` < 500 ms |
| M-076 | Nodos de Aztec propios con capacidad medida (E-1002) | Límites de los nodos públicos | Alineado (operar nodos) | 🔜 | Capacidad medida y documentada |
| M-077 | Caché y agrupación de peticiones al nodo | Menos carga | Alineado | 🔜 | −50 % de peticiones por usuario activo |
| M-078 | El servidor nunca en el camino del dinero | Principio ya vigente | Alineado | ✅ repo (protocolo) | Revisión en cada PR |
| M-079 | Retirar las 10 rutas heredadas sin uso | Superficie de ataque | Neutral | 🔜 | `docs/audit/UNWIRED_ROUTES_2026-12-11.md` |
| M-080 | Las 25 vulnerabilidades de dependencias | Avisos de GitHub en main | Neutral | 🔜 | PR propio; CI en verde |

## I. Soporte, observabilidad y errores (M-081 a M-090)

| # | Mejora | Por qué | Aztec | Estado | Criterio |
|---|---|---|---|---|---|
| M-081 | Catálogo único de errores (`lib/errors/catalog.ts`) | El soporte no escala (E-1005) | Neutral | 🔜 | Cada error con id, mensaje, acción; en 5 idiomas |
| M-082 | Diagnóstico exportable sin secretos | Casos resolubles sin acceso a la cuenta | Neutral | 🔜 | Nunca claves, importes ni direcciones completas; test |
| M-083 | `/status` con el estado de Alpha | Saber si el fallo es nuestro o de la red | Alineado | 🔜 | `/api/status/alpha` en la página |
| M-084 | Contadores anónimos por id de error | Prioridad con datos | Neutral | 🔜 | Sin identificadores de usuario |
| M-085 | Métricas de salud por par (mejora 8) | Objetivo: 0 pagos atascados > 30 min | Neutral | 🔜 | Panel interno |
| M-086 | Runbook de incidentes de pagos | Respuesta coherente | Neutral | 🔜 | En `docs/INCIDENT_RESPONSE.md` |
| M-087 | Centro de ayuda dentro de la app, con búsqueda | Menos tickets | Neutral | 🔜 | Artículos por id de error |
| M-088 | Informes de entrega y de pagos con alertas | Ya existen | Neutral | ✅ repo (`/api/chat/delivery-report`, `/api/wallet/payment-report`) | — |
| M-089 | Traducción completa en los 5 idiomas, verificada en CI | Alcance global | Neutral | ✅ repo (test de cobertura i18n) | — |
| M-090 | Encuesta breve tras el primer pago | Medir la facilidad real | Neutral | 🔜 | Opcional, anónima |

## J. Seguridad, post-cuántico y alineación con Aztec (M-091 a M-100)

| # | Mejora | Por qué | Aztec | Estado | Criterio |
|---|---|---|---|---|---|
| M-091 | Respuesta de Ledger Chat a BN254 por flujo (R2) | La Ethereum Foundation la declaró insegura | Alineado (Oxide, PQ) | 🔜 | Análisis en `docs/security/` |
| M-092 | Oxide más allá del piloto (R3) | Única protección 2-de-2 disponible | Alineado (Oxide) | 🧑‍⚖️ | Evidencia, topes, consentimiento |
| M-093 | Capa de primitivas intercambiables (R16) | Hitos PQ de Aztec | Alineado (hoja de ruta PQ) | 🔜 | Nada PQ propio en producción antes de Aztec |
| M-094 | Seguir el testnet PQ interno de Aztec (7-dic) y el objetivo de 2027 | El contexto cambió el 3 y el 7 de diciembre | Alineado | 🔜 | Actualizado en `PROTOCOLO_MAESTRO.md` §3.1 (prompt 10, §6) |
| M-095 | Plan de retirada y redepósito en cada actualización mayor de Aztec | Aztec lo exige hoy en las actualizaciones | Alineado | 🔜 | Guía y aviso en la app |
| M-096 | Auditoría externa (H2, R15) | Sin ella no se abren topes | ⛔ auditor | 🔜 | Informe firmado |
| M-097 | Servidor MCP de Aztec fijado a 6.0.0 para el desarrollo | Menos APIs inventadas por los agentes | Alineado (herramientas oficiales) | 🔜 | Prompt 10 |
| M-098 | Notas de migración de Aztec revisadas en cada actualización del SDK | Cambios incompatibles | Alineado | 🔜 | Checklist en `AZTEC_UPGRADE_MIGRATION.md` |
| M-099 | Programa de recompensas por fallos activo | Más ojos | Neutral | 🔜 | `docs/BUG_BOUNTY.md` publicado |
| M-100 | Revisión trimestral de esta lista con datos | Que no se convierta en un documento muerto | Neutral | 🔜 | Fecha y responsable |

## Resumen

| Estado | Número |
|---|---|
| ✅ PR (este) | 8: M-001 a M-005, M-010, M-031 y M-032 (más las rutas calientes de M-008) |
| ✅ repo | 11 (M-006 está en el PR5, pendiente de subir) |
| 🔜 | 70 (varias dependen además de Aztec o de una auditoría: se indica en su fila) |
| ⛔ | 2 |
| 🧑‍⚖️ | 9 |

Orden recomendado para los siguientes PR:

1. M-046 y M-070 (quedan 19 días para el 31-12);
2. M-023;
3. M-034;
4. M-037;
5. M-021 y M-022;
6. M-081 y M-082;
7. M-012 y M-013;
8. M-080.
