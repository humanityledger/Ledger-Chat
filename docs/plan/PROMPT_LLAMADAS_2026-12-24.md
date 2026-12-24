# PROMPT · Llamadas y videollamadas: latencia, 3G/4G/5G y cero fallos visibles entre dos personas

> Versión 1 · 24-dic-2026 · escrito sobre `main` en `fd09269`, leyendo el código y midiendo en Chromium 159.
> Las reglas de `CLAUDE.md` y de `docs/plan/PROTOCOLO_MAESTRO.md` mandan sobre este documento.
> Primera sesión: léelo entero. Después: Parte 3, la fase activa y el registro.
> Sitio en el repo: `docs/plan/PROMPT_LLAMADAS_2026-12-24.md`.

**Para arrancar, pega esto:**

```text
Lee docs/plan/PROMPT_LLAMADAS_2026-12-24.md y sigue la Parte 3.
Trabaja en la primera fase sin cerrar. Un PR por tarea, sin fusionar.
Primero la prueba que falla, después el arreglo, después la medición.
Al terminar dime: qué quedó probado y con qué número, qué no, y qué necesitas de mí.
```

## Índice

1. Misión y qué significa «terminado»
2. Reglas y carriles
3. Protocolo de cada sesión
4. Lo que ya se sabe, con su evidencia
5. Decisiones: cerradas y del operador
6. Presupuestos: los números que hay que cumplir
7. Perfiles de red: 3G, 4G, 5G y los casos malos
8. Arquitectura de destino
9. Calidad adaptativa: que la voz no se corte nunca la primera
10. Recuperación cuando cambia o cae la red
11. Señalización, timbre y conexión rápida
12. Micrófono, cámara, altavoz y plataformas
13. Visibilidad: lo que ve cada persona en cada momento
14. Fases F0 a F10
15. Banco de pruebas
16. Comparación con WhatsApp y Telegram
17. Seguridad y privacidad
18. Medición en producción
19. Despliegue y marcha atrás
20. Límites y lo que no se hace
21. Plantillas
22. Fuentes

---

## 1. Misión y qué significa «terminado»

Que dos personas se llamen con Ledger Chat y la llamada suene enseguida, se oiga sin cortes, se vea bien con la red que haya y termine a la vez en las dos pantallas. Con buena red debe sentirse como una app nativa. Con 3G debe seguir entendiéndose la voz aunque el vídeo baje o se pare.

Orden de prioridad cuando dos cosas compiten:

1. **Que nadie oiga ni vea a quien no debe.** Privacidad e identidad.
2. **Que la voz no se corte.**
3. **Que las dos pantallas digan la verdad y lo mismo.**
4. **Que la latencia sea baja.**
5. **Que el vídeo sea nítido.**

Está terminado cuando se cumplen las diez, cada una con su prueba enlazada:

1. Los presupuestos de la Parte 6 se cumplen en los perfiles de la Parte 7, medidos en el banco (Parte 15).
2. La matriz de pares de estados (13.3) pasa entera en Chromium y en WebKit, con las dos pantallas capturadas a la vez.
3. Los 72 casos de visibilidad (13.4) tienen prueba automática o una hoja física firmada.
4. Los hallazgos L-01 a L-28 (Parte 4) están cerrados con un test, o descartados con evidencia.
5. 200 llamadas seguidas en el banco sin una llamada colgada a medias, sin fuga de memoria y sin micrófono abierto al terminar.
6. Cambiar de Wi-Fi a datos en mitad de una llamada no la corta, en ninguno de los dos lados.
7. Una llamada de 60 minutos termina con la misma calidad con la que empezó.
8. Dos móviles reales, un iPhone y un Android, completan la hoja física (21.4) en Wi-Fi, 4G y 3G.
9. La comparación de la Parte 16 está hecha y publicada en el informe, gane quien gane.
10. La marcha atrás se ensayó una vez de verdad.

**Sobre «ningún error» y «perfecto»:** nadie puede demostrar que no queda ningún fallo. Lo que se exige es que cada afirmación tenga su prueba, que cada fallo encontrado deje un test, y que lo no comprobado se diga. No escribas «perfecto», «sin fallos» ni «mejor que WhatsApp» en ningún sitio sin el dato al lado.

---

## 2. Reglas y carriles

### 2.1 Reglas que no se rompen

- **Solo relay por defecto.** `webrtc_ip_masking` está activo por defecto y obliga a `iceTransportPolicy: 'relay'`. No se cambia para ganar latencia. Lo decide el operador (D-01).
- **Ninguna cifra de latencia nueva en pantalla.** Los tableros 159 y 181 están bloqueados por eso. Los números van al informe y a la consola.
- **No se toca** la derivación de cuentas, `keys.ts`, `passkey.ts`, la wallet privada ni la tarjeta dorada de identidad (`test/unit/design/protected-surfaces.test.ts`).
- **No se debilita** ningún control: bloqueo de contactos, escudo G8, límites de frecuencia, `requireWallet`, `check:patterns`, `check:copy`.
- **El medio no pasa por un servidor que pueda oírlo.** TURN reenvía paquetes cifrados. Nada de SFU aquí: las llamadas de grupo son la ficha 163.
- **Nada de texto de mensajes, direcciones ni nombres** en métricas o registros.
- Textos nuevos en los 4 idiomas, en fragmentos `lib/i18n/messages/<lang>.d/`. Colores solo de tokens.
- En documentos y código se escribe «el operador», nunca su nombre.

### 2.2 Carriles

| Programa | Qué es suyo | Cómo se coordina |
|---|---|---|
| Auditoría total (`PROMPT_AUDITORIA_TOTAL_2026-12-24.md`, G-O y C14) | Seguridad de llamadas: IDs ajenos, ofertas falsas, fuga de IP | Este programa **implementa** L-15 si el operador lo asigna (D-03). La auditoría lo revisa. Anótalo en su registro |
| XMTP propio (`PROMPT_XMTP_PROPIO_2026-12-24.md`) | La red de mensajes. La alojada cierra el 1-feb-2027 | Las señales de llamada viajan por XMTP. Usa el adaptador que exista; no llames al SDK directamente. No cambies el formato de señales la misma semana del corte |
| Mejoras y escala (`PROMPT_MEJORAS_Y_ESCALA_2026-12-23.md`, M-013) | Partir `LedgerChatV2.tsx` por zonas | La zona «llamadas» se extrae aquí (F4). Avísalo en su registro antes de empezar |
| Olas de integración (`PROMPT_INTEGRACION_TOTAL.md`) | Los tableros 159 a 181 | El diseño ya integrado se respeta. Aquí se arregla comportamiento |
| TestFlight (`PROMPT_TESTFLIGHT_Y_LIQUID_GLASS.md`, F5) | PushKit y CallKit | Aquí solo se prepara el contrato (F9) |

Antes de tocar un fichero, mira qué PR abiertos lo tocan. `LedgerChatV2.tsx` tiene 12.993 líneas y lo tocan todos: PR pequeños y rebase diario.

---

## 3. Protocolo de cada sesión

**Al empezar**

1. `git fetch origin main` y rama nueva: `claude/llamadas-fN-tema`.
2. PR abiertos, últimas entradas de `EXECUTION_LEDGER.md` y registro de este programa (`docs/plan/LLAMADAS/REGISTRO.md`; créalo en F0).
3. Lee solo la fase activa. Localiza con `git grep -n` antes de abrir; bloques de 150 líneas como máximo.
4. Ejecuta la batería de llamadas antes de tocar nada y guárdala como línea base:

```bash
npx vitest run test/unit/calls test/unit/relay test/unit/activities \
  $(git ls-files 'test/unit/chat/*call*') --reporter=dot
```

**Al trabajar**

1. Reproduce el fallo con una prueba. Si no se reproduce, escribe «no reproducido» y sigue; no arregles fantasmas.
2. Un PR hace una sola cosa y cabe en unas 400 líneas de código.
3. Todo cambio de comportamiento va detrás de un interruptor (`lib/flags/rollout.ts`) salvo que sea un fallo visible con un arreglo local.
4. Mide antes y después en el banco, mismo perfil y misma máquina. Sin número no hay mejora de latencia.
5. Varias pruebas actuales leen el **texto** de `LedgerChatV2.tsx` (por ejemplo `call-connect.test.ts`). Si mueves código, sustitúyelas por pruebas de comportamiento equivalentes o más fuertes. Nunca las borres sin más.
6. Antes de abrir el PR pregúntate: *¿qué ve la otra persona en el mismo instante?* y *¿qué pasa si esto llega tarde, dos veces o nunca?*

**Al cerrar**

1. Gates de `PROTOCOLO_MAESTRO.md` §8.1 e informe `docs/audit/VERIFICATION_<fecha>_LLAMADAS_<TEMA>.md`.
2. Entrada en `EXECUTION_LEDGER.md` y en el registro.
3. PR abierto y sin fusionar. Espera a que acabe la CI y vuelve a leer su estado antes de informar.

---

## 4. Lo que ya se sabe, con su evidencia

Marcas: **[M]** medido hoy en Chromium 159 con la librería y el servidor de señalización del repo · **[C]** leído en el código, falta reproducirlo · **[?]** sospecha, compruébala.

### 4.1 Cómo funciona hoy

