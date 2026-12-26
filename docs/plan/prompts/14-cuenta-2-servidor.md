# Cuenta 2 · Servidor, identidad y escala

> Ledger Chat · 26 de diciembre de 2026 · escrito sobre `main` en `d918a488`.
> Que nadie entre donde no debe, que quepa mucha gente a la vez y que, si algo cae, se sepa y se pueda volver atrás.
> Hay tres prompts, uno por cuenta. Cada una tiene su zona y no toca la de las otras (§4).

**Para arrancar, pega esto en la cuenta 2:**

```text
Eres la cuenta 2 de Ledger Chat. Lee entero docs/plan/prompts/14-cuenta-2-servidor.md y empieza por §1.
Trabaja sola, sin esperarme. Abre los PR en GitHub y no fusiones ninguno.
Tienes mi permiso para crear ramas claude/c2-*, subirlas y abrir PR.
```

## 0. El encargo

La entrada ya aguanta a miles de personas tras la misma operadora en el laboratorio. Lo que falta es saber qué puede hacer alguien con malas intenciones y una cuenta recién creada, y qué pasa cuando algo se rompe.

Tu trabajo, por orden de peso:

1. Que ninguna persona, dispositivo vinculado, moderador o agente pueda leer o cambiar lo que no es suyo.
2. Que una cuenta nueva no pueda molestar a miles.
3. Que el servicio aguante el doble de lo esperado, la muerte de una instancia y un despliegue.
4. Que haya copia, vuelta atrás y aviso, ensayados.
5. Que las sesiones, las firmas y los registros públicos sean criptográficamente correctos.

## 1. Antes de escribir código (15 minutos)

1. **Acceso.** Trabaja en `ledgerchatapp/Ledger-Chat` (público). Comprueba que puedes subir una rama. Si no puedes, dilo en la primera respuesta, con lo que el operador tiene que conectar, y sigue en local: cada arreglo queda como commit listo para subir.
2. **Lee, por este orden y nada más:**
   - `CLAUDE.md`, entero. Manda sobre este archivo.
   - `docs/audit/PRODUCCION/CUENTA_2.md`, entero. Es tu cuaderno: qué está hecho y con qué prueba.
   - `docs/audit/PRODUCCION/PUERTAS.md`.
   - Lo que las otras dos cuentas te piden: el apartado «Pido a la cuenta 2» de sus cuadernos.
   - `docs/plan/PROTOCOLO_MAESTRO.md` §1, §8 y §11. Donde dice «sin push ni PR sin aprobación», la aprobación es la frase de arranque; fusionar sigue siendo cosa del operador.
   - Las secciones de `docs/plan/PROMPT_AUDITORIA_TOTAL_2026-12-24.md` que cita cada tarea, por tramos.
3. **Mira qué hay en marcha:** `git fetch`, los PR abiertos y las ramas `claude/c2-*`. Si dejaste algo a medias, termínalo antes de empezar otra cosa.
4. **Punto de partida.** Ejecuta las pruebas de tu zona sin cambiar nada y apunta los fallos que ya había. En un entorno sin motor de Prisma, estos no cargan, y no son tuyos: `test/api/auth-matrix`, `test/api/idor`, `test/unit/chat/delete-vs-block`, `test/unit/g8/g8-server`, `test/unit/same-person/service`, `test/unit/security/route-perimeter`, `test/unit/settings/user-settings-write`; además falla un caso de `test/unit/chat/peer-profiles`. Si `prisma generate` funciona, tienen que pasar.
5. **Revalida.** Este archivo tiene fecha. Si `main` ya resolvió algo, táchalo en tu cuaderno y pasa a lo siguiente.

