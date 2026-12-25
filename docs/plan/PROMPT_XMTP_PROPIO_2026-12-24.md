# PROMPT · XMTP propio: conectar el chat, mover a la gente y dar la noticia

> Versión 3 · 24-dic-2026 (corrige T8 y T9, y las formas del SDK 8; F0.5 y F0 hechas) · escrito sobre `main` en `3cc13f7c`.
> Sustituye a la parte H de `PROMPT_AUDITORIA_TOTAL_2026-12-24.md` en lo que se contradigan. Las reglas de `CLAUDE.md` y de `PROTOCOLO_MAESTRO.md` siguen mandando.
> Primera sesión: léelo entero. Después: solo la Parte 2, la fase activa y el registro.

**Para arrancar, pega esto:**

```text
Lee docs/plan/PROMPT_XMTP_PROPIO_2026-12-24.md y sigue la Parte 2.
Trabaja en la primera fase sin cerrar. Un PR por tarea, sin fusionar.
Al terminar dime: qué quedó probado, qué no, y qué necesitas de mí.
```

## Índice

1. Misión y qué significa «terminado»
2. Protocolo de cada sesión
3. Lo que ya se sabe, con su evidencia
4. Decisiones técnicas cerradas
5. Decisiones que solo toma el operador
6. Contrato del adaptador: del SDK 5.2 al SDK 8
7. Fases F0 a F11
8. Seguridad: ataques que hay que intentar
9. Rendimiento: presupuestos
10. Pruebas
11. Corte, vigilancia y marcha atrás
12. La noticia
13. Lo que no se hace
14. Plantillas

---

## 1. Misión y qué significa «terminado»

Ledger Chat envía hoy todos sus mensajes por la red alojada de XMTP Labs con `@xmtp/browser-sdk` 5.2.0. Esa red cierra el **1 de febrero de 2027**. La misión es que, antes de esa fecha, la gente converse en el backend propio (`ledgerchat-xmtp`, en Fly) con el SDK 8, sin perder lo que ya tenía escrito y sin que se rompa nada mientras tanto.

Está terminado cuando se cumplen las ocho, cada una con su prueba enlazada:

1. Dos personas en dos móviles reales, un iPhone y un Android, se escriben en privado, en grupo y en una community cifrada, por el backend propio.
2. Cerrar la app, perder la red y volver no pierde ni duplica mensajes.
3. El historial del dispositivo se importa y se puede leer. El recuento importado coincide con el del archivo.
4. Cada community cifrada tiene su grupo en la red nueva, creado por su dueño o por un admin.
5. Todos los ataques de la Parte 8 tienen su prueba en verde, o una aceptación escrita del operador.
6. Los presupuestos de la Parte 9 se midieron en un móvil de gama media.
7. La marcha atrás se ensayó una vez de verdad.
8. Los textos de la app, la privacidad y la documentación dicen lo que hace el código.

**Sobre «sin bugs» y «blindado»:** nadie puede demostrar que no queda ningún fallo. Lo que se exige es que cada afirmación tenga su prueba, que cada fallo encontrado deje un test, y que lo no comprobado se diga. No escribas «perfecto», «seguro al 100 %» ni «sin fallos» en ningún sitio.

---

## 2. Protocolo de cada sesión

**Al empezar**
1. `git fetch origin main` y rama nueva desde `origin/main`: `claude/xmtp-fN-tema`.
2. Mira los PR abiertos. Si uno toca los mismos ficheros, coordina antes de editar.
3. Lee la fase activa (Parte 7) y las últimas entradas de `EXECUTION_LEDGER.md`.
4. Ejecuta la batería de la zona **antes** de tocar nada y guarda el resultado como línea base.

**Al trabajar**
1. Primero la prueba que falla. Después el cambio. Después la misma prueba en verde.
2. Un PR hace una sola cosa. Si pasa de unas 600 líneas de código, divídelo.
3. Cada PR debe poder fusionarse solo y en cualquier momento: con el interruptor apagado, la app se comporta igual que antes. El operador fusiona rápido y `main` sale a producción.
4. Si descubres que un dato de la Parte 3 es falso, para, corrígelo aquí en el mismo PR y dilo.
5. Antes de abrir el PR, revisa tu propio cambio como atacante. Pregunta concreta: *¿qué dato ajeno muestro o acepto ahora antes de comprobarlo?*

**Al cerrar**
1. Comprobaciones de `PROTOCOLO_MAESTRO.md` §8 e informe en `docs/audit/VERIFICATION_<fecha>_<TEMA>.md`.
2. Una entrada en `EXECUTION_LEDGER.md`.
3. PR abierto y **sin fusionar**. Espera a que acaben las comprobaciones de GitHub, capturas incluidas (unos 40 minutos).
4. Antes de informar, vuelve a leer el estado del PR en GitHub. No informes de memoria.

**Entorno en la nube: límites conocidos**
- `gh pr create` no funciona. Usa `gh api repos/humanityledger/ledger-chat/pulls -f title=… -f head=… -f base=main -F body=@fichero`.
- El motor de Prisma no se descarga. Hay 10 ficheros de prueba que fallan también en `main` por eso; en la CI pasan. Compáralos siempre con `main`.
- `ledgerchat.org` y `ledgerchat-xmtp.fly.dev` no son accesibles si el operador no los permite en la configuración de red. Las pruebas contra el backend real van en la CI o en el ordenador del operador.

---

## 3. Lo que ya se sabe, con su evidencia

Marcas: **[medido]** ejecutado el 24-dic-2026 · **[tipos]** leído en el paquete instalado · **[guía]** documentación de XMTP · **[código]** leído en el repositorio · **[sin verificar]** hay que comprobarlo.

### 3.1 Estado

