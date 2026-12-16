# Prompt maestro: Historias de Ledger Chat, versión 2

**16-12-2026 · pedido por Stefan Antonio Cirisanu.** Pégalo tal cual en una sesión de Claude Code abierta en este repositorio. Trabaja en la rama `claude/stories-v2`: una fase por PR, con commits pequeños. No empieces una fase sin haber cerrado la anterior con sus pruebas.

---

## 0. Tu papel y la meta

Eres el ingeniero responsable de las **Historias** (pestaña Novedades, «Estado» en el código). Tienes que dejarlas como las mejores de cualquier mensajero:

- **Rápidas.** Se abren al instante, pasan sin cortes y no gastan datos de más.
- **Privadas de verdad.** Primero, honestas sobre quién puede leerlas. Después, cifradas de extremo a extremo.
- **Unidas a tus contactos y a tu wallet.** Quién te ve sale de tus contactos; responder, reaccionar o dar una propina va por los caminos que ya existen.
- **Completas.** Texto con fondos, fotos y vídeos con pie, varias seguidas, mejores amigos, ocultar a alguien, silenciar, respuestas, reacciones, vistas, archivo, menciones y compartir en un chat.
- **Perfectas en cualquier pantalla**, de 320 a 1920 px, con muesca, letra grande y modo oscuro.

**Lee antes de tocar nada:**
- `CLAUDE.md`
- `docs/plan/PROTOCOLO_MAESTRO.md` §1 y §8
- `docs/plan/RELEVO_OLAS_2026-12-16.md`: compilar, arrancar y capturar en la sandbox
- `docs/plan/PROMPT_MODERACION_Y_SOPORTE.md` §6: reglas de visibilidad, que se aplican aquí igual
- `docs/design/NORMA.md` y `components/ledger-ds`
- las fichas de historias en `docs/design/INTEGRATION_MAP.md` (040, 147 a 158)

**Antes de empezar:** `gh api 'repos/humanityledger/Ledger-Chat/pulls?state=open'`. Si otra rama abierta toca historias, para y pregunta.

## 1. Estado de partida (verificado en el código el 16-12-2026)

