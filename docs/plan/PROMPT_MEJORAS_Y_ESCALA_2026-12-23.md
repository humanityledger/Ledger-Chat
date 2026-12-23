# PROMPT · Mejoras, escala, estabilidad y rendimiento de Ledger Chat

> Escrito el 23-dic-2026. Programa de varias sesiones que manda PR de mejoras, optimizaciones y upgrades que **no** cubren los otros dos programas en marcha. Corre en paralelo con ellos sin pisarlos (Parte 2).
> Léelo entero en la primera sesión. En las siguientes, solo la Parte 3, el registro y el eje activo.

---

## 0. Mensaje de arranque (copiar y pegar al empezar cada sesión)

```text
Sigue docs/plan/PROMPT_MEJORAS_Y_ESCALA_2026-12-23.md. Empieza por la Parte 3 (arranque),
lee docs/plan/MEJORAS/REGISTRO.md y continúa con la siguiente mejora sin terminar.
Respeta los carriles de la Parte 2: nada de lo que lleva la auditoría ni las olas.
Un PR por mejora, con medición antes y después. No fusiones.
```

---

## 1. Misión

Convertir Ledger Chat en una app que aguante el paso de 100 a 10.000 y después a 100.000 personas sin caerse y sin volverse lenta, y que se sienta rápida y clara en cada toque. Que cuando algo falle se recupere sola o lo diga con claridad.

Tres palabras guían cada PR:
- **Medido.** Antes y después, con números. Sin número no hay mejora: hay una opinión.
- **Pequeño.** Un PR por mejora, revisable en 10 minutos, que se pueda revertir solo.
- **Seguro.** Detrás de un interruptor (`lib/flags/rollout.ts`) cuando cambia el comportamiento. Sin debilitar ningún control.

Escalones de crecimiento (`docs/plan/MEJORAS_100.md`). La decisión de abrir cada escalón es del operador. Este programa deja el código listo y medido para cada escalón:

| Escalón | Personas | Lo que este programa prepara |
|---|---|---|
| E0 (hoy) | Beta cerrada | Estabilidad, rendimiento del cliente, observabilidad |
| E1 | 1.000 | Migraciones seguras, monitores, catálogo de errores, soporte que escala |
| E2 | 10.000 | Servidor sin estado y con varias réplicas, prueba de carga de 10k concurrentes, cachés |
| E3 | 100.000+ | Modelo de capacidad y coste, particionado y retención de datos, regiones |

---

## 2. Carriles: qué es de este programa y qué no

Hay tres programas a la vez. Cada cosa tiene un solo dueño.

| Programa | Documento | Dueño de |
|---|---|---|
| **Auditoría total** (sesión de escritorio) | `docs/plan/PROMPT_AUDITORIA_TOTAL_2026-12-24.md` | Seguridad en todas sus pistas (G-A a G-U); el XMTP propio (pista H: fly.io, SDK 8, corte); la lista de experiencia de uso J.2; la fiabilidad K; los incidentes L; la seguridad de CI (permisos, fijar Actions); `config.toml` y `fly.toml` |
| **Olas de integración** (programadas) | `docs/plan/PROMPT_INTEGRACION_TOTAL.md` | Cada pantalla numerada del mapa de diseño (`docs/design/INTEGRATION_MAP.md`) y sus fichas (`docs/plan/fichas/`) |
| **Este programa** | Este documento | Rendimiento del cliente; escala del servidor; estabilidad y resiliencia del código; observabilidad; la velocidad de la CI; las mejoras pendientes de `MEJORAS_100.md` que no son pantallas del mapa; la experiencia de pagos, onboarding y ayuda que no está en J.2; las herramientas para que tres programas no se pisen |

**Reglas de carril:**
1. Antes de empezar una mejora, busca si está en el carril de otro programa: `git grep -n "<palabra clave>" docs/plan/PROMPT_AUDITORIA_TOTAL_2026-12-24.md docs/design/INTEGRATION_MAP.md docs/plan/fichas/`. Si lo está, no la hagas. Apúntala en el registro como «carril de X» y pasa a la siguiente.
2. Antes de tocar un fichero, mira si algún PR abierto lo toca:
   ```bash
   gh api "repos/humanityledger/Ledger-Chat/pulls?state=open&per_page=100" -q '.[].number' | while read n; do
     gh api "repos/humanityledger/Ledger-Chat/pulls/$n/files?per_page=100" -q ".[].filename" | sed "s/^/#$n /"
   done | grep -F "<fichero>"
   ```
   Si un PR de `claude/auditoria-*`, `claude/xmtp-*` o `claude/wave-*` lo toca, elige otra mejora o espera a que se fusione.