| Pieza | Estado |
|---|---|
| Backend en Fly | App `ledgerchat-xmtp`, región FRA, 2 máquinas de 256 MB, imagen `8.0.0-rc5`, Postgres 17 **[código]**. En verde en la captura del operador del 24-dic |
| Autenticación del backend | Encendida en `config.toml`, con la clave pública dentro **[código]**. Que la versión desplegada la exija: **[sin verificar]** |
| Tokens | `POST /api/xmtp/token`: ES256, 10 minutos, `sub` seudónimo **[código]** |
| Cliente SDK 8 | `lib/xmtp/v8/` tiene firmante, credenciales, DM, errores y bloqueo de pestaña. **Nadie lo llama** **[código]**. En F0 aparecieron dos fallos que le habrían impedido arrancar: un nombre de base que el SDK rechaza y `conversations` llamado como método |
| Chat | 24 ficheros importan el SDK 5.2 o sus módulos **[medido]** |
| Communities cifradas | Desde el PR #735 muestran primero lo guardado en el dispositivo. En producción. Prueba en dos móviles: **[sin verificar]** |

### 3.2 Trampas que rompen la migración si nadie las mira

**T1 · Cada persona cambiaría de identificador. [medido]**
El SDK 5.2 calcula el inbox con `nonce` 1 y el SDK 8 con 0. Para `0xd8da…6045`: hoy `673c5ae5…`, con el SDK 8 por defecto `181e9812…`. Con `nonce: 1n` sale `673c5ae5…`, idéntico. Fijado en F0 en `lib/xmtp/v8/client.ts` y en `packages/ledgerchat-agent`, con un test que compara los dos motores. Sin eso:
- se invalidan las pruebas G7, que firman `signerInboxId` y `recipientInboxId` (`lib/aztec/peer-binding.ts`);
- se pierde lo aprendido en `lib/same-person`;
- el historial no entra, porque el archivo hay que importarlo «into the correct inbox» **[tipos]**.

**T2 · Solo un lector de mensajes por defecto. [tipos]**
Un segundo lector falla con `ConsumerOwned`, aunque mire otro grupo. Hoy conviven `streamAllMessages` (`lib/xmtp/client.ts`) y `group.stream()` (`CommunityReader.tsx`).

**T3 · Las listas se cortan en 100. [guía]**
`messages()` y `list()` devuelven 100 elementos por defecto y 1000 como máximo (confirmado en el código del SDK el 25-dic). El código actual las llama sin límite en varios sitios. Sin paginar, desaparecerían chats y mensajes sin ningún error. Conversaciones: `beforeId`. Mensajes: `messageHistoryPage(options, before, after)` **[tipos]**. **Ojo:** esas páginas solo traen lo publicado y no lo dicen. Un mensaje pendiente de enviar solo sale con `messages({ deliveryStatus: 'unpublished' })` **[medido, 25-dic]**.

**T4 · Los grupos no pasan de una red a otra. [guía]**
`CommunityChannel.xmtpGroupId` apunta a grupos de la red de Labs. Cada canal cifrado necesita un grupo nuevo, y los dos identificadores deben convivir mientras exista marcha atrás.

**T5 · Las carteras de contrato no podrían entrar. [código]**
`config.toml` solo tiene Ethereum en `[chains]` (el 24-dic no tenía ninguna). La app reconoce carteras de contrato en siete redes: 1, 8453, 10, 42161, 137, 59144 y 324 (`lib/xmtp/wallet-kind.ts`). Sin su RPC, el backend responde `UNAVAILABLE` **[guía]**.

**T6 · `members()` ya no trae los dispositivos. [tipos]**
`scanMemberInstallations` (`lib/communities/mls.ts`) depende de `installationIds`. En el SDK 8 están en `group.membershipCapabilities()`. El SDK 8 añade por su cuenta los dispositivos que faltan, en una tarea que repite como mucho cada 30 minutos (`SYNC_UPDATE_INSTALLATIONS_INTERVAL_NS`) **[código del SDK, 25-dic]**. Falta medir si basta para un dispositivo recién añadido.

**T7 · Cambiar el dominio del backend crearía una base de datos nueva a todo el mundo.** Resuelto en F0: el nombre sale del identificador del servidor. Además, el cliente se cierra si contesta un servidor con otro nombre.

**T8 · La base de datos local no está cifrada, ni hoy ni con el SDK 8. [guía]**
El SDK de navegador 5.2 acepta `dbEncryptionKey` y la ignora: lo dicen la documentación de XMTP, su equipo en el foro y el issue #3797 de libxmtp. El SDK 8 da error si se la pasas. `lib/xmtp/db-key.ts` y `device-key-vault.ts` protegían una clave que no cifraba nada; el PR #738 los quita. Consecuencias:
- migrar no empeora la protección del dispositivo;
- lo que se decía a la gente no era cierto, y se corrige sin esperar a la migración (F0.5);
- en F6, la base antigua se abre **sin** `databaseKey`. Pruébalo primero así.

**T9 · Pruebas y producción no se mezclan. [código]**
El backend de pruebas de Railway se llama `org.ledgerchat.xmtp.staging` (`infra/xmtp-backend/README.md`) y el de Fly `org.ledgerchat.xmtp`. Una compilación de pruebas pone `NEXT_PUBLIC_XMTP_BACKEND_ID=org.ledgerchat.xmtp.staging`. El fichero `infra/xmtp-backend/config.toml` es la referencia de producción, no el de pruebas.

**T10 · Las communities abiertas dependen de un cifrado que no usan. [código]**
Si el cliente XMTP no arranca, el chat entero queda detrás de la pantalla del candado (`if (!client)` en `LedgerChatV2.tsx`). También las abiertas, que van por nuestro servidor.

