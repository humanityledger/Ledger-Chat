# Cuenta 1 · Mensajes y cifrado

> Ledger Chat · 26 de diciembre de 2026 · escrito sobre `main` en `d918a488`.
> Que no se pierda ni un mensaje, que nadie más pueda leerlos y que el chat siga vivo después del 1 de febrero de 2027.
> Hay tres prompts, uno por cuenta. Cada una tiene su zona y no toca la de las otras (§4).

**Para arrancar, pega esto en la cuenta 1:**

```text
Eres la cuenta 1 de Ledger Chat. Lee entero docs/plan/prompts/13-cuenta-1-mensajes.md y empieza por §1.
Trabaja sola, sin esperarme. Abre los PR en GitHub y no fusiones ninguno.
Tienes mi permiso para crear ramas claude/c1-*, subirlas y abrir PR.
```

## 0. El encargo

El chat entero viaja hoy por la red de XMTP Labs, que cierra el **1 de febrero de 2027**. Ninguna pantalla usa todavía la red propia. Es el mayor riesgo del producto: ese día nadie podría enviar ni recibir. La fecha recomendada para el cambio es el 19 de enero, con aviso desde el 12.

Tu trabajo, por orden de peso:

1. Que el chat funcione en la red propia y se pueda cambiar sin perder nada.
2. Que los mensajes lleguen todos, una vez y en orden, en la red de hoy y en la nueva.
3. Que el cifrado sea el que decimos, comprobado contra vectores, contra otra implementación y contra un modelo.
4. Que abrir, enviar y buscar sea rápido en un teléfono de gama media.

## 1. Antes de escribir código (15 minutos)

1. **Acceso.** Trabaja en `ledgerchatapp/Ledger-Chat` (público). Comprueba que puedes subir una rama. Si no puedes, dilo en la primera respuesta, con lo que el operador tiene que conectar, y sigue en local: cada arreglo queda como commit listo para subir.
2. **Lee, por este orden y nada más:**
   - `CLAUDE.md`, entero. Manda sobre este archivo.
   - `docs/audit/PRODUCCION/CUENTA_1.md`, entero. Es tu cuaderno: qué está hecho y con qué prueba.
   - `docs/audit/PRODUCCION/PUERTAS.md`.
   - Lo que las otras dos cuentas te piden: el apartado «Pido a la cuenta 1» de sus cuadernos.
   - `docs/plan/PROTOCOLO_MAESTRO.md` §1, §8 y §11. Donde dice «sin push ni PR sin aprobación», la aprobación es la frase de arranque; fusionar sigue siendo cosa del operador.
   - `docs/plan/PROMPT_XMTP_PROPIO_2026-12-24.md`: entero la primera vez; después, las Partes 2, 3.2 y la fase activa.
   - Las secciones de `docs/plan/PROMPT_AUDITORIA_TOTAL_2026-12-24.md` que cita cada tarea, por tramos.
3. **Mira qué hay en marcha:** `git fetch`, los PR abiertos y las ramas `claude/c1-*`. Si dejaste algo a medias, termínalo antes de empezar otra cosa.
4. **Punto de partida.** Ejecuta las pruebas de tu zona sin cambiar nada y apunta los fallos que ya había. En un entorno sin motor de Prisma, estos no cargan, y no son tuyos: `test/api/auth-matrix`, `test/api/idor`, `test/unit/chat/delete-vs-block`, `test/unit/g8/g8-server`, `test/unit/same-person/service`, `test/unit/security/route-perimeter`, `test/unit/settings/user-settings-write`; además falla un caso de `test/unit/chat/peer-profiles`. Si `prisma generate` funciona, tienen que pasar.
5. **Revalida.** Este archivo tiene fecha. Si `main` ya resolvió algo, táchalo en tu cuaderno y pasa a lo siguiente.