3. **Nunca toques** `config.toml`, `fly.toml` ni nada de `infra/xmtp-backend/`. fly.io despliega solo desde `main`, así que esos ficheros son producción y su dueño es la auditoría.
4. Si en mitad de una mejora encuentras un fallo de seguridad, no lo arregles tú. Escríbelo en `docs/audit/AUDITORIA_TOTAL/REGISTRO.md` como hallazgo nuevo, en su propio commit y PR pequeño, para que lo recoja la auditoría. Sigue con la mejora si no depende de él.
5. Si una mejora necesita una decisión del operador (marcadas 🧑‍⚖️ en `MEJORAS_100.md`), prepara la propuesta en `docs/plan/MEJORAS/DECISIONES.md` y pasa a la siguiente.

### Ficheros calientes (donde chocan los tres programas)

| Fichero | Regla |
|---|---|
| `EXECUTION_LEDGER.md` | Una sola entrada por sesión, en un PR final aparte (`claude/mejoras-ledger-<fecha>`), nunca dentro de los PR de mejoras |
| `lib/i18n/messages/{es,de,ru,zh}.json` | Mientras no exista la mejora X-01, las claves nuevas van en un PR aparte por sesión. Con X-01, cada PR trae su propio fragmento |
| `docs/design/INTEGRATION_MAP.md` | No es de este programa: no se toca |
| `components/terminal/LedgerChatV2.tsx` | Cambios mínimos, siempre tras traer `main`. Cada PR que lo toca se abre y se pide fusionar el mismo día |
| `middleware.ts`, `lib/security/*` | Carril de la auditoría. Solo lectura |
| `package.json`, `package-lock.json` | Un PR de dependencias por sesión como máximo, solo con lo que pida una mejora |

---

## 3. Protocolo de sesión

### 3.1 Arranque (≤ 10 minutos)
1. `git fetch origin main`. Lee las 3 primeras entradas de `EXECUTION_LEDGER.md`.
2. Lee `docs/plan/MEJORAS/REGISTRO.md`. Si no existe, créalo con la plantilla de la Parte 9 en la primera sesión, con las mejoras de la Parte 5 y su estado verificado (3.3).
3. PR abiertos `claude/mejora-*`: si alguno tiene conflictos, arréglalo primero con un merge de `main`. Desbloquea al operador y es barato.
4. Elige la siguiente mejora con la puntuación de la Parte 6. Márcala «en curso» en el registro.

### 3.2 Ritmo
- **Ciclo por mejora:**
  1. Comprobar el estado en el código (3.3).
  2. Medir el antes.
  3. Cambio pequeño.
  4. Test.
  5. Medir el después.
  6. PR.
  7. Registro.
- **Lecturas acotadas** (CLAUDE.md §2): `git grep -n` antes de abrir, ≤150 líneas por lectura, nunca un fichero de más de 250 líneas entero (`LedgerChatV2.tsx`, `prisma/schema.prisma`, `lib/aztec/wallet/client.ts`), salida filtrada (`--reporter=dot`, `tail -25`).
- **Tests dirigidos** durante el cambio. `tsc --noEmit` y eslint una vez al final de la sesión. `next build` una vez al final si la sesión tocó la compilación.
- **Subagentes** solo para inventarios de solo lectura con salida tabular: tamaños de bundle por ruta, consultas Prisma por modelo, `transition-all` restantes. Máximo 3 a la vez.

### 3.3 Verifica antes de construir
`MEJORAS_100.md` es del 12-dic y muchas cosas han cambiado. Antes de cada mejora, comprueba en el código si ya existe entera o en parte (`git grep`), y apúntalo en el registro:
- **ya hecha:** con su commit;
- **parcial:** qué falta;
- **pendiente.**

Ejemplos que hay que comprobar antes de nada: existen ya `lib/errors/catalog.ts` (M-081), `lib/flags/rollout.ts` (interruptores) y `perf/` (método y línea base); las olas integraron una búsqueda local (045).