**T11 · Entrar en una community cifrada sigue necesitando a alguien dentro. [tipos]**
`JoinOrigin` solo admite `created` y `welcomed`: no hay forma pública de entrar sin que un miembro añada el dispositivo. El backend propio no lo cambia.

**T12 · Un envío puede quedar publicado sin confirmar. [guía]**
Con `PublishedButUnconfirmed` hay que sincronizar. Reenviar duplica.

**T13 · En el SDK 8 hay propiedades donde se espera un método. [tipos]**
`client.conversations`, `inboxId`, `installationId`, `serverConfiguration`, `conversation.id`, `kind`, `createdAt` y `topic` son propiedades. Un SDK inventado en las pruebas no lo detecta: comprueba siempre la forma contra los tipos reales, como `asV8Client` en `lib/xmtp/v8/dm.ts`.

**T14 · Si la app se cierra mientras escribe, la base puede no volver a abrirse. [medido, 25-dic]**
Le pasa al SDK 5.2.0 y también al 8.0.0 (`database disk image is malformed`), y el conversor del historial rechaza esa base. Lo arregla `lib/xmtp/db-rollback.ts`, que se ejecuta antes de arrancar cualquiera de los dos motores (`docs/sync/HOW_SYNC_WORKS.md`, apartado 11). La migración del historial tiene que pasar por ahí antes.

**T15 · Los dos SDK guardan en el mismo sitio. [medido, 25-dic]**
Usan los mismos ficheros privados del navegador (`.opfs-libxmtp-metadata`), cada uno con su nombre dentro. No pueden estar abiertos a la vez: el segundo contesta `StorageBusy`. La app cierra el antiguo **antes** de abrir el nuevo, y el cerrojo de una sola ventana (`lib/xmtp/db-lock.ts`) vale para los dos.

---

## 4. Decisiones técnicas cerradas

| # | Decisión | Por qué |
|---|---|---|
| D1 | Un contrato en TypeScript (`lib/xmtp/contract.ts`) con solo lo que el chat usa. Dos implementaciones: Labs y propia. La propia devuelve las formas que el chat ya espera | Con esta fecha límite, reescribir 24 ficheros es más peligroso que traducir en un solo sitio. La limpieza llega tras retirar el SDK 5.2 |
| D2 | `registration.nonce = 1n` siempre, en la web y en el agente | T1 |
| D3 | Un único lector de mensajes, el «concentrador», que reparte a chats, grupos, communities y sincronización | T2 |
| D4 | El adaptador pagina. Nadie fuera de él conoce el límite de 100 | T3 |
| D5 | La red se elige por compilación, nunca por persona ni por porcentaje | Las redes no se hablan. Un despliegue al 10 % dejaría a esas personas sin sus contactos |
| D6 | El nombre de la base local sale del identificador del servidor y la cuenta, no del dominio | T7 |
| D7 | Columna nueva y opcional para el grupo de la red propia. `xmtpGroupId` no se toca | T4, y permite volver atrás |
| D8 | Solo el dueño o un admin crea el grupo nuevo de un canal, con comparación previa en el servidor | Quien crea el grupo es su superadministrador en MLS |
| D9 | Los errores se deciden por `details.code`, nunca por el texto | Los textos cambian entre versiones |
| D10 | La base de datos antigua no se borra sola. Solo cuando la persona lo pide o se comprueba la importación | Es su única copia |
| D11 | Con el interruptor apagado, el paquete no contiene ni un módulo del SDK 8 | Nadie paga la descarga antes de tiempo |
| D12 | No se escribe criptografía propia. El cifrado de la base local (F11) usa SQLite3MultipleCiphers o SQLCipher, y se propone a XMTP antes de mantener una versión nuestra | Se usa lo que otros pueden revisar |

---

## 5. Decisiones que solo toma el operador

Pregúntalas **una vez**, juntas, al cerrar F0. Mientras no haya respuesta, trabaja con la recomendada y márcalo.

| # | Decisión | Recomendación |
|---|---|---|
| O1 | Fecha del corte | **Martes 19-ene-2027**, con aviso en la app desde el 12-ene. Deja 13 días con la red antigua viva para volver atrás |
| O2 | Dirección definitiva del backend | `xmtp.ledgerchat.org` apuntando a Fly. Hoy ese nombre es el de pruebas en Railway: hay que moverlo antes de que entre nadie |
| O3 | Cifrado de la base local (T8, F11) | No frenar la migración, porque no empeora. Corregir los textos ya, proponer el cifrado a XMTP y decidir en F11 si se mantiene una compilación propia mientras tanto |
| O4 | Redes para carteras de contrato y su proveedor | Las siete que la app ya reconoce. Como mínimo Ethereum y Base, con un mensaje claro para el resto |
| O5 | Espera al entrar en communities privadas (T11) | (A) Dejarlo como está, con aviso al dueño. (C) Más adelante, un «portero»: el agente del propio dueño, siempre encendido y visible como miembro. Nunca un servidor nuestro dentro de un grupo cifrado |
| O6 | Revisión externa del cliente y de los tokens | El plan de migración la exige antes de mover a la gente; el 17-dic se decidió no buscar auditoría externa. Hay que resolver esa contradicción por escrito |
| O7 | Retención en el servidor | 90 días, como está. Un dispositivo apagado más tiempo pierde lo intermedio, y la app debe decirlo |
| O8 | Historial de más de 100 MB | No cabe en el importador del navegador **[tipos]**. Conservar el fichero y ofrecer importar solo una parte |

---

## 6. Contrato del adaptador: del SDK 5.2 al SDK 8

La columna derecha sale de la guía y de los tipos. Comprueba cada fila con el compilador: ante la duda, mandan los tipos instalados.