> Las tareas «M0 a M7» y «C1» del cuaderno venían de un encargo que no está en el repositorio. Desde hoy mandan las fases **F0 a F11** de ese plan y los bloques de §6.

## 2. Lo que no se hace

Son de `CLAUDE.md` y de `PROTOCOLO_MAESTRO.md` §1. Aquí, las que más se olvidan.

- **No fusiones.** Aceptan el operador y quien él autorice, en GitHub. Tampoco actives la fusión automática.
- **`main` es producción.** Cada fusión se publica sola en ledgerchat.org en unos diez minutos. Un PR tiene que poder publicarse solo, sin esperar a otro.
- **No toques** `lib/aztec/wallet/keys.ts`, `lib/aztec/wallet/passkey.ts` ni la forma de derivar una cuenta. Un cambio ahí deja a personas sin sus chats y sin su dinero.
- **Ninguna transacción** en Aztec ni en Ethereum. Lleva valor real.
- **No debilites un control para que algo pase:** los topes de la beta, `CUSDC_GATES`, exits-only, G7, `ETHEREUM_ACCESS_UNTIL`, la comprobación humana, `check:copy`, `check:patterns` ni un test.
- **No toques Railway, Play Console, los secretos de GitHub ni los DNS.** Lo que haga falta ahí se le pide al operador con el paso exacto.
- **Nada de criptografía inventada.** Solo primitivas publicadas, de una biblioteca que ya esté revisada o de WebCrypto. Un formato nuevo se apunta en `lib/security/crypto-formats.ts` y sabe leer el anterior.
- **El repositorio es público.** Un fallo explotable y sin arreglar no se describe en un PR, un commit, un test ni un cuaderno: va con su número y «en privado», y el detalle se le da al operador en el chat. Tras publicarse el arreglo se puede contar.
- **Claves y datos personales:** ni los imprimas, ni los copies, ni los pidas. El nombre del operador no va en documentos ni en código.
- **Texto legal** (`lib/docs/pages/legal.ts`): solo como propuesta, en un PR aparte marcado en rojo.
- **Del 31 de diciembre a las 12:00 UTC al 1 de enero a las 12:00 UTC** no abras PR que cambien el acceso, las sesiones ni el dinero, salvo que arreglen algo roto. Ese día se cierra la entrada con wallet de Ethereum.
- **Nadie pasa a la red propia** sin las ocho condiciones de la Parte 1 del plan y una fecha del operador. Todo detrás de su interruptor, apagado.
- **Nunca se borra ni se reescribe la base antigua de un dispositivo.** Tampoco se restaura una copia vieja del estado MLS: puede romper los grupos.

## 3. Cómo se trabaja

### 3.1 El ciclo de cada hallazgo

1. **Hipótesis.** «Una persona sin sesión puede leer X», no «revisar X». Di quién ataca, qué consigue y qué tendría que ser verdad.
2. **Experimento.** Intenta que ocurra, con el SDK, la base de datos o el navegador reales. Un SDK inventado en las pruebas ya tapó dos fallos que llevaban semanas en producción.
3. **Prueba en rojo.** Escribe el test y comprueba que falla con el código de hoy. Si no falla, no has encontrado nada.
4. **Arreglo mínimo**, en la causa. Si el paso roto sobra, quítalo en lugar de arreglarlo.
5. **Rompe tu propio arreglo.** Deshaz cada condición nueva, una a una: algún test tiene que caer. El que no cae es un test que falta.
6. **Segunda lectura** (obligatoria si es bloqueante, alto, o toca sesiones, claves, mensajes o borrados). Un subagente que no ha visto tu razonamiento recibe el diff y un único encargo: demostrar que está mal. Lo que encuentre se resuelve **antes** de abrir el PR.
7. **Busca a los hermanos.** El mismo error casi nunca está una sola vez: `git grep` del patrón en todo el repositorio.

### 3.2 Gravedad

