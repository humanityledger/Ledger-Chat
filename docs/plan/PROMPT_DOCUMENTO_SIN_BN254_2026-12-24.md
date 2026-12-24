# PROMPT · Documento propio y claves poscuánticas: sin BN254, sin ZKPassport, conservando el ID card

> Versión 2 · 24-dic-2026 · escrito sobre `main` en `dc28777`.
> **Qué cambia respecto a la 1:** bloque Q (resistencia cuántica de las claves propias), T11 a T16, D8 a D10, ataques A25 a A36 y un orden de trabajo nuevo. Corrige dos errores: ignoraba el ADR 007 y prohibía usar el X-Wing ya liberado.
> No repite la Parte D de `PROMPT_PAGOS_SOLVENCIA_Y_POSTCUANTICO.md` (mensajes): la completa.
> Mandan antes que este archivo: `CLAUDE.md` y `docs/plan/PROTOCOLO_MAESTRO.md`. Donde este prompt los cambia, lo dice y pide un ADR.
> Primera sesión: léelo entero. Después: solo las Partes 2, 4 y 5, y la fase activa.

## Estado a 24-dic-2026

| Fase | Estado |
|---|---|
| F0, Q1 | Hechas. Se activan al fusionar |
| F1, F2, F3 | Hechas y apagadas. Falta el documento real del operador |
| F4 | Hecha. El cambio de la tarjeta espera permiso (`claude/doc-pq-tarjeta`). El aviso «Vuelve a verificar» espera a F5: hoy no habría qué pulsar |
| Q2 | Hecha sin conectar |
| Q3 | Hecha y apagada (`PQ_SIGNIN`) |
| Q4 | Hecha sin conectar y sin esperar a D10: la firma noble. Falta la raíz del operador |
| Q5 | Cruces semanales hechos. El tramo de Cloudflare al servidor no se puede mirar desde fuera |
| F5 a F8 | Sin empezar: necesitan móviles, documentos y decisiones |

**Lo que este plan decía mal y el código hace bien.** `personKey` usa solo el primer nombre, porque es lo que da ZKPassport. El identificador antiguo se calcula con una sola forma de la firma, la menor. Los agentes no necesitan X-Wing: su clave la crea el servidor, se puede revocar y viaja dentro de TLS. `assurance` y `proofSystem` son una tabla aparte, para que nada de lo que lee una verificación dependa de ella. Hay un modo más, `recheck`, solo para cuentas ya verificadas. La lógica de `/api/personhood/verify` no se extrajo: cinco tests vigilan esa ruta y la nueva solo usa las mismas funciones.

Evidencia: `docs/audit/VERIFICATION_2026-12-24_DOCUMENTO_Y_CLAVES.md`.

**Para arrancar, pega esto:**

```text
Lee docs/plan/PROMPT_DOCUMENTO_SIN_BN254_2026-12-24.md y sigue la Parte 2.
Trabaja en la primera fase sin cerrar, en el orden de la Parte 6. Un PR por tarea, sin fusionar.
Al terminar dime: qué quedó probado, qué no, y qué necesitas de mí.
```

---

## 1. Misión

Hoy una persona verifica su cuenta con una prueba de ZKPassport sobre BN254. La misión es que Ledger Chat compruebe por sí mismo la firma que el Estado puso en el chip del documento, sin BN254 y sin depender de ZKPassport, y que nadie pierda su cuenta, su nombre verificado ni su ID card.

**Está terminado cuando se cumplen las once, cada una con su prueba enlazada:**

1. Un pasaporte y un carné de identidad reales se verifican en un iPhone y en un Android sin abrir ZKPassport.
2. Ninguna línea de esa verificación usa una prueba sobre BN254.
3. Una cuenta verificada antes con ZKPassport se vuelve a verificar y conserva dirección, @usuario, nombre y tarjeta.
4. Esa misma persona no puede abrir una segunda cuenta por la vía nueva.
5. Copiar los datos de un chip ajeno no sirve para verificarse en su nombre (salvo lo aceptado por escrito en D3).
6. Todos los ataques de la Parte 7 tienen su test en verde o una aceptación escrita del operador.
7. ZKPassport está cerrado para cuentas nuevas. Mientras siga abierto, la seguridad real es la de BN254.
8. La app, la privacidad y `/docs` dicen exactamente lo que hace el código.
9. Ninguna clave de una cuenta viaja protegida solo por una curva elíptica (Q1).
10. Romper secp256k1 no basta para entrar en una cuenta de passkey con la firma híbrida activa (Q3), ni para abrir una wallet privada nueva (Q2).
11. Cada algoritmo tiene nombre, versión y recambio previsto, y un test impide añadir uno sin inventariarlo.

### Cómo se interpreta el encargo

- **«Otra curva más segura».** No se cambia BN254 por otra curva de pruebas. Se elimina la prueba con curva: se comprueba directamente la firma del Estado y, más adelante, se añade una prueba basada en hashes. El motivo está en la Parte 3.
- **«Miles y miles de líneas».** No hay mínimo de líneas ni se rellena. Cada línea de un verificador es superficie de ataque. El volumen saldrá sobre todo de tests y de casos adversariales. Si algo se resuelve con menos código y las mismas pruebas, gana lo corto.
- **«Máxima capacidad cuántica».** Se entiende como máxima resistencia a ordenadores cuánticos. Aquí no se usa ninguno. Lo que se puede proteger se protege con dos barreras independientes; lo que depende de otros se dice (Parte 8).
- **«Máxima seguridad».** Significa que cada ataque conocido tiene un test que falla si alguien quita la defensa. No escribas «inhackeable», «100 % seguro» ni «a prueba de cuántica» en ningún sitio.

---

## 2. Protocolo de cada sesión