| Hoy | SDK 8 | Cuidado |
|---|---|---|
| `Client.create(signer, { env, dbPath, dbEncryptionKey })` | `Client.create(signer, { backend, storage, registration })` | D2, D6, T8 |
| `client.inboxId`, `client.installationId` | Igual | Siguen siendo propiedades (T13) |
| `client.close()` | `await client.end()` | Espera antes de tocar la base de datos |
| `canMessage(identifiers)` | `canMessage(identities)` | Claves `ethereum:0x…` |
| `findInboxIdByIdentifier(id)` | `inboxIdFor(identity)` | |
| `preferences.inboxState*` | `client.inboxState(refresh)`, `inboxStates(ids, refresh)` | `identities` en lugar de `accountIdentifiers` |
| `getKeyPackageStatusesForInstallationIds` | `keyPackageStatuses(ids)` | |
| `conversations.getConversationById` | `getById` | `undefined` si no está |
| `conversations.newDmWithIdentifier` | `createDm(identity)` | Busca antes con `getDmByIdentity` |
| `conversations.newGroupWithIdentifiers` | `createGroup(identities, opts)` | No mezcles identidades e inbox ids |
| `conversations.newGroupOptimistic` | `createGroupOptimistic(opts)` | |
| `listDms`, `listGroups`, `list` | Igual, `limit` de 1 a 1000 | D4 |
| `syncAll([0, 1])` | `syncAll(['unknown', 'allowed'])` | Consentimiento en texto |
| `streamAllMessages`, `group.stream()` | Concentrador | D3 |
| `streamGroups`, `streamDms` | `conversations.stream({ conversationKind })` | |
| `group.isActive()`, `consentState()`, `name` | `await group.state()` | Una llamada para todo |
| `group.members()[].installationIds` | `group.membershipCapabilities()` | T6 |
| `addMembersByIdentifiers` | `addMembers(identities)` | Mira `failedInstallationIds`: puede fallar en parte |
| Salir de un grupo | `requestRemoval()` | El 5.2 no tiene `leave()`: la llamada de `LedgerCommunitiesTab.tsx` no hace nada |
| `sendOptimistic` + `publishMessages` | `sendText(t, { optimistic, idempotencyKey })` + `publishMessages` | T12 |
| `message.sentAtNs`, `deliveryStatus`, `content` | `sentAt.ns`, texto, `content.kind` y `content.value` | Se traduce solo en el adaptador |
| `sendSyncRequest` | No existe | Queda el relevo propio (`lib/sync/history-relay*`) |

La lista completa, con sus 53 miembros, está en `scripts/xmtp/sdk-map.json`. `node scripts/xmtp/sdk-surface.mjs` dice en qué ficheros se usa cada uno, y un test falla si alguien usa uno sin apuntar su sustituto.

**Regla del contrato:** una misma batería de pruebas se ejecuta contra las dos implementaciones. Lo que una cumple y la otra no, es un fallo o una diferencia escrita en el propio contrato.

---

## 7. Fases

Cada fase se cierra con su salida demostrada. F1 puede ir en paralelo con F2 y F3. El resto va en orden.

### F0 · Verdad y línea base
- [x] Este documento en `docs/plan/` y `SELF_HOSTED_MIGRATION.md` al día.
- [x] Mismo identificador de cuenta en las dos redes, en la web y en el agente (T1).
- [x] Nombre de la base sin el dominio y aceptado por el SDK real (T7).
- [x] El cliente se niega a seguir si contesta otro servidor (T9).
- [x] Lista cerrada de lo que se usa del SDK 5.2, generada por un script.
- [ ] Mide hoy, en un móvil real, los números de la Parte 9. Lo hace una persona.
- [ ] Respuestas del operador a la Parte 5.

**Salida:** lista cerrada y decisiones tomadas.

### F0.5 · Decir la verdad sobre la copia local (urgente, no espera a nada)
- [x] Demostrado con el motor instalado en Chrome: `scripts/xmtp/local-db-encryption.mjs`.
- [x] Textos corregidos en la portada, la página de seguridad, Ajustes, la documentación y sus traducciones, con una corrección pública.
- [x] Fuera la clave que no cifraba, la firma que la pedía y el bloqueo que dejaba a gente sin poder entrar.
- [x] `check:copy` falla si la afirmación vuelve.

PR #738.

### F1 · Backend listo para gente
- [ ] **Prueba en negativo contra el servicio real:** sin token, con token caducado, con otra audiencia y con la clave de pruebas, rechaza. Con uno válido, entra. Hasta que esto pase, no se avanza a F9. El programa está hecho (25-dic): `scripts/xmtp/auth-probe.mjs`, o el workflow «XMTP door», que prueba los dos backends. **Falta ejecutarlo contra ellos**: desde la nube no son accesibles.
- [ ] Comprueba desde fuera que cada servidor dice su nombre (T9): `fetchServerConfiguration`.
- [ ] `[chains]` con las redes de O4. Primero el secreto y después el fichero: si falta la variable, el backend no arranca.
- [ ] Imagen fijada por digest. Usa la versión del backend que XMTP recomiende para el SDK 8.0.0 ese día.
- [ ] `sslmode=verify-full`, o `require` si Fly no publica su certificado.
- [ ] Despliegue solo cuando cambien `fly.toml` o `config.toml`, no con cada fusión.
- [ ] Memoria medida con carga. Con 2 máquinas y `max_connections = 20`, son 42 conexiones: comprueba el tope del plan.
- [ ] `trusted_proxies` correcto para Fly. Sin eso, el límite por dirección puede juntar a todo el mundo.
- [ ] Copia antes de cada despliegue y **una restauración ensayada**.
- [ ] Alertas: caída, rechazos de autenticación, tamaño de la base, latencia. El puerto 9464 no se publica.

**Salida:** informe con las salidas de los comandos. Lo que requiera `fly` lo ejecuta el operador con el comando ya escrito.