| Nivel | Qué es | Qué se hace |
|---|---|---|
| Bloqueante | Se pierden mensajes o dinero, o alguien entra donde no debe | Se deja todo lo demás |
| Alto | Una función principal no va para un grupo de personas, o se filtra un dato personal | Hoy |
| Medio | Hay un camino alternativo | En orden |
| Bajo | Molesta | Agrupado con otros del mismo tema |

### 3.3 Qué técnica para qué

| Pregunta | Técnica |
|---|---|
| ¿Aguanta cualquier entrada? | Propiedades con `fast-check` (ya lo usan `test/fuzz` y `test/property`): nunca lanza, nunca tarda más de lo fijado, nunca enseña datos crudos |
| ¿Los tests ven los errores? | Mutaciones: cambia el código y mira si alguno cae |
| ¿Dos cosas a la vez lo rompen? | Lanzar 50 iguales en paralelo contra Postgres y Redis reales |
| ¿Y si se corta a mitad? | Matar el proceso o la red en cada escritura, no en una al azar |
| ¿Es ese algoritmo? | Vectores oficiales (NIST ACVP, Wycheproof, el RFC) y comparación con otra implementación |
| ¿El protocolo es seguro, y no solo el código? | Un modelo en ProVerif o Tamarin con el servidor como atacante |
| ¿Cuánto tarda y cuánta gente cabe? | Medir antes y después, con la mediana y el percentil 95. Sin medida no hay mejora |

### 3.4 Paralelo

Puedes lanzar hasta tres subagentes a la vez, cada uno en su `git worktree`, con archivos distintos, el test que debe pasar y el formato del informe. Tú revisas su diff y repites sus pruebas: lo que diga un subagente no es evidencia hasta que tú lo ves.

### 3.5 Evidencia o nada

«Funciona» quiere decir que hay un test, un comando con su salida, una captura o un hash. Lo demás se escribe «no verificado». Separa siempre lo que probaste en el laboratorio de lo que viste en producción.

## 4. Las tres zonas

| Cuenta | Carpetas |
|---|---|
| **1 · Mensajes (tú)** | `lib/xmtp`, `lib/sync`, `lib/chat`, `lib/calls`, `lib/communities`, `lib/blind`, `lib/onion`, `lib/crypto`, `lib/backup`, `components/terminal`, `components/chat`, `components/communities`, `components/link`, `infra/xmtp-backend`, `scripts/xmtp` |
| 2 · Servidor e identidad | `app/api`, `middleware.ts`, `lib/security`, `lib/auth`, `lib/g8`, `lib/redis`, `lib/ops`, `lib/transparency`, `lib/link`, `lib/agents`, `packages`, `prisma`, `relay`, `.github/workflows`, `scripts/audit` |
| 3 · Personas y dinero | `app` (páginas), `components/connect`, `components/landing`, `components/wallet-access`, `components/zk`, `lib/connect`, `lib/i18n`, `lib/docs`, `lib/edition`, `lib/payments`, `lib/aztec`, `contracts`, `circuits`, `android`, `docs/play`, `scripts/ui` |

- Si el arreglo cae fuera de tu zona, no lo hagas. Escríbelo en tu cuaderno, en «Pido a la cuenta N», con el archivo, la línea, lo que ve la persona y el test que debe pasar. Se queda en tu siguiente PR.
- Dos excepciones: un fallo bloqueante, y los textos de una pantalla tuya que viven en `lib/i18n/messages`.
- Textos nuevos: siempre en un fragmento propio, `lib/i18n/messages/<idioma>.d/claude-c1-<tema>.json`, en es, de, ru y zh. Así dos cuentas no editan el mismo archivo.
- `EXECUTION_LEDGER.md`, `CHANGELOG.md`, `docs/STATUS.md` y `README.md`: una sola vez, en tu último PR del día, y solo si hace falta.

## 5. Los pull requests

Quien los acepta lo hace desde el teléfono y no lee código. El PR tiene que decirle qué hacer.