### 3.4 Cierre (al terminar o con menos del 10 % del presupuesto)
1. Todo lo que esté a medias, en su rama, con «WIP» en el título del PR.
2. Registro actualizado.
3. PR final con la entrada de `EXECUTION_LEDGER.md` (y, sin X-01, con las claves de i18n de la sesión).
4. Mensaje al operador en español, en 5 líneas como máximo (plantilla 9.3).

---

## 4. Reglas que no se rompen (resumen de CLAUDE.md y PROTOCOLO_MAESTRO)

1. **Evidencia o nada.** Cada mejora con su medición o su test. Sin ellos: «no verificado».
2. **Ni producción ni fusiones** sin el sí del operador en el chat: variables, servicios, bases de datos, réplicas de Railway, secretos o reglas de GitHub.
3. **Aztec Alpha lleva valor real.** Ninguna transacción sin aprobación explícita del operador. No toques `keys.ts`, `passkey.ts` ni la derivación de cuentas. Las mejoras de la wallet son de interfaz, de worker y de medición, con tests en el arnés de testnet.
4. **No debilites controles:** topes de la beta, `CUSDC_GATES`, exits-only, G7, `ETHEREUM_ACCESS_UNTIL`, ZKPassport en el servidor, `check:copy`, `check:patterns`, `check:brand`. Una optimización que quite una comprobación no es una optimización.
5. **Marca:** solo tokens (`docs/design/BRAND.md`). El logo de Aztec solo lo dibuja `components/brand/AztecWordmark.tsx`. El de Ledger Chat no se toca. Superficies protegidas (`components/zk`, personhood, el carné): solo color y tipografía.
6. **Sin supresiones nuevas** (`@ts-ignore`, `@ts-nocheck`, `(prisma as any)`, `eslint-disable`, `ignoreBuildErrors`). Quitar las que haya en los ficheros que tocas suma.
7. **El nombre del operador** no va en documentos, código, commits ni PR.
8. **Legal (OD-8):** nada de `lib/docs/pages/legal.ts` ni de `lib/constants/legalEntity.ts`. Si una mejora cambia un texto legal, va como propuesta.
9. **Textos públicos:** ninguna mejora se anuncia antes de cumplir su criterio (`check:copy`).
10. **Pruebas de carga y caos** solo en un sandbox de Railway (skill `railway`), nunca contra ledgerchat.org.

---

## 5. Ejes de mejora

Cada mejora tiene un identificador, un **criterio de hecho** medible y su **medición**. Las que vienen de `MEJORAS_100.md` llevan su número M-xxx. Las nuevas, X-xx.

### Eje X · Trabajar en paralelo sin pisarse (primero: desbloquea a los tres programas)

- **X-01 · Traducciones por fragmentos.**
  - **Qué:** `lib/i18n/server.ts` (y el cargador del cliente) fusionan `messages/<lang>.json` con los ficheros de `messages/<lang>.d/*.json`. Cada PR nuevo trae su fragmento (`messages/es.d/<rama>.json`) en vez de tocar el fichero grande, que es donde chocan hoy todas las olas.
  - **Criterio:**
    - la prueba de cobertura de i18n cuenta las claves de los fragmentos;
    - una clave repetida entre fragmentos o con el fichero base hace fallar un test;
    - el bundle no crece (los fragmentos se fusionan al compilar);
    - un script `scripts/i18n/fold.mjs` vuelca los fragmentos al fichero base cuando el operador quiera.
  - **Medición:** conflictos de i18n en los PR de la semana siguiente.
- **X-02 · Registro de sesiones por fragmentos (🧑‍⚖️, propuesta).** `docs/ledger/<fecha>-<rama>.md` en vez de añadir arriba de `EXECUTION_LEDGER.md`, con un script que los junta. CLAUDE.md §2 manda actualizar el registro, así que cambiar el cómo lo decide el operador.
- **X-03 · Plantilla de PR:** `.github/pull_request_template.md` ya existe. Léela y añádele lo que falte: medición antes/después, interruptor, carril, «no verificado». No la sustituyas.
- **X-04 · Comprobación de carril en CI** (aviso, no bloqueo): un PR que toca `config.toml`, `fly.toml` o `infra/xmtp-backend/` recibe una etiqueta «producción-fly» y un comentario.

### Eje R · Rendimiento del cliente