### F2 · Contrato y adaptador de Labs
- [ ] `lib/xmtp/contract.ts`, sin importar ningún SDK.
- [ ] `lib/xmtp/labs/` envuelve el SDK 5.2 sin cambiar nada de lo que hace.
- [ ] Los 24 ficheros importan el contrato. Regla de ESLint: `@xmtp/*` solo se importa dentro de los adaptadores.
- [ ] La batería completa da el mismo resultado que antes.

**Salida:** cero cambios visibles y ningún `any` nuevo. Es el PR más delicado para quien usa la app hoy: pártelo por zonas.

### F3 · Adaptador propio: arranque y conversación privada
- [ ] Abre la base en Safari de iPhone con el nombre nuevo (T7).
- [ ] Una sola pestaña dueña del cliente (`tab-lock.ts`). Las demás muestran un aviso con «Usar aquí».
- [ ] Credenciales: renovación antes de caducar, una sola petición a la vez, espera creciente ante 429 y 503, y sesión cerrada ante 401.
- [ ] Privado completo: abrir sin duplicar, enviar con clave de idempotencia, recibir, marcar como leído y reconectar.
- [ ] `PublishedButUnconfirmed` → sincronizar, nunca reenviar.
- [ ] Contacto que aún no está en la red nueva: el mensaje espera en el dispositivo y la app dice por qué.

**Salida:** dos navegadores contra el backend de pruebas en la CI. Enviar, leer, reiniciar y recuperar tras cortar la red.

### F4 · Concentrador, grupos y communities
- [ ] Concentrador (D3): un lector, reparto por conversación, y **confirma cada mensaje solo cuando está guardado**. Quien recibe elimina repetidos por `id`.
- [ ] `CommunityReader` deja de abrir su propio lector.
- [ ] Paginación (D4), con pruebas de 101 chats y 1.001 mensajes.
- [ ] Dispositivos que faltan (T6): demuestra si el SDK 8 los añade solo. Si lo hace, borra nuestro barrido. Si no, reescríbelo con `membershipCapabilities()`.
- [ ] Migración aditiva de Prisma para el grupo de la red propia (D7) y ruta para fijarlo (D8), con la comparación previa de `REPLACE_CHANNEL_GROUP`.
- [ ] Al abrir una community sin grupo nuevo: el dueño o un admin lo crea, y el resto ve quién falta por entrar. Los mensajes antiguos siguen a la vista, marcados como anteriores.
- [ ] El dueño siempre acaba como superadministrador, aunque lo cree un admin.
- [ ] Un mismo límite de miembros en la app, el SDK y el servidor. Hoy la app corta en 100 y el backend en 250.
- [ ] Las communities abiertas se abren aunque el cliente XMTP no arranque (T10).

**Salida:** grupos de 3 y de 50, entrar, salir, expulsar, y un miembro expulsado que no puede leer lo siguiente.

### F5 · Lo que cuelga de los mensajes
Cada fila con su prueba de dos instalaciones:
- [ ] sincronización entre dispositivos y relevo de historial (`lib/sync`);
- [ ] capa poscuántica (`lib/xmtp/pq-bridge.ts`);
- [ ] prueba G7 (`peer-binding.ts`): una prueba guardada antes del corte sigue siendo válida después;
- [ ] «misma persona» (`lib/same-person`);
- [ ] tarjetas de pago, acuerdos y regalos;
- [ ] llamadas y su señalización;
- [ ] adjuntos y notas de voz;
- [ ] reacciones, respuestas, encuestas, fijados y mensajes que desaparecen;
- [ ] avisos: el navegador no tiene notificaciones del SDK **[guía]**, así que sigue el sistema propio;
- [ ] bloqueos y solicitudes, traducidos a `unknown`, `allowed` y `denied`;
- [ ] lista y cierre de dispositivos, con el tope de 10;
- [ ] agentes (`packages/ledgerchat-agent`), con el mismo `nonce`.

### F6 · Historial
**Demostrado el 25-dic-2026** con una base real del SDK 5.2.0, en un navegador real y cargándola en nuestro propio servidor en el laboratorio (`scripts/xmtp/history-migration.mjs`, 27 de 27; `docs/audit/XMTP_HISTORY_2026-12-25.md`): cada mensaje llega con el mismo identificador, conversación, autor, momento y texto, y el bloqueado sigue bloqueado. La guía de XMTP solo lo promete para el SDK 7 del navegador, pero el código del conversor acepta cualquier versión anterior.

Orden exacto, y si un paso falla se para sin tocar el original:
0. Deshaz la escritura cortada, si la hay (T14).
1. Cierra el cliente antiguo y espera.
2. `prepareMigrationArchive({ databasePath, archiveKey, outputPath })`, sin `databaseKey` (T8) y con una `archiveKey` nueva de 32 bytes que solo vive en memoria.
3. `readMigrationArchive(outputPath)`, con tope de 100.000.000 bytes.
4. `archives.importFromBytes(datos, clave)` en el cliente nuevo.
5. Compara el recuento con el informe: grupos, mensajes y consentimientos.
6. Borra el archivo intermedio y la clave. **Conserva la base antigua** (D10).