- Llamadas de dos personas con **PeerJS 1.5.5** sobre WebRTC. Todo vive en `components/terminal/LedgerChatV2.tsx`; las reglas puras, en `lib/calls/*.ts`; las pantallas, en `components/chat/call/`.
- El id de cada cuenta en la señalización es `ledger` + 10 cifras hexadecimales de su dirección (`derivePeerId`, L1911). Quien llama marca ese id directamente y además manda `__CALL_OFFER__` por XMTP.
- TURN: Cloudflare por `/api/calls/ice`, credenciales de 6 h, una URL por transporte (UDP, TCP y TLS).
- Con «solo relay» en los dos lados, el camino es **A → relay de A → relay de B → B**. Los dos relés hacen falta: con uno solo, una de las dos personas vería la IP de la otra.
- PeerJS no renegocia ni reinicia ICE. Recuperarse o pasar de voz a vídeo significa **marcar otra conexión entera** (`lib/calls/resume.ts`).
- Audio: Opus con tope de 32 kbps, FEC, mono. Vídeo: 720p a 30 fps, tope de 2,5 Mbps, o 360p a 15 fps con «ahorro de datos» elegido a mano.
- Desplegados en Railway (proyecto de producción): `humanity-ledger`, `ledger-relay` y `peerjs-server`, entre otros. Cuál usa la app en producción: **compruébalo en F0**, los documentos se contradicen.

### 4.2 Hallazgos

| ID | Marca | Qué pasa | Dónde | Qué ve la gente |
|---|---|---|---|---|
| **L-01** | [M] | Al colgar, el otro lado ve cerrarse la conexión **antes** de saber que has colgado, siempre: a los 8-10 ms frente a 14-15 ms con la señalización en la misma máquina, 91-93 ms con 40 ms por tramo y 313-314 ms con 150 ms. Un cierre en estado `active` arranca la recuperación | `endCallIfCurrentRef` L4293, `beginReconnectRef` L4147, `endCall` L4902 | «Reconnecting…» un momento cada vez que la otra persona cuelga. Si la señalización no llega, dura hasta el mensaje de XMTP o hasta 25 s |
| **L-02** | [M] | Apagar la cámara pone `track.enabled = false`: la pista remota sigue `live`, sin `mute`, y llegan 20 fotogramas negros por segundo. Con `replaceTrack(null)` tampoco salta `mute` en 4 s | `toggleCamera` L4990, `remoteHasVideo` | Un rectángulo negro en lugar de la foto y el nombre. Y se gastan datos |
| **L-03** | [C] | Rechazar **espera a que el envío por XMTP termine** antes de cerrar la pantalla y parar el timbre | `declineCall` L4880 | Con mala red, tocas «Decline» y sigue sonando |
| **L-04** | [C] | «Call settings» y la hoja de cifrado no se cierran cuando la llamada termina: no dependen de `callState` | L11592, L11690, `performEndCall` L4209 | La otra persona cuelga y te queda una hoja con «End call» sobre el chat |
| **L-05** | [C] | Al tocar «llamar» no se dibuja nada hasta tener el micrófono **y** la respuesta de `preflight` (tope de 1,5 s) | `startCall` L4317, `await preflight` L4400 | Un toque sin respuesta. La gente vuelve a tocar |
| **L-06** | [C] | Tras la primera desconexión, el id pasa a `…-r1`, `-r2`… y no vuelve al base hasta recargar. Quien llama marca el id base, no encuentra a nadie y depende de XMTP y de que el otro devuelva la marcación al contestar | `stablePeerId` L3405, `peer-unavailable` | La vía rápida solo funciona hasta la primera suspensión de la pestaña, que en móvil es enseguida |
| **L-07** | [C] | Si la comprobación del relay tarda más de 2,5 s, **ese** cliente se va a la nube pública de PeerJS. Si el otro está en el relay, no se encuentran en ningún sitio. Solo ocurre si producción usa el relay como señalización: compruébalo en F0 | `pickPeerServer`, `lib/calls/media.ts` L228 | Con 3G, la llamada no conecta sin motivo aparente |
| **L-08** | [C]+[M] | La recuperación espera a ICE `disconnected` más 2,5 s. En la medición, `disconnected` tardó 7,1 s en saltar. Solo vuelve a marcar quien llamó | `watchIceRef` L4176, `shouldDialResume` | Unos 10 s de silencio al cambiar de Wi-Fi a datos |
| **L-09** | [?] | Tras cambiar de red, el WebSocket de señalización puede quedar «abierto» sin estarlo: nadie comprueba que responda | `peer.on('disconnected')` L3677 aprox. | La recuperación marca al vacío |
| **L-10** | [C] | La mala red solo cambia un texto. No baja la resolución, ni los fotogramas, ni el audio, ni para el vídeo | `networkQuality` L1923 | El vídeo ahoga a la voz en 3G |
| **L-11** | [C] | Opus manda 50 paquetes por segundo. Solo las cabeceras son unos 23-25 kbps por sentido (58-62 bytes por paquete), casi tanto como la voz | `OPUS_PARAMS`, `lib/calls/media.ts` L42 | En una subida de 64 kbps no cabe la llamada |
| **L-12** | [C] | La calidad se calcula con lo que **recibo**. No se mira cómo me recibe el otro (`remote-inbound-rtp`), y se para con la página oculta | L3857 | «Good quality» mientras la otra persona no te oye |
| **L-13** | [C] | Girar la cámara pide otra sin resolución ni ahorro de datos, y antes de soltar la primera. Además `activeCamera` no se reinicia entre llamadas | `switchCamera` L5312 | Calidad distinta al girar; error en móviles que no abren dos cámaras; en la siguiente llamada, tu imagen sin espejo y un primer giro que no gira |
| **L-14** | [C] | Pasar de voz a vídeo abre una segunda conexión con otra negociación y dos audios a la vez | `enableCameraRef` L5225 | Voz entrecortada justo al encender la cámara con mala red |
| **L-15** | [C] | El id de señalización no está autenticado y la huella DTLS no se liga a la identidad XMTP. Está escrito en `docs/CALLS.md`, «Known limits» | `derivePeerId`, `relay/src/signalling.mjs` | Quien registre antes el id de otra persona puede contestar por ella |
| **L-16** | [C] | Si el micrófono muere (otra app, auriculares, una llamada normal), sale un aviso y nada más. No hay `devicechange` | `watchLocalTracksRef` L1726 | Hay que colgar y volver a llamar |
| **L-17** | [C] | No se usa `navigator.audioSession` | — | [?] En iPhone, audio por el altavoz equivocado o interrumpido |
| **L-18** | [C] | El bloqueo de pantalla solo se evita en videollamadas | L2208 | [?] En una llamada de voz, el iPhone se bloquea y el micrófono puede callarse |
| **L-19** | [C] | Con la app cerrada no suena nada: no hay push de llamada | `app/api/push/*`, `public/sw.js` | «No answer» aunque la persona tenga el móvil en la mano |
| **L-20** | [C] | Quien llama siempre ve «Calling». La señal `ringing` se sabe leer (`lib/calls/signals.ts`) y nadie la manda | `OutgoingCallScreen` | No sabes si le está sonando |
| **L-21** | [C] | Ninguna prueba conecta a dos personas con audio de verdad | `test/unit/calls`, `scripts/ui` | Los fallos de esta tabla pasaron todas las pruebas |
| **L-22** | [C] | `docs/infra/calls.md`, `call-test-report.md`, `call-metrics.md` y `docs/runbooks/livekit.md` describen LiveKit y una prueba de 8 personas que no corresponden a este código | — | El de guardia seguiría un manual equivocado |
| **L-23** | [C] | Quien recibe por XMTP suena 35 s como mucho; quien llama espera 45 s | `RING_MS`, `ringWindowMs`, `lib/calls/pending-offer.ts` | Hasta 10 s llamando a un teléfono que ya calló |
| **L-24** | [C] | El micrófono apagado de la otra persona no se comunica | — | «¿Me oyes?» sin saber que está en silencio |
| **L-25** | [C] | Cambiar ruido o ahorro de datos abre una segunda captura del mismo dispositivo | `toggleVoiceIsolation`, `toggleDataSaver` | [?] Corte o silencio en Safari |
| **L-26** | [?] | El estado de la llamada vive en un componente de 12.993 líneas | `LedgerChatV2.tsx` | Tirones al entrar o salir de una llamada en móviles modestos |
| **L-27** | [C] | Con «solo relay» se sigue pidiendo STUN, que en ese modo no aporta ningún candidato | `shapeIceServers`, `loadIceConfig` | [?] Milisegundos perdidos al reunir candidatos |
| **L-28** | [?] | El SDP se reescribe a mano (`tuneOpusSdp`) | `CALL_SDP` L484 | Riesgo si un navegador deja de aceptarlo |

### 4.3 Dos datos que abren camino

Medidos hoy, y permiten arreglar mucho **sin cambiar de motor**:

1. **PeerJS 1.5.5 ya abre un canal de datos dentro de cada llamada** (`conn.dataChannel`, abierto en los dos lados). Un mensaje por ahí llega directo, sin pasar por la señalización. Un cliente antiguo lo ignora porque no tiene quien lo lea: confírmalo con una versión anterior de la app.
2. **Un «bye» enviado por ese canal justo antes de cerrar llega antes que el cierre** (5 ms frente a 8-10 ms). Con eso el otro lado ya sabe que es un final y no un corte.

---

## 5. Decisiones: cerradas y del operador

### 5.1 Cerradas (no las reabras)

| | Decisión | Motivo |
|---|---|---|
| C-01 | La voz va antes que el vídeo, siempre | Una voz rota acaba la llamada; un vídeo parado, no |
| C-02 | El final de la llamada viaja por tres vías a la vez: canal de datos, señalización y XMTP. La primera que llega decide; las otras se ignoran | Ninguna vía sola es fiable |
| C-03 | Un cierre limpio con ICE todavía conectado se trata como final, no como corte | Una red que cae no cierra el canal: primero deja de contestar |
| C-04 | Primero los fallos visibles con el motor actual (F1 y F2). Después el motor nuevo (F4) | La gente lo nota ya, y el banco queda probado |
| C-05 | El motor nuevo usa `RTCPeerConnection` directamente, con una sola conexión para toda la llamada | PeerJS no permite reiniciar ICE ni renegociar |
| C-06 | El protocolo del servidor de señalización no cambia de forma: OFFER, ANSWER, CANDIDATE, LEAVE, HEARTBEAT | Los clientes instalados siguen llamando |
| C-07 | Se lee el formato nuevo de señales en todos los clientes **antes** de enviarlo | Los antiguos comparan textos exactos |
| C-08 | Antes de aceptar, no se abre el micrófono ni la cámara de quien recibe, y quien llama no envía medio | Privacidad |

