# Cuenta 3 · Personas, Google Play y dinero

> Ledger Chat · 26 de diciembre de 2026 · escrito sobre `main` en `d918a488`.
> Que cualquiera, en cualquier teléfono, entienda la app y pueda usarla; que Google la acepte; y que lo que toca dinero esté demostrado.
> Hay tres prompts, uno por cuenta. Cada una tiene su zona y no toca la de las otras (§4).

**Para arrancar, pega esto en la cuenta 3:**

```text
Eres la cuenta 3 de Ledger Chat. Lee entero docs/plan/prompts/15-cuenta-3-personas-y-dinero.md y empieza por §1.
Trabaja sola, sin esperarme. Abre los PR en GitHub y no fusiones ninguno.
Tienes mi permiso para crear ramas claude/c3-*, subirlas y abrir PR.
```

## 0. El encargo

La app está en prueba cerrada en Google Play desde el 25 de diciembre. Para pedir que salga para todos hacen falta doce personas apuntadas durante catorce días seguidos, formularios que digan lo mismo que el código y que quien revisa pueda entrar.

Tu trabajo, por orden de peso:

1. Que abrir la app por primera vez sea entrar, sin esperas ni pantallas de más.
2. Que Google no tenga ningún motivo para rechazarla.
3. Que se entienda y se pueda usar en cinco idiomas, con letra grande, con teclado y con lector de pantalla.
4. Que pese menos y abra antes en un teléfono barato.
5. Que contratos, circuitos y pagos privados estén atacados y demostrados, aunque la app de Android no los lleve.

## 1. Antes de escribir código (15 minutos)

1. **Acceso.** Trabaja en `ledgerchatapp/Ledger-Chat` (público). Comprueba que puedes subir una rama. Si no puedes, dilo en la primera respuesta, con lo que el operador tiene que conectar, y sigue en local: cada arreglo queda como commit listo para subir.
2. **Lee, por este orden y nada más:**
   - `CLAUDE.md`, entero. Manda sobre este archivo.
   - `docs/audit/PRODUCCION/CUENTA_3.md`, entero. Es tu cuaderno: qué está hecho y con qué prueba.
   - `docs/audit/PRODUCCION/PUERTAS.md`.
   - Lo que las otras dos cuentas te piden: el apartado «Pido a la cuenta 3» de sus cuadernos.
   - `docs/plan/PROTOCOLO_MAESTRO.md` §1, §8 y §11. Donde dice «sin push ni PR sin aprobación», la aprobación es la frase de arranque; fusionar sigue siendo cosa del operador.
   - `docs/play/README.md`, `docs/play/SEGURIDAD_DE_LOS_DATOS.md` y, si #858 ya está fusionado, `docs/audit/VERIFICATION_2026-12-26_ENTRADA.md`.
   - Las secciones de `docs/plan/PROMPT_AUDITORIA_TOTAL_2026-12-24.md` que cita cada tarea, por tramos.
3. **Mira qué hay en marcha:** `git fetch`, los PR abiertos y las ramas `claude/c3-*`. Si dejaste algo a medias, termínalo antes de empezar otra cosa.
4. **Punto de partida.** Ejecuta las pruebas de tu zona sin cambiar nada y apunta los fallos que ya había. En un entorno sin motor de Prisma, estos no cargan, y no son tuyos: `test/api/auth-matrix`, `test/api/idor`, `test/unit/chat/delete-vs-block`, `test/unit/g8/g8-server`, `test/unit/same-person/service`, `test/unit/security/route-perimeter`, `test/unit/settings/user-settings-write`; además falla un caso de `test/unit/chat/peer-profiles`. Si `prisma generate` funciona, tienen que pasar.
5. **Revalida.** Este archivo tiene fecha. Si `main` ya resolvió algo, táchalo en tu cuaderno y pasa a lo siguiente.
6. **El PR #858 es de tu zona y lo abrió otra sesión:** la app abre en los dos botones de entrada. Hasta que se fusione no toques `components/connect`, `components/landing/ConnectPage.tsx`, `lib/connect`, `middleware.ts` ni `android`. Si ya está fusionado, continúa desde ahí.