**Lo que la prueba cambia en el diseño:**
- **Cargar es lento y el cliente no atiende a nada más mientras tanto.** Entre 15 y 28 ms por mensaje en un ordenador: 1.000 mensajes, unos 20 s; 10.000, más de tres minutos. En un móvil no se ha medido y será más. La app no puede hacerlo sin avisar: pregunta, enseña que está en ello y deja hacerlo más tarde. Se puede cortar y repetir: la segunda vez completa lo que falta, sin duplicar.
- **Las conversaciones privadas se juntan solas.** Al volver a escribir a alguien, lo antiguo y lo nuevo salen en una sola conversación, con otro identificador. No hace falta marcarla como «anterior».
- **Los grupos, no.** El antiguo queda en la lista, solo de lectura (`isActive: false`), y el nuevo es otro. Ahí sí hace falta decir cuál es cuál.
- **No entra:** lo que tenga caducidad de XMTP (la app no la usa: sus mensajes que desaparecen van por dentro del texto, `__BURN_`, y **sí entran**, así que la app tiene que seguir ocultándolos), el chat con uno mismo (las Notas privadas de la app son locales), las claves y los ficheros adjuntos.
- **Un mensaje pendiente de enviar** entra como pendiente en una conversación cerrada: no saldrá nunca. Hay que volver a enviarlo por la red nueva o decirlo.

Pruebas obligatorias que faltan: más de 100 MB; dispositivo sin espacio; Safari en iPhone y Chrome en Android, con su tiempo por mensaje.


### F7 · Lo que ve la gente
- [ ] Cada espera dice qué pasa, cuánto lleva y qué se puede hacer. Ningún indicador gira sin límite.
- [ ] Estados nuevos: moviendo tu historial, contacto que no ha entrado, otra pestaña abierta, sin conexión, sesión caducada, actualiza la app.
- [ ] Un mensaje escrito nunca se pierde: queda en el dispositivo y se ve.
- [ ] Español, inglés, alemán, ruso y chino, en fragmentos de `lib/i18n/messages/<idioma>.d/`.
- [ ] Teclado, lector de pantalla, 200 % de texto, 320 px y marca (`check:brand`).

### F8 · Rendimiento
Aplica la Parte 9 y repite las medidas de F0 con el mismo móvil.

### F9 · Intentar romperlo
Partes 8 y 10 completas contra el backend de pruebas. Un fallo alto o crítico abierto detiene el corte.

### F10 · Ensayo, corte y retirada
Parte 11. Después de 14 días estables: retira el SDK 5.2, su adaptador, el interruptor y la columna antigua, y archiva `lib/xmtp/labs`.

### F11 · Cifrar de verdad la copia del dispositivo
Va aparte y no bloquea el corte.
1. **Prueba de concepto.** El SDK 8 lleva dentro `sqlite-wasm-rs` 0.5.5, que admite la opción `sqlite3mc`. Compílalo con ella, y comprueba que abre, escribe y migra en Chrome y en Safari de iPhone.
2. **Clave.** 32 bytes al azar, envueltos con una clave que sale de la passkey (extensión PRF) o de la firma de la cartera. Solo en memoria mientras la app está abierta. Si se guarda en el mismo navegador sin nada que la persona aporte, protege muy poco: dilo así.
3. **Propuesta a XMTP** con la prueba, las medidas y los tests. Es la vía preferida.
4. **Compilación propia** solo si el operador lo aprueba: versión fijada, compilación reproducible, revisión externa y un responsable de seguir cada actualización.
5. **Paso de una base sin cifrar a una cifrada** sin crear otra instalación. Nunca restaures una copia vieja del estado MLS: puede romper los grupos.
6. **Medidas:** abrir, enviar, buscar, memoria y batería, antes y después.
7. **En las apps nativas** el SDK ya cifra la base con una clave de 32 bytes: guárdala en Keychain o Keystore.

**Salida:** `scripts/xmtp/local-db-encryption.mjs`, adaptado al motor nuevo, ya no encuentra la frase en los ficheros, con la app abierta y cerrada, en los tres navegadores.

---

## 8. Seguridad: ataques que hay que intentar

Para cada fila: una prueba que ejecuta el ataque y demuestra que no funciona. «Debería estar cubierto» no cuenta.

| # | Ataque | Qué debe pasar |
|---|---|---|
| S1 | Llamar al backend sin token, caducado, con otra audiencia, otro emisor, sin `scope` o firmado con la clave de pruebas | Rechazo en todos los casos |
| S2 | Pedir un token sin sesión, con una sesión cerrada o para otra cartera | 401. La cartera sale de `requireWallet`, nunca del cuerpo ni de una cabecera |
| S3 | Usar el token de A para publicar o leer como B | MLS y las firmas lo impiden. Documenta qué metadatos se ven |
| S4 | Pedir tokens en bucle, crear cuentas, grupos o mensajes en masa | Límites por persona y por dirección. La base no crece sin freno |
| S5 | Un miembro sin permisos cambia el grupo de un canal por uno suyo | 403. Solo dueño o admin, y con el identificador esperado |
| S6 | Dos admins crean el grupo nuevo a la vez | Queda uno. El otro se une a él |
| S7 | Un expulsado sigue leyendo, o vuelve con otro dispositivo suyo | No lee nada posterior. Mide cuánto tarda la expulsión |
| S8 | Un miembro reenvía historial inventado, o con otro autor | Se ve como compartido por quien lo envió. No cuenta para fijar, votar ni moderar |
| S9 | Un autor sin comprobar aparece con nombre | No se muestra hasta comprobarlo. Test ya en `reader-never-stuck.dom.test.ts` |
| S10 | Presentar una prueba G7 de otra persona, de otra red o de otro destinatario | Rechazada, con aviso |
| S11 | Mensajes de control falsos (`__…__`, `hl.*`) enviados por cualquiera | Solo se aceptan de quien corresponde. Nunca se ve JSON en pantalla |
| S12 | Texto de 100 KB, Unicode invertido, enlaces engañosos, HTML | Sin ejecución, sin bloqueo y sin suplantar la interfaz |
| S13 | Adjunto con otra huella, dirección interna o tamaño falso | Rechazado antes de mostrarse |
| S14 | Otra pestaña u otra cuenta en el mismo navegador abre la base de la primera | Bases separadas y una sola pestaña dueña |
| S15 | Copiar los ficheros del navegador | Hoy **se pueden leer** (T8). Demuéstralo y no digas que están cifrados. Con F11, no se leen sin la passkey o la cartera |
| S16 | Registros, telemetría o errores con direcciones, tokens, claves o texto | Nada de eso sale. Revisa también los registros del backend |
| S17 | Repetir una petición con la misma clave de idempotencia y otro texto | No sustituye el original |
| S18 | Llenar las 10 instalaciones de otra persona | Imposible sin su firma. La propia puede liberar la más antigua |
| S19 | Tirar la web y ver si cae la mensajería | El backend no depende de descargar la clave. Comprueba cuánto dura una sesión abierta |
| S20 | Paquete de npm o imagen cambiados | Versión exacta, bloqueo con huella, digest e `npm audit` sin altos |

