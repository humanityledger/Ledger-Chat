# Ficha 209: tu propio relay para las llamadas

```
Estado: Aprobada por delegación del operador (16-12-2026), en su forma estrecha: no mueve dinero, no toca claves ni la derivación de cuentas, no fija texto legal, no toca identidad ni moderación, no guarda nada nuevo en el servidor y no necesita ninguna cifra del operador (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 209
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 48 (16-dic-2026) y rehecha en la ola 89 (24-dic-2026). La versión de la ola 48 decía que no se podía elegir relay y proponía guardar en el navegador la dirección, el usuario y la contraseña de un TURN. No había visto que el cliente de Ledger Relay ya existe (`lib/relay`), con una lista de relays añadidos en el dispositivo que nada dibujaba. Esta versión parte de ese cliente y no guarda contraseñas.

## 1. Hoy (comprobado con `git grep` sobre `main` 3cc13f7)

- **Ledger Relay existe en el cliente, apagado.** `lib/relay/relays.ts` y `lib/relay/client.ts`, con su diseño en `docs/design/ledger-relay.md` y el servicio en `relay/` (sin desplegar para usuarios). Solo actúa con `NEXT_PUBLIC_LEDGER_RELAY=1`, que ya está declarada en el `Dockerfile`.
- **De dónde salen los relays:** la lista de la organización en el build (`NEXT_PUBLIC_LEDGER_RELAYS`), una lista firmada (sin clave todavía, así que se rechaza) y los relays añadidos en este dispositivo, en `localStorage` con la clave `hl.relays.user` (`userRelays`, `saveUserRelays`). Con `NEXT_PUBLIC_LEDGER_RELAY_PIN=1` solo vale la de la organización.
- **Qué hace una llamada con ellos:** `loadIceConfig` (`lib/calls/media.ts`) llama a `iceFromRelays`. Este prueba `/v0/info` de cada relay, se queda con los que ofrecen TURN, del más rápido al más lento, y pide `/v0/turn` sin token al primero. Si nada sale, sigue como siempre: `/api/calls/ice` (el TURN del operador) y, si no hay, solo STUN. La señal de la llamada solo pasa por el primer relay de la organización (`peerServerOptions`), nunca por uno añadido por la persona.
- **Lo que falta:** nada en la app permite ver la lista ni añadir un relay. `saveUserRelays` no lo llama nadie.
- **Avisos:** la app no usa el push del relay (`relay/README.md`, «The service worker does not yet handle empty wake-up pushes»). El tablero dice «llamadas y avisos»: solo es verdad para las llamadas.
- `webrtc_ip_masking` (activo por defecto) obliga a pasar por un relay en cada llamada (`iceTransportPolicy: 'relay'`).

## 2. Qué hace

En Ajustes › Llamadas › Red, una fila «Relay», **solo cuando el build tiene `NEXT_PUBLIC_LEDGER_RELAY=1`**. Sin esa variable no cambia nada, ni en Ajustes ni en las llamadas. La fila abre una hoja con:
- **Qué ve un relay:** lleva tus llamadas cuando no pueden conectarse directamente, y siempre con «Pasar siempre por relay». Solo pasa voz y vídeo cifrados (DTLS-SRTP), así que no puede escucharlos, pero ve tu IP y cuándo llamas.
- **Relays:** los de la organización y los añadidos aquí, cada uno con su estado en icono y palabra: «Comprobando», «Listo para llamadas», «Solo para su organización» (pide token), «Sin relay para llamadas», «No es un Ledger Relay», «No responde». La comprobación es la misma que hará la llamada: `/v0/info` con TURN y luego `/v0/turn` sin token ni cookies, en 8 s como mucho. Los añadidos aquí llevan «Quitar», visible, sin depender del ratón.
- Una línea con lo que pasa de verdad: las llamadas usan el que responde antes; si ninguno está listo, el de Ledger Chat, si el servidor tiene uno. Los cambios llegan a las llamadas la próxima vez que abras Ledger Chat, o antes (la configuración ICE se vuelve a pedir sola cada cierto tiempo).
- **Añadir el tuyo:** «Dirección» (un origen `https`, sin ruta; `relay.example.org` se lee como `https://relay.example.org`) y «Probar y añadir». Solo se guarda si la comprobación sale «Listo para llamadas». Si no, dice por qué y «No se guardó nada».
- Con `NEXT_PUBLIC_LEDGER_RELAY_PIN=1` no hay formulario, y se dice que la organización solo deja usar sus relays.
- «Cómo montar un Ledger Relay» abre `relay/README.md` en el repositorio público, en otra pestaña.