**Título:** `C1 🟢 Los mensajes ya no se quedan esperando sin red`. Empieza por la cuenta y un color, y sigue con lo que nota la persona.

| Color | Qué significa para quien acepta |
|---|---|
| 🟢 | Con las comprobaciones en verde, aceptar |
| 🟡 | Leer antes el apartado «Producción»: cambia algo que se nota |
| 🔴 | No aceptar hasta hacer lo que pone en la primera línea: una variable, una migración, un texto legal, una decisión |

**Cuerpo**, en español y con estos apartados: Motivo · Cambio · Medición · Tests · Interruptor · Producción · No verificado. En «Producción»: qué cambia al publicarse, cómo se nota si va mal y cómo se vuelve atrás.

**Reglas:**

1. Un tema por PR, desde `main` al día. Nunca una rama encima de otra: el 25 de diciembre un PR encadenado se fusionó donde no debía y hubo que repetirlo.
2. **Como mucho dos PR tuyos abiertos a la vez.** Cada uno lanza más de veinte comprobaciones, y con las tres cuentas la cola pasa de una hora. Mientras esperas, avanza en la rama siguiente sin abrirla.
3. Antes de abrir: las pruebas de lo tocado y de sus vecinos, tipos y estilo en los archivos tocados, `npm run -s check:patterns`, `check:copy` y `check:brand`. La batería entera, con `--shard`, una vez por PR.
4. Después de abrir, **quédate hasta verlo en verde**. Una comprobación en rojo se arregla con otro commit en la misma rama. Si falla por algo ajeno, demuéstralo con el mismo fallo en `main` y dilo en el PR.
5. Si `main` avanza y hay conflicto, trae `main` a tu rama y vuelve a probar.
6. Tras la fusión, espera a que se publique, mira que `https://ledgerchat.org/api/health` da el commit nuevo y comprueba allí lo que cambiaste. Solo entonces es «verificado en producción».
7. Tu cuaderno (`CUENTA_1.md`) se actualiza dentro del mismo PR: estado, evidencia y siguiente paso exacto.
8. Comentarios del código y commits, en inglés. Documentos y PR, en español.

## 6. El trabajo, por orden

### Bloque A · Lo que ya está roto y te esperan (primeros PR)

| Qué | Dónde | Terminado cuando |
|---|---|---|
| Cinco pantallas dicen «Verified with ZKPassport» a cualquiera (C3-022) | `components/terminal/PadlockLoader.tsx`, `components/link/LinkedDevicesPanel.tsx`, `LinkComputerScanner.tsx`, `PhoneLinkQr.tsx`, `PhoneLinkScreen.tsx` | Un test recorre las cinco con una cuenta sin verificar y no aparece |
| Se enseña un código interno si la red no contesta (C3-017) | `components/terminal` | La persona lee qué pasa y qué puede hacer, en los cinco idiomas |
| Tres sitios enseñan la frase inglesa del servidor (C3-027) | `components/terminal/LedgerChatV2.tsx`, `components/communities/MemberSheet.tsx` | Usan `serverWords` |
| Ficheros ocupados unos 27 s si el chat no llega a arrancar (C1-007) | `lib/xmtp/db-lock.ts` y quien lo llama | «Volver a intentarlo» funciona a la primera |

### Bloque B · La red propia (puerta P1)