**Línea base primero:** `perf/README.md` dice cómo medir. Mide en un Android de gama media emulado (CPU ×4, red «Fast 3G») y en escritorio. Mide LCP, INP, CLS, TTI, bytes de JS por ruta, memoria tras 10 minutos de uso y fotogramas al hacer scroll en la lista y en el chat. Guarda los números en `perf/baseline-<fecha>.json`.

| Id | Mejora | Criterio de hecho |
|---|---|---|
| M-007 | INP y fotogramas en Android de gama media al abrir chat, wallet y ajustes | Números en `perf/`; INP < 200 ms en los tres |
| M-008 | Las `transition-all` restantes, por componente | Cero `transition-all` fuera de una lista permitida; sin regresión visual (ui-shots) |
| M-009 | `content-visibility` en filas de la lista también en iOS | Prueba en Safari real o emulado; sin saltos de scroll |
| M-012 | Ventana (virtualización) en la lista de chats desde 200 conversaciones | 1.000 chats sintéticos: scroll a 60 fps, memoria estable |
| M-013 | Partir `LedgerChatV2.tsx` por zonas con carga diferida | **Una zona por PR**, sin cambiar el comportamiento: primero las que no comparten estado (paneles, hojas), después llamadas, compositor, hilo y lista. Cada PR con bytes del bundle inicial antes/después y la matriz de flujos K.1 de la auditoría en verde |
| M-014 | SDK de Aztec y PXE solo al abrir la wallet o un pago | El bundle de `/chat` no incluye Aztec; la wallet abre en < X s medido |
| M-015 | Presupuesto de bundle en CI | Falla si una ruta crece más de un umbral sin justificar |
| M-016 | Prefetch de la wallet en inactividad | `requestIdleCallback`; sin coste si no se usa la wallet |
| M-017 | Límite de memoria del historial local por conversación | Tope + desalojo LRU; la conversación abierta nunca pierde lo que se ve |
| M-018 | Imágenes y adjuntos con `decoding="async"` y tamaños fijos | CLS ≈ 0 al cargar un chat con fotos |
| M-020 | Modo de datos reducidos (ajuste) | Sin stickers animados ni vistas previas; respeta `Save-Data`; clave en `lib/settings/schema.ts` |
| X-10 | Arranque en frío de `/chat` | Mapa de lo que se ejecuta antes del primer pintado; diferir lo que no hace falta (analítica, Aztec, llamadas) |
| X-11 | Fuentes | `font-display`, subconjuntos y precarga solo de las que se ven arriba |
| X-12 | Service worker | Estrategia de caché por tipo (shell, estáticos con hash, API nunca); actualización sin pantallas viejas |
| X-13 | Renders | Contador de renders (`lib/perf/render-count.ts`) en la lista y el hilo; quitar los innecesarios con `memo` y selectores, medido |
| X-14 | Trabajo pesado fuera del hilo principal | Cifrado de adjuntos, miniaturas, búsqueda e índices en workers |

### Eje S · Escala del servidor

**Objetivo:** cualquier instancia de la app puede atender cualquier petición (sin estado en memoria), con varias réplicas en Railway, y el coste por persona activa está medido.