### 5.2 Solo las toma el operador

Prepara la propuesta en `docs/plan/LLAMADAS/DECISIONES.md`, con coste y riesgo, y sigue con otra tarea.

| | Pregunta | Recomendación |
|---|---|---|
| D-01 | ¿Seguir con relay obligatorio por defecto? | Sí. Mide en F0 cuánto cuesta en milisegundos y enséñaselo con el dato delante |
| D-02 | ¿Conectar por adelantado mientras suena (F5) y mostrar «Ringing»? Revela a quien llama que tu app está abierta, y la dirección del relay puede sugerir tu región | Solo entre contactos aceptados, nunca con bloqueados ni retenidos por G8 |
| D-03 | ¿Este programa implementa la verificación de identidad de la llamada (L-15), con revisión de la auditoría? | Sí, en F3 y F4 |
| D-04 | ¿Quitar la nube pública de PeerJS como respaldo? | Sí. Parte a la gente en dos servidores (L-07) y enseña la negociación a un tercero |
| D-05 | Si la identidad de quien llama no se puede confirmar a tiempo, ¿bloquear o avisar? | Bloquear el medio entre versiones nuevas; avisar solo con versiones antiguas, con fecha de fin |
| D-06 | ¿Aviso push de llamada con la app cerrada? El servidor sabría a quién llamas, dato que `/api/calls/preflight` ya recibe hoy | Sí, sin nombre ni dirección en el aviso |
| D-07 | ¿Contadores anónimos de calidad en el servidor? | Sí, con los campos de 18.2 y nada más |
| D-08 | Tope mensual de gasto en TURN | Fijarlo antes de ampliar la beta (6.5) |

---

## 6. Presupuestos: los números que hay que cumplir

Son **objetivos propuestos**, no mediciones. En F0 mide la línea base; si un objetivo es imposible por física (distancia, doble relay), corrígelo aquí con el dato. p50 es lo normal; p95, el peor de cada veinte.

### 6.1 Retardo de boca a oído, por sentido

La ITU-T recomienda no pasar de 400 ms por sentido en ningún caso y avisa de que una conversación se resiente bastante antes.

| Tramo | Wi-Fi / 5G | 4G | 3G buena | Qué lo controla |
|---|---|---|---|---|
| Captura y limpieza de eco | 20-30 ms | 20-30 | 20-30 | Dispositivo |
| Trama Opus | 20-27 | 20-27 | 40-67 | Tamaño de paquete (9.2) |
| Cola de envío | 0-5 | 0-10 | 0-20 | No llenar la subida (9.3) |
| Subida hasta el relay | 5-15 | 20-40 | 60-120 | Red |
| Entre relés | 5-30 | 5-30 | 5-30 | Distancia entre las dos personas |
| Bajada | 5-15 | 20-40 | 60-100 | Red |
| Búfer contra fluctuación | 20-40 | 40-60 | 60-120 | Pérdida y jitter |
| Reproducción | 10-20 | 10-20 | 10-20 | Dispositivo |
| **Objetivo p50** | **≤ 130** | **≤ 180** | **≤ 320** | |
| **Objetivo p95** | **≤ 200** | **≤ 260** | **≤ 450** | |

### 6.2 Tiempos que se notan

| Momento | Wi-Fi / 5G p95 | 4G p95 | 3G p95 |
|---|---|---|---|
| Toque en «llamar» → pantalla de llamada propia | 100 ms | 100 ms | 100 ms |
| Toque en «llamar» → suena al otro lado (app abierta) | 1 s | 2 s | 4 s |
| Suena allí → «Ringing» aquí | 200 ms | 400 ms | 1 s |
| Toque en «contestar» → primera voz en los **dos** lados | 800 ms | 1,2 s | 2,5 s |
| Aceptar vídeo → primer fotograma nítido | 1,2 s | 2 s | 4 s |
| Toque en «colgar» → pantalla propia cerrada, micrófono y cámara sueltos | 100 ms | 100 ms | 100 ms |
| Toque en «colgar» → pantalla de la otra persona cerrada | 250 ms | 400 ms | 1 s |
| Toque en «rechazar» → deja de sonar aquí | 100 ms | 100 ms | 100 ms |
| Toque en «rechazar» → quien llama lo ve | 300 ms | 500 ms | 1,2 s |
| Encender la cámara en una llamada de voz → la otra persona te ve | 1 s | 1,5 s | 3 s |

### 6.3 Continuidad

| Medida | Objetivo |
|---|---|
| Llamadas que conectan una vez contestadas | ≥ 99 % en el banco, todos los perfiles salvo P9 |
| Hueco de voz al pasar de Wi-Fi a datos | p50 ≤ 1,5 s · p95 ≤ 3 s |
| Voz inventada por el receptor (`concealedSamples / totalSamplesReceived`) | ≤ 1 % en 4G · ≤ 5 % en 3G mala |
| Congelaciones de vídeo | ≤ 1 por minuto en 4G, ninguna de más de 2 s |
| Desfase entre labios y voz | ≤ 80 ms en p95 |
| «Reconnecting…» falsos | 0 |

### 6.4 Dispositivo (móvil Android de gama media)

- Llamada de voz: sin tareas de más de 50 ms durante la conversación; memoria estable en 60 minutos (variación ≤ 10 %).
- Videollamada: `qualityLimitationReason` igual a `cpu` menos del 5 % del tiempo a 360p.
- Batería y temperatura: apúntalas en la hoja física. Si el móvil quema, es un fallo.

### 6.5 Datos y coste (estimación para decidir)

Cloudflare cobra 0,05 $ por GB enviado a los clientes, con 1.000 GB gratis (consulta la fuente antes de decidir). Con relay en los dos lados:

| Llamada | Datos por minuto (las dos bajadas) | Con 1.000 GB |
|---|---|---|
| Voz, unos 55 kbps por sentido | 0,8 MB | unas 20.000 h |
| Vídeo a 1,5 Mbps por sentido | 22,5 MB | unas 740 h |
| Vídeo a 2,5 Mbps por sentido | 37,5 MB | unas 440 h |

El vídeo es casi todo el gasto. La adaptación (Parte 9) mejora la calidad y también la factura.

---

## 7. Perfiles de red: 3G, 4G, 5G y los casos malos

Valores **de laboratorio** elegidos para probar, no estadísticas de operadores. Se aplican por separado a cada lado. Prueba siempre también las mezclas: P1↔P5, P2↔P6 y P0↔P4.

| Perfil | Bajada / subida | Retardo de ida | Jitter | Pérdida | Para qué |
|---|---|---|---|---|---|
| P0 Wi-Fi | 50 / 20 Mbps | 8 ms | 2 | 0 % | Referencia |
| P1 5G | 80 / 15 Mbps | 15 ms | 6 | 0,1 % | Lo mejor en la calle |
| P2 4G buena | 15 / 6 Mbps | 25 ms | 10 | 0,3 % | Lo normal |
| P3 4G saturada | 3 / 1 Mbps, cola de 400 ms | 45 ms | 30 | 1 % | Metro, estadio: la cola se llena |
| P4 3G buena | 1,6 Mbps / 600 kbps | 75 ms | 25 | 1 % | Objetivo: voz limpia y vídeo pequeño |
| P5 3G mala | 350 / 200 kbps | 150 ms | 50 | 3 % en ráfagas | Objetivo: voz limpia, vídeo parado o mínimo |
| P6 Borde | 90 / 60 kbps | 250 ms | 80 | 5 % | Objetivo: voz inteligible |
| P7 Ráfagas | Como P2 | 25 ms | 10 | Ráfagas de 100-300 ms cada 5 s | FEC y búfer |
| P8 Cambio de red | Wi-Fi → 4G → Wi-Fi, IP nueva, corte de 0,5-2 s | — | — | — | Recuperación |
| P9 Túnel | 100 % de pérdida durante 3, 8 y 20 s | — | — | — | Volver sin colgar, o colgar limpio a los 25 s |
| P10 UDP bloqueado | Solo TCP 443 | 25 ms | 10 | 0 % | Oficinas y hoteles: TURN por TLS |

**Regla para la app:** no decidas por la etiqueta. `navigator.connection.effectiveType` no existe en Safari y dice «4g» en redes malas. Usa la medición de la propia llamada; la etiqueta solo sirve como pista del punto de partida.

---

## 8. Arquitectura de destino

### 8.1 Módulos

El motor sale de `LedgerChatV2.tsx` a TypeScript puro, sin React, con reloj y red inyectables para probarlo:

```text
lib/calls/engine/
  engine.ts        fachada: start, accept, decline, hangup, setMic, setCamera, flip, shareScreen; emite CallSnapshot
  session.ts       una llamada: callId, papel, máquina de estados (amplía lib/calls/machine.ts)
  transport.ts     una RTCPeerConnection; negociación perfecta; restartIce; transceptores fijos
  control.ts       mensajes por el canal de datos
  signalling.ts    WebSocket al relay + XMTP; deduplicación; orden
  adapt.ts         controlador de calidad (Parte 9), puro
  recover.ts       detección y recuperación (Parte 10), puro
  devices.ts       micrófono, cámara, altavoz, interrupciones
  stats.ts         getStats → muestra normalizada por navegador
  clock.ts         reloj y temporizadores inyectables
components/chat/call/  solo dibuja CallSnapshot
```

- **Una sola fuente de verdad:** la pantalla, la isla, la ventana flotante, el título, la notificación y la sesión multimedia leen el mismo `CallSnapshot`. Nadie guarda copia propia.
- `CallSnapshot` es inmutable y solo cambia si cambia algo visible. El nivel de voz y el reloj van aparte y no repintan el chat.
- `LedgerChatV2.tsx` se queda con un puente fino.