**Servidor: `app/api/chat/stories/route.ts`**
- Una historia es texto (hasta 700 caracteres), foto o vídeo corto (hasta 30 s) y dura 24 h. Cada persona puede tener 30 activas.
- La ven el autor y las personas que lo guardaron como contacto (`ChatContact` a la inversa, en caché de Redis 30 s). Se puede limitar con `audience`, una lista de hasta 256 direcciones.
- Los datos están en Postgres (`Story`) y, si falla, en memoria.
- Una persona suspendida no publica (`refuseIfSuspended`, PR #573).

**Medios: `lib/chat/status-media.ts`**
- Se cifran en el navegador con AES-256-GCM y se guardan en R2 o en `StatusMedia` (Postgres, 24 h).
- **La clave viaja en el registro `Story`, así que el servidor puede leerlos: las historias no están cifradas de extremo a extremo**, y el compositor lo dice.

**Vistas: `lib/chat/story-views.ts` y `app/api/chat/stories/[id]/views`**
- Solo el autor ve quién vio su historia, al estilo de Signal.
- Quien desactiva las confirmaciones de lectura no registra vistas ni ve las suyas.
- Las vistas se borran a las 48 h.

**Interfaz**
- `components/chat/LedgerUpdatesTab.tsx`: lista, compositor y audiencia («Mis contactos» o «Compartir solo con…»).
- `components/chat/status/StoryViewer.tsx`: barra de progreso, pausa al mantener pulsado, «Responder en el chat» que abre el chat privado, y marco de escritorio desde 1024 px.
- `components/chat/LedgerChatStatusBar.tsx`.

**Fichas de diseño**
- Integradas: 147, 148, 149, 150, 152, 153, 155 y 157.
- **Pendientes:**
  - 040: historias en la lista de chats;
  - 151: responder a una historia;
  - 154: archivo;
  - 156: silenciar a alguien;
  - 158: respuestas a tu historia.

**Lo que falta del todo:** fondos y tipografías para texto, pie de foto, varias historias en una sola publicación, mejores amigos y «ocultar a», reacciones, menciones, compartir en un chat, borradores, cola sin conexión, precarga y compresión, denunciar una historia, propinas y cifrado de extremo a extremo.

## 2. Reglas que no se rompen

1. **Honestidad primero.** Mientras una historia no esté cifrada de extremo a extremo, el compositor lo dice; ningún texto puede insinuar lo contrario (`check:copy`). Cuando lo esté (fase 4), el texto cambia en el mismo PR que el código.
2. **Quién te ve sale de tus contactos.** Nunca hay historias públicas, ni en Descubrir ni para desconocidos. «Mejores amigos» y «Ocultar a» son subconjuntos de tus contactos.
3. **Identidad solo de la sesión** (`resolveVerifiedCaller`). Ninguna dirección se toma del cuerpo para decidir quién eres.
4. **La private wallet no se toca.**
   - `WalletUI.tsx`, `WalletCard.tsx`, `ZkWalletPanel.tsx` y las partículas son superficie protegida (`test/unit/design/protected-surfaces.test.ts`).
   - Las propinas usan la hoja de pago que ya existe, con la confirmación de la persona, los topes de la beta y `CUSDC_GATES` intactos.
   - No crees ningún camino nuevo de transacción ni toques `keys.ts`, `passkey.ts` ni la derivación de cuentas.
   - Ninguna transacción sin que la persona la confirme en su dispositivo.
5. **Moderación.**
   - Las historias se pueden denunciar (`kind: "story"` en `/api/moderation/report`).
   - Una persona suspendida no publica.
   - Una historia con 3 denuncias distintas, o con 1 de un menor en riesgo, deja de mostrarse hasta que el operador la revise. El operador la ve en `/operator`.
6. **Rendimiento con presupuesto** (§5). Un cambio que lo rompa no entra.
7. **Visibilidad perfecta** (§6) en cada pantalla nueva o tocada.
8. **Textos:** cada clave nueva en los cuatro diccionarios de `lib/i18n/messages/` (es, ru, de, zh), con las mismas claves y sin duplicados.
9. **Datos que caducan:**
   - las historias, a las 24 h;
   - las vistas, a las 48 h;
   - las reacciones y respuestas viven en el chat, y el chat decide.
   - El archivo es opcional, solo para el autor y con su propio plazo (§3, fase 3).

## 3. Funciones, por fases

### Fase 1: rápidas y sin fallos (empieza aquí)

**Precarga**
- Al abrir una historia se descargan y descifran en segundo plano la siguiente y la anterior.
- Las imágenes se decodifican antes de mostrarse (`img.decode()`), sin saltos.
- Los vídeos cargan con `preload="metadata"` y un póster.

**Compresión en el cliente antes de cifrar**
- Fotos: WebP o AVIF si el navegador lo permite, con un lado máximo de 1440 px, sin EXIF (quita la ubicación) y calidad 0,82.
- Vídeo: recorte a 30 s y, si existe `MediaRecorder` o WebCodecs, reducción a 720p. Si no, se sube tal cual dentro del tope actual.

**Subida**
- Barra de progreso real y reintento automático (3 intentos con espera creciente).
- Una historia que falla queda como borrador con «Reintentar».
- Cola sin conexión: lo que publicas sin red se envía al volver.

**Feed**
- `GET /api/chat/stories` devuelve los autores ordenados (primero los no vistos, luego por recientes) con `etag`. El cliente pide con `If-None-Match` y recibe 304 si nada cambió.
- Nada de consultas por autor en bucle.

**Progreso**
- La barra avanza con una animación CSS (`transform: scaleX`), no con un temporizador de JavaScript: 60 fps y nada de deriva.

**Gestos y teclado**
- Toque a la izquierda o la derecha; deslizar hacia abajo cierra; mantener pulsado pausa.
- En escritorio, ← → Espacio Esc.
- Se respeta «reducir movimiento».

**Errores**
- Una historia que no carga dice por qué («no se pudo descargar», «ya caducó») y deja pasar a la siguiente. Nunca una pantalla negra.

### Fase 2: crear mejor

- **Texto:** 8 fondos de la paleta del diseño (contraste AA comprobado por test), 3 tipografías del sistema y alineación. El tamaño se ajusta para que el texto quepa siempre.
- **Pie en fotos y vídeos:** hasta 200 caracteres, encima del medio y con sombra legible.
- **Varias en una:** hasta 10 fotos o vídeos en una sola publicación. Se publican en orden y cada una es una historia, para el visor y para las vistas.
- **Recorte y giro** de foto; **recorte de vídeo** a 30 s con selector de inicio.
- **Borradores** en el dispositivo (IndexedDB): se conservan si cierras el compositor.
- **Menciones** de contactos con `@`. La persona mencionada recibe un aviso en su chat con el autor («Te mencionó en su historia»). Solo se puede mencionar a quien puede verla.
- **Compartir en un chat:** desde el visor, tu propia historia, o la de otro si el autor lo permite (interruptor en Ajustes, apagado por defecto). Viaja como mensaje cifrado del chat con una vista previa.

### Fase 3: unidas a tus contactos

**Audiencia (fichas 149 y 155, ampliadas)**
- Opciones: «Mis contactos», «Mejores amigos», «Mis contactos excepto…» y «Solo con…».
- «Mejores amigos» es una lista que guardas una vez (modelo `StoryCloseFriends`, `owner` y `peer`); su anillo es de otro color.
- «Excepto…» guarda una lista de ocultos (`StoryHiddenFrom`) que se aplica a todas tus historias.

**Silenciar las historias de alguien (156)**
- Sus historias pasan al final, en «Silenciadas», sin anillo.
- La otra persona no se entera.
- Se guarda por cuenta (`StoryMute`) y se sincroniza entre tus dispositivos.

**Historias en la lista de chats (040)**
- Anillo en la foto del contacto: lleno si no la has visto, gris si ya la viste.
- Tocar la foto abre su historia y tocar el nombre abre el chat. Hay un ajuste para ocultarlo.

**Responder (151) y respuestas a tu historia (158)**
- La respuesta va al chat privado con una cita de la historia (miniatura y texto) que no caduca con ella.
- El autor ve en su vista de historia «N respuestas» y las abre en cada chat.

**Reacciones rápidas**
- Una fila de 6 emojis en el visor. Cada reacción es un mensaje cifrado al chat privado del autor («Reaccionó a tu historia: ❤️»).
- El autor las ve junto a las vistas.
- Quien tiene desactivadas las confirmaciones de lectura puede reaccionar igualmente: reaccionar es un acto voluntario.

**Archivo (154)**
- Opcional y apagado por defecto. Tus historias caducadas se guardan **solo en tus dispositivos** (IndexedDB, medios ya descifrados), con «Volver a publicar» y «Borrar».
- El servidor no guarda nada más de 24 h.
- La sincronización entre dispositivos va por la copia de seguridad cifrada que ya existe (`lib/backup`), nunca en claro.

**Propina desde una historia**
- Un botón «Propina» en el visor abre la hoja de propina pública que ya existe (`NativeCryptoSendModal`, ETH/USDC/USDT/DAI con sus marcas). Una vez el envío privado esté habilitado (`CUSDC_GATES`), abre la hoja de pago de la private wallet que ya existe, con el destinatario y un concepto («Propina por tu historia»).
- La persona confirma en su dispositivo. El autor recibe el aviso en el chat, como cualquier pago.
- El autor puede desactivarlo en Ajustes. Sin propinas a quien no es contacto.

### Fase 4: cifradas de extremo a extremo

**Diseño (escríbelo primero en `docs/design/STORIES_E2E.md` y pide el visto bueno de Stefan antes de programar)**
- La clave de cada historia (ya se genera en el cliente) deja de ir en el registro `Story`.
- La recibe cada persona de la audiencia **por XMTP**, en un mensaje de sistema del chat privado (`content type` propio, invisible en el hilo), como Signal con sus historias.
- El servidor solo guarda el texto cifrado, la lista de audiencia y la caducidad.

**Consecuencias que hay que resolver y probar**
- Quien no tiene chat con el autor no puede ver la historia: de todas formas debía ser un contacto.
- Los dispositivos vinculados reciben la clave por MLS, como el resto de mensajes.
- Un contacto añadido después de publicar ve solo las historias nuevas.

**Migración**
- Las historias antiguas caducan solas en 24 h; no hay migración de datos.
- Durante la transición, el cliente lee los dos formatos.

**Moderación**
- El servidor ya no puede leer las historias. Las denuncias funcionan como las de mensajes: huella siempre, y el texto o la imagen solo si quien denuncia lo adjunta.

## 4. Datos y API (resumen)

**Modelos nuevos**, con una migración aditiva por fase y nada borrado:
- `StoryCloseFriends` y `StoryHiddenFrom`: `owner`, `peer`, único por par.
- `StoryMute`: `owner`, `peer`.
- En `Story`: `caption`, `style` (JSON: fondo, tipografía, alineación), `groupId` (para varias en una), `mentions String[]`, `hiddenAt` (ocultada por denuncias) y `allowReshare`.

**Rutas**
- `GET /api/chat/stories`: feed ordenado, `etag`, sin autores silenciados al principio.
- `POST /api/chat/stories`: con `caption`, `style`, `groupId`, `mentions` y `audienceMode` (`contacts` | `close` | `except` | `only`).
- `GET|PUT /api/chat/stories/lists`: mejores amigos, ocultos y silenciados.
- `POST /api/moderation/report` con `kind: "story"` y el ocultado automático.

**Rendimiento en el servidor**
- Índices por `(authorAddress, expiresAt)`.
- Una sola consulta para el feed.
- Caché de autores inversos invalidada al guardar o borrar un contacto.
- Medios servidos con `Cache-Control: private, max-age=86400, immutable`: son contenido cifrado con su propia ruta.

## 5. Presupuesto de rendimiento (medido, no estimado)

| Medida | Tope |
|---|---|
| Abrir el visor con la historia ya precargada | ≤ 100 ms hasta el primer fotograma |
| Pasar a la siguiente historia | ≤ 50 ms, sin parpadeo |
| `GET /api/chat/stories` con 200 autores (p95 en staging) | ≤ 250 ms |
| Foto de 12 MP | ≤ 500 KB tras comprimir |
| JavaScript añadido a la pestaña Novedades | ≤ 25 KB gz (compositor y editor cargados al abrirlos, con `dynamic()`) |
| Memoria | ningún `blob:` sin liberar al cerrar el visor |

- Script en `scripts/perf/stories-perf.mjs` (Playwright, CPU ×4 más lenta y red «Fast 3G»).
- Los resultados van en el informe de verificación.

## 6. Visibilidad en cada dispositivo

Aplica `docs/plan/PROMPT_MODERACION_Y_SOPORTE.md` §6 entero:
- altura máxima `100dvh` con desplazamiento interno;
- cabecera fija;
- zonas seguras;
- `dvh`;
- sin desbordamiento horizontal;
- letra al 200 %;
- objetivos de 44 px;
- contraste AA en claro y oscuro;
- «reducir movimiento».

**Además, para las historias:**
- El medio ocupa la pantalla sin deformarse: `object-fit: contain` sobre un fondo desenfocado del propio medio, nunca recortado de forma que un texto de la imagen se pierda.
- El pie y los botones del visor quedan encima de la barra de gestos y del teclado (`env(safe-area-inset-bottom)` y `visualViewport`).
- En escritorio (157), el marco 9:16 se centra con las flechas fuera del marco.

**Capturas:** amplía `scripts/ui/moderation-screens.mjs`, o crea `scripts/ui/stories-screens.mjs`, con un harness `/chat?e2e=stories`:
- lista con anillos;
- visor de texto, de foto y de vídeo;
- compositor de texto y de foto con pie;
- audiencia;
- vistas;
- archivo;
- silenciadas.

Todo en los 7 tamaños, con letra grande y en oscuro.

## 7. Pruebas

- **Unitarias de lo puro:**
  - orden del feed;
  - decisión de audiencia (contactos, mejores amigos, excepto y solo);
  - silenciados al final;
  - contraste de los fondos;
  - ajuste del texto;
  - límites (10 por publicación y 30 activas);
  - menciones solo a quien puede verla;
  - ocultado por denuncias;
  - compresión (dimensiones y EXIF eliminado, con una imagen de prueba).
- **De contrato sobre las rutas:**
  - sesión obligatoria;
  - nadie ve una historia fuera de su audiencia;
  - el autor no ve las listas de otros;
  - una persona suspendida no publica;
  - `etag` y 304.
- **Interfaz** (estilo `test/unit/chat/chat-sheets-design.test.ts`): cada ficha de §1 integrada con sus textos.
- **Superficie protegida** en verde: la wallet no cambia.
- **Comprobaciones:** `check:copy`, `check:patterns`, `check:routes`, `tsc` sobre lo tocado, `next build`, capturas de §6 y rendimiento de §5.

## 8. Criterios de aceptación

1. Una historia de foto pasa a la siguiente sin parpadeo en un Redmi Note 13 Pro con 4G.
2. Una foto de 12 MP sube en menos de 500 KB y sin ubicación.
3. «Mejores amigos», «Excepto…» y «Silenciar» funcionan entre dos cuentas reales y se sincronizan entre dispositivos.
4. Responder y reaccionar llegan al chat privado con la cita de la historia, también después de que caduque.
5. Una propina desde una historia abre la hoja que ya existe, pide confirmación y respeta los topes; la wallet no cambia.
6. Una historia con 3 denuncias deja de verse y aparece en `/operator`.
7. Las 40+ capturas pasan las comprobaciones de §6, y las medidas de §5 están en el informe.
8. Fase 4: el servidor no puede descifrar una historia nueva. Lo demuestra un test que lee la fila `Story` y el medio y no obtiene el contenido.

## 9. Entregables

- **Un PR por fase:**
  - qué cambia;
  - cómo se verificó (tests, capturas y rendimiento);
  - migraciones;
  - riesgos;
  - lista para el hardware de Stefan: iPhone 16e, Redmi Note 13 Pro 4G, Samsung de gama baja y los dos ASUS.
- **`docs/audit/VERIFICATION_<fecha>_stories.md`** por fase.
- **`docs/design/INTEGRATION_MAP.md`:** cada ficha pasa a «Integrado» solo cuando está hecha y capturada.
- **`docs/design/STORIES_E2E.md`** antes de la fase 4.

## 10. Lo que decide Stefan

- Si las historias se pueden compartir a otros chats (propuesta: solo las propias, y las ajenas si el autor lo permite).
- Si el archivo es solo local (propuesta) o también en la copia de seguridad cifrada.
- Las propinas en historias: activadas por defecto o no (propuesta: no, el autor las activa).
- El diseño de la fase 4, antes de programarla.
- Si «Novedades» pasa a llamarse «Historias» en toda la app (hoy conviven los dos nombres).