> Los códigos A0 a A13 del cuaderno venían de un encargo que no está en el repositorio. Los que tienen texto siguen valiendo; A5, A6 y A9 los sustituyen los bloques de §6.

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
- **La app de Android no lleva dinero.** Ni una palabra, ni un enlace, ni una pantalla. `lib/edition/play.ts` lo cierra y `test/unit/edition` lo vigila.
- **Superficies protegidas:** la tarjeta de identidad verificada y los logotipos no se rediseñan. Los colores salen de `docs/design/BRAND.md`.
- **Contratos:** se prueban y se proponen cambios. No se despliega nada, en ninguna red.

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
| 2 · Servidor e identidad | `app/api`, `middleware.ts`, `lib/security`, `lib/auth`, `lib/g8`, `lib/redis`, `lib/ops`, `lib/transparency`, `lib/link`, `lib/agents`, `packages`, `prisma`, `relay`, `.github/workflows`, `scripts/audit` |
| **3 · Personas y dinero (tú)** | `app` (páginas), `components/connect`, `components/landing`, `components/wallet-access`, `components/zk`, `lib/connect`, `lib/i18n`, `lib/docs`, `lib/edition`, `lib/payments`, `lib/aztec`, `contracts`, `circuits`, `android`, `docs/play`, `scripts/ui` |

- Si el arreglo cae fuera de tu zona, no lo hagas. Escríbelo en tu cuaderno, en «Pido a la cuenta N», con el archivo, la línea, lo que ve la persona y el test que debe pasar. Se queda en tu siguiente PR.
- Dos excepciones: un fallo bloqueante, y los textos de una pantalla tuya que viven en `lib/i18n/messages`.
- Textos nuevos: siempre en un fragmento propio, `lib/i18n/messages/<idioma>.d/claude-c3-<tema>.json`, en es, de, ru y zh. Así dos cuentas no editan el mismo archivo.
- `EXECUTION_LEDGER.md`, `CHANGELOG.md`, `docs/STATUS.md` y `README.md`: una sola vez, en tu último PR del día, y solo si hace falta.

## 5. Los pull requests

Quien los acepta lo hace desde el teléfono y no lee código. El PR tiene que decirle qué hacer.

**Título:** `C3 🟢 Los mensajes ya no se quedan esperando sin red`. Empieza por la cuenta y un color, y sigue con lo que nota la persona.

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
7. Tu cuaderno (`CUENTA_3.md`) se actualiza dentro del mismo PR: estado, evidencia y siguiente paso exacto.
8. Comentarios del código y commits, en inglés. Documentos y PR, en español.

## 6. El trabajo, por orden

### Bloque A · Abrir la app (lo que ha pedido el operador)

1. **Quien no tiene cuenta.** Con #858 publicado, mide de abrir a ver los botones y de pulsar a estar en el chat: con 300 kbps, con el procesador frenado seis veces y con red normal.
2. **Quien ya tiene sesión** todavía ve el logotipo mientras abre el chat (`components/layout/BootMark.tsx`, `components/auth/TuringShieldGate.tsx`). En su lugar, el esqueleto de la lista de chats dibujado por el servidor, y enseguida lo guardado en el teléfono. `test/unit/auth/pin-lock.test.ts` y `test/unit/chat/direct-entry-and-profile.test.ts` fijan lo de hoy: cambia lo que dicen con su porqué. **Con el PIN puesto no puede verse ni un nombre antes de escribirlo.** El esqueleto de dentro del chat es de la cuenta 1: acordadlo en los cuadernos.
3. **La pantalla del cambio de red**, cuando la cuenta 1 tenga el texto y los datos.
4. **La comprobación humana saturada.** Si el servidor contesta 429, `components/connect/HumanGateCard.tsx` dice «comprueba tu conexión», y no es eso. Que diga que hay mucha gente entrando y que lo repita sola pasados los segundos de `Retry-After`.
5. Con ZKPassport plegado en «Otras formas de entrar», `/connect` tiene dos elementos `main`. Un lector de pantalla necesita uno.

### Bloque B · Google Play (puertas P9 y P10)