**Casos límite:** dirección con `http`, ruta, consulta, credenciales o `localhost` (se rechaza antes de pedir nada); un relay ya en la lista (no se pide nada y se dice); almacenamiento del navegador bloqueado (no se guarda y no rompe); el relay no responde a mitad de la comprobación (8 s y «No respondió»); un relay propio caído a mitad de llamada (la llamada hace lo que ya hacía con el TURN del operador caído; esta ficha no cambia la conexión).

## 3. Datos

- Solo en el dispositivo: la lista de direcciones en `hl.relays.user`, la clave que ya lee `iceFromRelays`. No se sincroniza con tus otros dispositivos ni pasa por nuestro servidor. **No se guarda ninguna contraseña:** el relay da credenciales TURN de corta duración en cada llamada.
- **Ningún ajuste nuevo** en `lib/settings/schema.ts`: la lista no es un ajuste sincronizado (como el nodo de Aztec, 218).
- Ninguna variable `NEXT_PUBLIC` nueva: `NEXT_PUBLIC_LEDGER_RELAY`, `_RELAYS` y `_PIN` ya están en el `Dockerfile`.

## 4. API

Ninguna ruta nueva. La hoja solo habla con los relays de la lista y con el que se escribe, con `credentials: 'omit'` y sin cabeceras de identidad.

## 5. Privacidad

- **El relay que añades** ve la IP del dispositivo y la hora cada vez que la hoja lo comprueba o una llamada le pide TURN; durante la llamada ve las IP y el tráfico cifrado. No ve contenido, claves, direcciones de wallet ni importes.
- **Nuestro servidor** no aprende nada nuevo: no sabe qué relays has añadido. Cuando tu relay da TURN, el de Ledger Chat deja de ver esa llamada. La pantalla 220 no cambia.
- **XMTP y la otra persona:** nada nuevo. La otra persona ve la dirección del relay por el que llega la llamada, como hoy.

## 6. Ajustes

Ninguno nuevo (§3).

## 7. Tests y criterio de aceptación

`test/unit/settings/relay-board-209.test.ts`:
- dirección: `https` sin ruta; `http`, ruta, consulta, credenciales, `localhost`, `turn:` y `javascript:` rechazados;
- comprobación: lista, sin respuesta, error 503, otro protocolo, sin TURN, TURN que pide token, credenciales incompletas y tiempo agotado en cada una de las dos peticiones; siempre con `credentials: 'omit'` y sin `Authorization`;
- lista: añadir es idempotente, quitar también, el almacenamiento roto no rompe y lo añadido es lo que `candidateRelays` da a la llamada;
- hoja: filas con estado, «Quitar» solo en las tuyas, sin formulario con PIN, estado vacío, sin cifras de latencia, sin spinner, sin acción solo con ratón, sin rutas `/api` ni ajustes sincronizados;
- Ajustes muestra la fila solo con `relayEnabled()`; el harness `/chat?e2e=conversation&sheet=relay` no usa la red;
- todas las frases en los cuatro diccionarios, y el nombre del interruptor citado igual que el interruptor en cada idioma.

**Aceptación (con el operador, no hecha aquí):** con `NEXT_PUBLIC_LEDGER_RELAY=1`, un relay de `relay/` montado en otro dominio y añadido desde la hoja sale «Listo para llamadas», y una llamada entre dos cuentas con «Pasar siempre por relay» pasa por su coturn (registro del coturn) y no por el TURN de Ledger Chat.

## 8. Textos del tablero que cambian

- «El relay conecta llamadas y avisos» → solo llamadas.
- «Elige relay» como elección, «Automático» y «Ledger Relay Europa»: fuera. La app no deja elegir (usa el que responde antes) y no hay ningún relay desplegado para usuarios.
- Las cifras en milisegundos: fuera (las cifras de latencia esperan a 159 y 181).
- **Huella:** se queda como `[FUNCIÓN PROPUESTA]`. Desde una página web no se puede fijar el certificado de un relay.
- «Añadido el 9 dic»: fuera, la lista no guarda fechas.

## 9. Riesgos y lo que no se hace

- **Ledger Relay está en diseño** (`docs/design/ledger-relay.md`: necesita una revisión independiente antes de llevar tráfico de usuarios). Esta pantalla no lo enciende: solo aparece donde el build ya lo ha encendido. Encenderlo en producción es decisión del operador.
- Un relay propio mal montado no se guarda: la hoja lo prueba antes.
- No se ofrece desactivar el relay desde esta hoja: eso es `webrtc_ip_masking` y sigue donde está.
- No se toca la señal de las llamadas, ni `/api/calls/ice`, ni el orden en que `iceFromRelays` elige.