**Reglas fijas:** la autenticación del backend no se apaga nunca, ni para probar. Las claves privadas viven solo en los secretos de cada servicio. No se pegan tokens en el chat, en un PR ni en un registro.

**Gravedad:** *crítica* si se leen mensajes ajenos o se suplanta a alguien; *alta* si se puede perder un mensaje o tumbar el servicio; *media* si se filtran metadatos; *baja* el resto. Crítica y alta se avisan al operador en privado antes de escribirlas en el repositorio, que es público.

---

## 9. Rendimiento: presupuestos

**Medido el 24-dic-2026 en el paquete instalado:**

| Fichero | Tamaño | gzip | brotli |
|---|---|---|---|
| Motor del SDK 5.2 | 11,5 MB | 4,0 MB | 3,1 MB |
| Motor del SDK 8 | 43,3 MB | 7,2 MB | 4,7 MB |

Con gzip 9 y brotli 9. Descargar crece poco; lo que crece es lo que el móvil tiene que compilar y guardar en memoria.

**Objetivos.** Son metas, no resultados: mide primero la línea base en F0.

| Qué | Meta |
|---|---|
| SDK descargado en la portada y antes de iniciar sesión | 0 bytes |
| Descarga del motor la primera vez | brotli precomprimido, 4,7 MB o menos |
| Descarga del motor las siguientes veces | 0 bytes (`immutable`, nombre con huella) |
| Lista de chats visible desde lo guardado | 1 s, sin esperar al cliente |
| Abrir un chat o canal ya guardado | 300 ms de mediana, 1 s en el percentil 95 |
| De un dispositivo a otro, los dos abiertos | 2 s en el percentil 95 |
| Volver a recibir tras recuperar la red | 5 s |
| Respuesta al tocar (INP) | 200 ms |

**Cómo se consigue**
1. Lo guardado se pinta primero. La red añade, nunca bloquea.
2. El motor se sirve como `application/wasm` para compilarlo mientras baja, en su propio hilo, y se pide al iniciar sesión, no al abrir un chat.
3. Toda espera de red tiene límite, y su resultado tardío se aprovecha.
4. Las consultas de autores van juntas y se guardan. Nunca una por mensaje.
5. Listas largas dibujadas por partes, y una sola escritura por ráfaga de mensajes.
6. Vigila la memoria en iPhone: el motor de XMTP y el de Aztec no deben cargarse a la vez si no hace falta.

---

## 10. Pruebas

1. **Contrato:** la misma batería contra las dos implementaciones.
2. **Unidad y pantalla:** con red que no contesta, que contesta tarde y que contesta mal. Son tres casos distintos.
3. **Dos instalaciones contra el backend de pruebas,** en la CI, con `scripts/xmtp/ci-token.mjs`. Nunca con la clave de producción.
4. **Aguante:** 1.000 mensajes seguidos y 24 horas con cortes de red. Cero perdidos, cero duplicados, mismo orden en los dos lados.
5. **Caos:** matar la app en cada paso del envío y de la importación; reiniciar una máquina de Fly; reloj del móvil adelantado; almacenamiento lleno.
6. **Navegadores:** Chrome, Safari y Firefox.
7. **Móviles reales:** iPhone con Safari y como app instalada, y Android con Chrome. Lo hace una persona con la lista de la Parte 14.
8. **Paquete:** con el interruptor apagado, 0 módulos del SDK 8.
9. **Lo de siempre:** `check:patterns`, `check:routes`, `check:copy`, `check:brand`, `check:traceability`, `tsc --noEmit`, `lint`, `build`, `test:run` y `test:crypto`.

Una prueba que falla a veces es un fallo. No se salta, no se repite hasta que pase y no se marca como inestable.

---

## 11. Corte, vigilancia y marcha atrás

**Puertas.** Si una no se cumple en su fecha, el operador decide ese día si se mueve el corte. Las fechas son la propuesta de O1.

| Fecha | Puerta |
|---|---|
| 31-dic | F0 y F1 cerradas. Ese día termina también la entrada con cartera de Ethereum: mira a quién afecta |
| 8-ene | F3 y F4 en verde contra el backend de pruebas. Prueba de conversión del historial hecha |
| 12-ene | F5 a F7 en verde. Aviso en la app |
| 15-ene | F8 y F9 sin fallos altos. Ensayo general, incluida la vuelta atrás |
| 19-ene | Corte |
| 1-feb | Cierra la red antigua. Desde aquí no hay vuelta atrás |

**Ensayo general,** en un despliegue aparte y con cuentas de prueba: migrar tres personas con historial, un grupo y una community; escribir; volver atrás; comprobar qué se pierde.

**El día del corte**
1. Copia de las dos bases de datos.
2. Las dos versiones de la app ya compiladas: la nueva y la de vuelta. El interruptor se fija al compilar, así que volver atrás es desplegar la otra.
3. Desplegar y comprobar con dos cuentas propias antes de avisar a nadie.
4. Cambiar a la vez los agentes (`LEDGERCHAT_NETWORK`).
5. Vigilar de cerca las primeras 4 horas y a diario durante 14 días.