### 8.2 Una conexión para toda la llamada

- Al crearla: `audio` (sendrecv), `video` cámara (sendrecv, sin pista) y `video` pantalla (sendrecv, sin pista). Encender la cámara o compartir pantalla es `replaceTrack`, sin negociar de nuevo.
- Canal de datos negociado de antemano (`negotiated: true, id: 1`).
- Certificado propio por llamada (`RTCPeerConnection.generateCertificate`), para conocer la huella antes de la oferta. Si `getFingerprints()` no existe, léela del SDP.
- Negociación perfecta: quien recibe es el lado educado. Cualquiera de los dos puede llamar a `restartIce()`.
- Con «solo relay», no pidas STUN. Compara tiempos antes y después (L-27).
- No reescribas el SDP si hay API estándar (`setParameters`, `setCodecPreferences`). Lo que quede, en una función con prueba y detrás de detección.

### 8.3 Mensajes de control

JSON corto por el canal de datos. `c` es el id de la llamada y `n`, un contador por emisor. Lo repetido o de otra llamada se ignora.

| Mensaje | Para qué | Regla |
|---|---|---|
| `accept` | Quien recibe aceptó | A partir de aquí fluye el medio |
| `bye` | Colgar | Se envía, se espera `bye-ack` 150 ms como mucho y se cierra. La pantalla propia ya se cerró antes |
| `state` | `{mic, cam, screen, held}` | Al cambiar y al reconectar. Resuelve L-02 y L-24 |
| `ping` / `pong` | ¿Hay camino ahora mismo? | Solo ante una duda, no cada segundo |
| `quality` | Cómo te estoy recibiendo: `{tier, lossPct}` | Cada 2 s como máximo, y solo si cambia |
| `restart` | Voy a reiniciar ICE | Evita que los dos lo hagan a la vez |

Límites: 1 KB por mensaje, 20 por segundo, formato validado y nunca texto libre en pantalla.

### 8.4 Estados

La máquina de `lib/calls/machine.ts` se conserva y gana detalle. El detalle no crea estados nuevos para el resto de la app:

| Estado | Detalle | Qué dice la pantalla |
|---|---|---|
| `calling` | `preparing` → `dialling` → `ringing` | «Calling…», después «Ringing…» |
| `ringing` | — | Quién llama, y si es voz o vídeo |
| `connecting` | — | «Connecting…» |
| `active` | `ok` · `weak` · `recovering` · `peer-recovering` | Reloj; «Weak connection»; «Reconnecting…» |
| `ending` (máx. 400 ms, solo interno) | motivo | La pantalla ya está cerrada |
| `idle` | último motivo | Resumen o aviso breve |

El motivo del final siempre se conoce: colgó yo, colgó el otro, rechazó, ocupado, no contestó, sin camino, red perdida, permiso, dispositivo, o contestó en otro dispositivo.

### 8.5 Compatibilidad

- La oferta anuncia capacidades. Si uno de los dos no tiene el motor nuevo, se usa el actual.
- La oferta v2 (`__CALL_OFFER__:v2:…`) ya se sabe leer. Añade al final la huella y las capacidades, primero en el lector y, una versión después, en el envío.
- Prueba obligatoria: nuevo ↔ nuevo, nuevo ↔ actual y actual ↔ nuevo, en voz y vídeo, contestando, rechazando y colgando desde cada lado.

---

## 9. Calidad adaptativa: que la voz no se corte nunca la primera

### 9.1 Qué se mide, cada segundo

De `getStats()`, siempre como diferencia entre dos lecturas:

- **Envío:** `candidate-pair.availableOutgoingBitrate` si existe, `currentRoundTripTime`, y `remote-inbound-rtp` (`fractionLost`, `jitter`, `roundTripTime`), que es **cómo me recibe el otro**.
- **Recepción:** `packetsLost`, `jitterBufferDelay / jitterBufferEmittedCount`, `concealedSamples`, `freezeCount`, `framesPerSecond`.
- **Dispositivo:** `qualityLimitationReason`, `totalEncodeTime / framesEncoded`, `encoderImplementation`.
- **La otra persona:** su mensaje `quality`.

Donde un campo no exista (Safari y Firefox no dan todos), el controlador funciona con pérdida y RTT. Prueba cada combinación con muestras grabadas.

### 9.2 Escalones

La columna «subida útil» es lo que cabe **después** de descontar cabeceras.

| Escalón | Subida útil | Voz (Opus) | Paquete | Vídeo |
|---|---|---|---|---|
| E0 emergencia | < 40 kbps | 12 kbps | 60 ms | Parado. Se ve la foto y «Video paused to keep the voice» |
| E1 | 40-80 | 16 kbps | 40-60 ms | Parado |
| E2 | 80-200 | 20 kbps | 20-40 ms | 320×180 a 10-12 fps, 60-130 kbps |
| E3 | 200-500 | 24 kbps | 20 ms | 480×270 a 15-20 fps, 150-380 kbps |
| E4 | 500-1.200 | 32 kbps | 20 ms | 640×360 a 24-30 fps, 400-900 kbps |
| E5 | > 1.200 | 32-40 kbps | 20 ms | 1280×720 a 30 fps, 1,2-2,5 Mbps |

- Pasar de 20 a 60 ms por paquete baja las cabeceras de unos 25 a unos 8 kbps por sentido. Añade 40 ms de retardo: solo en E0 y E1.
- El tamaño de paquete se cambia con `adaptivePtime` donde exista. Firefox ha ignorado `ptime` durante años: comprueba el efecto real en `packetsSent`, no la petición.
- Pausar vídeo es `encodings[0].active = false` más un mensaje `state`. Comprueba en cada navegador que reanudar no exige negociar.
- «Ahorro de datos» fija E3 como techo. «Cámara apagada» suelta la cámara de verdad.

### 9.3 Reglas del controlador

```text
cada 1 s:
  objetivo = escalón que cabe en min(estimación × 0,85, límite por pérdida)
  límite por pérdida: pérdida de envío > 10 % → baja uno; > 20 % → baja dos
  si RTT sube > 150 ms sobre su mínimo reciente → hay cola: baja uno aunque quede ancho
  si la otra persona pide menos → baja a lo que pide
  si cpu limita 3 lecturas seguidas → baja resolución antes que fotogramas
bajar: a las 2 lecturas malas (2 s). Si la voz recibida se inventa > 5 % → al momento
subir: de uno en uno, tras 8 s buenos; si la subida fracasa, espera 15, 30 y 60 s antes de repetir
nunca subir en los 5 s siguientes a una recuperación de red
la voz no baja de 12 kbps mientras haya vídeo encendido: primero se para el vídeo
```

- **Arranque:** empieza en E3 y sube. Con pista de red lenta o si la última llamada en esa red acabó en E1 o menos, empieza en E1 con la voz primero y añade el vídeo a los 2 s.
- **No oscilar:** más de 4 cambios de escalón por minuto es un fallo de prueba.
- **Contenido:** `contentHint` `speech` en voz, `motion` en cámara y `detail` en pantalla.

### 9.4 Códecs

1. Línea base: lo que elijan los navegadores. Mídelo.
2. Experimento con interruptor: H.264 por hardware en iPhone y móviles modestos; VP9 o AV1 solo en E2 y E3 y si el dispositivo aguanta. Meta cuenta que cambia a H.264 cuando el móvil no da abasto o le queda poca batería: haz lo mismo con `totalEncodeTime` y `qualityLimitationReason`.
3. Un códec nuevo se queda solo si gana en congelaciones y nitidez a igual ancho **y** no empeora CPU.
4. Fotogramas clave: pocos y pequeños. Al recuperar la red, uno solo, a baja resolución.

### 9.5 Pérdidas

- FEC de Opus activado siempre. RED donde los dos lo negocien y quepa.
- **No dependas de DRED:** en agosto de 2026 seguía siendo un borrador del IETF. Si un navegador lo anuncia, se prueba con interruptor.
- `jitterBufferTarget`: existe en Chrome y Firefox; no conste en Safari hasta comprobarlo. Por defecto no lo toques. Forzarlo bajo con jitter alto cambia retardo por cortes.
- Voz e imagen se sincronizan: si subes el búfer de una, sube el de la otra.

---

## 10. Recuperación cuando cambia o cae la red

### 10.1 Detectar antes

Cualquiera de estas señales abre la duda, sin esperar a ICE:

1. `navigator.connection` `change`, `online`, `offline`, `pageshow`, volver a primer plano.
2. No llega ningún paquete de voz en 1 s con ICE «connected». Con silencio suprimido (DTX) el umbral sube a 1,5 s.
3. ICE `disconnected`.
4. Envío cero de bytes con micrófono encendido.

Ante la duda: `ping` por el canal. Con respuesta en 500 ms, falsa alarma. Sin respuesta, o si cambió la red, recuperación.

### 10.2 Recuperar

```text
t = 0       restartIce() y oferta nueva por la señalización; si el WebSocket no contesta en 1 s, por XMTP
            los dos lados pueden empezar; el educado cede
            a la vez: comprobar el WebSocket y abrir otro si hace falta
0 – 1 s     nada en pantalla
1 – 2 s     «Weak connection»
> 2 s       «Reconnecting…» en este lado y «peer-recovering» en el otro si aún nos oye
cada 3 s    otro intento con credenciales TURN vigentes
al volver   voz al momento, vídeo desde E2, un fotograma clave, reloj sin saltos
25 s        final limpio en los dos lados, con «Call again»
```

- El camino viejo no se cierra hasta que el nuevo lleva voz.
- Las credenciales TURN caducan: si quedan menos de 10 minutos, pídelas antes de reiniciar.
- Cloudflare avisa de que puede interrumpir asignaciones por mantenimiento: la recuperación también cubre eso.

### 10.3 Con el motor actual (F1), mientras llega el nuevo