**Al empezar**
1. `git fetch origin main` y rama nueva: `claude/doc-fN-tema`.
2. Mira los PR abiertos. Si alguno toca `lib/personhood/`, `app/api/personhood/` o `components/personhood/`, coordina antes de editar.
3. Lee la fase activa y las últimas entradas de `EXECUTION_LEDGER.md`.
4. Revalida la Parte 3: son noticias de este mes y cambian. Si algo cambió, corrige este archivo primero.
5. Ejecuta `npx vitest run test/unit/personhood test/unit/same-person test/unit/connect test/unit/security` y guarda el resultado como línea base.

**Mientras trabajas**
- Primero el test que falla, después el código.
- Nada de criptografía escrita a mano: firmas con `node:crypto`, ASN.1 con `@peculiar/*` y `asn1js`.
- Ningún dato de un documento real en el repositorio, los logs, los tests, las capturas ni el chat. Los fixtures son sintéticos o el ejemplo público de ICAO.
- Los errores llevan un código (`SOD_SIGNATURE`), nunca un valor leído del documento.

**Al terminar**
- Los gates de `PROTOCOLO_MAESTRO.md` §8.1. Un PR por tarea, sin fusionar.
- Informe con tres listas: probado (con el comando), no probado (y por qué), necesito de ti.

---

## 3. Lo que se sabe, y con qué certeza

**[P]** probado el 24-dic-2026 con un prototipo · **[C]** leído en el código · **[F]** fuente pública · **[?]** sin confirmar

### 3.1 Por qué no basta con cambiar de curva

| Hecho | Certeza |
|---|---|
| La Ethereum Foundation pidió el 6-dic tratar BN254 como insegura, también frente a ordenadores corrientes. No publicó el ataque ni propuso otra curva. | [F1] |
| Vitalik Buterin dijo ese día que BLS12-381, el recambio habitual, ya no es «cómodamente segura». | [F2] |
| El aviso de la NSA del 2-dic pide localizar las curvas que no sean P-384 o P-521, EdDSA y la criptografía de emparejamientos. | [F3] |
| De ahí deduce Filippo Valsorda que las curvas de 256 bits (P-256, Curve25519) están rotas o muy debilitadas. La NSA no lo ha confirmado. | [F3] [?] |
| Según el New York Times, investigadores de Anthropic calculan que el ataque costaría de cientos a miles de millones de dólares. No hay ruptura pública demostrada. | [F4] [?] |
| ZKsync aprobó añadir un segundo sistema de pruebas basado solo en hashes. El anterior, que depende de BN254, sigue en uso a la vez. | [F5] |

**Conclusión de diseño:** quitar la curva donde se pueda, exigir 384 bits o RSA de 3072 donde no, y poder cambiar de algoritmo sin rehacer el sistema.

### 3.2 Lo que hay en el código

- `lib/personhood/verify.ts` verifica con `@zkpassport/sdk` 0.22.0. Si el verificador local falla, pregunta a la API de ZKPassport. [C]
- `lib/personhood/keys.ts` guarda dos huellas: `docKey` (del identificador de ZKPassport) y `personKey` (del nombre y la fecha de nacimiento). [C]
- `lib/personhood/store.ts` (`bindPerson`) impone una persona, una cuenta. Escribe `method: 'zkpassport'` fijo. [C]
- `lib/personhood/identity-local.ts` guarda el ID card cifrado en el dispositivo. Su `method` solo admite `'zkpassport'`. [C]
- El freno `PERSONHOOD_DAILY_NEW_MAX` ya existe; vacío significa sin límite. [C]
- No existe app nativa: ni `ios/`, ni `android/`, ni `capacitor.config.*`. Está en F1 de `PROMPT_TESTFLIGHT_Y_LIQUID_GLASS.md`. [C]
- Ningún documento del repositorio menciona el aviso de la NSA, y `lib/security/bn254.ts` dice en público «Passkeys use P-256 and are not concerned». [C]
- Otras piezas en curvas de 256 bits: passkeys (ES256), la cuenta (secp256k1), XMTP (Ed25519 y X25519), y las firmas ES256 de `lib/same-person/document.ts` y `lib/xmtp/backend-token.ts`. [C]

### 3.3 Lo que demostró el prototipo

Con Node 22.24 y las versiones que ya están en `package-lock.json` (`@peculiar/asn1-cms` 2.11.1, `@peculiar/asn1-schema` 2.11.1, `asn1js` 3.0.10):