| Id | Mejora | Criterio de hecho |
|---|---|---|
| X-20 | **Inventario de estado en proceso** | Lista de todo lo que vive en memoria de una instancia y rompe con varias réplicas. Candidatos: la cola del relé onion (`lib/chat/onionQueue.ts`, «en proceso»), cachés `Map` a nivel de módulo, temporizadores, el hub de eventos sin Redis. Cada uno: Redis, Postgres o documentar por qué es seguro |
| X-21 | **Varias réplicas en el sandbox** | La app con 3 réplicas en un sandbox de Railway pasa la matriz de flujos (sesiones, SSE entre instancias, límites de tasa compartidos, colas) |
| X-22 | **Consultas** | Inventario de consultas Prisma por ruta. En un sandbox con datos sintéticos (10k usuarios, 1M notificaciones, 100k regalos): planes de consulta, índices que faltan, N+1, paginación por cursor en vez de `skip`. Cada índice nuevo con su migración y su medición |
| X-23 | **Réplica de lectura** | Dónde se usa `prismaRead` y dónde debería (listados, perfiles, estado). Que nada lea de la réplica justo después de escribir (lectura de lo propio) |
| X-24 | **PgBouncer** | Compatibilidad con el modo transacción (sentencias preparadas, `SET` de sesión, avisos). Tamaño de pool por réplica con la cuenta: réplicas × pool ≤ límite de Postgres |
| X-25 | **Redis** | Todas las claves con TTL; memoria con 1M de direcciones; pipelines donde haya varias llamadas seguidas; qué pasa con la memoria llena (política de desalojo) |
| X-26 | **Eventos en tiempo real** (`lib/events`) | Conexiones SSE por instancia; latido; reconexión con espera; coste con 10k conectados en el sandbox; alternativa si el proxy de Railway corta conexiones largas |
| X-27 | **Caché HTTP** | Cabeceras `Cache-Control` correctas en lo público (docs, OG, JWKS, estado) para que lo sirva Cloudflare; nada privado con caché pública (test) |
| X-28 | **Trabajos en segundo plano** | Purgas (historias caducadas, notificaciones viejas, sesiones revocadas, filas de regalos de prueba), en un cron con bloqueo (una sola réplica a la vez), medidas e idempotentes |
| M-073 | **Migraciones en pre-deploy** (`MIGRATIONS_IN_PREDEPLOY=1`) | Migraciones que se pueden aplicar con la versión anterior aún sirviendo (expandir, migrar, contraer); probado en el sandbox |
| M-075 | **Prueba de carga de 10k concurrentes** | Guion k6 (o similar) en `perf/load/`, contra el sandbox; p95 por ruta, errores y saturación (CPU, conexiones, Redis) |
| M-077 | **Caché y agrupación de peticiones al nodo de Aztec** | Una sola petición en vuelo por clave; caché corta; medido |
| X-29 | **Modelo de capacidad y coste** | `docs/scale/CAPACIDAD.md`: personas activas → peticiones/s → conexiones → memoria → euros/mes en Railway y fly.io, para E1, E2 y E3, con los números de M-075 |
| X-30 | **Retención y crecimiento de tablas** | Qué tablas crecen con el uso (notificaciones, historias, regalos, tickets, sesiones, logs), cuánto por persona y día, y la política de retención propuesta (🧑‍⚖️ si toca datos personales) |

### Eje E · Estabilidad y resiliencia del código

| Id | Mejora | Criterio de hecho |
|---|---|---|
| M-055 | Reintentos con espera exponencial y fluctuación en todas las llamadas de red | Un solo helper (`lib/net/retry.ts` o el que exista), con límite, cancelación (`AbortSignal`) y solo en errores reintentables; inventario de `fetch` del cliente migrados |
| X-40 | Límites de error por zona | Un fallo en un panel no tumba el chat entero: `ErrorBoundary` por zona con «Reintentar» y su id de error |
| X-41 | Bandeja de salida única | Un solo mecanismo de cola para lo que no se pudo enviar (mensajes, tarjetas de pago, reacciones, lecturas) con idempotencia y reintento al volver la red (incluye M-034) |
| X-42 | Idempotencia en el servidor | Las escrituras que se pueden repetir por un reintento aceptan una clave de idempotencia y no duplican (regalos, solicitudes, tickets, canjes) |
| X-43 | Interruptores y despliegue gradual | Inventario de `lib/flags/rollout.ts`. Cada cambio de comportamiento de este programa entra apagado y se enciende por porcentaje o por lista. Documentar cómo se apaga en caliente |
| M-074 | Monitores y alertas de Railway | Propuesta concreta (qué métrica, umbral, a quién avisa). Configurarlos requiere el sí del operador |
| M-081 | Catálogo único de errores | Comprobar `lib/errors/catalog.ts`; que todos los errores que ve la persona salgan de ahí, con id estable, texto humano en los 4 idiomas y una acción |
| M-082 | Diagnóstico exportable sin secretos | Un botón en Ayuda que copia versión, navegador, estado de la red XMTP, de la sesión y de la sincronización, y los últimos ids de error, sin direcciones completas ni contenido |
| M-083 | `/status` con el estado de Alpha | Comprobar lo que hay; que diga la verdad del servicio y de XMTP |
| M-084 | Contadores anónimos por id de error | Sin identificar a nadie; agregados por día; para priorizar |
| X-44 | Relojes | Todo lo que compara tiempos del cliente con el servidor tolera ±5 min de desfase (sesiones, caducidades, relevo, historias); test con relojes desajustados |
| X-45 | Almacenamiento lleno | IndexedDB lleno o cuota negada: aviso claro, desalojo de lo viejo, nunca una pantalla en blanco |