- Trampa conocida: cuando un lado adopta una conexión nueva, **cierra la vieja**. Si aplicas C-03 sin excepciones, ese cierre parecerá un final y colgará una llamada buena. Un cierre solo es final si no hay recuperación en curso, propia o ajena, ni la hubo en los últimos 10 s. Hazlo con prueba.
- Deja que marquen los dos lados. `glareKeepsMine` ya resuelve el empate.

---

## 11. Señalización, timbre y conexión rápida

### 11.1 Un solo sitio donde encontrarse

- Toda la gente en el mismo servidor propio. Si hace falta respaldo, es **otro propio** y el cliente se conecta a los dos a la vez y manda por los dos. Nunca una elección distinta por cliente (L-07).
- El servidor, en la región con más gente, y medido: RTT del WebSocket desde España, Rumanía y Alemania como mínimo.
- El id base se recupera siempre al reconectar: la sesión nueva de la misma instalación sustituye a la vieja. Fuera los sufijos `-rN` en clientes nuevos (L-06).
- Un id por instalación además del de la cuenta: quien llama hace sonar **todos** los dispositivos y el primero que contesta calla a los demás.

### 11.2 Quién puede registrar un id

- `GET /api/calls/ticket`, con `requireWallet`: firma `cuenta · instalación · caducidad corta`. El servidor de señalización solo registra un id con su ticket.
- Límite por cuenta y por IP, y un ticket no sirve para otra cuenta.

### 11.3 Que el WebSocket esté vivo

- Ping cada 25 s en reposo y cada 5 s en llamada; sin respuesta en 2 s, se abre otro.
- Comprobación inmediata al volver a primer plano, al cambiar de red y al tocar «llamar».

### 11.4 Llamar: qué pasa y en qué orden

```text
A toca «llamar»
  0 ms    pantalla «Calling…» (preparing), dentro del mismo toque
  0 ms    en paralelo: micrófono · preflight · WebSocket vivo · certificado
          getUserMedia sigue siendo la primera llamada asíncrona del toque (Android e iOS)
  listo   oferta por señalización y oferta v2 firmada por XMTP, con el mismo callId
B recibe la primera de las dos: valida bloqueo, G8 y ocupado → suena → manda «ringing»
  mientras suena (F5, solo contactos aceptados):
          conexión preparada con pistas vacías y solo candidatos relay
B toca «contestar»
  0 ms    deja de sonar, «Connecting…», micrófono
          replaceTrack y «accept» → A empieza a enviar
          la voz sale por un camino que ya estaba abierto
```

- Con `preflight` en 403, A cierra la pantalla con un mensaje neutro. Sin respuesta, se sigue llamando, como hoy.
- El permiso del micrófono de A puede tardar lo que tarde la persona: la pantalla lo dice, y a B no le suena hasta que A puede hablar.
- Los dos tiempos de timbre, iguales: quien llama deja de llamar cuando el otro deja de sonar (L-23).

### 11.5 Ligar la llamada a la persona

- La huella DTLS viaja en la oferta y la respuesta v2 por XMTP. Cada lado compara la huella de la conexión real con la firmada.
- Hasta que coinciden, ni se envía micrófono ni se reproduce lo recibido. La comprobación corre en paralelo y no debe añadir tiempo cuando XMTP llega a la vez; mide cuánto añade cuando no.
- Si no coinciden: final inmediato, mensaje claro y entrada en el registro local. Nunca «continuar de todos modos».

### 11.6 Con la app cerrada (F9)

- **Android y ordenador:** Web Push con aviso de alta prioridad, sin nombre si la persona eligió ocultarlo. Tocar abre la app con la llamada sonando. Si ya terminó, llamada perdida.
- **iPhone:** el aviso solo llega a la app añadida a la pantalla de inicio y no suena como una llamada. El timbre de verdad exige app nativa con PushKit y CallKit: es de TestFlight F5. Aquí se deja el contrato del mensaje.
- El aviso caduca con la llamada (TTL de 30 s) y se retira al terminar.

---

## 12. Micrófono, cámara, altavoz y plataformas

### 12.1 Reglas

1. **Una captura por dispositivo.** Ruido y calidad se cambian con `applyConstraints`; si el navegador no lo cumple, se suelta la vieja antes de pedir la nueva y se vuelve atrás si falla.
2. **Girar la cámara:** misma resolución, mismo ahorro, mismo estado encendido o apagado. Se suelta la primera antes de abrir la segunda, con el último fotograma congelado para que no parpadee. El lado de la cámara se reinicia en cada llamada.
3. **Cámara apagada = cámara soltada.** La luz se apaga. Encenderla vuelve a pedirla sin permiso nuevo.
4. **Micrófono en silencio:** `enabled = false`, sin soltar la captura, para que hablar otra vez sea instantáneo.
5. **`devicechange`:** al conectar auriculares se ofrece usarlos; al quitarlos en uso, se pasa al siguiente sin colgar.
6. **Interrupción** (llamada normal, Siri, otra app): estado `held`, la otra persona ve «On hold», y al volver se recupera el micrófono solo. Si no puede, un botón: «Turn the microphone back on».
7. **Altavoz bloqueado por el navegador:** el botón «Tap to hear» ya existe; compruébalo tras cada recuperación.

### 12.2 iPhone e iPad (Safari y app en la pantalla de inicio)

- `navigator.audioSession.type = 'play-and-record'` durante la llamada y vuelta a `'auto'` al terminar, si existe.
- Hay informes contradictorios sobre el micrófono en segundo plano: en el registro de WebKit se dice que Safari lo conserva y que las apps instaladas lo pierden; en los foros de Apple, que se suspende. **Compruébalo en el iPhone de pruebas** en cuatro casos: Safari e instalada, bloqueo y cambio de app. Escribe la tabla con la versión de iOS.
- Donde se pierda, dilo **antes** de que pase, una sola vez y sin alarmar, y al volver recupera el micrófono en menos de 1 s.
- Bloqueo de pantalla: pide `wakeLock` también en voz si las pruebas lo confirman (L-18). Pide permiso al operador si gasta batería de forma notable.
- Tras una llamada normal, Safari puede dejar el micrófono en silencio. Prueba recibir, rechazar y hacer una llamada en mitad de otra.

### 12.3 Android

- Un solo `getUserMedia` dentro del toque. No lo rompas al paralelizar (11.4).
- Prueba Chrome, Samsung Internet y el navegador interno de una wallet.
- Eco con altavoz: es donde más falla en gama baja. Va en la hoja física.

### 12.4 Ordenador

- Cambio de micrófono y altavoz en mitad de la llamada; dos pestañas abiertas; suspender el portátil y volver; pantalla compartida con la cámara encendida.

---

## 13. Visibilidad: lo que ve cada persona en cada momento

### 13.1 Invariantes

Se comprueban en **cada** prueba del banco, en los dos lados, cada 100 ms:

- **V-1.** Las dos pantallas cuentan la misma llamada. Un par contradictorio (13.3) no dura más de lo que dice la tabla.
- **V-2.** Una sola representación: pantalla completa, ventana, isla o imagen flotante. Nunca dos, nunca ninguna mientras hay llamada.
- **V-3.** Si se dice «connected» o corre el reloj, está llegando voz o hay silencio real.
- **V-4.** Si no hay cámara, no hay rectángulo negro: foto y nombre.
- **V-5.** El botón de colgar está visible y se puede tocar en todo momento, con cualquier hoja abierta, teclado, giro o tamaño de texto.
- **V-6.** Todo toque responde en 100 ms, aunque la acción tarde.
- **V-7.** Al terminar no queda nada (13.5).
- **V-8.** Ningún texto dice algo que no se sabe. «Ringing» solo si el otro lado lo confirmó.
- **V-9.** La luz de la cámara y el icono del micrófono del sistema coinciden con lo que dice la app.
- **V-10.** El nombre que se ve es el de la persona con quien está conectada la llamada, aunque cambie el chat abierto.

### 13.2 Superficies que hay que mirar

Pantalla completa · ventana flotante · isla · imagen flotante del sistema · tarjeta de llamada en espera · hoja «More» · «Call settings» · hoja de cifrado · resumen · hoja de fallo · aviso del sistema · título de la pestaña · controles multimedia del sistema · burbuja y lista de llamadas · la **otra** pestaña · el **otro** dispositivo.

### 13.3 Pares de estados

Tiempo máximo en que cada par puede verse en 4G. Lo que no aparece aquí es un fallo.

| Quien llama | Quien recibe | Máximo | Notas |
|---|---|---|---|
| `calling` | `idle` | 2 s | Todavía no ha llegado. Con la app cerrada, hasta el final del timbre |
| `calling·ringing` | `ringing` | Mientras suena | |
| `calling` | `connecting` | 500 ms | Acaba de contestar |
| `connecting` | `connecting` | 2 s en 4G | Con F5, casi nada |
| `connecting` | `active` | 500 ms | Y al revés |
| `active` | `active` | — | Los relojes difieren 1 s como mucho |
| `active·recovering` | `active` | 3 s | El otro pasa a `peer-recovering` |
| `active·recovering` | `active·recovering` | 25 s | Después, final en los dos |
| `idle` | `active` | 400 ms | Colgó quien llamó. **Sin «Reconnecting…»** (L-01) |
| `active` | `idle` | 400 ms | Colgó quien recibió |
| `idle` | `ringing` | 500 ms | Canceló |
| `calling` | `idle` tras rechazar | 500 ms | «Call declined», no «No answer» |
| `idle` | `idle` | — | Mismo motivo, coherente en los dos registros |

La prueba genera **todas** las combinaciones de acción × estado × lado × perfil: colgar, rechazar, contestar, cancelar, minimizar, girar, apagar cámara, compartir, cerrar pestaña, perder red. Unas 10 × 5 × 2 × 4 = 400 casos; se ejecutan repartidos y con semilla fija.

### 13.4 Catálogo de casos

Cada caso se comprueba **en las dos pantallas** y deja dos capturas del mismo instante.