- **Siete combinaciones verificadas** con autoridades sintéticas: RSA-4096 con RSA-2048 (PKCS#1 y PSS) y con P-256, P-384, P-521, y Brainpool 256 y 384 con parámetros explícitos. [P]
- **42 manipulaciones rechazadas** (seis por combinación): dato cambiado, firma alterada, autoridad ajena, grupo de datos no firmado, bytes sobrantes y fecha caducada. [P]
- Una comprobación tarda entre 2 y 4 ms en este entorno. [P]
- **Ataque encontrado:** una firma ECDSA `(r, s)` tiene una gemela válida `(r, n−s)`. El mismo pasaporte da así dos SOD distintos y ambos verifican. Si la identidad de una persona depende de los bytes de la firma, tendría dos. Cierre en T4. [P]
- **Trampa encontrada:** en RSA-PSS la longitud de la sal se lee de los parámetros. Suponerla rechaza firmas válidas. [P]

**No se ha probado ningún documento real, ningún móvil ni ninguna lista maestra real.**

### 3.4 Lo que encontró la revisión cuántica

| Hallazgo | Certeza |
|---|---|
| **H1. La wallet privada depende de secp256k1.** Sus claves salen por HKDF de una firma de la clave de Ethereum (`lib/aztec/wallet/keys.ts`), también en las cuentas de passkey (`signTypedDataWithPasskey`). Con claves sintéticas, quien tiene solo la clave secp256k1 obtiene exactamente las mismas claves de la wallet, sin la passkey. | [P] |
| La alternativa existe y no se usa: `deriveAccountKeys` ya calcula `aztecSecret` directamente del secreto de la passkey, sin curvas. Nadie lo llama. | [C] |
| Una firma ECDSA deja recuperar la clave pública. El servidor las recibe al entrar, y XMTP las usa para registrar la identidad. | [C]; que en XMTP sean públicas, [?] |
| **H2. «Añadir dispositivo» envía la raíz de la cuenta protegida solo con ECDH P-256** (`lib/g8/deviceKey.ts`), a través de nuestro servidor. Quien grabe ese cifrado y rompa P-256 más adelante obtiene la cuenta entera. | [C] |
| **H3. Vincular un ordenador** acuerda la clave del canal con P-256 o X25519, y por ese canal viaja la firma que abre la wallet (`lib/link/channel.ts`). Mismo riesgo. La vinculación de agentes también usa P-256 (`lib/agents/pairing.ts`). | [C] |
| Ninguno de esos canales está en `crypto-formats.ts` ni en `post-quantum.ts`. `/docs` sí dice que se usa P-256, pero no que sea un riesgo. | [C] |
| El servidor no verifica firmas WebAuthn. La barrera real de la passkey es su secreto PRF, que es simétrico; ES256 no protege nada aquí. Ofrecer passkeys ML-DSA hoy no aportaría seguridad. | [C] |

**Nada de esto es un ataque disponible hoy:** exige romper una curva de 256 bits. H2 y H3 urgen porque lo que se graba hoy se puede abrir después.

**Piezas de recambio probadas** (`@noble/post-quantum` 0.8.1 frente a OpenSSL 3.5.10 en Node 24.24, con claves sintéticas):

- ML-DSA-65 derivada del secreto de la passkey: siempre da la misma clave; firma una implementación y verifica la otra; rechaza firma alterada y mensaje distinto. Clave 1.952 bytes, firma 3.309. [P]
- ML-DSA-87 (4.627 bytes) y SLH-DSA-SHA2-256s (29.792 bytes, cerca de 1 s por firma): firma OpenSSL y verifica noble. [P]
- El X-Wing del repositorio y el de noble dan la misma clave pública y coinciden en 100 de 100 acuerdos. [P]
- **Prototipo de Q1:** la raíz sellada con X-Wing se abre en su destino. Sigue cerrada si se conoce solo el secreto X25519 o solo el de ML-KEM, y rechaza v1 y el contexto de otra petición, cuenta o credencial. [P]
- **Prototipo de Q3:** entra quien tiene las dos firmas. Se rechazan: sin firma ML-DSA, la de otra cuenta, otro nonce, otro dominio, versión anterior y firma clásica ajena. [P]
- Son prototipos fuera de la app: demuestran el diseño, no la integración. A30, A31, A34 y A36 no se han probado.
- Node 22.24, el de producción, no ofrece ML-DSA en su API. Node 24.24 sí. [P]

**Estado de los algoritmos:** Anthropic publicó el 30-nov un algoritmo cuántico contra retículos, la base de ML-KEM y ML-DSA. No es práctico contra ellos y siguen recomendados, pero reduce la confianza a largo plazo en esa familia. SLH-DSA se basa solo en hashes y no está afectada. [F9]

### 3.5 Los documentos

- Un análisis de las listas públicas cuenta 601 claves raíz de país (CSCA) de 141 emisores. Unas 49 son de 256 bits. Catorce emisores tienen una raíz válida de 256 bits, y siete de ellos no tienen otra. [F6]
- Cambiar nuestra tecnología no arregla la firma del país. Si la del documento es débil, el documento es débil. Cierre en T5.
- Las claves EC de estos certificados suelen llevar parámetros explícitos, como pide ICAO. Muchas librerías los rechazan. [F7]

---

## 4. Decisiones técnicas cerradas

**T1. Firma del Estado, comprobada directamente.** Autenticación pasiva de ICAO 9303: los datos leídos coinciden con el SOD, el SOD lo firmó un emisor de documentos (DSC) y a este lo certificó una raíz (CSCA) de nuestra lista.

**T2. El chip tiene que estar presente.** La autenticación pasiva no detecta copias: un hotel que leyó tu pasaporte tiene los mismos datos.
- Si el SOD incluye DG15, se exige autenticación activa sobre un reto del servidor.
- Si incluye DG14, se exige autenticación de chip dirigida por el servidor.
- Si el SOD los declara y el móvil no los envía, se rechaza. Si no declara ninguno, manda D3.
- El reto se deriva del nonce de un solo uso y de la cuenta.

**T3. La continuidad se conserva calculando el identificador antiguo.** El identificador de ZKPassport es un hash Poseidon2 de DG1, el contenido del SOD y su firma, más el dominio y el ámbito (`calculatePrivateNullifier` y `getScopeHash` en `@zkpassport/utils`, Apache-2.0). Se puede calcular desde el chip, así que las cuentas existentes se reconocen por su mismo `docKey`. [C] Falta confirmarlo con un documento real (F2). Poseidon2 es aquí un hash; no usa la curva.

**T4. Dos huellas de documento.**
- `v1`: la de T3, solo para reconocer cuentas antiguas. Se calcula con las dos formas de la firma, `s` y `n−s`.
- `v2`: HMAC de Estado emisor, tipo y número de documento. No depende de la firma. Es la que impone la unicidad y se guarda en `PersonhoodDocument`, que ya existe.
- `personKey` no cambia: el nombre y la fecha salen de la misma zona legible.

**T5. Política de algoritmos en un solo archivo.** Se aplica a la cadena entera; manda el eslabón más débil.

| Nivel | Cadena | Efecto |
|---|---|---|
| `strong` | RSA ≥ 3072 o EC ≥ 384 bits, con SHA-256 o superior | Sello |
| `legacy` | RSA-2048 o EC de 256 bits en algún eslabón | Lo decide D3 |
| Rechazado | SHA-1, RSA < 2048, EC < 256, curva o algoritmo desconocido | Sin sello, con su motivo |

**T6. La vía más débil define la seguridad.** Añadir la vía nueva sin cerrar la antigua no protege: quien pueda falsificar usará la antigua.

**T7. Apagado por defecto y reversible.** `PERSONHOOD_CHIP=off | shadow | on`. En `shadow` se comprueba y se mide sin conceder nada.

**T8. Los datos del documento.** Viven en la memoria de la petición, nunca en disco, cola, log, traza ni error. Viajan sellados con X-Wing hasta nuestro servidor (T11), porque Cloudflare termina el TLS. La foto (DG2) no sale del móvil: basta con su hash.

**T9. La lista de raíces se cura, no se vuelca.** Se verifica la firma de la lista maestra, cada raíz se fija por SHA-256 con su origen y fecha, y entra por PR. Retirar una raíz en una emergencia es un cambio de una línea.

**T10. Pruebas de conocimiento cero, después y sin curvas.** Candidato: ProveKit v1.0.2 (MIT), basado en hashes. Prohibido su envoltorio Groth16, que vuelve a BN254. Su aritmética usa el campo escalar de BN254, pero no la curva; documéntalo para que nadie lo confunda.

### Bloque cuántico

**T11. Para cifrar: siempre híbrido.** X-Wing (ML-KEM-768 y X25519): hay que romper los dos. Se usa el módulo ya liberado por el ADR 007, `lib/crypto/pq-envelope/runtime.ts`; cada importador nuevo se añade a `internalRelease` con su evidencia. El CI compara cada semana con noble y con OpenSSL. Una sola implementación en producción.

**T12. Para firmar: dos familias distintas donde la clave vive años.**

| Uso | Algoritmo | Motivo |
|---|---|---|
| Entrar en la cuenta | secp256k1 **y** ML-DSA-65 | Compatible con lo actual; hacen falta las dos |
| Declaraciones del servidor | ML-DSA-87 | Se renueva cada pocos meses |
| Raíz que certifica esas claves | SLH-DSA-SHA2-256s, fuera de línea | Solo hashes: resiste aunque fallen los retículos |

**T13. Las claves nuevas salen del secreto de la passkey**, con HKDF y una etiqueta propia. No se modifica ninguna derivación existente.

**T14. Sin vuelta atrás silenciosa.** Cuando una cuenta registra su clave ML-DSA, entrar sin ella se rechaza. Un dispositivo que solo entiende el formato antiguo recibe «actualiza la app», nunca el formato débil.

**T15. Todo formato se nombra.** `device-add`, `device-wrap`, `link-channel` y `agent-pairing` entran en `crypto-formats.ts` y en `post-quantum.ts`. Un test busca usos de ECDH y de firma en el código y falla si alguno no está inventariado.

**T16. Cada verificación guarda su fecha y los algoritmos de su cadena.** Si un algoritmo cae en una fecha, se sabe qué cuentas se verificaron antes y cuáles hay que repetir. Las firmas de los pasaportes no resisten a un ordenador cuántico y no se pueden cambiar desde aquí: haberlas comprobado antes es la mejor defensa disponible.

---

## 5. Decisiones que solo toma el operador

Pregunta por las que bloqueen la fase activa. Si no hay respuesta, trabaja con lo recomendado y déjalo apagado.

| # | Decisión | Opciones | Recomendado |
|---|---|---|---|
| D1 | Qué ve el servidor | (a) DG1 y SOD en memoria un instante · (b) nada, esperando a F7 | (a) para la beta. Es **más** de lo que ve hoy: añade número de documento, sexo y caducidad |
| D2 | Comprobar el rostro sin ZKPassport | (a) sin rostro: «documento verificado», no «persona verificada» · (b) modelo en el móvil con prueba de vida · (c) proveedor comercial | (a) en `shadow`; elegir (b) o (c) antes de F8. Sin rostro, quien tenga tu pasaporte puede usarlo |
| D3 | Documentos `legacy` y chips sin prueba de presencia | (a) aceptar con sello distinto y tope diario · (b) rechazar | (a) para chatear; (b) para la beta de pagos |
| D4 | Quién mantiene las raíces | Persona, frecuencia y suplente | Revisión mensual y ante cada aviso |
| D5 | Lectura del chip | (a) app iOS y Android · (b) cartera europea EUDI por la web · (c) ambas | (a); investigar (b) en F5 |
| D6 | Cuándo se cierra ZKPassport a cuentas nuevas | Fecha y condiciones | Al cumplir F8 |
| D7 | Evaluación de impacto (RGPD) | Quién y cuándo | Antes de `on`. La auditoría externa ya la descartaste en el ADR 007; reconsidérala solo para `lib/document`, que tratará datos de pasaportes |
| D8 | Wallets privadas existentes (H1) | (a) solo las nuevas usan la raíz v2 · (b) además, ofrecer una mudanza que cada persona aprueba y paga | (b), y pronto: con 100 personas y 100 cUSDC de tope, nunca será más barato |
| D9 | Exigir la firma híbrida al entrar | Fecha, y qué pasa con las cuentas de wallet de Ethereum, que no tienen secreto PRF | Exigirla por cuenta desde que la registra; a las de wallet, ofrecerles pasar a passkey |
| D10 | Pasar producción a Node 24 | Sí o no | Sí, en un PR propio: da ML-DSA y SLH-DSA nativos al servidor |

**ADR obligatorio antes de F3:** `PROTOCOLO_MAESTRO.md` §1.5 prohíbe debilitar «ZKPassport en el servidor». Este trabajo lo sustituye. Escribe `docs/ADR/008-documento-propio.md` como propuesta y espera la aprobación del operador.

---

## 6. Fases

🟢 se puede hacer hoy, solo con código · 🟠 necesita personas, dispositivos o terceros

**Orden:** F0 → Q1 → F1 → F2 → Q2 → Q3 → F3 → F4 → Q4 → F5 → F6 → F8. Q5 y F7 van en paralelo. Q1 va antes que el pasaporte porque protege claves que se pueden estar grabando hoy.

### F0 · Decir la verdad y poner el freno 🟢
- Añadir a `lib/security/post-quantum.ts` y `lib/security/bn254.ts` el aviso de la NSA, con fuente y fecha, separando lo publicado de lo deducido. Corregir la frase sobre P-256 en los cinco idiomas y en `docs/PERSONHOOD.md`.
- Inventario de toda pieza en curvas de 256 bits, con dueño y plan, incluidos H1, H2 y H3 (T15).
- Borrador del ADR 008.
- **Operador, hoy:** poner un número en `PERSONHOOD_DAILY_NEW_MAX`.
- **Puerta:** `bn254.test.ts` y `post-quantum-claims.test.ts` en verde, con un caso nuevo que falle si se borra el aviso.

### F1 · Núcleo verificador 🟢
Todo en `lib/document/`, solo servidor, sin red ni base de datos.

| Archivo | Hace |
|---|---|
| `errors.ts` | Códigos cerrados, sin valores |
| `tlv.ts` | Lector estricto: límites, longitudes, sin bytes sobrantes |
| `mrz.ts` | TD1, TD2 y TD3; dígitos de control; siglo del nacimiento; nombres truncados |
| `sod.ts` | CMS, atributos firmados, firma (parte del Anexo A) |
| `chain.ts` | DSC a CSCA, uso de clave, fechas, país, revocación |
| `policy.ts` | La tabla T5, y nada más decide algoritmos |
| `roots.ts` | Raíces fijadas por SHA-256, con origen y fecha |
| `chip-presence.ts` | T2 |
| `verify.ts` | Una función: entra la lectura, sale `{ ok, level, person, document }` o un código |

- Fixtures generados por script con OpenSSL en el momento del test. Sus claves no se guardan.
- `@peculiar/asn1-cms`, `asn1-schema` y `asn1js` pasan a dependencias directas con versión exacta.
- **Puerta:** los ataques A01 a A18 en verde; fuzzing de al menos 100.000 entradas sin colgarse ni salir con un error sin código; el mismo resultado dentro de la imagen de Docker de producción.

### F2 · Continuidad de cuentas 🟢 (la confirmación final, 🟠)
- `legacy-id.ts`: el identificador antiguo desde DG1 y SOD.
- `docKeyV2` en `keys.ts`. `bindPerson` recibe método, nivel y las dos huellas.
- Migración aditiva: `assurance` y `proofSystem` en `PersonhoodBinding`, con valor para las filas existentes.
- Casos: cuenta antigua que vuelve; documento renovado; nombre de una sola palabra (`personKey` nulo); homónimos con la misma fecha; persona suspendida.
- **Puerta:** tests de los cinco casos. **Con el operador:** su documento, leído por las dos vías, da el mismo `docKey`. Se compara solo la huella.
- **Si no coincide, para.** Sin T3 hace falta otro plan de migración: reverificación con la sesión abierta y `personKey`.

### F3 · API 🟢
- `POST /api/personhood/document/challenge` y `/verify`, con el nonce de un solo uso, la cookie, los límites, la cola y el freno que ya usa `/api/personhood/verify`.
- Extrae a una función común lo que hoy hace esa ruta después de verificar. No dupliques las reglas.
- Capa de cifrado de T8 con X-Wing (T11). La clave pública del servidor va firmada y fijada en la app, con identificador y caducidad; la privada nunca está en el repositorio.
- **Puerta:** ataques A19 a A24; un test que recorra logs y errores buscando los datos del fixture y no encuentre ninguno; con `PERSONHOOD_CHIP=off`, las rutas responden 404 y nada cambia.

### F4 · ID card 🟢
- `LocalIdentity.method` admite `'zkpassport' | 'chip'`. Las tarjetas guardadas se siguen abriendo sin tocarlas.
- `IdentityCard.tsx` muestra el método y el nivel reales. Con D2 (a) dice «documento verificado».
- El diseño no cambia. Sigue diciendo que no es un documento de identidad.
- Aviso «Vuelve a verificar» para cuentas con `ultrahonk-bn254`, sin quitarles nada.
- **Puerta:** cinco idiomas; una tarjeta creada con el código actual se abre con el nuevo; `check:copy` y `check:brand` en verde.

### F5 · Leer el chip 🟠
La web no puede hacerlo: Web NFC no habla con el chip de un pasaporte.
- **App:** depende de F1 y F2 del plan de iPhone, una cuenta de Apple con el permiso NFC, un Mac y móviles físicos. Pasaportes y carnés con PACE. Comprueba la licencia de cada librería candidata antes de elegir.
- **Cartera EUDI:** la norma europea pide una por Estado miembro desde el 24-dic-2026. [F8] Investiga cuáles funcionan, el registro como parte verificadora y con qué algoritmo firman. Solo un informe, sin código de producción.
- **Puerta:** diez documentos de al menos cuatro países, con permiso escrito y sin guardar datos: país, nivel, resultado y tiempo.

### F6 · Rostro 🟠
Según D2. La comparación se hace en el móvil. Un resultado calculado en el móvil se puede falsificar con una app modificada: exige App Attest o Play Integrity y dilo en la documentación. Son datos biométricos: evaluación de impacto antes de escribir código de producción.

### F7 · Que el servidor no vea el documento 🟠
Prueba de viabilidad de T10, máximo dos semanas, fuera de `main`.
- Medir en un iPhone y un Android de gama media: tiempo, memoria, tamaño de la prueba y verificación en servidor.
- Riesgos conocidos: el ejemplo de pasaporte de ProveKit solo cubre RSA; su documentación dice que WASM no pasó la comprobación cruzada y que las de iOS y Android siguen pendientes. [C, commit `0e9435e`]
- **Sigue solo si** cubre RSA-4096 y EC-384, tarda menos de 30 s en gama media y no usa Groth16. Si no, informe y fin.

### F8 · Cambio 🟠
1. `shadow` dos semanas: motivos de rechazo por país, sin identificar a nadie.
2. `on` para voluntarios. Reverificación con la sesión de passkey abierta.
3. ZKPassport cerrado a cuentas nuevas y a la beta de pagos (D6).
4. Quien no pueda reverificar pierde el sello en la fecha anunciada, nunca la cuenta ni su dinero.
5. Quitar `@zkpassport/sdk` del servidor. Queda la función de T3 mientras haya cuentas antiguas.

**Marcha atrás:** `PERSONHOOD_CHIP=off`. Las cuentas ya reverificadas conservan su sello. Ensáyala una vez de verdad.

### Q1 · Las claves que viajan, selladas con X-Wing 🟢
- `hl/g8/device-add/v2`: el dispositivo nuevo envía una clave X-Wing de un solo uso (1.216 bytes) y el código de emparejamiento la resume entera. La raíz se sella con X-Wing, HKDF y AES-256-GCM, con los mismos datos asociados que hoy.
- Lo mismo para el canal del ordenador vinculado y para los agentes.
- Los límites de tamaño del relé (`DEVKEY_PUB_RE` y similares) pasan a depender de la versión.
- v1 se retira cuando ningún cliente lo use, en 30 días como máximo. Entre dos clientes nuevos, v1 nunca se negocia.
- **Puerta:** A25 a A29; prueba real entre un iPhone y un ordenador.

### Q2 · Wallet privada con raíz v2 🟢 diseño · 🟠 activación
- `root_v2 = HKDF(secreto PRF, "hl/aztec/root/v2")`, sin pasar por ninguna firma.
- Toca zona protegida (`PROTOCOLO_MAESTRO.md` §1.4): ADR 009, aprobación del operador y ningún cambio en v1.
- Solo cuentas nuevas primero. La mudanza de las existentes mueve dinero: la aprueba y la firma cada persona, con importe y destino a la vista.
- La copia de v1 no se borra mientras exista saldo o una reclamación pendiente.
- **Límite que se dice en la app:** cierra nuestro eslabón. Las claves y las pruebas de Aztec siguen en curvas.
- **Puerta:** A30 y A31; vectores fijos; recuperación en un segundo dispositivo; ensayo en la red de pruebas.

### Q3 · Entrar con firma híbrida 🟢
- Clave ML-DSA-65 desde el secreto PRF, con la etiqueta `hl/g8/mldsa65/v1`. El servidor guarda solo la pública.
- El primer registro exige una sesión clásica recién abierta y avisa en los demás dispositivos.
- Las dos firmas cubren el mismo mensaje: dominio, nonce, dirección, clave ML-DSA y versión.
- Con el XMTP propio, el permiso para publicar se emite solo tras la entrada híbrida.
- **Puerta:** A32 a A35; ninguna cuenta de prueba queda bloqueada al borrar datos, cambiar de móvil o usar una versión antigua.

### Q4 · Declaraciones del servidor 🟢, tras D10
- `same-person` firma con ML-DSA-87, certificada por la raíz SLH-DSA. ES256 se mantiene solo mientras haya clientes antiguos.
- El token de XMTP sigue en ES256 hasta que su backend admita otra cosa.
- La raíz se genera fuera de línea, en presencia del operador, con dos copias. Se ensaya la rotación.
- **Puerta:** A36.

### Q5 · Conexiones y terceros 🟢/🟠
- Comprobar desde fuera si el tramo de Cloudflare a nuestro servidor negocia X25519MLKEM768. Hoy el inventario dice «no verificado».
- Ampliar `pq-reverify.yml` con los cruces entre implementaciones y los vectores ACVP de ML-DSA y SLH-DSA.
- Seguimiento con fecha: mensajes (Parte D del otro prompt), Aztec, passkeys ML-DSA con PRF, pasaportes con firma poscuántica.

---

## 7. Ataques que hay que intentar

Cada fila es un test. Debe fallar si se quita la defensa: compruébalo quitándola una vez.

| # | Ataque | Resultado exigido |
|---|---|---|
| A01 | Cambiar una letra de DG1 | `DG1_HASH` |
| A02 | Alterar un byte de la firma | `SOD_SIGNATURE` |
| A03 | CSCA inventada con el mismo nombre que la real | `UNTRUSTED_SIGNER` |
| A04 | DSC del país X firmando un documento del país Y | `COUNTRY_MISMATCH` |
| A05 | Certificado sin permiso de firma, o DSC usado como raíz | `KEY_USAGE` |
| A06 | Dos firmantes, cero firmantes o dos certificados | `SIGNERS` |
| A07 | Grupo de datos repetido en la lista del SOD | `LDS_DUPLICATE_DG` |
| A08 | Grupo de datos que el SOD no declara | Rechazado |
| A09 | Bytes sobrantes o longitudes falsas | Rechazado, sin excepción libre |
| A10 | SHA-1, RSA-1024 o curva desconocida | Rechazado por política |
| A11 | Curva explícita con un parámetro cambiado | Rechazado |
| A12 | RSA-PSS con sal distinta de la declarada | `SOD_SIGNATURE` |
| A13 | DSC fuera de fechas o revocado; documento caducado | Código propio de cada caso |
| A14 | Dígito de control de la MRZ incorrecto | `MRZ_CHECK` |
| A15 | Atributo `contentType` ausente o distinto | Rechazado |
| A16 | Entrada de 10 MB o ASN.1 con mil niveles | Rechazado en menos de 50 ms |
| A17 | Nacidos en 1926 y 2026, con el mismo «26» | Siglo correcto o rechazo explícito |
| A18 | Datos copiados de un chip, sin el chip | Rechazado si el SOD declara DG14 o DG15 |
| A19 | Firma gemela `(r, n−s)` para abrir otra cuenta | Misma persona, misma cuenta |
| A20 | Repetir una respuesta válida, o usarla en otra cuenta | `REQUEST_EXPIRED` o `WRONG_ACCOUNT` |
| A21 | Omitir DG15 aunque el SOD lo declare | Rechazado |
| A22 | Dos altas simultáneas del mismo documento | Una sola cuenta |
| A23 | Persona con cuenta de ZKPassport que intenta otra por chip, y al revés | `DOCUMENT_TAKEN` o `PERSON_TAKEN`, sin revelar la otra cuenta |
| A24 | Falsificar por ZKPassport cuando el chip ya está `on` | Cerrado para cuentas nuevas |
| A25 | Conocer el secreto X25519 de una vinculación grabada | La raíz sigue cerrada por ML-KEM |
| A26 | Conocer el secreto ML-KEM de esa vinculación | La raíz sigue cerrada por X25519 |
| A27 | El relé cambia la clave X-Wing | El código de emparejamiento no coincide |
| A28 | El relé ofrece v1 a dos clientes nuevos | Rechazado, sin repetir en v1 |
| A29 | Texto cifrado de otra petición, cuenta o dispositivo | Rechazado |
| A30 | Tener la clave secp256k1 y pedir la raíz v2 | No se puede calcular |
| A31 | Cambiar una letra de la etiqueta de derivación | Falla el vector fijo |
| A32 | Entrar solo con la firma clásica en una cuenta híbrida | `PQ_REQUIRED` |
| A33 | Firma ML-DSA de otra cuenta, otro nonce u otro dominio | Rechazada |
| A34 | Registrar otra clave ML-DSA con una sesión robada | Exige la clave anterior o un segundo dispositivo |
| A35 | Quitar del mensaje el campo de versión | Rechazado |
| A36 | Clave ML-DSA del servidor no certificada por la raíz | Rechazada |

---

## 8. Lo que este trabajo no arregla

Dilo así en la documentación:

- **Los pagos privados siguen en BN254.** Las pruebas son de Aztec y no se cambian desde aquí. No subas el tope de la beta ni toques `CUSDC_GATES` por este trabajo.
- **Un Estado que firme mal, o una raíz robada.** Solo queda retirarla (T9).
- **Alguien que entrega su pasaporte y su cara a otra persona.**
- **La firma de los pasaportes.** Es RSA o curva elíptica y la decide cada Estado. ICAO trabaja en versiones poscuánticas; los documentos actuales no lo son. Tampoco la prueba de presencia del chip.
- **XMTP y Ethereum** en curvas de 256 bits. La firma híbrida protege nuestra entrada, no la identidad en redes ajenas.
- **Un móvil infectado o una passkey entregada.** Ninguna criptografía lo resuelve.

## 9. Lo que no se hace

- No se cambia ninguna derivación existente en `keys.ts`, `passkey.ts` ni `passkeyAccount.ts`. Q2 y Q3 solo añaden etiquetas nuevas, tras su ADR.
- No se usa ML-KEM ni ML-DSA solos para proteger cuentas: siempre con la parte clásica.
- No se anuncia «resistente a la cuántica». Se dice qué capa es híbrida, desde cuándo y cuál no.
- No se publican H1, H2 ni H3 como titular antes de cerrarlos. En `/docs` se corrige el inventario con normalidad.
- No se quita ZKPassport antes de F8.
- No se cambia BN254 por BLS12-381 ni por otra curva de emparejamientos.
- No se guarda la foto, el número de documento ni el SOD.
- No se reescriben textos legales: propuesta para el abogado y el operador (OD-8).
- No se dice «auditado» (ADR 007), ni que ZKPassport es inseguro: se dice que sus pruebas usan BN254 y qué recomendó la Ethereum Foundation.

---

## 10. Fuentes (consultadas el 24-dic-2026)

- [F1] Ethereum Foundation: https://blog.ethereum.org/2026/12/06/bn254-security-warning
- [F2] Resumen de las declaraciones de Buterin: https://www.cryptowisser.com/news/buterin-warns-ethereums-validator-signatures-may-no-longer-be-safe/
- [F3] Análisis del aviso de la NSA, con la cita: https://words.filippo.io/nsa-advisory/ · lectura más prudente: https://postquantum.com/security-pqc/nsa-post-quantum-advisory/
- [F4] De segunda mano, sobre el NYT: https://cointelegraph.com/news/anthropics-elliptic-curve-attack-could-cost-hundreds-of-millions-to-billions
- [F5] ZKsync: https://www.tokenpost.com/news/technology/80464
- [F6] Curvas en pasaportes: https://unmitigatedrisk.com/2026/12/where-does-p-256-live-in-a-passport/
- [F7] Parámetros explícitos: https://github.com/pyca/cryptography/pull/14905
- [F8] Plazos EUDI: https://securityboulevard.com/2026/12/eudi-wallets-arrive-24-december-2026-what-relying-parties-must-do-and-the-openid4vp-flow-to-build/
- [F9] Resumen de los resultados sobre retículos: https://www.encryptionconsulting.com/anthropic-ai-lattice-cryptography-attack-ml-kem-ml-dsa/ · https://pqshield.com/publications/did-anthropic-break-pqc-no-far-from-it-and-here-is-why/
- Librería poscuántica (revisada por su autor, sin auditoría independiente declarada): https://github.com/paulmillr/noble-post-quantum
- Pasaportes poscuánticos: https://secureidentityalliance.org/insights/preparing-for-post-quantum-cryptography-in-identity-documents/
- ProveKit: https://github.com/worldfnd/provekit · Circuitos de ZKPassport: https://github.com/zkpassport/circuits

---

## Anexo A. Núcleo de referencia

Ejecutado el 24-dic-2026: 7 documentos sintéticos válidos aceptados y 42 manipulaciones rechazadas con el código esperado. Es el punto de partida de `sod.ts`, no el resultado final. **Le faltan:** la política T5, el país, el uso de clave, la revocación, el atributo `contentType`, los límites de tamaño, la presencia del chip y la firma gemela.

```js
import { X509Certificate, createHash, verify, constants } from 'node:crypto';
import * as asn1js from 'asn1js';
import { AsnConvert, OctetString } from '@peculiar/asn1-schema';
import { ContentInfo, SignedData } from '@peculiar/asn1-cms';

const LDS_OID = '2.23.136.1.1.1';
const HASH = { '2.16.840.1.101.3.4.2.1': 'sha256', '2.16.840.1.101.3.4.2.2': 'sha384', '2.16.840.1.101.3.4.2.3': 'sha512' };
const no = (code) => { throw new Error(code); };
const ber = (b) => { const r = asn1js.fromBER(new Uint8Array(b).slice().buffer); if (r.offset !== b.length) no('ASN1'); return r.result; };

// RSASSA-PSS-params: the salt length is field [2], 20 when absent. Read it, do not guess it.
const pssSalt = (params) => {
  const f = params && ber(Buffer.from(params)).valueBlock.value.find((x) => x.idBlock.tagClass === 3 && x.idBlock.tagNumber === 2);
  return f ? f.valueBlock.value[0].valueBlock.valueDec : 20;
};
// EF.SOD is the CMS wrapped in tag 0x77.
function unwrapSod(b) {
  if (b[0] !== 0x77) no('SOD_TAG');
  let i = 1, len = b[i++];
  if (len & 0x80) { let n = len & 0x7f; len = 0; while (n--) len = len * 256 + b[i++]; }
  if (i + len !== b.length) no('SOD_LENGTH');
  return b.subarray(i);
}
// The signature covers the exact received bytes, with the tag changed from [0] to SET (0x31). Never re-encode them.
function signedAttrsBytes(cms) {
  const signerInfo = ber(cms).valueBlock.value[1].valueBlock.value[0].valueBlock.value.at(-1).valueBlock.value[0];
  const a = signerInfo.valueBlock.value.find((x) => x.idBlock.tagClass === 3 && x.idBlock.tagNumber === 0) ?? no('NO_SIGNED_ATTRS');
  const raw = Buffer.from(a.valueBeforeDecodeView); raw[0] = 0x31; return raw;
}
function readLds(bytes) {
  const [, alg, list] = ber(bytes).valueBlock.value;
  const hashes = new Map();
  for (const e of list.valueBlock.value) {
    const n = e.valueBlock.value[0].valueBlock.valueDec;
    if (hashes.has(n)) no('LDS_DUPLICATE_DG');
    hashes.set(n, Buffer.from(e.valueBlock.value[1].valueBlock.valueHexView));
  }
  return { hash: HASH[alg.valueBlock.value[0].valueBlock.toString()] ?? no('LDS_HASH'), hashes };
}
export function passiveAuthentication(sod, dataGroups, roots, now = new Date()) {
  const cms = unwrapSod(sod);
  const ci = AsnConvert.parse(cms, ContentInfo);
  if (ci.contentType !== '1.2.840.113549.1.7.2') no('NOT_SIGNED_DATA');
  const sd = AsnConvert.parse(ci.content, SignedData);
  if (sd.encapContentInfo.eContentType !== LDS_OID) no('NOT_LDS');
  if (sd.signerInfos.length !== 1 || sd.certificates?.length !== 1) no('SIGNERS');
  const lds = Buffer.from(sd.encapContentInfo.eContent.single.buffer);
  const si = sd.signerInfos[0];
  const h = HASH[si.digestAlgorithm.algorithm] ?? no('DIGEST');
  const attr = (oid) => si.signedAttrs?.find((a) => a.attrType === oid)?.attrValues[0] ?? no('NO_ATTRIBUTE');
  const digest = Buffer.from(AsnConvert.parse(attr('1.2.840.113549.1.9.4'), OctetString).buffer);
  if (!digest.equals(createHash(h).update(lds).digest())) no('MESSAGE_DIGEST');
  const signer = new X509Certificate(Buffer.from(AsnConvert.serialize(sd.certificates[0].certificate)));
  const key = signer.publicKey;
  const pss = si.signatureAlgorithm.algorithm === '1.2.840.113549.1.1.10';
  const opts = key.asymmetricKeyType !== 'rsa' ? { key, dsaEncoding: 'der' }
    : pss ? { key, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: pssSalt(si.signatureAlgorithm.parameters) }
      : { key, padding: constants.RSA_PKCS1_PADDING };
  if (!verify(h, signedAttrsBytes(cms), opts, Buffer.from(si.signature.buffer))) no('SOD_SIGNATURE');
  const root = roots.find((r) => r.subject === signer.issuer && signer.verify(r.publicKey)) ?? no('UNTRUSTED_SIGNER');
  if (new Date(signer.validFrom) > now || new Date(signer.validTo) < now) no('SIGNER_DATES');
  const { hash, hashes } = readLds(lds);
  for (const [n, bytes] of Object.entries(dataGroups)) {
    if (!hashes.get(Number(n))?.equals(createHash(hash).update(bytes).digest())) no(`DG${n}_HASH`);
  }
  return { signer, root, dataGroups: [...hashes.keys()] };
}
```