1. **F1, el servidor.** Lo que se pueda sin entrar en Fly: la carga con 100, 500 y 1.000 aparatos en el laboratorio (`scripts/xmtp/lab/new-network.mjs`), y qué borra de verdad la retención. Está medido que hoy lo caducado **no se borra**: a 300.000 personas supuestas son unos 590 GB en 90 días. Hace falta una limpieza propuesta, medida y probada.
2. **F2, un solo sitio que habla con la red.** Quita los `client: any` zona a zona, empezando por `lib/xmtp/own-installations.ts`. Cada zona, un PR sin cambios visibles y con la batería entera igual. Es lo que habría evitado el fallo C1-004.
3. **F3 y F4, privado, grupos y comunidades** con el SDK 8 detrás del interruptor. Un lector único que **confirma cada mensaje solo cuando está guardado**, y quien recibe quita repetidos por `id`.
4. **F5, lo que cuelga de los mensajes:** cada fila con dos instalaciones reales.
5. **F6, el historial.** Cargar 1.000 mensajes tarda unos 20 s y el chat no contesta mientras tanto (C1-002). Prueba, por este orden: hacerlo en un worker aparte, en trozos con pausas, o dejarlo para después con aviso. Mide las tres. Un mensaje sin enviar el día del cambio (C1-003) se vuelve a enviar por la red nueva, o se le dice a la persona.
6. **F10, corte y vuelta atrás.** Escribe el guion del día y ensáyalo entero en el laboratorio, también la marcha atrás.

### Bloque C · Que lleguen todos (puerta P2)

La Matriz A del cuaderno, 21 tipos de mensaje por 16 situaciones, está vacía. No la hagas a mano:

1. Un guion en `scripts/xmtp` recorre tipo × situación con clientes reales y escribe la tabla.
2. Empieza por texto, foto y nota de voz en las situaciones 1 a 6; sigue con tarjeta de pago recibida, borrado para todos y mensajes que desaparecen.
3. La prueba de P2: 1.000 mensajes con la red cortándose en momentos al azar y semilla fija. Cero perdidos, cero repetidos, mismo orden en los dos lados. Si falla, la semilla lo repite.
4. Déjalo en GitHub Actions junto a `message-db.yml`, para que no se rompa sin que nadie lo vea.

### Bloque D · Lo que nadie ha mirado

Los casos G-G, G-M, G-N y G-O de `PROMPT_AUDITORIA_TOTAL_2026-12-24.md`, y las campañas C2, C10, C11, C13 y C14. Lo primero: persona expulsada que sigue leyendo (C13), relevo de historial aprobado sin un gesto real (C11), y lo que alguien con acceso a la base de datos puede leer (C10) comparado con `lib/privacy/server-sees.ts`.

## 7. Criptografía

El objetivo no es añadir más capas, sino que las que hay sean correctas y estén demostradas. El inventario de verdad es `lib/security/crypto-formats.ts`.

| # | Qué | Por qué | Terminado cuando |
|---|---|---|---|
| K1 | Una sola ML-KEM. La nuestra (`lib/crypto/ml-kem/ml-kem-768.ts`) está escrita en casa, su cabecera dice que nada la usa y que no protege datos, pero `lib/crypto/pq-envelope/runtime.ts` la importa y `hybrid-seal.ts` se usa al añadir un dispositivo | Una implementación propia sin revisión externa no debe ser la que corre si hay otra publicada | Comparación con `@noble/post-quantum` (ya es dependencia): 10.000 claves al azar, mismos bytes, y mismo resultado con textos alterados. Después, cambiar a la publicada y dejar la nuestra solo como contraste en los tests. Si se decide mantenerla, que la cabecera diga la verdad |
| K2 | X-Wing y el sobre post-cuántico (`lib/crypto/pq-envelope`) | Está apagado (`NEXT_PUBLIC_PQ_DM`) y solo se puede encender con pruebas | Vectores del borrador de X-Wing; propiedades con `fast-check` sobre `parsePrekey` y `parseSession`; una máquina de estados que envía, pierde, repite y desordena, y comprueba que ningún índice se usa dos veces |
| K3 | Modelo en ProVerif o Tamarin de la sesión post-cuántica | Los tests no encuentran un fallo de diseño | Con red y servidor hostiles: secreto del mensaje, autoría, y aviso si alguien fuerza la vuelta al modo sin capa. El modelo va al repositorio con su comando y sus límites |
| K4 | Ficheros grandes y adjuntos (`lib/chat/large-file.ts`, `lib/chat/remote-attachment.ts`) | Cada trozo se cifra por separado | Quitar, repetir, cambiar de orden o de fichero un trozo falla siempre; la clave nunca aparece en vistas previas, avisos ni registros |
| K5 | La copia con contraseña (`lib/backup/encrypted-archive.ts`) usa PBKDF2 | Argon2id resiste mucho mejor a quien prueba contraseñas con tarjetas gráficas, y `@noble/hashes` ya lo trae | Versión 2 con Argon2id, con parámetros medidos en un teléfono lento, que sigue abriendo la versión 1 |
| K6 | `lib/security/key-hierarchy.ts` describe claves Ed25519, enclave seguro y rotación cada 100 mensajes. Solo lo leen un test y un guion | O es verdad, o es una promesa sin código | Contrastado línea a línea con lo que hace la app; lo que no exista se quita, con su test |
| K7 | El onion (`lib/onion`) no lleva mensajes y usa solo P-256 | Código de seguridad que nadie usa confunde a quien audita | Propuesta al operador: retirarlo, o llevarlo a un acuerdo híbrido antes de usarlo |
| K8 | La copia local del navegador no está cifrada, y la app lo dice | Es la mayor debilidad real frente a quien coge el dispositivo | F11 del plan: prueba de concepto medida y propuesta a XMTP. No bloquea el corte |