**Empezar**

| ID | Caso | Tiene que verse |
|---|---|---|
| VIS-01 | Toque en llamar | Pantalla propia en 100 ms, antes del permiso |
| VIS-02 | Doble toque | Una sola llamada |
| VIS-03 | Permiso denegado | Hoja que explica dónde darlo; a la otra persona no le suena nada |
| VIS-04 | Sin micrófono o sin cámara | Mensaje exacto; ofrecer solo voz |
| VIS-05 | Micrófono ocupado por otra app | Mensaje exacto y reintento |
| VIS-06 | Sin conexión | Lo dice al momento, no a los 45 s |
| VIS-07 | Contacto bloqueado en cualquier sentido | Mensaje neutro, sin revelar quién bloqueó |
| VIS-08 | Llamar desde la lista, el perfil, una burbuja o el historial | El nombre correcto desde el primer fotograma |

**Sonar**

| ID | Caso | Tiene que verse |
|---|---|---|
| VIS-09 | App abierta en otro chat, en Comunidades o en Ajustes | Suena encima, con quién y qué tipo |
| VIS-10 | Pestaña oculta | Aviso del sistema; al volver, la llamada |
| VIS-11 | Dos pestañas | Suena una vez; contestar en una calla la otra |
| VIS-12 | Dos dispositivos | Contestar en uno calla el otro con «Answered on another device» |
| VIS-13 | Los dos se llaman a la vez | Una sola llamada conectada, sin error |
| VIS-14 | Cancela justo al contestar | «The call ended before it was answered», micrófono suelto |
| VIS-15 | Nadie contesta | Los dos dejan de sonar a la vez; registro coherente |
| VIS-16 | Ocupado | «On another call», no «No answer» |
| VIS-17 | Llamada en espera | Tarjeta visible sin tapar el botón de colgar |
| VIS-18 | Sonido bloqueado por el navegador | Vibra o avisa; no se queda mudo sin decirlo |
| VIS-19 | Reloj del móvil adelantado o atrasado 2 minutos | Suena igual |
| VIS-20 | Nombre largo, sin nombre, con emoji o de derecha a izquierda | Se lee y no empuja los botones |

**Contestar o rechazar**

| ID | Caso | Tiene que verse |
|---|---|---|
| VIS-21 | Contestar voz | «Connecting…» y voz dentro del presupuesto |
| VIS-22 | Contestar vídeo solo con voz | Quien llama ve foto y nombre, no negro |
| VIS-23 | Rechazar con 3G | Deja de sonar en 100 ms (L-03) |
| VIS-24 | Rechazar con respuesta rápida | Se cierra y el mensaje llega al chat correcto |
| VIS-25 | Rechazar desde el aviso del sistema | Lo mismo que en pantalla |
| VIS-26 | Contestar y no hay camino | Hoja con el motivo y «Call again» en los dos |
| VIS-27 | Contestar mientras se graba un audio | La grabación se guarda o se descarta con aviso |

**En la llamada**

| ID | Caso | Tiene que verse |
|---|---|---|
| VIS-28 | La otra persona apaga la cámara | Foto y nombre en 500 ms, nunca negro (L-02) |
| VIS-29 | La enciende | Imagen en el presupuesto, sin parpadeo de la foto |
| VIS-30 | Se silencia | Icono y «Muted» |
| VIS-31 | Vídeo pausado por la red | «Video paused to keep the voice», y vuelve solo |
| VIS-32 | Voz → vídeo por un lado | El otro ve y puede encender la suya; la voz no se corta |
| VIS-33 | Voz → vídeo a la vez | Los dos se ven; una sola conexión |
| VIS-34 | Girar la cámara 10 veces seguidas | Lado correcto, espejo solo en la frontal, sin congelarse |
| VIS-35 | Intercambiar imagen grande y pequeña | No se pierde ninguna ni se estira |
| VIS-36 | Arrastrar la imagen pequeña a cada esquina | Nunca tapa colgar ni sale de la pantalla |
| VIS-37 | Girar el teléfono | Encaje correcto en los dos lados |
| VIS-38 | Vertical ↔ apaisado entre móvil y ordenador | Imagen completa, sin cabeza cortada |
| VIS-39 | Compartir pantalla y parar desde el navegador | Desaparece en los dos en 1 s |
| VIS-40 | Compartir con la cámara encendida | Se ven las dos cosas y se entiende cuál es cuál |
| VIS-41 | Minimizar, abrir otro chat, volver | Una sola representación y el mismo reloj |
| VIS-42 | Ir a otra página de la app | La llamada sigue y se puede colgar |
| VIS-43 | Escribir un mensaje durante la llamada | El teclado no tapa los controles de la ventana |
| VIS-44 | Llega un mensaje, un pago o un aviso | No tapa colgar |
| VIS-45 | Abrir «More», «Call settings» y cifrado | Se cierran con Atrás, Escape y al terminar |
| VIS-46 | Reacciones | Se ven en los dos y no se acumulan |
| VIS-47 | 60 minutos | El reloj pasa de 59:59 a 1:00:00 sin mover nada |
| VIS-48 | Texto al 200 % y contraste alto | Todo legible y alcanzable |
| VIS-49 | Lector de pantalla | Anuncia estado, tiempo y cambios de la otra persona |
| VIS-50 | Pantalla de 340 px, plegable y 1440 px | Sin cortes ni solapes |

**Red**

| ID | Caso | Tiene que verse |
|---|---|---|
| VIS-51 | Corte de menos de 1 s | Nada |
| VIS-52 | Wi-Fi → datos en quien llama | Vuelve en el presupuesto, mismo reloj |
| VIS-53 | Lo mismo en quien recibe | Igual (hoy depende de L-08) |
| VIS-54 | Los dos cambian a la vez | Vuelve |
| VIS-55 | Túnel de 8 s | «Reconnecting…» y vuelve la voz antes que el vídeo |
| VIS-56 | Túnel de más de 25 s | Final limpio en los dos, con «Call again» |
| VIS-57 | La señalización cae en mitad de la llamada | La llamada no lo nota; colgar sigue siendo inmediato |
| VIS-58 | UDP bloqueado | Conecta por TLS |

**Colgar**

| ID | Caso | Tiene que verse |
|---|---|---|
| VIS-59 | Cuelga quien llama, y quien recibe | El otro lado se cierra en 400 ms, **sin «Reconnecting…»** (L-01) |
| VIS-60 | Cuelgan los dos a la vez | Un solo registro por lado y ningún error |
| VIS-61 | Colgar con cada hoja abierta en el otro lado | No queda ninguna hoja (L-04) |
| VIS-62 | Colgar minimizado, desde la isla, la imagen flotante, los auriculares y el sistema | Lo mismo que el botón rojo |
| VIS-63 | Colgar mientras conecta o se recupera | Se cierran los dos |
| VIS-64 | Cerrar la pestaña, recargar, matar el navegador | El otro lado termina en 3 s, o en 25 s si no hubo aviso |
| VIS-65 | Quedarse sin batería | Final limpio a los 25 s |
| VIS-66 | Llamar otra vez en menos de 1 s | Conecta; la señal de la llamada anterior no la corta |
| VIS-67 | 20 llamadas seguidas | La número 20 igual que la primera |

**Dispositivos**

| ID | Caso | Tiene que verse |
|---|---|---|
| VIS-68 | Poner y quitar auriculares, con cable y Bluetooth | La voz cambia de sitio sin cortar |
| VIS-69 | Entra una llamada normal | «On hold» en el otro lado, y vuelve |
| VIS-70 | Bloquear la pantalla del iPhone y del Android | Lo que diga la tabla de 12.2, dicho antes |
| VIS-71 | Cambiar de app y volver | Voz e imagen vuelven en 1 s |
| VIS-72 | El sistema retira el permiso en mitad de la llamada | Se dice y se puede seguir solo con voz |

### 13.5 Después de colgar no queda nada

Lista que la prueba comprueba en los dos lados, 500 ms después de terminar:

- [ ] Sin pantalla, ventana, isla, imagen flotante, tarjeta en espera ni hojas de llamada
- [ ] Sin timbre, vibración ni tono
- [ ] Todas las pistas locales en `ended`; luz de cámara y micrófono apagados
- [ ] Ninguna `RTCPeerConnection` abierta ni asignación TURN viva
- [ ] Elementos de audio y vídeo sin `srcObject`
- [ ] Sin aviso del sistema, título de pestaña ni controles multimedia
- [ ] Bloqueo de pantalla liberado y sesión de audio en `auto`
- [ ] Sin temporizadores ni escuchas de la llamada
- [ ] Mudo, cámara, lado de la cámara, tamaño, reacciones, calidad y ahorro, reiniciados
- [ ] El chat, donde estaba, con su texto a medio escribir intacto
- [ ] Un registro por lado, con motivo y duración que coinciden (± 1 s)

### 13.6 Textos

| Situación | Texto (clave en inglés) | Español |
|---|---|---|
| Marcando | Calling… | Llamando… |
| Suena allí | Ringing… | Sonando… |
| Contestó | Connecting… | Conectando… |
| Red floja | Weak connection | Conexión débil |
| Recuperando aquí | Reconnecting… | Reconectando… |
| Recuperando allí | {name} is reconnecting… | {name} se está reconectando… |
| Vídeo pausado | Video paused to keep the voice | Vídeo en pausa para que no se corte la voz |
| Mudo allí | {name} is muted | {name} está en silencio |
| Interrumpido allí | {name} is on another call | {name} está en otra llamada |
| Terminó el otro | Call ended | Llamada finalizada |
| Se perdió la red | The call lost its connection | La llamada perdió la conexión |

Reutiliza las claves que ya existan. Nada de «ICE», «TURN» ni «relay» en la pantalla de llamada.

---

## 14. Fases F0 a F10

Cada fase se cierra con su informe y su dato. F0, F1 y F2 dan mejoras sin cambiar de motor.