**Se vuelve atrás si** en 30 minutos (umbrales propuestos, los confirma el operador): más del 2 % de los envíos falla, más del 5 % de la gente no consigue entrar, hay un solo caso de mensaje visible para quien no debe, o se pierde historial. **Qué se pierde al volver:** lo escrito en la red nueva no aparece en la antigua. El aviso para la gente se prepara antes, no ese día.

---

## 12. La noticia

Se publica cuando se cumplan las cuatro, y no antes:
1. la gente ya conversa en el backend propio;
2. han pasado 48 horas desde el corte sin volver atrás;
3. las ocho condiciones de la Parte 1 tienen su prueba;
4. `npm run check:copy` acepta el texto.

**Se puede decir, cuando sea verdad**
- «Ledger Chat ya funciona sobre su propio servidor de mensajería, con el código abierto de XMTP.»
- «Tus mensajes privados siguen cifrados de extremo a extremo: nuestro servidor los transporta y no puede leerlos.»
- «El historial de tu dispositivo viene contigo, en modo lectura.»

**No se puede decir**
- «Descentralizado» o «no dependemos de nadie»: el servidor lo operamos nosotros, sobre Fly.
- «Imposible de hackear», «auditado» o «100 % seguro».
- «Compatible con otras apps de XMTP»: deja de serlo.
- «Todo cifrado»: las communities públicas abiertas no lo están, y la base local del navegador tampoco.
- Nada que sugiera respaldo de XMTP Labs, Aztec o Fly.

**Borrador**

> Desde hoy, Ledger Chat funciona sobre su propio servidor de mensajería. Usa el código abierto de XMTP, y tus conversaciones privadas siguen cifradas de extremo a extremo: las transportamos, pero no podemos leerlas. Tu historial viene contigo. Abre la app, y si un contacto aún no ha entrado, te avisaremos cuando pueda recibir tus mensajes.

La última frase solo se publica si F7 construyó ese aviso.

---

## 13. Lo que no se hace

- Fusionar en `main`, cambiar secretos, mover el dominio o desplegar en Fly. Eso es del operador.
- Encender `NEXT_PUBLIC_XMTP_SELF_HOSTED` en producción antes de la puerta del 19-ene.
- Apagar la autenticación del backend.
- Meter un servidor nuestro en un grupo cifrado.
- Abrir una community que nació cifrada: allí se escribió creyendo que solo leían los miembros.
- Tocar `keys.ts`, `passkey.ts`, la derivación de cuentas, los topes de la beta o los textos legales. Para los legales, propuesta aparte (OD-8).
- Desactivar, saltar o debilitar una prueba para que pase.
- Decir que algo funciona sin haberlo ejecutado.

---

## 14. Plantillas

**Hallazgo**

```text
ID · gravedad · fecha
Qué puede hacer un atacante, en una frase:
Pasos para reproducirlo:
Causa (fichero:línea):
Arreglo:
Test que lo vigila:
Qué queda sin cubrir:
```

**Cierre de sesión para el operador** (10 líneas como máximo)

```text
Fase y PR:
Qué funciona ahora y con qué prueba:
Qué no se ha comprobado:
Fallos de seguridad encontrados:
Qué necesito de ti (una cosa, con su comando si lo hay):
Siguiente paso:
```

**Prueba en dos móviles** (la hace una persona)

```text
[ ] A escribe a B en privado. Llega. Segundos: __
[ ] B cierra la app del todo. A escribe. B abre y lo ve.
[ ] A pone modo avión, escribe, lo quita. Sale una sola vez.
[ ] A crea una community privada. B entra con el enlace. Segundos: __
[ ] A y B escriben en ella. Los dos ven lo mismo y en el mismo orden.
[ ] A expulsa a B. B no ve lo que A escribe después.
[ ] B abre Ledger Chat en un ordenador. Ve sus chats.
[ ] El historial de antes está y se puede leer.
[ ] Una llamada de 1 minuto.
Móviles, versiones y capturas: __
```

---

## Primera orden

F0.5 y F0 están en sus PR. Sigue por aquí:

1. Lee las respuestas del operador a la Parte 5. Si faltan, trabaja con las recomendadas y márcalo.
2. F1: escribe los comandos que tiene que ejecutar el operador y prepara la prueba en negativo.
3. F2: `lib/xmtp/contract.ts` a partir de `scripts/xmtp/sdk-map.json`, en un PR por zona.
4. ~~Adelanta la primera tarea de F6, la conversión del historial.~~ Hecho el 25-dic: funciona (F6).

## Fuentes

- [XMTP: cierre de la red alojada](https://blog.xmtp.org/self-hosted-xmtp/)
- [XMTP: migrar a un backend propio](https://xmtp.org/get-started/migrate-to-self-hosted/)
- [XMTP: guía de cambios del SDK de navegador](https://xmtp.org/get-started/migrate-to-self-hosted/browser-sdk-upgrade-guide/)
- [XMTP: ejecutar el backend](https://xmtp.org/get-started/run-the-backend/)
- [XMTP: el SDK de navegador no cifra la base local](https://docs.xmtp.org/chat-apps/core-messaging/create-a-client)
- [libxmtp #3797: la clave se ignoraba en silencio](https://github.com/xmtp/libxmtp/issues/3797)
- [sqlite-wasm-rs: SQLite cifrado en WebAssembly](https://github.com/Spxg/sqlite-wasm-rs)
- En el repositorio: `docs/xmtp/SELF_HOSTED_MIGRATION.md`, `docs/xmtp/FLY_IO.md`, `docs/plan/PROTOCOLO_MAESTRO.md` §8, `docs/communities/OPEN_COMMUNITIES.md`