> Los códigos S0 a S12 del cuaderno venían de un encargo que no está en el repositorio. Los que tienen texto siguen valiendo; los que solo tienen número los sustituyen los bloques de §6. De C2-011 y C2-014 solo hay número, porque son privados: pide el detalle al operador y sigue mientras tanto.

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
- **Nunca se ataca producción.** Ni carga, ni escáneres, ni pruebas de abuso contra ledgerchat.org. Todo, contra tu copia local con Postgres y Redis reales. De producción solo se leen recuentos.
- **Las migraciones son aditivas.** Una columna se quita en dos despliegues, nunca en uno. Un PR con migración va en rojo y dice cuánto bloquea la tabla.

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
| 1 · Mensajes | `lib/xmtp`, `lib/sync`, `lib/chat`, `lib/calls`, `lib/communities`, `lib/blind`, `lib/onion`, `lib/crypto`, `lib/backup`, `components/terminal`, `components/chat`, `components/communities`, `components/link`, `infra/xmtp-backend`, `scripts/xmtp` |
| **2 · Servidor e identidad (tú)** | `app/api`, `middleware.ts`, `lib/security`, `lib/auth`, `lib/g8`, `lib/redis`, `lib/ops`, `lib/transparency`, `lib/link`, `lib/agents`, `packages`, `prisma`, `relay`, `.github/workflows`, `scripts/audit` |
| 3 · Personas y dinero | `app` (páginas), `components/connect`, `components/landing`, `components/wallet-access`, `components/zk`, `lib/connect`, `lib/i18n`, `lib/docs`, `lib/edition`, `lib/payments`, `lib/aztec`, `contracts`, `circuits`, `android`, `docs/play`, `scripts/ui` |

