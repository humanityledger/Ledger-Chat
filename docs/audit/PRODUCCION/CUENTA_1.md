# Cuenta 1 · camino a producción

Mensajes: que no se pierda ni uno, y pasar a la red propia antes del 1 de febrero de 2027.

Último commit de `main` revisado: `a7b80888` · 26 de diciembre de 2026.
Revisión interna. No sustituye a una auditoría externa.

## Por dónde voy

| Tarea | Estado | Evidencia | Siguiente paso exacto |
|---|---|---|---|
| M0 · Verdad del día uno | Hecho, falta la respuesta del operador | Plan corregido (`docs/plan/PROMPT_XMTP_PROPIO_2026-12-24.md`: T3, T5, T6, T14, T15 y F6). XMTP no ha publicado nada después de 8.0.0 | Decisiones O1 a O8 |
| M1 · La red propia, lista para gente | Se puede probar entera sin tocar la publicada. Medido lo que ocupa (abajo) | El servidor real arranca en el laboratorio con nuestra configuración (`scripts/xmtp/lab/new-network.mjs`) | La carga con 100, 500 y 1.000 aparatos, y qué borra de verdad la retención |
| M1 · «XMTP door» | Nunca se ha lanzado | 0 ejecuciones en GitHub | El operador: Actions → «XMTP door» → Run workflow |
| M2 · Un solo sitio que habla con la red | El contrato y su regla (#845). Sin `any`: `lib/xmtp/own-installations.ts` | C1-004 lo habría visto el compilador: hoy casi todo pasa como `any` | Lo mismo en `lib/sync/device-sync-service.ts` y `hooks/useOwnDevicesCoverage.ts`, que ya dicen qué pasan |
| M6 · Historial, primer punto | **Hecho: se puede** | `docs/audit/XMTP_HISTORY_2026-12-25.md`, 27 de 27 | Tiempo por mensaje en un teléfono; más de 100 MB; sin espacio |
| C1 · Matriz A | Texto: 1.000 mensajes con cortes, dos personas y tres aparatos, y 250 en un grupo, sin perder ninguno | `scripts/xmtp/every-message.mjs` | Los tipos con fichero (fotos, voz, ficheros grandes) |

### Lo que ocupa la red propia (medido el 25-dic, servidor real en el laboratorio)

| | En la base del servidor |
|---|---:|
| Mensaje de texto normal (70 letras), privado | 1,1 KB |
| El mismo en un grupo de 5: se guarda una vez | 1,0 KB |
| Mensaje de 4.000 letras | 6,6 KB |
| Alta de un aparato | 24 KB |

Con números **supuestos** (300.000 personas, 20 mensajes al día), 6,6 GB al día y unos 590 GB en 90 días. «Leído», «entregado» y «escribiendo» también viajan como mensajes, así que la cifra real será mayor. Y la nota de `infra/xmtp-backend/config.toml` dice que hoy la caducidad no borra las filas: sin una limpieza, la base solo crece.

## Hallazgos

| Id | Gravedad | Qué ve la persona | Estado | Propuesta | Test |
|---|---|---|---|---|---|
| C1-001 | Bloqueante | El móvil cierra la app mientras guarda un mensaje y los chats no vuelven a abrirse en ese dispositivo, aunque siguen ahí | Fusionado el 25-dic | #835 | `test/unit/xmtp/db-rollback.test.ts`, `scripts/xmtp/cut-writes.mjs`, `scripts/xmtp/rollback-browser.mjs` |
| C1-005 | Alto | Si la reparación de C1-001 no podía terminar, el motor arrancaba igual y podía dañar la base sin avisar | Fusionado el 25-dic | #847 | `test/unit/xmtp/db-lock.test.ts`, `scripts/xmtp/rollback-browser.mjs` |
| C1-004 | Alto | Un aparato nuevo se quedaba parado en su primer paso desde el 1 de diciembre, y detrás esperaban los demás: añadirlo a los chats y pedir los mensajes anteriores | Fusionado el 25-dic | #842 | `scripts/xmtp/new-device.mjs`, `test/unit/xmtp/own-installations.test.ts` |
| C1-006 | Medio | Un mensaje recibido con la app cerrada podía no avisar si detrás llegaba una señal interna entre aparatos | Fusionado el 25-dic | #842 | `test/unit/chat/delete-revival.test.ts` |
| C1-007 | Medio | Si el chat no llega a arrancar (por ejemplo, se rechaza la firma), los ficheros quedan ocupados unos 27 s, y «Volver a intentarlo» puede decir que hay otra ventana abierta | Fusionado el 26-dic | #869 | `test/unit/xmtp/start-client.test.ts`, `scripts/xmtp/refused-start.mjs` |
| C1-009 | Medio | Dos arranques en la misma ventana (cambiar de cuenta deprisa, o salir y volver a entrar mientras cargaba) podían acabar con el chat vacío, como un aparato nuevo, en esa ventana o en una segunda. Lo encontró la segunda lectura de C1-007 | Fusionado el 26-dic | #869 | `test/unit/xmtp/db-lock.test.ts`, `scripts/xmtp/refused-start.mjs` |
| C1-010 | Bajo | Con la red cayéndose justo después de firmar, el chat volvía a pedir la firma solo, y cada vez podía gastar uno de los diez dispositivos de la cuenta | Fusionado el 26-dic: vuelve a intentarlo la persona. La clave del aparato que se queda a medias la pierde el SDK, no la app | #869 | `test/unit/xmtp/db-lock.test.ts` |
| C1-011 | **Bloqueante** | Con dos dispositivos y mala cobertura, un mensaje se veía como enviado y no llegaba nunca. XMTP guarda dos conversaciones debajo del mismo chat, publicaba la otra y decía «hecho» | Fusionado el 26-dic | #885 | `scripts/xmtp/every-message.mjs`, `test/unit/xmtp/settle.test.ts` |
| C1-012 | **Bloqueante** | Con un solo dispositivo: si la cobertura se iba justo al salir un mensaje, el motor lo intentaba ocho veces en dos segundos y no volvía a intentarlo nunca. Además, los siguientes de ese chat salían, pero la app los daba por no enviados | Fusionado el 26-dic | #885 | Los mismos |
| C1-014 | Alto | Con mala cobertura, un mensaje ya enviado podía mandarse otra vez: «no lo puedo comprobar» contaba como «no se mandó» | Fusionado el 26-dic | #885 | Los mismos |
| C1-015 | Bajo | Si el teléfono cierra la app en la misma décima de segundo en que sale un mensaje, el motor puede haberlo mandado sin apuntarlo, y al abrir se mandaba otra vez | Fusionado el 26-dic: antes de decidir, la bandeja de salida pregunta a la red. Queda 1 de cada 20 cierres a propósito en ese momento (1.000 mensajes, semilla 11) | #885 | `test/unit/xmtp/settle.test.ts`, `scripts/xmtp/every-message.mjs` |
| C1-013 | Alto | En los grupos y las comunidades, lo mismo que C1-012: un mensaje que el motor daba por perdido se veía como enviado | Fusionado el 26-dic | #885 | `test/unit/xmtp/group-settle.test.ts`, `scripts/xmtp/every-message.mjs 250 9 group` |
| C1-019 | Alto | Nada en producción: tres lecturas de este arreglo, antes de abrir el PR, encontraron en sus versiones anteriores, que no llegaron a publicarse, maneras de que una nota de traslado se usara contra otro, mensajes que se quedaban atrás o se repetían, y notas que se amontonaban. Arreglado todo, cada cosa con su prueba | Fusionado el 26-dic | #885 | `test/unit/xmtp/settle.test.ts`, `test/unit/xmtp/group-settle.test.ts` |
| C1-021 | Medio | Con la red propia, preguntar si alguien tiene buzón iría a la red de XMTP Labs: las ayudas del SDK solo aceptan el nombre de una red. Ahora se pregunta al cliente abierto, que va a la red en uso | Fusionado el 26-dic | #885 | `scripts/xmtp/every-message.mjs` |
| C1-002 | Alto | Al cargar un historial largo en la red nueva, el chat no contesta hasta que termina: unos 20 s por cada 1.000 mensajes en un ordenador | Abierto, de XMTP. La app tiene que avisar y dejar hacerlo después | F6 del plan | `scripts/xmtp/history-migration.mjs` |
| C1-003 | Medio | Un mensaje que estaba sin enviar el día del cambio no saldría nunca | Abierto. Se resuelve en M6 | | |
| C1-016 | Alto | Privacidad de quien lee un mensaje | Fusionado el 26-dic; el detalle, en privado | #879 | `test/unit/chat/outside-media.test.ts` |
| C1-017 | Medio | Con el texto en los avisos encendido, un sitio compartido, un fichero o un acuerdo salían en el aviso como código, y ese principio pasaba por nuestro servidor. Ahora dice «Ubicación» o «Foto», como en la lista | Fusionado el 26-dic | #879 | `test/unit/chat/{outside-media,attachment-attacks}.test.ts` |
| C1-018 | Medio | El nombre de un fichero podía hacerse pasar por otro: `informe_fdp.exe` se leía `informe_exe.pdf` | Fusionado el 26-dic: se limpia al enviar y al recibir | #879 | `test/unit/chat/attachment-attacks.test.ts` |
| K4 | · | Nada. El cifrado de los ficheros aguanta: trozos cambiados de sitio, repetidos, de otro fichero, cortados, con un bit cambiado, y otra clave. Nada a medias se da por bueno | Probado | #879 | `test/unit/chat/attachment-attacks.test.ts` |
| C1-020 | Medio | Privacidad de quien tiene la app abierta. El detalle, en privado | Fusionado el 26-dic: el chat ya no se apunta como relé | #879 | `test/unit/chat/outside-media.test.ts` |
| K7 | · | Nada: el «onion» (`lib/onion`) no lleva ningún mensaje y usa solo P-256. La pantalla ya no lo arranca | Propuesta al operador: retirarlo entero (`lib/onion`, `app/api/chat/onion`, `lib/chat/onionQueue.ts`). Si algún día se quiere, empezar de cero con un acuerdo híbrido | #879 | |
| K6 | · | Nada en la app. Un fichero describía claves que no existen (enclave seguro, cambio cada 100 mensajes), y una lista pública daba por hechas 300 medidas: 207 no citaban ningún fichero y 29 citaban uno que no existe | Arreglado, pendiente de fusionar: retiradas las dos, con enlaces a lo que hay de verdad | claves de verdad | `test/fortification.test.ts` |
| C1-008 | Medio | Al cerrar la ventana de la huella, el chat la pedía otra vez sin explicación, y al cerrarla de nuevo decía que algo había fallado | Fusionado el 26-dic | #861 | `test/unit/chat/true-words.dom.test.ts` |
| C3-022, C3-017, C3-027 | Medio | «Verificada con ZKPassport» a quien no lo está; códigos internos al abrir el chat; frases del servidor en inglés. De los tres sitios pedidos salieron quince | Fusionado el 26-dic | #861 | El mismo, y `test/unit/i18n/server-words.dom.test.ts` |
| K5 | · | El fichero con la copia de los chats se cierra con Argon2id (64 MiB) en vez de PBKDF2: probar contraseñas en tarjetas gráficas sale mucho más caro. Tarda unos segundos (de 2 a 7, medido aquí) y la pantalla no se para. Los ficheros anteriores se abren. Y un fichero ajeno no puede pedir un trabajo sin fin | Fusionado el 26-dic | #870 | `test/unit/backup/encrypted-archive.test.ts` |
| K1 | · | Nada. Se decía que nuestra ML-KEM no se usaba, y que una publicada estaría revisada: ninguna de las dos cosas es verdad | Fusionado el 26-dic | #863 | `test/unit/crypto/second-opinion.test.ts`, ADR 010 |
| K2 | · | Nada: la capa post-cuántica de los chats está apagada. Una veintena de fallos que habrían salido al encenderla: mensajes sin la capa, mensajes perdidos y claves repetidas | Fusionado el 26-dic | #874 | `test/unit/crypto/pq-session-{properties,attacks}.test.ts`, `test/unit/xmtp/pq-bridge-attacks.test.ts`, ADR 011 |
| K3 | · | Nada: la capa sigue apagada. Tamarin demuestra en un modelo de la sesión que lo leído lo escribió quien aparece y que un mismo sobre se lee igual en todos los aparatos. El secreto no termina en esta máquina: lo que una primera versión dio por demostrado no cuenta, porque su lema de fuentes era falso | Empezado | modelo formal | `lib/crypto/pq-envelope/pq-session.spthy`, `FORMAL.md`, `test/unit/crypto/pq-formal-model.test.ts` |

## Matriz A

Cada casilla: **ok** · **falla (id)** · **n/a** (con su motivo) · **·** sin verificar. Contra la red de hoy; se repite entera contra la propia en M5.

| Tipo | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| texto corto | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| texto de 100 KB | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| solo emoji | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| respuesta | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| editado | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| borrado para mí | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| borrado para todos | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| reacción | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| reenviado | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| foto | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| vídeo | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| nota de voz | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| archivo | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| GIF o sticker | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| encuesta | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| contacto | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| programado | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| que desaparece | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| artículo | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| regalo | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| tarjeta de pago recibida | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |

Situaciones: **1** Los dos con la app abierta · **2** Quien recibe la tiene cerrada una hora · **3** Quien envía pierde la red antes de publicar · **4** La pierde durante la publicación · **5** La pierde después, antes de la confirmación · **6** Cierra la app en mitad del envío · **7** Quien envía tiene dos pestañas · **8** Quien envía tiene teléfono y ordenador · **9** Aparato añadido después del mensaje · **10** Reloj adelantado o atrasado · **11** Quien recibe ha bloqueado a quien envía · **12** Primera vez que se escriben · **13** Quien recibe no tiene aparato registrado · **14** Teléfono sin espacio · **15** La sesión caduca con mensajes pendientes · **16** Versión nueva publicada con la app abierta.

## Puertas mías

| Puerta | Estado | Prueba |
|---|---|---|
| P1 ● El chat funciona en la red propia | Rojo. Un privado y un grupo ya van y vienen en el laboratorio con el cliente nuevo; ninguna pantalla lo usa todavía | `scripts/xmtp/history-migration.mjs` |
| P2 ● 1.000 mensajes con cortes de red: cero perdidos, cero repetidos, mismo orden | Sin verificar | |
| P3 ● Dos teléfonos reales | Sin verificar. Lo hace el operador con la lista | |

## Pido a la cuenta 2

- En `app/api/chat/delivery-report/route.ts`, añade `db_cut_change` a los tipos que se aceptan. Hoy solo queda en el dispositivo, y así se sabría a cuánta gente le pasaba C1-001.
- `test/unit/security/bounded-answers.test.ts` exige menos de 50 ms, y en un ordenador lento de GitHub tarda entre 57 y 62: a veces sale en rojo sin que nada esté mal. Mejor comparar con un texto diez veces más corto que con un reloj.
- Un trabajo de CI que pase el modelo de Tamarin cuando cambie `lib/crypto/pq-envelope/` (el mandato y la versión están en `FORMAL.md`; son unos siete minutos).
- Retirar `app/api/chat/onion` (C1-020, en privado): la pantalla ya no la usa.
- `app/api/link-preview`: la foto y el icono de una vista previa se cargan de la página enlazada, que ve la IP de quien recibe el mensaje (el ajuste lo dice, y viene encendido). Si la foto pasara por nuestro servidor (`fetchPublicUrl`, solo imágenes de mapa de bits, con tope de peso y firmada para que nadie lo use de pasarela), no la vería nadie. Y sobra el icono de `www.google.com/s2/favicons`: ya no lo pinta ninguna pantalla.

## Pido a la cuenta 3

- `main` no compila en CI desde #884 y #885: la página `/connect` pesa 4 bytes más de su tope (146.292 contra 146.288, `perf/budgets.json`). Lo que carga al abrirse es vuestro (`components/connect`); si hay que subir el tope, que el PR diga por qué. Y `test/unit/design/protected-surfaces.test.ts` falla por `components/zk/wallet/oxide/OxideDeposit.tsx` y `OxideExit.tsx`, que cambió #884 sin poner al día su lista.

- Una pantalla para el cambio de red con cuatro estados: preparando, cargando tu historial (puede tardar), más tarde, y no se ha podido. El texto y los datos los pongo yo en M7.

- `components/auth/TuringShieldGate.tsx`, seis sitios (líneas 483, 507, 597, 629, 654 y 655): al poner, cambiar o recuperar el PIN se lee la frase inglesa del servidor. Basta `serverWords`, y sus frases en `SAID`. Prueba: quitar ese fichero de la lista `known` de `test/unit/i18n/server-words.dom.test.ts`.
- Dentro de «Otras formas de entrar» hay un segundo elemento `main`.

## Pido al operador

- Las decisiones O1 a O8.
- Lanzar «XMTP door» en GitHub.
- Un iPhone y un Android para medir el tiempo de carga del historial.

## Aprendido

- **Un SDK inventado en las pruebas tapa los fallos de verdad.** C1-001 y C1-004 llevaban semanas con todas las pruebas en verde. Todo lo que dependa de la red se comprueba también en `scripts/xmtp/lab`, con el SDK real.

- **La segunda lectura vale lo que cuesta.** Quien no había visto el razonamiento encontró C1-005 con la #835 ya publicada, y en la #842 dos fallos que la habrían hecho peor que lo que arreglaba. Todo lo bloqueante o alto pasa por ahí **antes** de abrirse.
- **Antes de arreglar un paso que no funcionaba, pregunta si hace falta.** El de C1-004 sobraba.

## Intentado y no cae

- Convertir el historial con el SDK antiguo abierto, con otro nombre, con otra clave, dos veces, sin red y cortando a mitad: los ficheros antiguos no cambian nunca.
- Cortar la propia reparación de C1-001 en cada una de sus escrituras: la siguiente vez termina igual.

## Cómo repetirlo

```bash
npm install --no-save playwright-core
CHROMIUM=/ruta/a/chrome node scripts/xmtp/cut-writes.mjs 40
CHROMIUM=/ruta/a/chrome node scripts/xmtp/rollback-browser.mjs
CHROMIUM=/ruta/a/chrome node scripts/xmtp/new-device.mjs
# Con la red propia: PostgreSQL 17 y el servidor (imagen oficial, o compilado de github.com/xmtp/libxmtp)
LAB_XMTP_DATABASE=postgresql://… LAB_XMTP_IMAGE=ghcr.io/xmtp/backend:8.0.0-rc5 node scripts/xmtp/history-migration.mjs 2000
```

Sin acceso a `ghcr.io`, el servidor se compila: `git clone --branch release/8.0.0-final.9d8d12a1cd https://github.com/xmtp/libxmtp`, `cargo build --locked -p xmtp_backend --bin xmtp-backend` (necesita `protoc` y Rust 1.94 o posterior; unos 30 minutos con dos núcleos) y `LAB_XMTP_BIN=…/target/debug/xmtp-backend`.