### Eje M · Mensajería a escala (lo que no es seguridad ni el XMTP propio)

| Id | Mejora | Criterio de hecho |
|---|---|---|
| M-052 | Coste de los commits MLS con 50, 200 y 500 miembros | Medición en staging; límites recomendados por tamaño de grupo |
| M-056 | Vistas previas de enlaces sin filtrar la IP | Comprobar el estado: el servidor obtiene la vista previa y el cliente nunca pide a la web ajena; caché |
| M-057 | Búsqueda local indexada | Comprobar lo que integró la ola 045; índice incremental en un worker; 100k mensajes en < 100 ms |
| X-50 | Paginación del hilo | Cargar por cursor hacia atrás sin saltos de scroll; mantener la posición al recibir mensajes nuevos |
| X-51 | Multimedia | Compresión y miniaturas en el cliente antes de cifrar y subir; carga progresiva; reintento de subidas cortadas por trozos (`lib/errors/chunk-recovery.ts`) |
| X-52 | Métricas de entrega | Tiempo de envío a «enviado» y a «entregado» por percentil, sin contenido ni identidades; base para ver regresiones |
| M-060 | SFU para llamadas de grupo (🧑‍⚖️) | Propuesta con coste y opciones; sin construir hasta decidir |

### Eje P · Pagos y wallet (experiencia; Aztec en modo seguro)

Todo con tests en el arnés de testnet (`r8-two-browser`, `scripts/aztec/setup-testnet.mjs`). Nada de transacciones en Alpha sin el operador. Nada de `keys.ts`, `passkey.ts` ni derivación.

- M-025 proving en un worker en todos los flujos;
- M-026 objetivos de tiempo por gama;
- M-027 Wake Lock durante todo el pago;
- M-028 centro de estado de la wallet;
- M-029 `preflight()` único;
- M-030 reconciliación de pendientes en otro dispositivo;
- M-033 «probablemente pagada» con confirmación;
- M-034 bandeja de salida de la tarjeta (con X-41);
- M-035 aviso «esta persona no ha verificado su identidad»;
- M-036 aviso cuando un @usuario cambia de dueño;
- M-037 Fee Juice en el primer pago recibido;
- M-038 guía del par;
- M-039 importes en moneda local, informativos;
- M-040 etiquetas legibles;
- M-043 y M-044 comisión media y estimación antes de probar.

Criterio común: el flujo de pago completo en testnet en verde, con su tiempo medido. Ningún texto promete el nivel 2 (pago entre personas independientes) antes de PROTOCOLO_MAESTRO §12.

### Eje O · Onboarding, cuentas y crecimiento (sin abrir la beta: eso lo decide el operador)

| Id | Mejora | Criterio de hecho |
|---|---|---|
| M-045 | Onboarding en 3 pantallas para quien llega por invitación | Tiempo hasta el primer mensaje medido en el arnés; saltable; 4 idiomas |
| M-046 | Passkey en un toque antes del 31-12 | Solo la interfaz sobre la API existente (sin tocar `passkey.ts`); prueba de punta a punta con M-070 |
| M-047 | Recuperación guiada con un dispositivo enlazado | Pasos claros; qué se recupera y qué no |
| M-048 | Explicar Alpha y sus riesgos en una línea | Sin muros de texto; enlace a más |
| M-049 | Invitaciones con caducidad y uso único visibles | La persona ve qué invitaciones tiene, cuándo caducan y quién las usó |
| M-067 | Aviso de sesión en un dispositivo nuevo | Notificación en los otros dispositivos al vincular uno, con «No fui yo» que lleva a revocar |
| M-070 | Cierre de la entrada con wallet el 31-12 probado de punta a punta | Test del flujo antes y después de `ETHEREUM_ACCESS_UNTIL`, sin cambiar la fecha |
| X-60 | Instalar como app (PWA) | Invitación a instalar en el momento justo (tras el primer chat, no al entrar); iOS con instrucciones |
| X-61 | Compartir Ledger Chat | Enlace de invitación con vista previa cuidada (OG) y sin datos personales en la URL |

### Eje A · Ayuda y soporte que escalan