### F0 · Banco y línea base (sin tocar comportamiento)

1. Banco de dos personas (15.1), con señalización y TURN locales y perfiles de red.
2. Medidores: boca a oído, tiempos de 6.2 y capturas simultáneas.
3. Reproduce cada L-xx y marca: reproducido, no reproducido o falso.
4. Línea base de P0 a P10, 20 llamadas por perfil, en voz y vídeo.
5. Averigua qué servidor de señalización usa producción, en qué región está y su RTT. Sin leer secretos.
6. Registro, `DECISIONES.md` y corrección de los documentos falsos (L-22).

**Cierre:** la tabla de línea base existe y otra sesión la repite con ± 15 %.

### F1 · Lo que se ve mal hoy

Un PR por fila, con el motor actual:

| PR | Arregla | Cómo |
|---|---|---|
| F1.1 | L-01 | `bye` por `conn.dataChannel` antes de cerrar. Cierre con ICE conectado y sin recuperación en curso = final. La trampa de 10.3, con su prueba |
| F1.2 | L-03 | Cerrar primero y avisar después, como ya hace `endCall` |
| F1.3 | L-04 | Las hojas de llamada dependen de que haya llamada; `performEndCall` las cierra |
| F1.4 | L-02, L-24 | `state` por el canal; cámara apagada suelta la cámara; foto y nombre en el otro lado |
| F1.5 | L-05 | Pantalla en el mismo toque, sin romper el gesto en iOS y Android |
| F1.6 | L-13 | Girar con las mismas condiciones; reiniciar el lado en cada llamada |
| F1.7 | L-23, L-20 | Mismos tiempos de timbre; señal `ringing` cuando los clientes ya la lean |
| F1.8 | L-08 parcial | Detectar por falta de paquetes y cambio de red; pueden marcar los dos |

**Cierre:** VIS-23, 28, 34, 45, 53, 59, 61 y 66 en verde en Chromium y WebKit.

### F2 · Adaptación a 3G, 4G y 5G

1. `stats.ts` y `adapt.ts` puros, probados con muestras grabadas de cada navegador.
2. Escalones con `setParameters` sobre el motor actual.
3. Voz primero: parar vídeo en E0 y E1, y paquetes largos donde se pueda.
4. Calidad en los dos sentidos (L-12) y texto que diga la verdad.
5. Interruptor `callAdaptive`, 5 % → 25 % → 100 %.

**Cierre:** en P4 y P5 la voz inventada cumple 6.3 **con vídeo encendido**, y P0 a P2 no empeoran.

### F3 · Señalización de fiar

1. Un solo servidor para todos y fuera la elección por cliente (D-04).
2. Tickets de registro (11.2) y sustitución de la sesión vieja.
3. WebSocket vivo (11.3) y sonar en todos los dispositivos.
4. Lector de la oferta con huella y capacidades. Solo lector.

**Cierre:** con la pestaña suspendida y recuperada 10 veces, la llamada sigue entrando por la vía rápida. Nadie registra un id sin su ticket.

### F4 · Motor nuevo, apagado

1. Extracción del motor actual a `lib/calls/engine/` **sin cambiar nada**, con las pruebas de comportamiento por delante.
2. `transport.ts`, `control.ts` y `session.ts` nuevos detrás de `callEngineV2`.
3. Voz ↔ vídeo y pantalla con `replaceTrack` (L-14).
4. Huella verificada (11.5, D-05).
5. Compatibilidad completa (8.5).

**Cierre:** la matriz de 13.3 pasa con el motor nuevo y mezclado. Con el interruptor apagado, ni un byte cambia en la red.

### F5 · Contestar y oír

1. Conexión preparada mientras suena, según D-02, solo relay.
2. `accept` abre el medio en los dos lados.
3. Credenciales, WebSocket y certificado listos antes de necesitarlos, sin gastar en reposo.

**Cierre:** «contestar → primera voz» de 6.2 cumplido, con el antes y el después. Prueba de que sin aceptar no sale ni un paquete de audio.

### F6 · La red cambia y la llamada sigue

1. `recover.ts` completo con `restartIce()`.
2. P8, P9 y P10, en cada lado y en los dos a la vez.
3. Llamada de 60 minutos con 12 cambios de red.

**Cierre:** 6.3 cumplido y VIS-51 a 58 en verde.

### F7 · Dispositivos y plataformas

Todo lo de la Parte 12, con la tabla de iPhone rellenada en un iPhone real.
**Cierre:** VIS-68 a 72 con hoja física firmada.

### F8 · Visibilidad completa

1. Los 400 casos generados de 13.3 y los 72 de 13.4.
2. Capturas de las dos pantallas en los 4 idiomas, a 340, 390, 834 y 1440 px, y texto al 200 %.
3. 200 llamadas seguidas (Parte 1, punto 5).

**Cierre:** todo en verde tres noches seguidas en CI.

### F9 · Con la app cerrada

Web Push según D-06, caducidad, llamada perdida y contrato para CallKit.
**Cierre:** en Android, con la app cerrada, el aviso llega en p95 ≤ 5 s con el móvil activo. En iPhone, documentado lo que se puede y lo que no.

### F10 · Comparar, encender y limpiar

1. Parte 16.
2. Motor nuevo al 5 %, 25 %, 50 % y 100 %, con 48 h entre pasos.
3. Retirar PeerJS y las rutas viejas cuando no quede ningún cliente antiguo.
4. `docs/CALLS.md` reescrito con lo que hace el código.

---

## 15. Banco de pruebas

### 15.1 Dos personas en una máquina

- Página de prueba `/chat?e2e=calls` (solo con `NEXT_PUBLIC_E2E_HARNESS=1`), con XMTP simulado: retardo, pérdida, orden cambiado y duplicados configurables.
- `scripts/ui/calls-two-person.mjs`: dos navegadores separados, Ana y Bruno, con los argumentos:

```text
--use-fake-ui-for-media-stream
--use-fake-device-for-media-stream
--use-file-for-fake-audio-capture=<voz de prueba.wav>
--use-file-for-fake-video-capture=<vídeo con código de tiempo.y4m>
--autoplay-policy=no-user-gesture-required   (solo en pruebas que no comprueben el bloqueo)
```

- Señalización: `relay/src/signalling.mjs`. TURN: `relay/coturn` en local, para probar **solo relay** como en producción.
- WebKit no trae los mismos dispositivos falsos: usa un `getUserMedia` sustituido por un oscilador y un lienzo. Dilo en el informe.
- Mezclas: Chromium↔Chromium, Chromium↔WebKit y Chromium↔Firefox.

### 15.2 Red simulada de verdad

La vía fiable es dar a cada navegador su propia red en Linux (CI). Esqueleto; compruébalo antes de fiarte:

```bash
# Un lado: espacio de red propio, unido al anfitrión por un cable virtual
ip netns add ana
ip link add ana0 type veth peer name ana1
ip link set ana1 netns ana
ip addr add 10.10.1.1/24 dev ana0 && ip link set ana0 up
ip -n ana addr add 10.10.1.2/24 dev ana1 && ip -n ana link set ana1 up && ip -n ana link set lo up
ip -n ana route add default via 10.10.1.1

# P5, 3G mala: subida en el lado de ana, bajada en el del anfitrión
ip netns exec ana tc qdisc add dev ana1 root netem rate 200kbit delay 150ms 50ms distribution normal loss gemodel 1% 25% 60% 0.1% limit 50
tc qdisc add dev ana0 root netem rate 350kbit delay 150ms 50ms distribution normal loss gemodel 1% 25% 60% 0.1% limit 50

# P8: cambio de red. Segunda interfaz con otra IP, se quita la primera
# P10: iptables en el espacio de red: fuera UDP, solo TCP 443
```

- Comprueba cada perfil con `ping` e `iperf3` antes de usarlo. Un perfil sin comprobar no cuenta.
- El protocolo de Chrome DevTools también tiene opciones de pérdida y cola para WebRTC. Sirve para ir rápido en local; el resultado oficial es el de `tc`.

### 15.3 Medir de boca a oído

1. El audio falso lleva un pitido corto cada segundo, con frecuencia distinta por número.
2. En el otro navegador, un `AudioWorklet` sobre la pista recibida detecta el pitido y apunta la hora.
3. Los dos navegadores comparten el reloj de la máquina: la diferencia es el retardo sin la reproducción del altavoz.
4. En móviles reales, con cámara lenta o una grabación con los dos altavoces: 20 palmadas, mediana y peor.

### 15.4 Ver las dos pantallas a la vez

- Un observador en cada página publica cada 100 ms: `CallSnapshot`, superficies visibles, texto de estado, píxeles medios del vídeo (negro = fallo), pistas vivas y conexiones abiertas.
- Las series se alinean por reloj y se comprueban V-1 a V-10. Ante un fallo se guardan capturas de los dos lados, vídeo, estadísticas y señales.
- **Prueba del banco:** introduce a propósito L-01 y L-02 y confirma que el banco los detecta. Un banco que no falla con el fallo delante no sirve.

### 15.5 Pruebas puras

- `adapt`, `recover`, `machine`, `signals` y `control` con reloj falso y secuencias al azar con semilla: 10.000 por módulo.
- Propiedades: siempre se llega a `idle`; nunca hay dos llamadas; ninguna señal vieja revive una llamada; la voz nunca se para por el vídeo.
- Señales duplicadas, retrasadas hasta 60 s, reordenadas o perdidas.

### 15.6 CI

| Cuándo | Qué |
|---|---|
| Cada PR que toque llamadas | Puras + humo de dos personas en P0 y P5 + WebKit |
| Cada noche | Todos los perfiles, matriz completa, 200 llamadas, 60 minutos |
| Antes de subir un porcentaje | Lo de la noche tres veces en verde y la hoja física |

Fija un margen de ruido con los datos de F0. Una prueba de tiempo que falla de vez en cuando se arregla o se retira; no se repite hasta que pase.