1. **Los pasos de quien revisa**, hechos literalmente en inglés, con un código de prueba en tu copia local, y grabados en capturas. El texto cambió el 26 de diciembre.
2. **Una cuenta de demostración.** Quien revisa para Google no puede crear cuentas, y hoy la nuestra se crea con una llave del teléfono. Escribe primero dos páginas en `docs/design` y pregunta al operador. Condiciones: apagada por defecto, con fecha de fin, con datos de mentira, sin poder escribir a nadie real ni ver a nadie real, sin dinero, registrada en cada uso, y sin abrir ninguna otra cuenta. La parte del servidor la revisa la cuenta 2.
3. **Los formularios.** Cinco filas no coinciden con el código (`docs/play/SEGURIDAD_DE_LOS_DATOS.md`). Deja escrito, fila a fila, qué marca el operador en la consola.
4. **Las palabras de dinero**, otra vez en las 91 pantallas y ahora también en avisos y vistas previas de enlaces.
5. **Versión nueva.** El proyecto Android se genera, no se edita: `node scripts/android/generate.mjs`. Cada versión sube `appVersionCode`. Tú preparas y pruebas; firma y sube el operador.
6. **La hoja del teléfono** (`docs/play/HOJA_PARA_EL_TELEFONO.md`): que quepa en diez minutos y que cada paso diga qué tiene que verse.
7. `/play` está solo en inglés (C3-018).

### Bloque C · El 1 de enero (puerta P13)

El 31 de diciembre a las 23:59:59 UTC se cierra la entrada con wallet de Ethereum. Todo está ensayado con el reloj adelantado. Ese día pasa la hoja de `docs/runbooks/acceso-1-enero-2027.md` contra la web publicada y cierra la puerta con lo que veas.

### Bloque D · Que la pueda usar cualquiera (puertas P11 y P12)

1. **Teclado solo:** entrar, buscar, escribir, responder, llamar, bloquear y borrar la cuenta sin ratón. El foco siempre se ve, nunca se pierde y vuelve a su sitio al cerrar una hoja.
2. **Lector de pantalla:** qué dice cada botón, qué anuncia un mensaje nuevo, y que nada se lea dos veces. El árbol de accesibilidad se comprueba aquí; TalkBack y VoiceOver, en la hoja del operador.
3. **Los primeros cinco minutos**, situaciones 4, 5, 8, 10 y 11 del cuaderno.
4. **Los idiomas:** nada en inglés, nada cortado a 320 px, los plurales del ruso bien y las fechas de cada país. Marca los textos que tiene que leer una persona nativa y por qué.
5. **Cada mensaje de error** dice qué ha pasado, si se ha perdido algo y qué hacer. Haz la lista de los que hay y arregla los que no.

### Bloque E · Peso y velocidad

Entrar descarga unos 4 MB, y la pieza mayor es la biblioteca de wallets (385 KB), que la app de Android no usa (C3-012). La usan 29 archivos y su proveedor envuelve la app entera (`config/appkit.tsx`).

1. Que `useSystemAccount` no la necesite cuando se entra con llave de acceso.
2. Que se cargue solo cuando alguien pulsa una wallet.
3. Un presupuesto por página en la CI que falle si crece.

Mide cada paso con `next build` en GitHub Actions: en la máquina de la sesión puede no caber. Meta: con 300 kbps, botones a la vista en menos de 5 s y chat abierto en menos de 60 s (hoy 130).

### Bloque F · Lo que corre en el navegador

Casos G-E y G-F de `PROMPT_AUDITORIA_TOTAL_2026-12-24.md` y campañas C2, C3, C4 y C12. Un guion metido en la página lee los mensajes aunque el cifrado sea perfecto, así que esto también es criptografía:

- la CSP sin huecos y, si se puede, Trusted Types en modo aviso primero;
- los `dangerouslySetInnerHTML` que hay, con su porqué, y una regla que avise si aparece otro;
- nombres con letras al revés, enlaces `javascript:`, imágenes que son otra cosa;
- el service worker: qué guarda, y que no quede nada al cerrar sesión;
- un teléfono robado sin bloqueo: qué se ve y qué se puede hacer.

### Bloque G · Contratos, circuitos y pagos

Casos G-H y G-T. Aquí los fallos no se arreglan con un despliegue: el código publicado se queda.