- M-087 centro de ayuda dentro de la app, con búsqueda;
- M-085 métricas de salud por par;
- M-086 runbook de incidentes de pagos (coordinado con L de la auditoría, que es la dueña de los runbooks: aquí solo el contenido de pagos);
- M-090 encuesta breve tras el primer pago;
- X-70 respuestas guardadas para soporte (panel del operador) y estado del ticket visible para la persona.

### Eje D · CI y experiencia de desarrollo

La seguridad de los workflows (permisos, fijar Actions, `pull_request_target`) es de la auditoría. Aquí solo la velocidad y la fiabilidad.

| Id | Mejora | Criterio de hecho |
|---|---|---|
| X-80 | Los 4 checks obligatorios en minutos | Workflow rápido con Vitest, TypeScript & Lint, Hardhat y Foundry, con caché de dependencias y compilaciones, `concurrency` con `cancel-in-progress` en PR y `paths:` para no correr contratos cuando no se tocan. Medición: tiempo del PR a «checks en verde», antes/después |
| X-81 | Menos ejecuciones por push | Inventario de los 33 workflows: cuáles corren en cada push y deberían ir por `paths:`, por horario o a mano |
| X-82 | Tests inestables | Detectar los que fallan a veces (reintentos en CI con informe) y arreglarlos o ponerlos en cuarentena con un issue |
| X-83 | Fragmentar Vitest | `--shard` en CI cuando el tiempo pase de un umbral |
| X-84 | Desarrollo desde Linux | CLAUDE.md §4: hoy `node_modules` es de Windows. Un script `scripts/dev/linux-test.sh` que instala lo mínimo en una carpeta aparte y corre Vitest dirigido, como se hace en las sesiones en la nube |
| M-079 | Retirar las rutas heredadas sin uso | Comprobar cuáles quedan; 410 con test (coordinado con la auditoría si alguna tiene riesgo) |
| M-080 | Vulnerabilidades de dependencias | Carril compartido: la auditoría decide el riesgo (G-K.1) y este programa hace las subidas que no rompen, una por PR, con sus tests |

### Eje Q · Cripto-agilidad y post-cuántico (documentos y estructura, sin cambiar primitivas)

- M-091 respuesta a BN254 por flujo;
- M-093 capa de primitivas intercambiables (R16): diseño y propuesta;
- M-094 seguimiento del testnet PQ de Aztec y del objetivo de 2027;
- M-095 plan de retirada y redepósito en cada actualización mayor de Aztec;
- M-098 notas de migración del SDK de Aztec revisadas.

Revisar la seguridad de cualquier primitiva es de la auditoría (G-G). Aquí solo documentos, estructura y planes.

### Eje N · Accesibilidad e idiomas en lo que este programa construye

Todo lo nuevo de este programa:
- cumple WCAG 2.2 AA (foco, etiquetas, contraste, objetivos de 24×24, movimiento reducido);
- sale en los 4 idiomas;
- se prueba con axe en el test del componente.

La revisión de toda la app es de la auditoría (J.2-11).

---

## 6. Cómo priorizar

Puntuación de cada mejora:

> **(Impacto × Alcance × Urgencia) ÷ (Esfuerzo × Riesgo)**

Cada factor va de 1 a 5:
- **Impacto:** cuánto mejora la experiencia o la estabilidad.
- **Alcance:** a cuántas personas toca.
- **Urgencia:** ¿bloquea un escalón o a otro programa?
- **Esfuerzo:** sesiones que necesita.
- **Riesgo:** cuánto puede romper; las que tocan `LedgerChatV2.tsx`, pagos o la base de datos puntúan alto.

**Orden de partida** (ajústalo con la verificación 3.3):
1. X-01 traducciones por fragmentos (desbloquea a los tres programas).
2. X-03 completar la plantilla de PR existente.
3. X-80 los 4 checks obligatorios en minutos (desbloquea fusiones sin saltarse reglas).
4. Línea base de rendimiento (Eje R).
5. X-20 inventario de estado en proceso.
6. M-055 reintentos únicos.
7. X-40 límites de error por zona.
8. M-081 catálogo de errores (verificar y completar).
9. M-014 Aztec fuera del bundle de `/chat`.
10. M-013 primera zona fuera de `LedgerChatV2.tsx`.
11. X-22 consultas e índices en el sandbox.
12. X-41 bandeja de salida única.
13. M-012 ventana en la lista.
14. M-015 presupuesto de bundle en CI.
15. X-21 tres réplicas en el sandbox.
16. M-075 prueba de carga de 10k.
17. X-29 modelo de capacidad y coste.
18. M-045 onboarding por invitación.
19. M-067 aviso de dispositivo nuevo.
20. M-082 diagnóstico exportable.