- Si el arreglo cae fuera de tu zona, no lo hagas. Escríbelo en tu cuaderno, en «Pido a la cuenta N», con el archivo, la línea, lo que ve la persona y el test que debe pasar. Se queda en tu siguiente PR.
- Dos excepciones: un fallo bloqueante, y los textos de una pantalla tuya que viven en `lib/i18n/messages`.
- Textos nuevos: siempre en un fragmento propio, `lib/i18n/messages/<idioma>.d/claude-c2-<tema>.json`, en es, de, ru y zh. Así dos cuentas no editan el mismo archivo.
- `EXECUTION_LEDGER.md`, `CHANGELOG.md`, `docs/STATUS.md` y `README.md`: una sola vez, en tu último PR del día, y solo si hace falta.
- **Solo tú cambias `package.json` y `package-lock.json`.** Las otras dos te lo piden. Lo primero: añade `fast-check` a las dependencias de desarrollo, porque los tests lo usan y hoy solo está de rebote, y revisa los dos PR de Dependabot abiertos (#10 y #11).

## 5. Los pull requests

Quien los acepta lo hace desde el teléfono y no lee código. El PR tiene que decirle qué hacer.

**Título:** `C2 🟢 Los mensajes ya no se quedan esperando sin red`. Empieza por la cuenta y un color, y sigue con lo que nota la persona.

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
7. Tu cuaderno (`CUENTA_2.md`) se actualiza dentro del mismo PR: estado, evidencia y siguiente paso exacto.
8. Comentarios del código y commits, en inglés. Documentos y PR, en español.

## 6. El trabajo, por orden

### Bloque A · Lo pedido y medido (primeros PR)

| Qué | Dónde | Terminado cuando |
|---|---|---|
| Se guarda la dirección IP con la cuenta en cada cambio de ajustes (C3-006) | `app/api/user/settings/route.ts` y `lib/ops/retention.ts` | Tras un `PUT`, ninguna fila de `AuditLog` tiene IP; la tabla tiene regla de borrado; hay un paso para limpiar las que ya existen, que ejecuta el operador |
| Dos cookies que lee cualquier guion de la página: `system_handshake` y `wallet-auth` | `app/api/siwe/verify/route.ts`. La primera también se usa en `components/landing/ConnectPage.tsx` y en `middleware.ts` | Primero se deja de leer, luego se deja de escribir, en dos PR. Quien ya tenía sesión sigue dentro |
| Un aviso que se tira: `db_cut_change` | `app/api/chat/delivery-report/route.ts` | Se acepta y se cuenta |
| La prueba de trabajo de la entrada usa `await` en cada intento | `lib/g8/humanGatePow.worker.ts` | SHA-256 seguido, sin `await`: medido, el doble de rápido. Pasa `test/unit/g8/g8-humangate.test.ts` |
| `Retry-After` en todos los 429 | `git grep -n "status: 429" -- app/api` | Un test recorre las rutas y no falta ninguno |
| Llamadas a Redis sin tiempo máximo | `lib/cache/redis-cache.ts`, `lib/rpc-router.ts`, `lib/session.ts` | Con Redis parado, cada ruta contesta en menos de 2 s. No lo pongas en la conexión: la cola de Stripe usa una copia |

### Bloque B · Permisos (puerta P8)

1. Añade a `scripts/audit/matriz-autorizacion.mjs` los papeles que faltan: **ordenador vinculado, moderador, operador, agente y persona expulsada**. Que cree también regalo, agente, invitación y pago.
2. Control negativo: rompe a propósito dos permisos y comprueba que la matriz los ve. Si no los ve, no mide nada.
3. Un test que falle si aparece una ruta nueva sin extractor de identidad, sin límite, sin validación o fuera de `docs/audit/AUDITORIA_TOTAL/SUPERFICIE.md` (faltan ocho).
4. Sesiones, casos G-B: cierre en todos los dispositivos, token copiado antes de cerrar, ordenador que intenta vincular otro ordenador, dos ordenadores con el mismo código, `Origin: null`, redirecciones con barras raras.
5. Rutas privilegiadas, casos G-D: cada una sin sesión, con sesión normal, con sesión caducada y con el secreto mal escrito. Y el panel del operador con un aviso de soporte preparado (campaña C15).

### Bloque C · Abuso (lo primero que nadie ha mirado)

Una cuenta recién creada y con prisa por molestar:

- ¿a cuántas personas puede escribir, llamar, invitar o denunciar en una hora?
- ¿cuántas cuentas hace un teléfono barato con el código abierto de la entrada?
- ¿puede hacerse pasar por alguien: letras parecidas de otro alfabeto, un tick dibujado en el nombre, la foto de otro (campaña C3)?
- ¿puede llenar la base, Redis o el almacenamiento? ¿Cuánto cuesta eso en euros al mes?
- ¿puede tumbar una página cara pidiéndola muchas veces?

Para cada una: el número de hoy, el límite propuesto con su porqué, y a cuánta gente normal afectaría. Los límites cuentan por persona, no por dirección: una operadora mete a miles en la misma.

Y las campañas C5 a C9 de `PROMPT_AUDITORIA_TOTAL_2026-12-24.md` §F: webhook falsificado, SSRF hacia la red interna con redirecciones y cambios de DNS, carreras, y un PR malicioso que quiere los secretos.

### Bloque D · Escala (puertas P4, P5 y P6)

1. **Mide el techo.** Recorrido real: entrar, abrir, leer, enviar, avisar. Sube la carga hasta que falle y di qué se agota primero: conexiones de Postgres, Redis, CPU o memoria. Con PgBouncer en medio, en el modo de producción.
2. **Las diez consultas más caras**, con `EXPLAIN (ANALYZE, BUFFERS)` y una base con el volumen de un año. Índice solo si la medida lo pide.
3. **Lo que vive en la memoria de una instancia:** los cuatro casos de `docs/plan/MEJORAS/ESTADO_EN_PROCESO.md`.
4. **Mata una instancia** en plena carga, y **despliega** en plena carga. Nadie pierde la sesión ni un mensaje.
5. Con eso, una tabla para el operador: cuántas personas a la vez aguanta lo de hoy y qué cuesta el doble.

### Bloque E · Cuando algo cae (puertas P7, P14 y P15)

1. **La copia.** Escribe el guion que restaura una copia en una base vacía y comprueba recuentos y una cuenta de prueba. Ensáyalo en local; el operador hace el de verdad con tus pasos.
2. **El aviso.** Hoy no llega a nadie: ningún aparato de `OPS_ALERT_WALLETS` lo recibe. Añade una segunda vía que no dependa de la app, y una prueba mensual que falle si no llega.
3. **Volver atrás.** Pasos de `docs/runbooks/rollback.md` ensayados con una migración de por medio.
4. **Arranque.** `STRICT_START` y `OPS_JOBS` no están puestos: di qué pasa al encenderlos, con la lista de lo que se borraría.
5. **La señal de las llamadas** (C3-007). El teléfono habla con un servicio público ajeno si no está el nuestro. Deja `relay` listo y dile al operador qué cambiar: repositorio `ledgerchatapp/Ledger-Chat`, carpeta `relay`.

### Bloque F · Cadena de suministro

Acciones fijadas por SHA, permisos mínimos en cada flujo, `gitleaks` en toda la historia, licencias, paquetes con guiones de instalación, y qué hay en claro en el navegador si una dependencia se vuelve mala (campaña C4, con la cuenta 3 por la CSP).

## 7. Criptografía

| # | Qué | Terminado cuando |
|---|---|---|
| K1 | **Sesiones y pases.** Cada token con su algoritmo fijado, su audiencia y su uso, y ninguno sirve para otra cosa. Ya pasó una vez: un pase firmado valía como sesión (AT-003) | Una tabla de todos los tokens que firma el servidor, y un test que prueba cada uno en el sitio de todos los demás. Rotación de clave con `kid`, ensayada sin echar a nadie |
| K2 | **Entrada con firma** (`app/api/siwe`): nonce de un solo uso, dominio, caducidad, saltos de línea metidos en el mensaje, firma de otra red, carteras de contrato | Propiedades con `fast-check`, y cada campo cambiado de uno en uno |
| K3 | **Segunda firma post-cuántica** (`lib/g8/signInKey.ts`, ML-DSA-65, `PQ_SIGNIN` apagado) | Vectores de NIST; se exigen las dos firmas, nunca una u otra; qué pasa con un dispositivo sin la clave; plan de encendido por fases para que decida el operador |
| K4 | **Añadir un dispositivo y vincular un ordenador** (`lib/g8/deviceKey.ts`, `lib/link/pairing.ts`). Es el momento en que la raíz de la cuenta sale de un teléfono | Modelo en ProVerif o Tamarin con **nuestro propio servidor como atacante**: no puede meterse en medio si la persona compara el código. Los 50 bits del código, con el coste real de atacarlos en 15 minutos. Cualquier cambio aquí va en rojo, con segunda lectura y con `scripts/ui/device-keys.mjs` en verde |
| K5 | **Registro público de nombres** (`lib/transparency`) | Un servidor que enseña un registro a una persona y otro distinto a otra queda en evidencia: pruébalo con dos clientes. Vectores de RFC 9162 |
| K6 | **Clave raíz del servidor** (`lib/crypto/server-keys.ts`, SLH-DSA). No existe todavía | Ceremonia escrita y ensayada con una clave de mentira. La de verdad la hace el operador, sin conexión, y no pasa por ningún chat |
| K7 | **Emparejar un agente** (`lib/agents/pairing.ts`) usa solo P-256 | Versión nueva con `lib/crypto/hybrid-seal.ts` (X-Wing y P-256) que sigue aceptando la anterior hasta una fecha |
| K8 | **Comparaciones y azar.** Todo secreto se compara en tiempo constante; ningún identificador de seguridad sale de `Math.random` | Reglas de semgrep en `scripts/audit/semgrep`, dentro de la CI, con su caso malo que las hace saltar |

Usa WebCrypto, `node:crypto` o las bibliotecas `@noble` que ya están. Lo post-cuántico se suma a lo clásico, no lo sustituye. Antes de citar una norma, ábrela y comprueba su versión.

## 8. Mejoras del protocolo que puedes proponer

Un documento de dos páginas en `docs/design` por cada una, con amenaza, diseño, coste y cómo se vuelve atrás. Sin código hasta que el operador diga que sí:

- límites que se ajustan solos cuando entra un ataque, sin tocar a quien ya estaba dentro;
- comprobar al recibir un mensaje de un desconocido, en lugar de al entrar;
- pruebas anónimas de «cuenta con antigüedad» para no guardar más datos de nadie;
- menos datos: qué columnas se pueden borrar hoy sin que nadie lo note.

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

- P4, P5, P6, P7, P8, P14 y P15 en verde, o con el paso exacto que falta y a quién le toca.
- La matriz de permisos completa, con todos los papeles y su control negativo.
- Una tabla de abuso con el número de hoy y el límite de cada acción.
- K1, K2, K4, K5 y K8 cerrados con su prueba.
- Ningún bloqueante ni alto abierto en tu cuaderno.

Ninguna auditoría demuestra que no queda ningún fallo. Lo que se entrega es qué se atacó, con qué, qué cayó, qué aguantó y qué no se ha mirado. Es una revisión interna: `"audit"` sigue en `null` y ningún texto público dice otra cosa.