1. **Repite** todo lo que ya corre en la CI (`contracts.yml`, `aztec-contracts.yml`, `g8-circuit.yml`) y anota qué cubre de verdad cada herramienta.
2. **Propiedades que tienen que cumplirse siempre:** no sale más de lo que entró; nadie retira lo de otro; un mensaje entre cadenas se usa una vez; una pausa no atrapa dinero. Con pruebas invariantes largas en Foundry y con Halmos donde llegue.
3. **Mutaciones:** los mutantes que sobreviven en Gambit y en `scripts/security/noir-mutate.mjs` son pruebas que faltan.
4. **Circuitos:** una prueba negativa por cada restricción. Busca valores que el circuito calcula y nadie obliga a cumplir: es el fallo más frecuente en Noir.
5. **Los importes** de `docs/plan/PROTOCOLO_MAESTRO.md` §8.3, uno a uno.
6. **BN254.** La Ethereum Foundation la declaró insegura el 6 de diciembre de 2026. Escribe en `docs/security` el análisis por flujo (R2 del protocolo): qué se rompe, cuándo, qué dinero hay hoy detrás y qué se hace. Vuelve a comprobar antes qué dicen hoy Aztec y la Ethereum Foundation.

## 7. Criptografía

| # | Qué | Terminado cuando |
|---|---|---|
| K1 | **Las mismas cuentas en todos los sitios.** Los hashes y compromisos que se calculan en TypeScript, en Solidity y en Noir | Vectores comunes en `test/vectors`, leídos por los tres, con casos límite: cero, el mayor valor posible, y uno más |
| K2 | **Separación de usos.** Ninguna firma ni compromiso de un sitio vale en otro: red, contrato, versión y uso van dentro | Tabla de todos, y un test que prueba cada uno donde no toca |
| K3 | **Que comprobar la clave de un contacto se entienda.** Es la única defensa contra un servidor que miente, y no sirve si nadie sabe qué está mirando | Cinco personas que no la conocen dicen qué significa el aviso de que cambió. Lo pasa el operador; tú preparas la prueba |
| K4 | **Claves en memoria.** Cuánto tiempo están, dónde, y qué queda tras cerrar sesión | Volcado de lo que hay en el almacenamiento del navegador antes y después. Lo que sobre, fuera |
| K5 | **Lo post-cuántico que se promete.** Cada frase pública sobre cifrado (`lib/docs/pages/post-quantum.ts`, `protocol.ts`, la portada) contra `lib/security/crypto-formats.ts` y contra lo que está encendido en producción | Ninguna frase dice más de lo que hay, en los cinco idiomas, con un test que lo vigila |

Nada de pruebas de conocimiento cero nuevas ni de curvas nuevas sin que el operador lo apruebe con un diseño delante.

## 8. Mejoras que puedes proponer

Una por PR verde, o dos páginas de diseño si cambia lo que la gente ya conoce. Tres preguntas antes de cada una: ¿qué persona lo nota?, ¿qué se quita a cambio?, ¿cómo sabré que ha mejorado? Las primeras candidatas:

- recuperar la cuenta sin el teléfono viejo: hoy no se puede, y es lo que más gente perderá (`docs/design/ACCOUNT_RECOVERY_PASSKEY.md`, `docs/design/BACKUP_DOMAIN.md`). Solo diseño: toca claves;
- invitar a alguien en dos toques y que al entrar ya esté la conversación abierta;
- qué ve quien entra y no conoce a nadie.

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

- P9 a P13 en verde, o con el paso exacto que falta y a quién le toca.
- Una persona que no conoce la app llega a su primer mensaje sin ayuda.
- Los formularios de Google y el código dicen lo mismo, fila a fila.
- K1, K2, K4 y K5 cerrados con su prueba.
- El análisis de BN254 escrito y con fuentes de esta semana.
- Ningún bloqueante ni alto abierto en tu cuaderno.

Ninguna auditoría demuestra que no queda ningún fallo. Lo que se entrega es qué se atacó, con qué, qué cayó, qué aguantó y qué no se ha mirado. Es una revisión interna: `"audit"` sigue en `null` y ningún texto público dice otra cosa.