### 15.7 Aparatos reales

iPhone 16e, Redmi Note 13 Pro 4G, un Samsung Galaxy de gama baja y dos portátiles ASUS. Pares obligatorios: iPhone↔Redmi, iPhone↔Samsung, Redmi↔portátil y Samsung↔portátil. En Wi-Fi, 4G real, 3G forzada en ajustes del Android y con los datos compartidos del otro móvil.

---

## 16. Comparación con WhatsApp y Telegram

La meta es sentirse igual de bien. No publican cifras comparables, así que **se miden con el mismo método**:

1. Los mismos dos móviles, el mismo sitio, la misma red y la misma hora. Orden alterno: Ledger Chat, WhatsApp, Telegram, y repetir.
2. 10 llamadas de voz y 10 de vídeo por app en Wi-Fi, 4G y 3G.
3. Se graba con un tercer móvil: tiempo de toque a timbre, de contestar a voz, de colgar a cierre en el otro, retardo con palmadas y corte al pasar de Wi-Fi a datos.
4. Tres personas puntúan la voz de 1 a 5 sin saber qué app es.
5. Se publica la tabla entera en el informe, con versión de cada app y lo que perdemos.

Diferencias que no se quitan con código: ellas son apps nativas (timbre con la app cerrada, segundo plano, códecs propios) y Ledger Chat funciona en el navegador y pasa por dos relés para no enseñar tu IP. Escríbelo junto a los números.

No uses sus nombres para decir que somos mejores en la web ni en la app. La tabla es interna salvo decisión del operador.

---

## 17. Seguridad y privacidad

Ataques que hay que **intentar**, cada uno con su prueba:

| | Ataque | Tiene que pasar |
|---|---|---|
| S-01 | Registrar el id de otra persona | Rechazado sin ticket |
| S-02 | Contestar por otra persona con otra huella | Sin voz ni vídeo, final con aviso |
| S-03 | Oferta falsa con el nombre de un contacto | No suena, o suena sin nombre hasta verificar, según D-05 |
| S-04 | Repetir una oferta o un `bye` antiguos | Ignorados por id y edad |
| S-05 | Llamar 100 veces | Límite; el móvil no se queda sonando |
| S-06 | Bloqueado o retenido por G8 | Ni suena, ni conecta por adelantado, ni manda «ringing» |
| S-07 | Sacar la IP con «ocultar IP» activo | Solo candidatos relay, comprobado en el SDP y en los paquetes, también al recuperar, compartir pantalla y pasar a vídeo |
| S-08 | Oír antes de contestar | Ningún paquete de audio o vídeo antes de `accept`, en ningún sentido |
| S-09 | Mensajes de control malformados, enormes o a chorro | Descartados; la llamada sigue |
| S-10 | SDP con contenido raro | Rechazado sin romper la app |
| S-11 | Usar las credenciales TURN para otra cosa | Caducan, y su uso por cuenta está limitado |
| S-12 | Micrófono abierto después de colgar | Imposible: 13.5 en cada prueba |

La huella se compara con código revisado por la auditoría. Las estadísticas de una llamada no salen del dispositivo salvo lo de 18.2.

---

## 18. Medición en producción

### 18.1 En el dispositivo

Amplía `lib/calls/metrics.ts`: tiempos de 6.2, escalones por segundo, recuperaciones con su causa, voz inventada, motivo final y versión del motor. Últimas 20 llamadas, visibles solo para su dueño y exportables a mano para soporte, sin direcciones ni nombres.

### 18.2 En el servidor (solo con D-07)

Un envío al terminar, sin cuenta, IP guardada ni id de llamada, con valores redondeados en tramos:

`versión · motor · voz o vídeo · familia de navegador · tramo de «contestar → voz» · tramo de voz inventada · nº de recuperaciones · motivo final · relay por UDP, TCP o TLS`

Con menos de 50 llamadas en un grupo, no se muestra el grupo.

### 18.3 Cuándo parar

Vuelta atrás inmediata del porcentaje si, frente al motor anterior y con al menos 200 llamadas: conectan 1 punto menos, el final «red perdida» sube un 20 %, o aparece **un solo** caso de audio tras colgar o de identidad equivocada.

---

## 19. Despliegue y marcha atrás

- Interruptores independientes: `callAdaptive`, `callEngineV2`, `callPreconnect`, `callPush`. Sal propia para cada uno.
- El interruptor se lee al **empezar** la llamada y no cambia durante ella.
- Los dos lados pueden tener valores distintos: es el caso normal, no la excepción.
- Orden en el servidor: primero acepta lo nuevo y lo viejo; al final, y con fecha, deja de aceptar lo viejo.
- Ensayo de marcha atrás: con llamadas en curso, bajar a 0 %. Las que están siguen; las nuevas usan el motor anterior. Con captura.
- Nunca desplegar un cambio de señales el mismo día que el corte de XMTP.

---

## 20. Límites y lo que no se hace

**Límites de plataforma, para decirlos sin rodeos**

- En el iPhone, una web no puede sonar como una llamada con la app cerrada. Hace falta app nativa.
- El navegador decide parte de la cadena de audio: cancelación de eco, códecs y prioridad de red.
- Con doble relay y 4G en los dos lados, bajar de unos 150 ms es difícil. No lo prometas.
- Hay mejoras del arranque de WebRTC en camino (DTLS dentro de STUN, menos viajes) que dependen del navegador. No hay nada que programar: apunta en el informe qué versión las trae.

**Fuera de este programa**

- Llamadas de grupo (ficha 163), grabar llamadas, transcripción y fondos virtuales.
- Un servidor que mezcle o descifre medio.
- Quitar el relay por defecto para mejorar una cifra.
- Rediseñar las pantallas.
- Códecs propios en WebAssembly.

---

## 21. Plantillas

### 21.1 Fallo

```text
L-xx o VIS-xx · título en una frase
Quién lo ve y qué ve (los dos lados):
Perfil de red, navegadores, versión:
Pasos:
Esperado (con su tiempo):
Obtenido (con su tiempo), capturas de los dos lados:
Causa (fichero:línea):
Test que falla antes del arreglo:
```

### 21.2 PR

```text
Qué cambia para la persona, en una frase
Hallazgos y casos que cierra:
Antes → después (perfil, p50, p95, n):
Qué ve la otra persona, y con una versión antigua:
Interruptor y estado por defecto:
Marcha atrás:
No verificado:
```

### 21.3 Parte de sesión

```text
Fase y tarea:
Probado, con el número y el enlace:
No probado, y por qué:
Hallazgos nuevos:
Necesito del operador:
Siguiente paso exacto:
```

### 21.4 Hoja física

```text
Fecha · versión · móvil A (sistema, navegador, instalada sí/no) · móvil B
Red A · Red B · lugar

[ ] A llama a B por voz      timbre __ s · contestar→voz __ s · eco sí/no
[ ] B llama a A por vídeo    primer fotograma __ s · nítido a los __ s
[ ] A apaga y enciende la cámara: B ve foto y nombre, nunca negro
[ ] A gira la cámara tres veces
[ ] A pasa de Wi-Fi a datos: corte __ s · B lo hace: corte __ s
[ ] Bloquear pantalla de A 30 s: ¿se le oye? __ · de B: __
[ ] Entra una llamada normal en A: qué ve B __ · ¿vuelve? __
[ ] Auriculares: poner y quitar
[ ] Cuelga A: B se cierra en __ s · ¿apareció «Reconnecting…»? __
[ ] Cuelga B: A se cierra en __ s
[ ] Luz de cámara y micrófono apagados en los dos
[ ] Llamar otra vez al momento
[ ] 15 minutos seguidos: temperatura, batería __ % → __ %
Palmadas (20): mediana __ ms · peor __ ms
Lo peor que ha pasado, con palabras normales:
```

---

## 22. Fuentes

Consultadas el 24-dic-2026. Vuelve a comprobarlas antes de decidir: cambian.

- Código: `lib/calls/*`, `components/terminal/LedgerChatV2.tsx`, `components/chat/call/*`, `app/api/calls/*`, `relay/src/signalling.mjs`, `node_modules/peerjs` 1.5.5, `docs/CALLS.md`.
- ITU-T G.114, retardo por sentido: https://www.itu.int/rec/T-REC-G.114
- Meta, AV1 en llamadas (jun-2026): https://engineering.fb.com/2026/06/22/video-engineering/adopting-av1-for-real-time-communication-rtc-meta/
- Meta, vídeo con poco ancho en llamadas de dos (mar-2024): https://engineering.fb.com/2024/03/20/video-engineering/mobile-rtc-video-av1-hd/
- Cloudflare TURN, precio y funcionamiento: https://developers.cloudflare.com/realtime/turn/faq/
- Reinicio de ICE y cambios de red: https://bloggeek.me/webrtcglossary/ice-restart/
- Tiempos de ICE medidos por navegador: https://dzone.com/articles/webrtc-failure-testing
- `jitterBufferTarget`: https://developer.mozilla.org/en-US/docs/Web/API/RTCRtpReceiver/jitterBufferTarget
- `adaptivePtime`: https://groups.google.com/a/chromium.org/g/blink-dev/c/dsuUWMg2eSk
- `ptime` en Firefox: https://bugzilla.mozilla.org/show_bug.cgi?id=1474494
- DRED, borrador del IETF: https://datatracker.ietf.org/doc/draft-ietf-mlcodec-opus-dred/
- Arranque más corto de WebRTC (WARP): https://datatracker.ietf.org/doc/draft-uberti-tsvwg-warp/
- iPhone en segundo plano, informes contradictorios: https://bugs.webkit.org/show_bug.cgi?id=239602 y https://developer.apple.com/forums/thread/774239
- Micrófono tras una llamada normal en Safari: https://bugs.webkit.org/show_bug.cgi?id=247994
- Red simulada en Chrome DevTools: https://chromedevtools.github.io/devtools-protocol/tot/Network