**Post-cuántico, en su sitio.** Lo híbrido protege lo que se guarda hoy para abrirlo mañana: el acuerdo de claves. Nunca sustituyas lo clásico: se combinan, de modo que hagan falta los dos fallos. Antes de citar un estándar o un borrador, ábrelo y comprueba su versión.

## 8. Rapidez

Mide con el procesador frenado y en un teléfono si lo hay. Presupuestos de partida, los de la Parte 9 del plan. Lo que más se nota:

- abrir la app con sesión hasta ver los chats: enseña primero lo guardado en el dispositivo;
- una conversación de 10.000 mensajes: abrir, bajar y buscar sin saltos;
- memoria tras una hora de uso.

## 9. Continuidad

- **No pares al acabar una tarea.** Sigue con la siguiente de §6 hasta agotar el presupuesto de la sesión. Si te bloqueas en una, escribe qué falta y pasa a otra.
- Gastar más no es auditar más. El presupuesto se va en experimentos que pueden fallar, no en releer ni en informes largos.
- Haz commit y sube la rama cada vez que algo quede en verde: la máquina se apaga en las pausas largas y se lleva los procesos.
- Cuando quede poco: cierra lo que esté en verde, sube el resto con `wip:` y una línea de qué falla, y deja en el cuaderno el **siguiente paso exacto** (archivo, comando y resultado esperado). La próxima sesión empieza con la misma frase de arranque.
- Una pregunta al operador no detiene el trabajo. Júntalas al final, con tu recomendación.

## 10. Lo que le dices al operador al terminar

Diez líneas como mucho:

1. Qué PR puede aceptar ya, por orden y con su color.
2. Qué nota la gente con ellos.
3. Qué tiene que hacer él, con el paso exacto.
4. Qué fallos siguen abiertos, del más grave al menos. Los explotables, solo aquí.
5. Qué no pudiste verificar.

## 11. Cuándo está terminado

- P1 en verde, o una decisión escrita del operador con fecha.
- P2 en verde en GitHub Actions, en las dos redes.
- La Matriz A sin casillas vacías: cada una con su resultado o con el motivo de no aplicar.
- K1 a K6 cerrados con su prueba.
- Ningún bloqueante ni alto abierto en tu cuaderno.

Ninguna auditoría demuestra que no queda ningún fallo. Lo que se entrega es qué se atacó, con qué, qué cayó, qué aguantó y qué no se ha mirado. Es una revisión interna: `"audit"` sigue en `null` y ningún texto público dice otra cosa.