Después, el resto por puntuación.

---

## 7. Método por mejora

1. **Comprobar** el estado en el código (3.3) y el carril (Parte 2).
2. **Medir el antes** con el método de `perf/README.md`, o con un test que muestre el problema (para estabilidad), o con números del sandbox (para escala).
3. **Cambio mínimo** que cumpla el criterio, detrás de un interruptor si cambia el comportamiento.
4. **Tests:** el que demuestra la mejora, más los de los flujos que toca. Si toca la interfaz, captura antes/después (`ui-shots`).
5. **Medir el después**, en las mismas condiciones.
6. **PR** `claude/mejora-<id>-<slug>` con la plantilla 9.2. Sin fusionar.
7. **Registro:** estado, PR y números.

**Definición de hecho de una mejora:**
- el criterio se cumple con la medición en el PR;
- tests en verde;
- `check:copy`, `check:patterns` y `check:brand` OK;
- sin supresiones nuevas;
- textos en los 4 idiomas;
- el registro actualizado.

Si la mejora no mejora el número, el PR se cierra y el registro dice por qué. También eso es un resultado.

---

## 8. Lo que no se hace

- Nada del carril de la auditoría ni de las olas (Parte 2).
- Ni `config.toml`, ni `fly.toml`, ni `infra/xmtp-backend/`.
- Cambiar variables, réplicas, servicios, secretos ni reglas sin el sí del operador. Las mejoras de escala se prueban en un sandbox y se proponen.
- Optimizar quitando una comprobación de seguridad, un límite de tasa o un tope.
- Reescrituras grandes de una vez. Todo por pasos que se puedan revertir.
- Dependencias nuevas sin justificar el peso (bytes en el bundle) y el mantenimiento.
- Anunciar una mejora antes de cumplir su criterio.
- Fusionar.

---

## 9. Plantillas

### 9.1 `docs/plan/MEJORAS/REGISTRO.md`

```markdown
# Registro del programa de mejoras (desde el 23-dic-2026)

| Id | Mejora | Eje | Estado en el código (fecha) | Puntuación | Estado | PR | Antes | Después |
|----|--------|-----|-----------------------------|------------|--------|----|-------|---------|
| X-01 | Traducciones por fragmentos | X | pendiente (23-dic) | 5×5×5/(2×2)=31 | en curso | | conflictos i18n/semana: … | |
```

Estados: pendiente · ya hecha (commit) · parcial (qué falta) · en curso · PR abierto · fusionado · descartada (por qué) · carril de otro programa · espera decisión del operador.

### 9.2 Cuerpo de cada PR

```markdown
## <Id> · <mejora>
**Motivo:** qué problema hay hoy (con el número de antes).
**Cambio:** qué hace este PR y por qué esta opción.
**Medición:** antes → después (método, dispositivo, red).
**Tests:** nuevos y los de los flujos que toca.
**Interruptor:** nombre y estado por defecto (si cambia el comportamiento).
**Carril:** comprobado que no es de la auditoría ni de las olas; PR abiertos que tocan los mismos ficheros: ninguno / #…
**No verificado:** …
```

### 9.3 Mensaje de cierre al operador

```text
Mejoras · sesión N
PR abiertos: #… (Id, qué mejora y el número), #… (…).
Medido: … (lo más importante antes → después).
Necesito que decidas: … (o «nada»).
Siguiente: <Id>.
```

---

## 10. Primera orden concreta (sesión 1)

1. Crea `docs/plan/MEJORAS/REGISTRO.md` y rellénalo con las mejoras de la Parte 5 y su estado verificado (3.3). Usa un subagente para el barrido de solo lectura.
2. X-01 traducciones por fragmentos, con su test.
3. X-03 completar la plantilla de PR existente.
4. X-80: mide el tiempo actual hasta «checks en verde» y propón el workflow rápido.
5. Línea base de rendimiento en `perf/baseline-2026-12-23.json`.
6. Cierra como dice 3.4.

El programa sigue mientras queden mejoras con puntuación y presupuesto. Cuando la lista se agote:
- vuelve a medir la línea base;
- busca las tres peores cifras;
- conviértelas en mejoras nuevas X-xx.
