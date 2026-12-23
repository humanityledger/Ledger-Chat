# Lo que falta para integrar los 300 diseños

14 de diciembre de 2026. Verificado contra `main` en 4d607f2 (el mapa de integración y el código de ese commit). Cada afirmación lleva su evidencia en el código; lo que no se encontró se dice como «no se ha encontrado», no como «no existe en ningún sitio».

## Resumen

| Estado | Pantallas |
|---|---|
| Integrado | 43 |
| Protegido (wallet e ID card, no se tocan) | 45 |
| **Solo diseño**: la función existe; falta aplicar la estructura del tablero | 140 |
| **Falta una parte**: la función existe pero le falta una pieza concreta | 11 |
| **Función nueva**: no existe; necesita datos, API o protocolo antes que pantalla | 46 |
| **Decisión de Stefan**: choca con una decisión vigente o le falta un dato que solo decide el operador | 8 |
| **Bloqueado por decisión** | 7 |
| **Total** | 300 |

**Actualización 22-dic, ola 61 (enlace a un mensaje, bloque C):** integrada 097 con su ficha; 099 solo con ficha, pendiente de decisión de Stefan. Las «Solo diseño» 004, 049 y 054 siguen con su duda abierta y las «Falta una parte» con el motivo de su fila. 175 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main` c29ceb7.

**Actualización 22-dic, ola 57 (archivos y enlaces, bloque C):** integradas 060 y 096 (fichas `docs/plan/fichas/060-archivos-y-enlaces.md` y `096-vistas-previas.md`). Las «Solo diseño» que quedan (004, 049, 054) siguen con su duda abierta y 007, 008, 138, 181 y 207 fuera por las órdenes de esta ejecución; las del bloque B, con su motivo en la fila. 045 y 046 (ola 55) están en un PR abierto; 048 (ola 56) ya está en `main`. Veredicto cambiado: la corrección de texto de 060 («las vistas previas las pide nuestro servidor, así la web no ve tu IP») era falsa a medias, porque la imagen y el icono de una vista previa se cargan desde la web. 174 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main` 9d2ea8a (ya con la ola 56).
**Actualización 22-dic, ola 58 (selección múltiple en la lista, función nueva):** integrada 056, con su ficha. Las «Solo diseño» que quedan (004, 049, 054) siguen con su duda abierta, y 045, 046, 060 y 096 están en PR abiertos (048 llegó a `main` durante esta ola). Recuento: 173 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main`.
**Actualización 22-dic, ola 59 (carpetas de chats, bloque C):** integrada 052 con su ficha. Las «Solo diseño» 004, 049 y 054 siguen con su duda abierta; las «Falta una parte» siguen fuera con el motivo de su fila; 045 y 046 ya están en `main` (#639); 060 y 096 (#643) y 056 (#645) están en PR abiertos. 175 filas en «Integrado» según `scripts/design/map-status.py` con esta ola tras fusionar `origin/main` 4f00fad.
**Actualización 22-dic, ola 60 (Mensajería I, bloque C):** integrada 083 con su ficha; 036 solo ficha, necesita decisión de Stefan (el SDK no da el dispositivo de origen). Las «Solo diseño» 004, 049 y 054 siguen con su duda abierta; las «Falta una parte» siguen fuera con el motivo de su fila; 060 y 096 (#643), 056 (#645) y 052 (#646) están en PR abiertos. 175 filas en «Integrado» según `scripts/design/map-status.py` con esta ola tras fusionar `origin/main` 4f00fad.
**Actualización 23-dic, ola 62 (hilo de respuestas, bloque C):** integrada 081 con su ficha (una vista sobre las citas y las respuestas en hilo que ya existían; nada nuevo sale del dispositivo). 087 (editor de fotos), la otra de la ola 57 del plan, queda para su propia ola. Las «Solo diseño» 004, 049 y 054 siguen con su duda abierta y las «Falta una parte» con el motivo de su fila. 175 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main` c29ceb7.
**Actualización 23-dic, ola 63 (editar una foto, bloque C):** integrada 087 con su ficha (todo en el dispositivo; sin datos nuevos en el servidor, así que 220 no cambia). Las «Solo diseño» 004, 049 y 054 siguen con su duda abierta y las «Falta una parte» siguen fuera con el motivo de su fila. 175 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main` c29ceb7.
**Actualización 23-dic, ola 64 (silenciar historias, bloque C, ola 62 del plan):** integrada 156 con su ficha. De las olas 59 a 61 del plan no hay código: 108, 109, 110 y 114 necesitan decidir quién manda en un grupo; 139 y 144 son poderes de la administración sobre los demás; 135 necesita un dato nuevo en el servidor; 141 y 142 son moderación; 146 no tiene qué silenciar, porque las comunidades no mandan avisos. Las «Solo diseño» 004, 049 y 054 siguen con su duda abierta. 175 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main` c29ceb7.
**Actualización 22-dic, ola 56 (Novedades, bloque C):** integrada 048 con su ficha. Las «Solo diseño» 004, 049 y 054 siguen con su duda abierta; las «Falta una parte» siguen fuera con el motivo de su fila; 045 y 046 están en el PR #639. 172 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main` acdc001.
**Actualización 22-dic, ola 55 (buscar en este dispositivo):** integradas 045 y 046, la primera función nueva del bloque C, con su ficha aprobada por la delegación del 16-12-2026. Las «Solo diseño» y «Falta una parte» que quedan siguen fuera con el motivo de su fila (040 está en el PR #638 de la ola 54). 172 filas en «Integrado» según `scripts/design/map-status.py`.

**Actualización 22-dic, ola 54 (historias en la lista, bloque B):** integrada 040. Siguen fuera del bloque B, con su motivo en la fila: 015 y 030 (pantalla de la primera sincronización), 088 (decisión de Stefan: CSP o lector propio de PDF), 123 (moderación con efectos sobre terceros), 125 (comunidad en escritorio: lista de canales con su último mensaje y una columna de administración que no existen), 195 (moderación; plazo de respuesta de Stefan), 214 (passkey), 219 (cookies, OD-8), 221 (con 232), 230 (tema oscuro de cabecera y cuadro, por decidir) y 291 (las reglas de privacidad de 290, que necesita ficha). Recuento: 171 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main` 6fcadc2.
**Actualización 16-dic, ola 53 (llamadas, bloque B):** integradas 164 y 180. Siguen fuera del bloque B, con su motivo en la fila: 015 y 030 (pantalla de la primera sincronización), 040 (fila de historias), 088 y 195 (decisión de Stefan, en #583), 123 (moderación con efectos sobre terceros), 125 (comunidad en escritorio), 214 (passkey), 219 (cookies, OD-8), 221 (contraste y subtítulos, con 232), 230 (tema oscuro de cabecera y cuadro, por decidir) y 291 (notificación de llamada: las mismas reglas de privacidad que 290, que necesita ficha). Recuento: 166 filas en «Integrado» según `scripts/design/map-status.py` sobre `main` 18632f0.
**Actualización 16-dic, ola 52 (contactos y densidad, ola 54 del plan):** integradas 193 y 228. 193 tenía la función (la hoja «Guardar contacto») con un texto falso: decía que el nombre se queda en este dispositivo y también se sincroniza con los demás. 088 necesita decisión de Stefan (CSP o lector propio de PDF) y 195 sigue fuera (moderación con efectos sobre terceros; plazo de respuesta de Stefan). 170 filas en «Integrado» según `scripts/design/map-status.py` con esta ola, la 52 (#583) y la 51 (#582) sobre `main`.
**Actualización 16-dic, ola 51 (código de enlace y deshacer en la lista, ola 53 del plan):** integradas 029 y 043, las dos primeras del bloque B («Falta una parte»). Las «Solo diseño» que quedan no entran: 049 (falta decidir cuál es el escáner universal: el de la entrada, `UniversalScanModal`, o el de la lista, `QrScanner`) y 054 (la hoja del tablero cambia el recorrido de «Nuevo chat»); 004, 007, 008, 138 y 207 son de decisión. De la ola 53 del plan quedan 030 (pantalla de la primera sincronización, va con 015) y 040 (fila de historias en la lista, va con la ola de historias). 168 filas en «Integrado» según `scripts/design/map-status.py` con esta ola y la 51 (#582) sobre `main`.

**Actualización 16-dic, ola 50 (llamada minimizada y en escritorio):** integradas 168 y 170. 168 se decide en esta ola: la isla dice «Llamada con …» y «Volver» en palabras (NORMA, estado con icono y palabra) y deja de palpitar. 170 conserva la imagen propia arrastrable dentro del recuadro en lugar de la columna fija del tablero. 164 filas en «Integrado» según `scripts/design/map-status.py`.

**Actualización 16-dic, ola 49 (ajustes en escritorio y apariencia, ola 52 del plan):** integradas 210 y 233. 230 pasa de «Solo diseño» a «Falta una parte»: los temas oscuros solo tiñen el lienzo y las burbujas, y el tablero dibuja también oscuras la cabecera y el cuadro de escribir. 162 filas en «Integrado» según `scripts/design/map-status.py` con esta ola y la 48 (#578) sobre `main`.

**Actualización 16-dic, ola 47 (contactos y cuenta, ola 50 del plan):** integradas 188, 200, 202 y 212. Las rutas de PENDIENTE para 200 (`LedgerChatProfile`, la ficha de otra persona) y 202 (`SecurityCenter`, de la wallet protegida) no eran las pantallas del tablero: se integraron sobre la tarjeta del perfil y la pestaña Seguridad de `LedgerSettingsFull`. 158 filas en «Integrado» según `scripts/design/map-status.py`.

**Actualización 16-dic, ola 46 (llamadas: programar, compartir pantalla y resumen):** integradas 166, 171 y 177. 180 pasa de «Solo diseño» a «Falta una parte»: no hay ajustes de vídeo guardados en el dispositivo. No entran 168 (falta decidir si la isla lo dice en palabras), 170 (va con la ola de escritorio y la llamada de grupo, 172) ni 181 (fuera de esta tarea programada por su bloqueo previo, aunque la decisión delegada del 16-12 la deja integrable). 154 filas en «Integrado» según `scripts/design/map-status.py`.

**Actualización 16-dic, ola 45 (entrar en una comunidad y encuestas):** integradas 122 y 140. 125 pasa de «Solo diseño» a «Falta una parte»: el escritorio del tablero necesita la lista de canales con su último mensaje y una columna que no existen. 151 filas en «Integrado» según `scripts/design/map-status.py`.

**Actualización 16-dic, ola 44 (dentro de un canal):** integradas 124, 127 y 145. 149 filas en «Integrado» según `scripts/design/map-status.py`.

**Actualización 16-dic, ola 43 (gestionar una comunidad, ola 43 del plan):** integradas 120, 121, 128 y 143. 143 queda de solo lectura: los roles son fijos y sus interruptores serían una función nueva. Recuento: 146 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main` 9981867.
**Actualización 16-dic, ola 42 (llamadas, olas 46 y 48 del plan):** integradas 162, 165 y 176. 163 y 172 pasan a «Función nueva» (ficha propuesta) y 164 a «Falta una parte»; 168 se queda en «Solo diseño», sin integrar. Recuento: 142 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main` 4207f22.
**Actualización 16-dic, ola 41 (crear una comunidad, ola 42 del plan):** integradas 119, 130, 131 y 134. Los tableros de comunidades dicen «canal» en lugar de «tema», como la app. Recuento: 114 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main`.
**Actualización 16-dic, ola 39 (artículos e historias en escritorio, ola 40 del plan):** integradas 094, 095 y 157. Recuento: 113 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main`.
**Actualización 15-dic, ola 38 (medios y notas, ola 39 del plan):** integradas 067 y 075. 086 cambia de clase a «Función nueva»: la cámara es la del sistema (`<input capture>`) y la app no tiene la pantalla del tablero; ficha en `docs/plan/fichas/086-camara-en-la-app.md`. Recuento: 112 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main`.
**Actualización 15-dic, ola 34 (recuperación y enlace de dispositivos):** integradas 002, 027 y 028. 015 pasa a «Falta una parte» (va con 030) y 037 a «Función nueva» (nadie avisa de un dispositivo enlazado). Recuento según el mapa: 113 filas en «Integrado» según `scripts/design/map-status.py` sobre `main` a33ca21 (119 con las olas 32 y 33, #553 y #554, fusionadas).

**Actualización 15-dic, ola 29 (sistema):** integradas 284, 287 y 296. 290 pasa de «Solo diseño» a «Función nueva»: su «Solo el nombre» no existe y toca la privacidad. Recuento según el mapa: 100 integradas.

**Actualización 14-dic, ola 25 (apariencia):** integradas 225, 231 y 235. 228 pasa a «Falta una parte» (la densidad no tiene efecto visible) y 230 queda pendiente de captura. El mapa manda.

**Actualización 14-dic, ola 24:** integradas 201, 208 y 215 (Ajustes). El push de un mensaje ya no lleva su texto a nuestro servidor salvo que la persona active las vistas previas (`pushRelayText`). Recuento según el mapa: 88 integradas.

**Actualización 14-dic, ola 9:** integradas 014, 050, 051, 182, 183, 187, 189, 190, 197 y 198. Quedan 53 integradas, 45 protegidas y 202 por integrar (193 diseñadas, 2 con base lista, 7 bloqueadas). El mapa (`INTEGRATION_MAP.md`) manda.

**Actualización 16-dic, ola 48 (seguridad y servidor):** integradas 213 y 220. 209 pasa de «Solo diseño» a «Función nueva» (ficha propuesta) y 219 a «Falta una parte» (no hay aviso de cookies dibujado). Recuento: 160 filas en «Integrado» según `scripts/design/map-status.py`.
**Actualización 16-dic, ola 40 (grupos, ola 41 del plan):** integradas 106 y 107. 108 pasa de «Solo diseño» a «Función nueva»: no hay pantalla que añada personas a un grupo de chat; solo su ficha. Recuento: 112 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main`.

**Actualización 15-dic, ola 30 (copia del historial y nodo):** integradas 031, 032 y 218. Recuento según el mapa: 107 filas en «Integrado» al unir `main` con las olas 28 y 29.
**Actualización 14-dic, ola 28 (contactos):** integradas 184, 185, 191 y 192. 188 sigue pendiente (pestaña Contactos dentro de `LedgerChatV2`; la edad de la cuenta no existe). Recuento según el mapa: 101 integradas.

**Actualización 14-dic, ola 26 (historias):** integradas 148, 149, 152 y 153. 157 sigue pendiente: su respuesta en línea depende de 151 (función nueva). Recuento según el mapa: 95 integradas, con la ola 25.

**Actualización 15-dic, ola 35 (dispositivos y lista):** integradas 039, 044 y 053. Tablero 039 corregido (notas privadas). No entran en esta ola: 049 (el tablero dice que el escáner reconoce comunidades y pagos, y ninguno de los dos escáneres lo hace: el de la lista de chats está dentro de `LedgerChatV2` sobre `QrScanner` y el del mapa, `UniversalScanModal`, es el de la entrada; hay que decidir cuál es el escáner universal) y 054 (en el código «Nuevo chat» enfoca la búsqueda de la lista; el tablero es una hoja propia con Nuevo grupo, Nueva comunidad y Contactos, que cambia el recorrido). Recuento: 113 filas en «Integrado» según `scripts/design/map-status.py` en esta rama sobre `main`.
**Actualización 15-dic, ola 33 (verificación y beta):** integradas 009, 010 y 019. 007 y 008 siguen pendientes de decisión de Stefan (el tablero es otra prueba que `HumanGateCard`). Veredictos que cambian: 010 no avisa dentro de la app (la respuesta llega por correo) y 019 no puede decir «solo que lo verificaste» (el servidor guarda dos huellas con clave). Recuento: 113 filas en «Integrado» según `scripts/design/map-status.py` en esta rama (la ola 32 sigue abierta).
**Actualización 15-dic, ola 31 (conversación):** integradas 059, 102 y 103. De 059 quedan fuera «En pausa», «Reanudar» y «Solo con wifi», que no existen. Recuento según el mapa: 110 filas en «Integrado» al unir `main` con las olas 28 a 30.
**Actualización 15-dic, ola 37 (un mensaje):** integradas 064, 065, 066 y 101. 066 sin «Pausar» ni «escuchar antes de enviar», que la grabadora no hace. Recuento según el mapa: 114 filas en «Integrado» con esta ola sobre `main` (`scripts/design/map-status.py`).
**Actualización 15-dic, ola 32 (entrada I):** integradas 001, 022 y 023. 004 sigue pendiente (decisión de Stefan: /connect contra el tablero, y la wallet como opción de entrada). 023 cambia de veredicto: no hay un plazo fijo de 7 días. Recuento: 113 filas en «Integrado» según `scripts/design/map-status.py`.

**Actualización 15-dic, ola 36 (búsqueda y escritorio):** integradas 041 y 061. 045 y 046 pasan de «Solo diseño» a «Función nueva» (el mapa ya lo decía desde las olas 9 a 15): no hay búsqueda global, y el campo de la lista no filtra. Ficha propuesta en `docs/plan/fichas/045-busqueda-local.md`. Recuento según el mapa: 112 filas en «Integrado» según `scripts/design/map-status.py` en esta rama sobre `main` (sin las olas 32 a 35, abiertas).

## Errores que tenía el estado anterior

1. **Historias (148–150, 152–156, 158) no son «función nueva».** Las historias existen: texto, foto o vídeo de hasta 30 s durante 24 h, con audiencia por contactos y lista de vistas (`components/chat/LedgerUpdatesTab.tsx`, `app/api/chat/stories`). Seis se pueden integrar ya; faltan de verdad responder (151, 158), archivar (154) y silenciar (156).
2. **Las historias no van cifradas de extremo a extremo.** Se guardan en nuestro servidor (el propio código lo dice en `LedgerUpdatesTab`). El tablero 040 decía que se cifraban como los mensajes: corregido.
3. **020 Borrar la cuenta no existe.** «Delete all data» solo borra este dispositivo y cierra sesión; no borra nada del servidor. No es una comparación de estilos: es una función nueva.
4. **Verificación sin pasaporte (003, 016, 017, 018).** No hay avales ni verificación por correo antiguo, y la puerta actual exige ZKPassport (`PERSONHOOD_REQUIRED`). Antes de integrar hace falta decidir si existe otra vía.
5. **058 Barra inferior** estaba como «Diseñado» aunque la decisión es mantener el dock: ahora «Bloqueado por decisión».
6. **287, 290 y 293 apuntaban mal.** El aviso de versión nueva está en `public/sw.js` (no en `LedgerUpdatesTab`, que son las Historias); las notificaciones push existen en `public/sw.js`; instalar la app existe en `components/mobile/PWAInstallBanner.tsx`.
7. **075 Notas privadas:** la nota del estado anterior tenía razón: se sincronizan cifradas entre tus dispositivos. Corregidos también los tableros 039 y 075, que decían lo contrario.

## Textos de los diseños corregidos hoy

Se contrastaron las 173 explicaciones de los tableros pendientes con el código. Estas 20 decían algo que el código no hace, y ya están corregidas en el lienzo y en `docs/design/canvas/gen`:

| Diseño | Decía | Ahora |
|---|---|---|
| 007 | Solo se envía una prueba, no tus toques | El recorrido se envía al servidor para comprobarlo; no lo guardamos |
| 009 | Los mensajes están abiertos a quien entre con Ethereum | Hasta el 31-12-2026 también se entra con Ethereum, sin la marca de verificada |
| 019 | No guardamos cómo te verificaste | No guardamos el documento ni su número |
| 023 | [PLAZO DE SESIÓN] sin uso | 7 días; desde la ola 32, sin plazo: la sesión se renueva hasta 30 días desde que entraste (`/api/auth/session-heal`) |
| 039, 075 | Las notas nunca salen del dispositivo | Llegan cifradas a tus otros dispositivos |
| 040 | Las historias se cifran como los mensajes | Se guardan en nuestro servidor, sin cifrado de extremo a extremo |
| 041 | Ctrl + N para un chat nuevo | Ctrl + / para ver los atajos |
| 060 | Las vistas previas las pide nuestro servidor, así esas webs no ven tu IP | Un enlace se abre en tu navegador; esa web ve tu IP (ola 57: la imagen y el icono de una vista previa se cargan desde la web) |
| 065 | Los GIF vienen de GIPHY, que ve lo que buscas | La búsqueda pasa por nuestro servidor |
| 096 | Puedes activarlas en Privacidad | Sin vista previa: están desactivadas en Privacidad (ola 57: el ajuste existe; activadas, la imagen se carga desde la web, que ve tu IP) |
| 102 | El vídeo no se descarga hasta que lo tocas | Se descifra en tu dispositivo |
| 122 | El nuevo miembro no ve los mensajes anteriores | Recibe las publicaciones anteriores cifradas para él |
| 150 | Quien desactiva confirmaciones no aparece en vistas | Solo tú ves quién la ha visto |
| 152 | La foto se publica sin ubicación ni datos de cámara | Se guarda en el servidor, cifrada en reposo, 24 h |
| 185 | Quien escanea queda añadido al momento | Abre tu perfil y puede enviarte una solicitud |
| 187 | Apartadas por cuentas nuevas, sin verificar o denunciadas | Primeros mensajes retenidos por el escudo de privacidad |
| 187 | Se borran solas pasados [PLAZO] | Solo están guardadas en este dispositivo |
| 190 | Podrás pedir otra pasado [PLAZO] | Sin plazo (no existe) |
| 209 | La app comprueba la huella del relay | [FUNCIÓN PROPUESTA] |
| 221 | Todo se puede usar con lector y teclado | Si algo no funciona, cuéntanoslo |

Datos resueltos desde el código: 059 tamaño máximo 32 GB en partes de 16 MB (`lib/chat/large-file.ts`); 064 se edita durante 24 h (`EDIT_WINDOW_MS`); 023 sesión de 7 días.

## Decisiones que necesita Stefan

| Tema | Pantallas | Qué hay que decidir |
|---|---|---|
| Verificación sin pasaporte | 003, 016, 017, 018 | ¿Existe otra vía además de ZKPassport? Si no, retirar los diseños. |
| Términos de la beta | 021 | Versión firmada (`ALPHA_TERMS_VERSION`, OD-8, con abogado). |
| Tope de miembros de un grupo | 113 | No hay tope en el código: fijar uno o retirar la pantalla. |
| Comunidades antiguas | 138 | Fecha de borrado de las de solo lectura. |
| Conservación de la IP | 207, 220 | Cuánto tiempo y publicarlo. |
| Fin de la beta de pagos | 009 | [FECHA DE FIN DE LA BETA]. |
| Cambio de red de mensajes | 026, 035 | [FECHA DE CIERRE] de la red actual. |

## Datos que siguen pendientes

[MÁXIMO DE MIEMBROS] (010, sale de `cusdcBeta.maxTesters`), [QUÉ MÁS SE BORRA EN EL SERVIDOR] (020, cuando exista la función), [TAMAÑO MÁXIMO] de archivos en comunidades (120, no se ha encontrado en el código), [PLAZO DE RESPUESTA] (195, 282, 289), [VERSIÓN] (199, 211, 223: `package.json` dice 1.0.0), [VERSIÓN MÍNIMA] de navegadores (294), [MINUTOS] (296, del estado de la red), [HORA DE INICIO] y [HORA DE FIN] (013). Los de contenido de ejemplo ([LUGAR], [CÓDIGO], [CONTINÚA EL ARTÍCULO]) no bloquean nada.

## Evidencia de las 40 integradas

Las 40 tienen commit que las nombra. Hay que reforzar el test de dos grupos: 093 (Atajos), que no tiene test propio, y 285, 286 y 297, que no tienen test de pantalla. Las capturas no se guardan en el repositorio (las genera `scripts/ui/screenshots.mjs`), así que desde aquí no se pueden comprobar.

## Integradas en la ola 8

| Pantalla | Qué se hizo | Evidencia |
|---|---|---|
| 077 | `lib/chat/revoked-tombstone.ts`: el mensaje borrado se sustituye por una línea que solo guarda id, chat, autor y hora. Se aplica en los tres caminos de `LedgerChatV2` (historial, consulta periódica, directo). `mayEdit` rechaza editar un mensaje borrado. La lista de chats muestra «Este mensaje se borró». El original sigue fuera de IndexedDB, como antes. | `test/unit/chat/revoked-and-plurals.test.ts` |
| 092 | Primera carga del chat con la estructura del tablero; botón «N mensajes anteriores» con frase completa y texto `#475061` a 13 px. | El mismo test |

Corregido de paso: cinco frases que metían palabras inglesas dentro de una traducción (`{value}` = "message"/"messages", y lo mismo en comunidades, historias, exportar pagos y el PIN), y el punto gris de «Enviando» (la norma no admite puntos de estado). 12 frases nuevas en es, ru, de y zh. Sin capturas: en este entorno no hay `node_modules` ni navegador; las genera `scripts/ui/screenshots.mjs`.

## Añadido el mismo día: Escudo antiestafas

No era una de las 300 pantallas. Es la función que la investigación (`docs/research/INVESTIGACION_2026-12-14.md`) señaló como la de más impacto: avisar en el dispositivo cuando un chat sigue el guion de una estafa, y preguntar antes de enviar una frase de recuperación o una clave privada. Código en `lib/safety`, `components/chat/safety/ScamShieldBanner.tsx` y `handleSend`; ajuste en Privacidad.

## Pantalla por pantalla


### Entrada y cuenta

| N.º | Pantalla | Qué es | Qué falta exactamente |
|---|---|---|---|
| 001 | Bienvenida sin asistencia | **Integrado** (ola 32) | El flujo que se monta es `LedgerChatOnboarding` (`OnboardingFlow` no se monta). Paso 1 con la estructura del tablero: «Paso n de N» en palabras (`lib/onboarding/steps.ts`: sin PIN el último paso es «4 de 4», no «5 de 4»), un `h1`, tres datos en una ld-card y una acción. Fuera el verde heredado `#20bd5a` (botón del paso 2 y círculo final) y el icono que giraba en bucle al guardar; los pasos aparecen en 160 ms. Textos del tablero corregidos: «no podemos leerlos» dice ahora que, con las vistas previas encendidas, su texto pasa por nuestro servidor; fuera «En el paso 3 dejas lista la recuperación» (el paso 3 es el perfil) y «Siempre avisamos antes de enviar dinero». Omitidos los pasos 2 y 3 del tablero (nombre con «Disponible», recuperación): el código no los tiene. `test/unit/onboarding/entry-boards-001-022-023.test.ts`. Sin captura. |
| 002 | Recuperar la cuenta | **Integrado** (ola 34) | La pantalla que recupera es `AddThisDevice` (la misma de 014): la passkey de otra cuenta de Apple o Google, o crear una aquí y confirmarla en el dispositivo donde la cuenta está abierta. Se añade «Si algo ha ido mal»: «No tienes ninguna de las dos» (nadie puede abrirla, tampoco nosotros; una persona tiene una sola cuenta, así que tampoco se crea otra: `lib/docs/pages/security.ts`, `app/api/personhood/claim`) y «Cómo funciona la recuperación» (`/docs/security-model`). Fuera del tablero: «Te han robado el teléfono, desconéctalo»: desenlazar solo vale para ordenadores enlazados (`LinkedDevicesPanel`); un teléfono con su propia passkey no se puede sacar desde aquí. |
| 003 | Persona verificada sin pasaporte | Decisión | Contradice la puerta actual: toda cuenta se verifica con ZKPassport (`PERSONHOOD_REQUIRED`). No existen avales ni verificación por correo antiguo. Decidir si se ofrece otra vía o retirar el diseño. |
| 004 | Entrar en Ledger Chat | Solo diseño | Entrada con passkey existente. Ola 32: no integrado. /connect ya es más rico que el tablero (material de ZKPassport fijado por `connect-design.test.ts`) y el tablero pone la wallet de Ethereum al mismo nivel que la llave de acceso, que es lo que decide el bloqueo de 005 y 006. Necesita decisión de Stefan. |
| 005 | Entrar con una wallet de Ethereum | Bloqueado | Bloqueado por decisión. |
| 006 | Firma rechazada en la wallet | Bloqueado | Bloqueado por decisión. |
| 007 | Prueba humana del mosaico | Solo diseño | Existe la prueba del mosaico (`HumanGateCard`, `lib/g8/humanGate.ts`). Texto del tablero corregido: el recorrido sí se envía al servidor para comprobarlo. |
| 008 | Mosaico no superado | Solo diseño | `HumanGateCard` tiene la fase `failed`. |
| 009 | Acceso a la beta | **Integrado** (ola 33) | `BetaGateView`: «Qué necesita invitación» con las tres filas del tablero (mensajes y llamadas, comunidades: abierto; pagos privados: con invitación) en ld-card con `LdStatus`, y la frase de la entrada con Ethereum solo hasta `ETHEREUM_ACCESS_UNTIL` (`lib/beta/access-summary.ts`, fecha en el idioma de la página; test con la fecha simulada antes y después de las 23:59:59 UTC del 31-12-2026). [FECHA DE FIN DE LA BETA] no está en el código: no se dice y el tablero ya no la pide. Se quedan el código de cuatro bloques, el aviso técnico y el pase, más ricos que el tablero. Test `test/unit/beta/verification-beta-boards-009-010-019.test.ts`. Sin captura. |
| 010 | Solicitud de beta enviada | **Integrado** (ola 33) | `BetaRequestForm`, estado enviado: tarjeta con «Enviada · Hoy, hh:mm» y «Plazas · Hasta N»; N es la capacidad que da `/api/beta/cusdc/status` (`betaCapacity`, de `cusdcBeta.maxTesters`, nunca por encima de `MAX_BETA_TESTERS`), también en el paso 1, que decía 100 fijo. «Ir a mis chats» solo si la cuenta puede abrirlos (verificada, o con la entrada de Ethereum abierta). Fuera el círculo dorado (el oro es para la verificación). Omitido «Te avisaremos por aquí»: la respuesta llega por correo; tablero corregido. De paso: títulos, resumen, opciones y errores del servidor salían en inglés en todos los idiomas. Sin captura. |
| 014 | Recuperación: llave no encontrada | Solo diseño | Caso `NotAllowedError` de WebAuthn al no hallar la passkey. |
| 015 | Recuperación completada | Falta una parte | Vista en la ola 34: tras recuperar (`finishSignIn` en `ConnectPage`), la app entra directa en los chats; no hay pantalla final. El avance «Chats listos · Comunidades 3 de 5 · Wallet lista» necesita la sincronización del primer arranque (030), y «tus chats se están descargando» choca con la ayuda: los mensajes anteriores a un dispositivo pueden no llegar a él (`lib/docs/pages/ledger-chat.ts`). Va con 030. |
| 016 | Avales: pedir un aval | Decisión | No existe función de avales (ninguna ruta ni modelo). Misma decisión que 003. |
| 017 | Avales: dar un aval | Decisión | No existe función de avales. Misma decisión que 003. |
| 018 | Cuenta veterana: comprobando | Decisión | No existe comprobación de cuenta veterana. Misma decisión que 003. |
| 019 | Verificación completada | **Integrado** (ola 33) | Cabecera de `HumanVerificationCenter` (Ajustes › Privacidad) con la estructura del tablero: «Eres persona verificada», «Aparece la marca junto a tu nombre», tu avatar y tu nombre con la marca dorada y la palabra, y la nota «No guardamos el documento ni su número. Una persona, una cuenta: el servidor rechaza una segunda cuenta de la misma persona». Mientras responde el servidor dice «Comprobando tu verificación» (antes decía «no verificada»). Omitidos «Puedes escribir a quien solo acepta personas verificadas» (no hay ese ajuste) y «Hecho»; tablero corregido. La bienvenida tras verificar (`IdentityWelcome`) es del ID card protegido: no se toca. Sin captura. |
| 020 | Borrar la cuenta: confirmación | **Integrado** (tiendas, B1) | `DELETE /api/user/account` borra en una transacción lo que guarda el servidor (`lib/account/deletion.ts`, un paso por tabla con su motivo); hoja en Ajustes › Perfil y dispositivos y en Seguridad; página pública `/account/delete`. Test: `test/unit/account/account-deletion.test.ts`. Sin captura. |
| 021 | Aceptar los términos de la beta | Decisión | Necesita [VERSIÓN DE LOS TÉRMINOS]: `ALPHA_TERMS_VERSION` está vacía hasta que haya términos firmados (OD-8, abogado + Stefan). |
| 022 | Elegir idioma al empezar | **Integrado** (ola 32) | `LanguagePicker` con la variante `start` en el paso 1 de la bienvenida: la lista se abre en el sitio (una hoja quedaría debajo de la bienvenida), «Puedes cambiarlo luego en Ajustes» y «Traducido por máquina» en ru, de y zh (`lib/i18n/languageHint.ts`; también en Ajustes, junto al nombre en tu idioma). Elegir recarga la página en ese idioma, como en Ajustes. Sin captura. |
| 023 | Sesión caducada | **Integrado** (ola 32) | Donde se ve de verdad: `PinPrompt`, fase sin sesión (401 de `/api/auth/enclave-pin`). «Volver a iniciar sesión», qué pasó y que los chats siguen en el buzón cifrado, sin teclado (un PIN tecleado solo podía fallar otra vez) y una acción principal a `/connect`; ya no sale en rojo. Veredicto corregido: no hay un plazo fijo de 7 días, la cookie dura 7 días y `/api/auth/session-heal` la renueva hasta 30 días desde que entraste; la frase sale del tablero. Sin captura. |

### Dispositivos y sincronización

| N.º | Pantalla | Qué es | Qué falta exactamente |
|---|---|---|---|
| 024 | Dispositivos enlazados | Solo diseño | `LinkedDevicesPanel` con `lastSeenAt` y `expiresAt`. |
| 026 | Cambio de red de mensajes | Función nueva | El cambio de red existe como plan (`lib/xmtp/backend.ts`, `docs/xmtp/SELF_HOSTED_MIGRATION.md`), sin pantalla ni [FECHA DE CIERRE]. |
| 027 | Nuevo dispositivo: escanear | **Integrado** (ola 34) | `PhoneLinkScanner`: «Enlazar este dispositivo», dónde está el código (Ajustes → Dispositivos vinculados → Mostrar el código) y qué pasa después (el otro dispositivo pide confirmar y este crea su propia passkey). La ventana de la cámara queda quieta: fuera el barrido en bucle, las esquinas que respiraban, el oro y el verde. «Código encontrado» y «No es un código de enlace» con icono y palabra. Tablero corregido: la ruta de Ajustes y «Face ID, huella o bloqueo de pantalla». |
| 028 | Aprobar un dispositivo nuevo | **Integrado** (ola 34) | `DeviceKeyApprover` con la estructura del tablero: «Aprobar un dispositivo», el dispositivo y cuándo lo pidió («Pedido ahora mismo» o la hora, `lib/link/request-time.ts`), el código bajo «Comprueba que coincide» y el aviso de lo que da aprobar (cuenta, mensajes y saldos: el tablero decía solo «chats nuevos»). Mismas respuestas: X y «No soy yo» rechazan, «Confirmar con tu passkey» la pide. Corregido de paso: el título de la pestaña ya no parpadea y el botón no gira en bucle. El código es de 10 caracteres (`pairingCode`), no de 6 cifras: tablero corregido. |
| 029 | Enlace caducado | **Integrado** (ola 51) | Duración comprobada: el código dura 2 minutos (`INVITE_TTL_SEC` = 120 en `lib/auth/deviceKeyRelay.ts`) y sirve una vez (`claimInvite`). En `AddThisDevice` (modo invitación, dentro de `PhoneLinkScreen`), la respuesta `INVITE_INVALID` abre la pantalla del tablero: «Este código ya no sirve», cuánto dura, dónde se muestra uno nuevo (Ajustes → Dispositivos vinculados → Mostrar el código) y «Escanear otro código», que abre `PhoneLinkScanner`. Antes salía un error con «Intentar de nuevo», que reintentaba con el mismo código y solo podía fallar. El título no dice «caducado»: el servidor responde igual a un código caducado, usado o inexistente (tablero corregido). `test/unit/chat/link-code-swipe-boards-029-043.test.ts`. Sin captura. |
| 030 | Sincronización del primer arranque | Falta una parte | La sincronización existe (`lib/xmtp/client.ts`, `lib/sync`); falta una pantalla de progreso del primer arranque. |
| 031 | Copia de seguridad del historial | **Integrado** (ola 30) | `HistoryBackupSheet` con la estructura del tablero: qué contiene y qué no, la frase dos veces, la nota de que sin ella nadie la abre, «Restaurar una copia» como fila y una sola acción «Descargar la copia». Corregido de paso: los fallos (frase corta, frase incorrecta, archivo que no es una copia, copia de otra cuenta) salían en inglés y un archivo que no es JSON mostraba el mensaje del analizador (`lib/backup/messages.ts`). Se queda la descarga de lo que guarda el servidor (RGPD art. 20). `test/unit/settings/backup-node-boards-031-032-218.test.ts`. |
| 032 | Restaurar una copia | **Integrado** (ola 30) | Página propia dentro de la hoja (Atrás vuelve): el archivo elegido con su nombre y tamaño, la frase y «Restaurar», con la nota de que restaurar nunca borra. Omitido: la fecha de creación (va dentro del archivo cifrado y no se puede leer antes de la frase). El tablero decía `.lcbak`; el archivo es `.lcarchive` (corregido en el generador). |
| 034 | Cambio de red: contacto ya migrado | Función nueva | No hay aviso de «contacto ya migrado»: depende del cambio de red (026). |
| 035 | Cambio de red: aviso en la lista de chats | Función nueva | No hay aviso de migración en la lista: depende del cambio de red (026). |
| 036 | Conflicto: mensaje enviado desde otro dispositivo | Función nueva | No hay marca de «enviado desde otro dispositivo tuyo» en los mensajes. Ola 60: solo ficha (`docs/plan/fichas/036-enviado-desde-otro-dispositivo.md`). `@xmtp/browser-sdk` 5.2.0 no da la instalación que envió un mensaje ni nombres de dispositivo. Necesita decisión de Stefan: retirar el tablero (recomendado) o una marca local «Enviado desde otro dispositivo tuyo», sin nombre. |
| 037 | Dispositivo nuevo detectado | Función nueva | Vista en la ola 34: ningún dispositivo avisa a los demás de que se ha enlazado otro («Fui yo / Desconectarlo»). `LinkedDeviceApprover` es otra cosa: la petición de firma de un ordenador ya enlazado. Necesita ficha (§7): de dónde sale el aviso (servidor o canal de sincronización) y qué ve el servidor. |
| 038 | Límite de 10 dispositivos | Solo diseño | El límite de 10 instalaciones es de XMTP (`lib/xmtp/client.ts`, «10/10 installations»). |
| 039 | Qué se trae a un dispositivo nuevo | **Integrado** (ola 35) | Tarjeta en Dispositivos enlazados (`NewDeviceCarry`, `lib/link/new-device-carry.ts`), cada fila con su código: chats y comunidades (los que falten llegan cuando otro dispositivo tuyo está abierto), mensajes desde el enlace, mensajes anteriores «Con una copia» (con el SDK 5.2 se quedan en los otros dispositivos; la copia 031/032 los trae), notas privadas «Sí, cifradas» y wallet (se abre con el mismo acceso; un ordenador enlazado no guarda llaves). Tablero corregido: decía «Notas privadas: No» junto a una nota que dice que llegan cifradas. Corregido de paso: la rueda que giraba al cargar y al desenlazar es ahora una palabra. `test/unit/chat/devices-list-boards-039-044-053.test.ts`. |

### Lista de chats

| N.º | Pantalla | Qué es | Qué falta exactamente |
|---|---|---|---|
| 040 | Historias en la lista de chats | Falta una parte | **Integrado (ola 54)**: `StoriesRow` encima de los chats (solo en la bandeja sin filtro), con los datos de `GET /api/chat/stories` (tus historias y las de quien te guardó como contacto) y la lógica en `lib/chat/story-strip.ts`: una entrada por persona, las no vistas primero, nada pasado de 24 h. «Tu historia» abre la pestaña Historias con el editor (o con tus historias si ya tienes). La nota dice que se guardan en nuestro servidor y no van cifradas de extremo a extremo. Sin historias activas, sin conexión o sin sesión, la fila no se dibuja. Fuera: «Quién ve las tuyas» (la audiencia se elige en cada historia, 149). Captura del componente revisada; falta la del workflow. |
| 041 | Lista de chats en escritorio | **Integrado** (ola 36) | `ChatPickPane` en `LedgerChatV2` cuando no hay chat abierto: la marca de la app, «Elige un chat», «Tus mensajes se descifran en este dispositivo» y los atajos que existen, con la tecla según el teclado (`lib/chat/shortcut-keys.ts`: ⌘ en Apple, Ctrl en el resto) y «Ver todos los atajos» (abre `KeyboardShortcutsModal`); se queda «Nuevo chat». Texto del tablero ajustado: «Ctrl + K para buscar» pasa a «con un chat abierto, Ctrl + K busca en él», porque sin chat abierto el atajo no hace nada (la búsqueda global es 045). Corregido de paso: las líneas de especificación salían en inglés en todos los idiomas y decían que las llamadas van «de igual a igual», cuando el relay (`webrtc_ip_masking`) está activado por defecto. Harness `/chat?e2e=chatlist` a 1440; captura del workflow «UI screenshots» en 03c66a43 revisada (a 1440 claro y oscuro salen iguales, como en las demás olas; a 390 y 412 la pieza no se muestra). |
| 043 | Acciones al deslizar | **Integrado** (ola 51) | «Deshacer» durante 4 s (`UNDO_MS`, `lib/chat/swipe-undo.ts`) en el aviso de archivar, mover a la bandeja de entrada, fijar, quitar de fijados, silenciar y activar el sonido, al deslizar y en el menú del botón derecho; deshacer escribe el valor anterior (el silencio vuelve con su fin). Sin deshacer: marcar como leído (no se guarda el número sin leer) y borrar, que al deslizar ahora pregunta antes con `ConfirmDialog`, como el menú. Tablero corregido («Todo se puede deshacer» no era verdad). La isla y sus gestos no cambian. Sin captura. |
| 044 | Chats archivados | **Integrado** (ola 35) | `ArchivedChats` (entrada, cabecera y nota) en `LedgerChatV2`: «Archivados» con el número de chats archivados de la lista, dentro Volver, «Chats archivados» y «3 chats», y la nota de que se quedan aunque llegue un mensaje. Omitido el interruptor «Mantener archivados»: no existe esa opción; solo «Mover a la bandeja de entrada» los saca (`toggleArchive`). Corregido de paso: al deslizar un chat archivado, la acción decía «Archivar» y lo sacaba del archivo; ahora dice «Mover a la bandeja de entrada». Harness `/chat?e2e=chatlist&state=archived`. |
| 045 | Búsqueda global | **Integrado** (ola 55) | (Ola 36: pasa de «Solo diseño» a «Función nueva».) Ficha `docs/plan/fichas/045-busqueda-local.md`, aprobada por delegación (16-12-2026) en la opción más estrecha. El campo de la lista (`ChatListSearch`) busca en este dispositivo mientras tiene texto (`lib/chat/local-search.ts`, `components/chat/list/LocalSearchResults.tsx`): nombre de cada chat, su última línea y los mensajes cargados, archivos por nombre; vaciados, borrados para mí, quemados y chats con PIN fuera. Tablero corregido: «en este dispositivo» (no «ordenador»), sin el filtro Comunidades y con la nota de dónde se busca. Fuera: comunidades y canales (sus publicaciones no están en la memoria del chat) y el panel de escritorio en la columna de contenido. |
| 046 | Búsqueda sin resultados | **Integrado** (ola 55) | (Ola 36: pasa a «Función nueva».) Misma ficha que 045. «Sin resultados», «Buscar solo “…”» (solo con más de una palabra), «Buscar a una persona por su nombre de usuario» (abre `LedgerChatUserSearch`) y la nota: solo se busca en lo que la app ya ha abierto aquí; los mensajes más antiguos y los de tus otros dispositivos no están. |
| 048 | Novedades (registro de cambios de la app; no es la pestaña de Historias, `LedgerUpdatesTab`) | Función nueva | **Integrado (ola 56)**: Ajustes › Acerca de › Novedades (`components/chat/settings/WhatsNewPanel.tsx`) muestra las tres entregas más recientes de `RELEASES`, el mismo registro que `/docs/changelog`, con la clase de cada cambio en icono y palabra y el enlace al historial completo. Ficha `docs/plan/fichas/048-novedades.md` (aprobada por la delegación del 16-12-2026). Traducción desde los diccionarios de la documentación por `GET /api/docs/whats-new` (sesión, límite por cartera e IP, nada guardado). Fuera: titular y fecha por novedad (el registro no los tiene) y el aviso automático al actualizar la app (necesitaría guardar qué versión vio cada persona). |
| 049 | Escáner universal | Solo diseño | `UniversalScanModal`. |
| 050 | Escáner: código no reconocido | Solo diseño | `UniversalScanModal`. |
| 051 | Permiso de cámara denegado | Solo diseño | Permiso de cámara denegado (`NotAllowedError`). |
| 052 | Carpetas de chats | Función nueva | **Integrado (ola 59)**: chip «Carpetas» en la fila de filtros, hoja con tus carpetas, su número de chats, la fila automática «Pagos» y «Nueva carpeta»; crear, renombrar, elegir chats y eliminar (con `ConfirmDialog`); cada carpeta filtra la lista (`components/chat/list/ChatFolders.tsx`, `lib/chat/chat-folders.ts`). Ficha `docs/plan/fichas/052-carpetas.md` («Propuesta»). Se guardan en el estado sincronizado de tus dispositivos (claves `folder:` e `infolder:`), nada en el servidor. Fuera: «cifradas en tus dispositivos» (no lo están en `localStorage`), carpetas automáticas nuevas, reordenar y no leídos por carpeta. |
| 053 | Chats silenciados | **Integrado** (ola 35) | `MutedChatsSheet` desde Ajustes › Notificaciones › Chats silenciados: cada chat con hasta cuándo («Siempre», «Hasta las 8:00», «Hasta mañana, 8:00», «Hasta el lunes…», de `muteuntil`, `lib/chat/muted-list.ts`) y «Activar sonido» visible; un silencio vencido no sale. Mismas claves sincronizadas que la lista (`muted:`/`muteuntil:`), que se entera por el evento de sincronización. Harness `/chat?e2e=conversation&sheet=muted`. |
| 054 | Nuevo chat | Solo diseño | `LedgerChatUserSearch`. |
| 056 | Selección múltiple en la lista | Función nueva | **Integrado (ola 58)**: ficha `docs/plan/fichas/056-seleccion-multiple.md`. «Seleccionar chats» (Más) y «Seleccionar» (menú del chat); barra con Archivar, Silenciar, Leídos y Eliminar (con `ConfirmDialog`), las mismas acciones de un chat aplicadas a cada uno (`lib/chat/list-selection.ts`). Nada nuevo se guarda ni se envía. Del tablero cambia «Borrar» por «Eliminar». |
| 058 | Barra de navegación inferior | Bloqueado | Bloqueado por decisión. |

### Conversación

| N.º | Pantalla | Qué es | Qué falta exactamente |
|---|---|---|---|
| 059 | Archivo grande reanudable | **Integrado** (ola 31) | `LargeFileBubble` con la estructura del tablero: tarjeta ld con el nombre, «1.2 GB · se descarga por partes», el cifrado como icono y palabra y una acción «Descargar»; al descargar, la barra, «212 MB de 486 MB · 9 de 31 partes» (`lib/chat/large-file-view.ts`), «Descifrando en este dispositivo» y «Cancelar»; guardado y error como icono y palabra. La descarga no cambia. Omitidos «En pausa», «Reanudar» y «Solo con wifi»: no existen (cada parte reintenta sola; la subida se sigue en un aviso). `test/unit/chat/large-file-board-059.test.ts`; harness `/chat?e2e=conversation&state=media`. |
| 060 | Archivos y enlaces del chat | Función nueva | **Integrado (ola 57)**, ficha `docs/plan/fichas/060-archivos-y-enlaces.md`: `ChatFilesSheet` desde Información del contacto («Fotos y archivos» abre fotos, o archivos si no hay fotos; «Enlaces» abre enlaces), sobre el clasificador de las comunidades (`lib/chat/chat-files.ts` › `buildMediaIndex`). Fotos y vídeos por mes, archivos con tipo, quién, tamaño y fecha, enlaces que abre el navegador con el aviso de que esa web ve tu IP, y buscador. Nada se envía para hacer la lista; las miniaturas y descargas bajan el archivo cifrado y se descifran en el dispositivo. Fuera: almacenamiento por chat y «Liberar» (no existe), duración del vídeo (el adjunto no la lleva), saltar al mensaje. Corregido de paso: en `CommunityMediaSheet` un toque en el visor cerraba toda la hoja. |
| 061 | Conversación en escritorio, tres columnas | **Integrado** (ola 36) | `ChatDetailsPanel` a 360 desde 1400 px (NORMA §2): avatar, nombre como título con la marca dorada, dirección y «Persona verificada» con icono y palabra (`useVerifiedName`, nunca en un grupo); las secciones de `ContactInfoSections` en tarjetas en la columna, la hoja conserva su grupo de cristal. Se queda lo que ya tenía y el tablero no: llamar, vídeo, pagar, silenciar, los glifos de seguridad, fondo, exportar, denunciar. Omitido: el @usuario (el perfil que lee la columna no lo trae) y «Números de seguridad · Coinciden · comprobados el 2 dic» como fila (la columna muestra los glifos; la verificación sigue en «Verificar cifrado»). Corregido de paso: «Silenciar»/«Activar sonido» salían sin traducir. Harness `/chat?e2e=conversation` a 1440 con la columna; captura del workflow «UI screenshots» en 03c66a43 revisada (a 1440 claro y oscuro salen iguales, como en las demás olas; a 390 y 412 la pieza no se muestra). |
| 064 | Menú de un mensaje | **Integrado** (ola 37) | El menú de acciones vive en `LedgerChatV2` (no en `ContextMenu`, que es el de las comunidades). Orden del tablero (Responder, Reenviar, Copiar, Fijar, Guardar, Detalles, Editar, borrar al final) sin perder ninguna acción que ya había; bajo «Editar», «Puedes editarlo durante 23 h más», calculado con `EDIT_WINDOW_MS` y redondeado hacia abajo (`editTimeLeft`). Colores heredados cambiados por los tokens `--ld-*`; reacciones con objetivos de 36 px. Fuera: repetir el mensaje encima del menú. `test/unit/chat/message-boards-064-065-066-101.test.ts`; sin captura (el harness no abre el menú). |
| 065 | Emoji, stickers y reacciones | **Integrado** (ola 37) | `ExpressionPicker` con la línea del tablero al pie, una por pestaña y fiel al código: emoji del sistema; la búsqueda de GIF va por nuestro servidor a GIPHY y los GIF se cargan desde GIPHY (no es Tenor ni hay lista fija: sin `GIPHY_API_KEY` el panel dice que no están activados). Corregido: «Search emojis» y los nombres de sección salían en inglés. Sin captura. |
| 066 | Nota de voz | **Integrado** (ola 37) | Grabación con icono de micrófono y «Grabando 0:12», sin el punto rojo que palpitaba, y la nota «Se cifra en este dispositivo antes de enviarse» (`prepareAttachmentMessage`). Fuera «Pausar» y «escucharla antes de enviarla»: la grabadora no tiene pausa y enviar la envía al momento. `CustomAudioPlayer`: una sola duración cuando está parado y «1×» en lugar de «1x», con 36 px. Sin captura. |
| 067 | Visor de fotos y vídeos | **Integrado** (ola 38) | `MediaViewer`: quién la envió, el grupo y la hora en la cabecera; Responder y Guardar abajo, con icono y palabra; Escape la cierra. Fuera del tablero: «3 de 14» (no hay galería del chat), Reenviar (hoy reenvía solo el texto «Foto», no la foto), Borrar y Más opciones (siguen en el menú del mensaje) y el pie de foto (no existe). |
| 075 | Notas privadas | **Integrado** (ola 38) | `PrivateNotesView` con la estructura del tablero (nota de privacidad, notas en tarjetas con la fecha arriba, acciones siempre visibles). La app decía lo contrario que el tablero corregido: «nunca se envían a ningún sitio»; ahora dice que llegan cifradas a tus otros dispositivos. Vaciar decía «en este dispositivo» y se vacían todos los tuyos (`notes_clear`). Subtítulo del tablero corregido: «Solo tú» en vez de «Solo en este dispositivo». |
| 077 | Mensaje editado y borrado | **Integrado** (ola 8) | El mensaje borrado para todos deja una línea como en el tablero («Sara borró este mensaje», «Borraste este mensaje»; «Este mensaje se borró» si no se conoce el nombre) en el historial, en la consulta periódica y en directo; sin texto, archivos ni reacciones, y no se puede editar. |
| 081 | Hilo de respuestas | Función nueva | **Integrado (ola 62)**: la hoja «Hilo» (`components/chat/conversation/ReplyThreadSheet.tsx`) junta el mensaje y todas sus respuestas, citadas (080) o enviadas en hilo, también las respuestas a respuestas, con lo que el chat tiene cargado en el dispositivo (`lib/chat/reply-thread.ts`); «Responder en un hilo» arma la respuesta en hilo que ya existía. Se abre con «N respuestas» bajo el mensaje (con una respuesta en hilo o con dos o más), con «Ver el hilo» en el menú y con la línea «Responder en un hilo». Ficha `docs/plan/fichas/081-hilo-de-respuestas.md` (aprobada por la delegación del 16-12-2026). Corregido de paso: un mensaje en hilo con cita enseñaba el envoltorio en crudo, uno en hilo en un chat temporal no se borraba y la respuesta en hilo seguía armada al cambiar de chat. Fuera: cargar mensajes antiguos para completar un hilo (la hoja dice si el primero no está cargado) y un cuadro de escribir propio dentro de la hoja. |
| 083 | El contacto cambió de dispositivo | Función nueva | **Integrado (ola 60)**: al abrir un chat privado, la app lee los dispositivos XMTP del otro (la misma consulta que el número de seguridad) y, si cambiaron desde la última vez en este dispositivo, la conversación muestra en ese punto la línea «Sara ha añadido un dispositivo · Vuestros números de seguridad han cambiado» con «Comparar números» (`components/chat/conversation/DeviceChangeLine.tsx`, `lib/chat/device-change.ts`). Solo los dispositivos del otro; la primera vista no avisa; nada sale hacia nuestro servidor. Ficha `docs/plan/fichas/083-cambio-de-dispositivo.md` (aprobada por la delegación del 16-12-2026). Fuera: el nombre del dispositivo (XMTP no lo da) y el aviso sin abrir el chat. |
| 084 | Adjunto que falló | Función nueva | No hay reintento de un adjunto que falló al subir (sí reintentos automáticos en archivos por partes). |
| 085 | Permiso de micrófono denegado | Solo diseño | Permiso de micrófono denegado. |
| 086 | Cámara para enviar una foto | Función nueva | Ola 38: la captura existe, pero es la cámara del sistema (`<input type="file" capture>` en `LedgerChatV2` y `PrivateNotesView`); la pantalla del tablero (visor, disparador, cambiar de cámara, vídeo) no existe en la app. Ficha `docs/plan/fichas/086-camara-en-la-app.md` (Propuesta). «Sin ubicación ni datos de la cámara» no es siempre verdad (`compress-image.ts` los quita solo si puede volver a codificar la foto): tablero corregido. |
| 087 | Editar una foto antes de enviar | Función nueva | **Integrado (ola 63)**: `components/chat/conversation/PhotoEditorSheet.tsx` y `lib/chat/photo-edit.ts`, ficha `docs/plan/fichas/087-editar-una-foto.md`. Una foto fija de hasta 20 MB elegida con la cámara o la galería abre el editor: Recortar (Girar, Toda la foto), Dibujar, Tapar y Texto, con Deshacer; cerrar con cambios pide confirmación. Con cambios se envía un JPEG nuevo dibujado desde los píxeles (lo tapado es pintura opaca, lo recortado no está, sin EXIF); sin cambios, la foto elegida por el camino de siempre. Fuera del tablero: «Difuminar» (pasa a «Tapar»: un difuminado se puede revertir en parte) y el pie de foto (un adjunto no lleva texto). Fuera de esta ola: filtros, mover el texto ya puesto, recorte con proporciones fijas, varias fotos y vídeo. |
| 088 | Visor de PDF | Falta una parte | Los PDF se envían y descargan (`RemoteAttachmentBubble`); falta el visor dentro de la app. Ola 52: no se puede sin decidir. El PDF descifrado es un `blob:` y la CSP (`middleware.ts`, `frame-src 'self' https:`) no deja enmarcarlo; abrir `frame-src` a `blob:` dejaría enmarcar cualquier blob del origen. La alternativa es un lector propio en el dispositivo (pdf.js). Decide Stefan. |
| 091 | Chat con alguien sin verificar | Función nueva | Hasta el 31-12-2026 hay cuentas sin marca de verificación (entrada con Ethereum); falta la edad de la cuenta, que la app no guarda. |
| 092 | Cargando mensajes antiguos | **Integrado** (ola 8) | Diagnóstico corregido: no era función nueva. `getMessages` lee todo el historial de la base local de XMTP y la lista lo muestra por tramos, así que `onLoadMore` vacío es correcto. Se aplicó el tablero a la primera carga (una línea y dos burbujas quietas, sin spinner) y se corrigió «N mensajes anteriores» (frase entera traducida, contraste 4,5:1). |
| 094 | Artículo: editor | **Integrado** (ola 39) | `ArticleEditor`: título como `h1`, nota de quién puede leerlo (sin «cifrado» en un canal que aún publica por el servidor), «Guardar borrador» que guarda al momento, herramientas de bloque siempre visibles y estados con icono y palabra. Fuera del tablero: «Publicar en <canal>» (el editor no conoce el canal; el botón es Enviar). |
| 095 | Artículo: lectura | **Integrado** (ola 39) | `ArticleReader` + `ArticleView`: un `h1`, la línea de lectura debajo, texto a 17 px en 720 px, piezas `ld-*`; «Fórmula con un error» traducida. Fuera del tablero: comentar en el tema, compartir en un chat desde el lector y el autor con la comunidad (el lector no los recibe); tablero corregido. |
| 096 | Enlace con vista previa desactivada | Función nueva | **Integrado (ola 57)**, ficha `docs/plan/fichas/096-vistas-previas.md`: Ajustes › Privacidad › «Vistas previas de enlaces», clave sincronizada `link_previews` (activada por defecto, como antes; su efecto en `components/chat/LedgerLinkPreview.tsx`). Desactivada, ni las burbujas ni el cuadro de escribir piden nada a `/api/link-preview`, y no se carga ninguna imagen ni icono de la web. Hallado al hacerla: con las vistas previas activadas, la imagen y el icono los carga el navegador desde la web (o Google por el icono), así que esa web sí ve la IP; la fila lo dice. Fuera: la nota bajo cada enlace del tablero y cambiar el valor por defecto (de Stefan). |
| 097 | Copiar el enlace de un mensaje | Función nueva | **Integrado (ola 61)**: «Copiar enlace» en el menú del mensaje (`components/terminal/LedgerChatV2.tsx`, `lib/chat/message-link.ts`) copia `/chat#m=<id>`: solo el id, detrás de «#», así que no llega a ningún servidor al abrirlo, y nunca se pide su vista previa. Se abre solo en un dispositivo que tiene el mensaje (`chatDB`) y si el chat lo enseñaría (borrado, vaciado, borrado para mí, desaparecido y PIN con sus reglas); si no, «Este mensaje no está en este dispositivo». Ficha `docs/plan/fichas/097-enlace-a-un-mensaje.md` (aprobada por la delegación del 16-12-2026). Fuera: mensajes que desaparecen o aún no enviados, comunidades, llegar a un mensaje anterior a lo cargado. Pendiente de captura. |
| 099 | Compartir un contacto | Función nueva | No existe compartir un contacto como tarjeta en el chat. Ola 61: ficha `docs/plan/fichas/099-compartir-un-contacto.md`, **Necesita decisión** de Stefan (compartir a un tercero sin su permiso, su marca de verificada, y un posible ajuste «no dejar que me compartan»). Sin código. |
| 100 | Programar una reunión desde el chat | Solo diseño | `ScheduleMeetingSheet`. |
| 101 | Sticker en el chat | **Integrado** (ola 37) | La nota del tablero corregida contra el código: los stickers son de Ledger Chat; algunos llenan el chat un instante al tocarlos, y al llegar solo si «Efectos de stickers» está activado (viene apagado, `StickerSceneHost`). Fuera el punto de color de cada paquete y el nombre del paquete se traduce. `StickerBubble` no cambia. Sin captura. |
| 102 | Vídeo dentro del chat | **Integrado** (ola 31) | `InlineVideo` en los dos sitios que dibujan un vídeo (`MessageBubble` y `RemoteAttachmentBubble`): el reproductor del navegador y debajo una línea con la duración y el tamaño («0:38 · 9.0 MB», `lib/chat/video-meta.ts`); lo que no se sabe se omite. Solo se cargan los metadatos hasta reproducir (`preload="metadata"`). «Guardar en la bóveda» de fotos y vídeos ya no aparece solo al pasar el ratón. `test/unit/chat/video-board-102.test.ts`. |
| 103 | Escribiendo y presencia | **Integrado** (ola 31) | Como texto y sin animación: «Escribiendo…» bajo el nombre y «Sara está escribiendo…» al final del hilo (`PresenceLine`, `PeerTypingBubble`); fuera la animación Lottie en bucle, el punto verde del avatar y el verde del texto. Corregido: «Online», «typing…» y la última conexión salían en inglés en todos los idiomas (`lib/chat/presence.ts`). `typing_indicators` sigue decidiendo si se envía y se muestra. `test/unit/chat/presence-board-103.test.ts`; harness `/chat?e2e=conversation&state=typing`. |

### Grupos

| N.º | Pantalla | Qué es | Qué falta exactamente |
|---|---|---|---|
| 104 | Crear un grupo: miembros | Bloqueado | Bloqueado por decisión. |
| 105 | Crear un grupo: nombre y ajustes | Bloqueado | Bloqueado por decisión. |
| 106 | Detalles del grupo | **Integrado** (ola 40) | `ContactInfoPanel` y `ChatDetailsPanel` en modo grupo: «Grupo · N personas», tarjeta «Miembros» desde `group.members()`, sin dirección ni número de seguridad. Fuera: invitación (110), permisos (109), administración (114) y salir del grupo (`leaveGroup` sin conectar ni probar). |
| 107 | Conversación de grupo | **Integrado** (ola 40) | Cabecera en modo grupo (`ConversationHeader`, `group`): quién está bajo el nombre, sin «Verificar»; columna de detalles del grupo a 1440. |
| 108 | Añadir personas al grupo | Función nueva (ola 40) | `addGroupMember` existe en `lib/xmtp/groups.ts`, pero solo la usan las comunidades: no hay pantalla ni botón para un grupo de chat. Ficha `docs/plan/fichas/108-anadir-personas-al-grupo.md` (Propuesta; necesita decisión: quién puede añadir con `permissions: 0`, y el tope 113). |
| 109 | Permisos del grupo | Función nueva | No hay permisos de grupo configurables en el código. |
| 110 | Enlace de invitación del grupo | Función nueva | No hay enlace de invitación para grupos (sí para comunidades). |
| 112 | Te han quitado del grupo | Solo diseño | Estado de miembro quitado en `lib/xmtp/groups.ts`. Sin botones de llamada. |
| 113 | Grupo lleno | Decisión | No hay tope de miembros de grupo en el código: decidir [MÁXIMO DE MIEMBROS DE GRUPO] o retirar la pantalla. |
| 114 | Administradores del grupo | Función nueva | Administradores existen en comunidades (`lib/communities/mls.ts`), no en grupos. |
| 115 | Mensajes temporales del grupo | Solo diseño | `BurnTimerSheet` aplicado al grupo. |
| 116 | Silenciar un grupo | Solo diseño | Silenciar existe. |

### Comunidades

| N.º | Pantalla | Qué es | Qué falta exactamente |
|---|---|---|---|
| 119 | Crear una comunidad | **Integrado** (ola 41) | `CreateCommunitySheet`, paso 1 de 2: nombre, descripción y quién puede unirse. Fuera: la imagen (la creación no la guarda) y «Con aprobación» al crear (es el ajuste `requireApproval` de Gestionar; la hoja lo dice). |
| 120 | Ajustes de la comunidad | **Integrado** (ola 43) | `CommunityManage`: filas en grupos («Administración» aparte), tu rol bajo el nombre, personas con rol y solicitudes que esperan en Miembros, modo lento en Moderación. Fuera: la imagen, las denuncias abiertas (123), [TAMAÑO MÁXIMO] de archivos (no existe en el código) y caducidad y usos del enlace de la comunidad. |
| 121 | Miembros y roles | **Integrado** (ola 43) | Gestionar › Miembros (`CommunityManage`): secciones «Administración» y «Miembros» con su número, búsqueda en el dispositivo y la nota sobre los chats privados. Fuera: silenciar 24 h y la paginación («Ver los N restantes»), que no existen. |
| 122 | Solicitudes de entrada | **Integrado** (ola 45) | Verificada o no, cuándo lo pidió y qué pasa al aceptar. Fuera: quién invitó, comunidades en común y acciones en lote. |
| 123 | Moderación | Falta una parte | Hay denuncia de mensajes (090); falta la cola de moderación de la comunidad. |
| 124 | Mensajes de un canal | **Integrado** (ola 44) | Canal como título, comunidad y miembros debajo, cuadro «Mensaje en #canal». Fuera: hilos con recuento de respuestas. |
| 125 | Comunidad en escritorio | Falta una parte | (Ola 45: revisado.) Para el escritorio del tablero faltan: la lista de canales con su último mensaje y no leídos (hoy son pestañas), la columna derecha con la administración y «Normas» (las comunidades no tienen normas en el modelo). Lo demás (canal abierto, cuadro, fijados) ya está desde la ola 44. |
| 126 | Unirse con una invitación | Solo diseño | Invitaciones (`app/join/[code]`, `app/api/chat/communities/join`). |
| 127 | Publicaciones de un canal | **Integrado** (ola 44) | Hora en el idioma de la persona. Fuera: comentarios y guardar. |
| 128 | Perfil de un miembro | **Integrado** (ola 43) | `MemberSheet`: título con la comunidad, el rol como fila, «Enviar un mensaje privado» como acción principal con la nota de Solicitudes; Pagar, Añadir y Copiar se quedan. Fuera: @usuario, comunidades en común y silenciar 24 h. |
| 129 | Estadísticas para la administración | Solo diseño | `CommunityAnalytics` + `lib/communities/analytics.ts`. |
| 130 | Crear un canal | **Integrado** (ola 41) | Gestionar › Canales (`CommunityManage`): «Nuevo canal», nombre y «Crear el canal»; progreso sin bucle. Fuera: «Para qué es» (ninguna pantalla muestra la descripción) y «Quién escribe» (sin permisos por canal). |
| 131 | Crear una comunidad: primeros canales | **Integrado** (ola 41) | `CreateCommunitySheet`, paso 2 de 2: #general (el canal que crea el servidor), mensaje de bienvenida y «Crear «nombre»». Fuera: elegir canales sugeridos al crear y «Solo administración» (función propuesta). |
| 132 | Archivos de la comunidad | Solo diseño | `CommunityMediaSheet`. |
| 133 | Invitación caducada | Solo diseño | Caducidad de invitaciones en `app/api/chat/communities/join`. |
| 134 | Solicitud de entrada enviada | **Integrado** (ola 41) | `JoinRequestSentSheet` en lugar del aviso, desde la pestaña Comunidades y desde el enlace de invitación. Fuera: «Te avisaremos aquí» (no hay aviso al aprobar) y «Retirar la solicitud» (no hay ruta). |
| 135 | Normas de la comunidad | Función nueva | No existen normas de la comunidad. |
| 137 | Modo lento activo | Solo diseño | Modo lento (`lib/communities/settings.ts`). |
| 138 | Comunidad antigua en solo lectura | Solo diseño | Decidido (16-12): nada se borra; el tablero sin fecha de borrado. Comunidades antiguas en solo lectura: `lib/communities/legacy.ts`. |
| 139 | Transferir la propiedad | Función nueva | No existe transferir la propiedad. |
| 140 | Encuesta en un canal | **Integrado** (ola 45) | Dice que no es anónima; resultados en gris. Fuera: fecha de cierre. |
| 141 | Moderación: denuncias resueltas | Función nueva | No hay historial de denuncias resueltas. |
| 142 | Invitaciones a comunidades recibidas | Función nueva | No hay bandeja de invitaciones a comunidades recibidas. |
| 143 | Permisos de un rol | **Integrado** (ola 43) | Solo lectura en Gestionar › Miembros: `ROLE_ABILITIES` en `lib/communities/roles.ts`, cada permiso atado a su comprobación del servidor. Fuera: permisos editables por rol y «Guardar» (los roles son fijos; sería función nueva). Corregido: borrar la comunidad era posible para un administrador en `DELETE /api/chat/communities/:id`. |
| 144 | Canal archivado | Función nueva | No existe archivar un canal. |
| 145 | Anuncio fijado | **Integrado** (ola 44) | Título de la publicación fijada en la barra. Fuera: quién la fijó, exportar al calendario y comentarios. |
| 146 | Silenciar una comunidad | Función nueva | No existe silenciar una comunidad entera. |

### Historias

| N.º | Pantalla | Qué es | Qué falta exactamente |
|---|---|---|---|
| 147 | Ver una historia | Solo diseño | `StoryViewer`. |
| 148 | Crear una historia | **Integrado** (ola 26) | Compositor con la estructura del tablero: «Nueva historia», el texto y su contador con tokens ld, quién la verá como una fila que abre 149 y una sola acción principal «Publicar 24 horas». `test/unit/chat/story-boards-148-153.test.ts`. |
| 149 | Quién ve tu historia | **Integrado** (ola 26) | Paso propio dentro de la hoja (Hecho o Escape vuelven): mis contactos o una lista que eliges, con búsqueda; es lo que acepta `normalizeAudience`. Omitido (no existe en la API): «Mis contactos, salvo…», «Permitir respuestas» y avisar de capturas. |
| 150 | Vistas de tu historia | Solo diseño | Vistas (`/api/chat/stories/[id]/views`). Texto corregido: no se ha encontrado relación con las confirmaciones de lectura. |
| 151 | Respuesta a una historia | Función nueva | No existe responder a una historia. |
| 152 | Crear una historia con foto | **Integrado** (ola 26) | Vista previa en una ld-card y nota: la foto (o el vídeo) se guarda en nuestro servidor, cifrada en reposo, y deja de estar disponible a las 24 horas (`TTL_MS` de `app/api/chat/stories/media`; después responde 404). No se promete borrado de metadatos. |
| 153 | Historia caducada | **Integrado** (ola 26) | `StoryViewer` con `isExpired` (`lib/chat/story-expiry.ts`): pasadas las 24 h no carga el medio (respondería 404) y muestra «Esta historia ya no está», por qué y Cerrar; sin responder ni vistas. «Volver al chat» del tablero es Cerrar: el visor se abre desde Historias. |
| 154 | Historias archivadas | Función nueva | No existe archivo de historias. |
| 155 | Lista de quién puede ver | Solo diseño | Lista de quién puede ver = audiencia de la API. |
| 156 | Silenciar las historias de alguien | Función nueva | **Integrado** (ola 64), con la ficha `docs/plan/fichas/156-silenciar-historias.md`: Opciones en el visor de las historias de otra persona; silenciada, sale de la fila «Historias» y pasa a «Historias silenciadas» en la pestaña. Marca `storymute:` solo entre tus dispositivos; el servidor no ve nada nuevo. Quedó fuera: nada del tablero; se añade la sección «Historias silenciadas» para poder volver a activarlas. |
| 157 | Historias en escritorio | **Integrado** (ola 39) | `StoryViewer` desde 1024 px: marco de 420 × 760 en el centro, Anterior y Siguiente visibles a los lados, `h1` oculto; sin el degradado azul. «Responder a Sara» es «Responder en el chat» (147); responder a la historia sigue siendo 151 (función nueva). Tablero corregido. |
| 158 | Respuestas a tu historia | Función nueva | Depende de responder a historias (151). |

### Llamadas

| N.º | Pantalla | Qué es | Qué falta exactamente |
|---|---|---|---|
| 159 | Diagnóstico de llamada | Bloqueado | Bloqueado por decisión. |
| 161 | Llamada entrante | Solo diseño | `CallScreens` (entrante). |
| 162 | Videollamada | Solo diseño | **Integrado (ola 42)** en la pantalla de llamada de `LedgerChatV2` y `SelfView`. Fuera: Cambiar de cámara y Compartir pantalla en la fila de botones (siguen en la imagen pequeña y en Más; compartir pantalla solo en ordenador). Pendiente de captura: la videollamada no tiene harness. |
| 163 | Llamada de grupo | Función nueva | No hay llamadas de grupo: `app/api/call/room*` y `/api/call/token` están retiradas (`lib/security/retiredRoutes.ts`, 410) y `GroupCallBubble` dice que no existen. Ficha `docs/plan/fichas/163-llamada-de-grupo.md` (propuesta; va con 172). |
| 164 | Llamada que no conecta | Falta una parte | **Integrado (ola 53)**: la llamada contestada que no encuentra camino de red se cierra en una hoja (`CallFailedSheet`, `lib/calls/connect-failure.ts`) con lo que pasó, «Llamar otra vez» y «Escribir»; el aviso queda solo si no hay a quién volver a llamar. Fuera: «no ha recibido la llamada» (la llamada se contestó), el nombre del relay y «12 s sin respuesta» (el código no los sabe), y elegir otro relay (209, función nueva). Captura revisada. |
| 165 | Ajustes de llamadas | Solo diseño | **Integrado (ola 42)** en Ajustes › Llamadas. Fuera: «Quién puede llamarte», el nombre del relay, Ahorro de datos y micrófono/sonido como ajustes fijos (solo existen durante la llamada, en Más › Ajustes de llamada). |
| 166 | Programar una llamada | Solo diseño | **Integrado (ola 46)** en `ScheduleMeetingSheet`. Fuera: «Crear un enlace» (178, función nueva) y «Avisar 10 min antes» (no existe aviso; el botón Unirme se enciende diez minutos antes y la nota lo dice). |
| 167 | Llamando | Solo diseño | `CallScreens` (saliente). |
| 168 | Llamada minimizada | Solo diseño | **Integrado (ola 50)** en la isla: dice «Llamada con …» y la hora, sin palpitar, y abierta tiene «Volver» con icono (`components/activities/presentations.tsx`). Decidido en esta ola: sí, en palabras (NORMA: estado con icono y palabra). Fuera: la llamada de grupo del tablero (163); tablero corregido a una llamada entre dos. |
| 169 | Tarjeta de reunión en el chat | Solo diseño | `MeetingCard`. |
| 170 | Videollamada en escritorio | Solo diseño | **Integrado (ola 50)**: desde 1024 px el vídeo de la otra persona es un recuadro con su nombre entre la barra y el dock, que ya no se ocultan (`LedgerChatV2` + `CallChrome`). Fuera: la columna fija de 260 px (se queda la imagen propia arrastrable, dentro del recuadro) y «Personas» (172, función nueva). |
| 171 | Compartir pantalla | Solo diseño | **Integrado (ola 46)** con `ScreenShareBar` (`CallChrome`). Fuera: el nombre de la ventana compartida y «las notificaciones se ocultan». Las miniaturas de grupo son de 172 (función nueva). |
| 172 | Llamada de grupo en escritorio | Función nueva | Como 163 (ola 42): no hay llamadas de grupo. Ficha `docs/plan/fichas/163-llamada-de-grupo.md` (propuesta). |
| 173 | Sala de espera de una reunión | Función nueva | No existe sala de espera. |
| 174 | Permisos de cámara y micrófono | Solo diseño | Permisos denegados. |
| 175 | Llamada en espera | Función nueva | No existe llamada en espera. |
| 176 | Calidad baja | Solo diseño | **Integrado (ola 42)** en `AudioCallStage`. Fuera: «Hemos bajado la calidad» (en voz el código no la baja), las cifras, «Tu red» y «Ver diagnóstico». |
| 177 | Llamada terminada: resumen | Solo diseño | **Integrado (ola 46)**: el resumen se abre desde la llamada terminada del chat (`CallSummarySheet`, `callSummaryOf`). Fuera: calidad, ruta y datos usados (el código no los guarda al colgar). No se abre solo al colgar: al colgar sigue el aviso «Llamada finalizada», sin pantalla nueva en medio. |
| 178 | Unirse a una llamada por enlace | Función nueva | No existe unirse a una llamada por enlace. |
| 179 | Rechazar con un mensaje | Función nueva | No existe rechazar con un mensaje. |
| 180 | Ajustes de vídeo | Falta una parte | **Integrado (ola 53)** en Ajustes › Llamadas: calidad del vídeo (HD o ahorro de datos), empezar las videollamadas con la cámara apagada y reducir el ruido de fondo, con `call_data_saver`, `call_camera_off` y `call_noise_suppression` en `lib/settings/schema.ts` (los valores por defecto son lo de antes) y aplicados al empezar la llamada (`lib/calls/start-prefs.ts`, `LedgerChatV2`). Fuera: «Automática» (HD ya se adapta), la cámara por defecto (se gira en la llamada) y «En este dispositivo» (se sincronizan). |
| 181 | Relay lento durante la llamada | Solo diseño | Decidido (16-12): sin cifras; «Relay lento» con icono y palabra, como 176. |

### Contactos y solicitudes

| N.º | Pantalla | Qué es | Qué falta exactamente |
|---|---|---|---|
| 182 | Bandeja de solicitudes | Base lista | Base lista: cerrar sobre la hoja común (`ContactRequestsPanel`). |
| 183 | Detalle de una solicitud | Base lista | Base lista: cerrar sobre la hoja común. |
| 184 | Añadir un contacto | **Integrado** (ola 28) | `LedgerChatUserSearch` con la estructura del tablero: filas de una ld-card, verificación con icono y palabra, «Otras formas» (escáner y tu código). La nota dice lo que hace `/api/chat/users/search` (coincidencia por el principio); se omite «no hay directorio que se pueda recorrer» porque otras rutas listan cuentas. Test: `test/unit/chat/contact-boards-184-185-191-192.test.ts`. Sin captura. |
| 185 | Código de contacto | **Integrado** (ola 28) | `ProfileSharePanel`: la tarjeta protegida sin cambios; enlace, acciones y restablecer como ld-cards, restablecer con `ConfirmDialog`, carga sin pulso. Se conserva el texto del código («puede abrir un chat contigo»): abrir el enlace inicia el chat y te envía una solicitud. Sin captura. |
| 186 | Primer chat tras aceptar | Base lista | Base lista: cerrar sobre la hoja común. |
| 187 | Solicitudes filtradas | Base lista | Base lista. Texto corregido: son los primeros mensajes que retiene el escudo de privacidad (`lib/g8/quarantine.ts`), guardados solo en este dispositivo. |
| 188 | Lista de contactos | **Integrado** (ola 47) | `ContactsList` (`components/chat/list/ContactsList.tsx`, `lib/chat/contacts-list.ts`) en la pestaña Contactos de `LedgerChatV2`: cuántos, «Verificados» (nombre verificado y marca dorada) y «Sin verificar», de la A a la Z. Fuera: la búsqueda (la pestaña no busca), el @usuario (un contacto guardado no lo tiene) y «Cuenta de 3 días» (091). Tablero corregido. Harness `/chat?e2e=chatlist&state=contacts`. `test/unit/chat/contacts-account-boards-188-200-202-212.test.ts`. |
| 189 | Solicitud enviada, pendiente | Solo diseño | Solicitud pendiente. |
| 190 | Solicitud rechazada | Solo diseño | Texto corregido: no hay plazo para volver a pedir; solo un límite de frecuencia. |
| 191 | Perfil público web | **Integrado** (ola 28) | `app/u/page.tsx` con ld-card y un h1. Omitidos nombre, foto y verificada: la página no consulta al servidor; el chat busca el enlace tras entrar. Sin captura. |
| 192 | Compartir tu perfil | **Integrado** (ola 28) | Mismo panel que 185. Omitido «Perfil público activado»: no existe ese interruptor (sí restablecer el enlace). Sin captura. |
| 193 | Editar un contacto | **Integrado** (ola 52) | Comprobado con un test: `saveLocalContact` escribe solo en este navegador y en la clave `contact:<dirección>` de la sincronización entre tus dispositivos (dentro de tu grupo de XMTP, cifrada); nada va a nuestro servidor ni a la persona. La hoja antigua decía «se queda en este dispositivo»: corregido. Con una persona verificada se ve el nombre de su documento, y la hoja lo dice. Fuera: la «Nota privada», que la app no guarda. |
| 195 | Denunciar una cuenta | Falta una parte (tiendas, B3) | Hecho: Información del contacto › Denunciar la cuenta, con bloquear a la vez (`ReportMessageSheet` en modo cuenta, `kind: "account"` en `/api/moderation/report`, una denuncia por persona). Falta del tablero: los motivos «Se hace pasar por otra persona» y «Estafa o inversión falsa», el campo de detalles (necesita una columna nueva) y el plazo de respuesta, que decide Stefan (D6). |
| 196 | Contactos en común | Función nueva | No existen contactos en común. |
| 197 | Por qué no importamos tu agenda | Solo diseño | Cierto: no se importa la agenda. |
| 198 | Invitar a quien no usa Ledger Chat | Solo diseño | Compartir texto con otra app. |

### Ajustes

| N.º | Pantalla | Qué es | Qué falta exactamente |
|---|---|---|---|
| 200 | Cuenta y perfil | **Integrado** (ola 47) | Tarjeta del perfil en `LedgerSettingsFull` (`profileCardBody`; `LedgerChatProfile` es la ficha de otra persona): «Cambiar foto» en palabras, «Nombre» y «Sobre ti» con etiqueta y «Editar» siempre visible (antes solo con el ratón encima), «Persona verificada» con icono y palabra. Nota del tablero corregida a lo que dice el código (te ven quienes te escriben, tus contactos y tus grupos). |
| 201 | Nombre de usuario y enlace | **Integrado** (ola 24) | `UsernameEditor` con la estructura del tablero: el nombre en una tarjeta ld con su estado como icono y palabra (sin animación), las reglas reales (de 3 a 32 caracteres), qué pasa al cambiarlo y una acción principal. Corregido: «@x is taken» y «@x is available» se quedaban en inglés, y 8 textos de error del nombre no tenían traducción. El tablero dice que el enlace es `ledgerchat.org/@nombre` y que deja de funcionar al cambiar el nombre: en el código el enlace lleva un token aleatorio y sigue funcionando (`PUT /api/chat/username` solo cambia el nombre). Copiar enlace y QR siguen en Compartir (192). `test/unit/settings/username-board-201.test.ts`. |
| 202 | Seguridad | **Integrado** (ola 47) | Pestaña Seguridad de `LedgerSettingsFull` (`SecurityCenter` es de la wallet, protegida): bloqueo con PIN donde existe, «En este dispositivo» con «Privacidad de pantalla» (`anti_screenshot`) y «Actividad › Últimos accesos» (212). Fuera: lista de llaves de acceso, «Quitar», «Bloquear tras» y Face ID (la app pide un PIN). Tablero corregido y marcado [FUNCIÓN PROPUESTA]. |
| 203 | Almacenamiento y datos | Solo diseño | Almacenamiento. |
| 204 | Idioma | Solo diseño | Idioma (es, ru, de, zh). |
| 205 | Chats y mensajes temporales | Solo diseño | Mensajes temporales. |
| 206 | Bloqueados | Solo diseño | Bloqueados. |
| 207 | Privacidad granular | Solo diseño | Decidido (16-12): sin plazo de la IP publicado; el texto dice que aún no está publicado (lo que ya dice la app). |
| 208 | Notificaciones | **Integrado** (ola 24) | Ajustes › Notificaciones con la estructura del tablero: este dispositivo con icono y palabra y su única acción (`lib/push/pushStatus.ts`), «Qué se ve en el aviso» como grupo de radio sobre `hide_notification_content`, y los interruptores. La página `app/settings/notifications` (ajustes que no se guardaban y una promesa falsa de cifrado) redirige a Ajustes. Corregido de paso: el aviso push enviaba el texto del mensaje a nuestro servidor aunque las vistas previas estuvieran desactivadas (`pushRelayText`). Omitido (no existe): prueba de aviso, hora del último aviso, «solo el nombre», horas de silencio, excepciones (217). `test/unit/settings/notifications-board-208.test.ts`, `test/unit/privacy/push-relay-text.test.ts`. |
| 209 | Ledger Relay propio | Función nueva | Revisado en la ola 48: no se puede elegir relay; el de las llamadas es el TURN del operador (`/api/calls/ice`) y `webrtc_ip_masking` obliga a usarlo. Los avisos no pasan por el relay. La huella no se puede comprobar desde una página web. Ficha `docs/plan/fichas/209-relay-propio.md` (Propuesta). |
| 210 | Ajustes en escritorio | **Integrado** (ola 49) | `LedgerSettingsFull` en dos paneles: la sección abierta como título de página a la izquierda (`ld-display`), margen de 32 px. Fuera: «Quién puede escribirte» y «Vistas previas de enlaces», que Privacidad no tiene (tablero corregido). Pendiente de captura. |
| 211 | Diagnóstico de mensajería | Solo diseño | `MessagingStatusPanel`. |
| 212 | Últimos accesos | **Integrado** (ola 47) | `LastAccessPanel` (`lib/link/last-access.ts`) desde Seguridad › Actividad: este dispositivo «Ahora» y cada ordenador vinculado por `lastSeenAt`, que solo cambia cuando el ordenador abre Dispositivos vinculados o pide una firma (la nota lo dice). Solo lectura; desvincular sigue en Dispositivos vinculados. Fuera: con qué llave entró cada uno. |
| 213 | Añadir una llave de acceso | **Integrado** (ola 48) | `BackupPasskeyCard` con tokens: «Paso N de 3», la nota de dónde conviene guardarla, el error con icono y la espera como palabra. Los tres pasos no cambian. Fuera: elegir en la app dónde se guarda (lo elige el navegador) y «por si pierdes la otra». Pendiente de captura. |
| 214 | Bloqueo de la app | Falta una parte | Existe el bloqueo con PIN al abrir el chat (`biometric_lock`, «Ask for your PIN before the chat opens»); falta hacerlo con cara o huella (passkey). |
| 215 | Liberar espacio | **Integrado** (ola 24) | Hojas «Clear cache» y «Manage media» con la estructura del tablero: qué se borra (filas ld-row con tamaño cuando el navegador lo da), qué se conserva y una acción de peligro que no es la principal. Omitido: el reparto por chat del tablero (no se mide). `test/unit/settings/free-space-board-215.test.ts`. |
| 216 | Exportar un chat | Función nueva | No existe exportar un solo chat (sí la copia completa del historial). |
| 217 | Excepciones de notificaciones | Función nueva | No existen excepciones de notificaciones por chat. |
| 218 | Nodo de Aztec | **Integrado** (ola 30) | `NodeChoiceSheet`: nodo público o propio como grupo de radio, la dirección solo con «Uno propio», la red y el nodo en uso, qué ve el nodo y una acción que sigue a la elección (`nodeChoiceAction`). El motivo por el que se rechaza una dirección ya se traduce. Tablero corregido: el nodo predeterminado es el público de la red, no «el de Ledger Chat»; no se comprueba al guardar sino al abrir la wallet («Usar este nodo», no «Comprobar y guardar»), y lo que garantiza el código es que un nodo elegido nunca se sustituye por nuestro relay. |
| 219 | Cookies y consentimiento | Falta una parte | Revisado en la ola 48: `CookieProvider` guarda `showBanner`, pero ningún componente dibuja el aviso. Falta el aviso, un inventario de las cookies reales y el texto con el abogado (OD-8). |
| 220 | Lo que ve nuestro servidor | **Integrado** (ola 48) | `ServerSeesPanel` desde Quién ve qué, con la lista en `lib/privacy/server-sees.ts` (cada fila con sus archivos). Fuera: «Nunca» (vía de respaldo del servidor), los importes de los pagos (revisión aparte), el [PLAZO] de la IP (207) y «Novedades» (048). Pendiente de captura. |
| 221 | Accesibilidad | Falta una parte | Reducir movimiento sigue al sistema; más contraste y subtítulos de notas de voz no existen. Texto corregido. |
| 222 | Uso de datos | Función nueva | No existe el contador de uso de datos. |
| 223 | Sobre Ledger Chat | Solo diseño | Falta un número de versión real: `package.json` dice 1.0.0. |
| 224 | Licencias de código abierto | Función nueva | No hay página de licencias generada desde las dependencias. |

### Apariencia

| N.º | Pantalla | Qué es | Qué falta exactamente |
|---|---|---|---|
| 225 | Tema | **Integrado** (ola 25) | `ThemePickerSheet` con piezas ld, anillo de tinta y marca de 24 px en el elegido, y una línea que dice qué es el tema elegido (`chatThemeHint`). Se quedan los 40 temas. Sin «Sistema», «Reducir movimiento» ni «Más contraste»: no existen. |
| 226 | Tamaño del texto | Solo diseño | `text_size` en `lib/settings/schema.ts`. |
| 227 | Fondo de los chats | Solo diseño | `WallpaperPickerSheet`. |
| 228 | Burbujas y densidad | **Integrado** (ola 52) | Densidad Cómoda (la de hoy, valor `compact`) y Compacta (`dense`) en la pestaña Burbujas del estudio de apariencia. Compacta aprieta las burbujas de texto y el espacio entre mensajes; las reglas `ui-dense` de `app/globals.css`, que encogían todos los `.p-4` de la app (wallet incluida) por debajo de 44 px, ya no salen de la conversación. Fuera: «Agrupar mensajes seguidos», «Mostrar la hora en cada mensaje» y «Fotos de perfil en grupos», que no existen (tablero corregido). |
| 229 | Icono de la app | Función nueva | Necesita app nativa. |
| 230 | Tema oscuro, vista | Falta una parte | Revisado en la ola 49: los temas oscuros (`lib/chat/themes.ts`) solo tiñen el lienzo, las burbujas, la hora y la marca de leído; la cabecera y el cuadro de escribir siguen en el tema claro, y el tablero los dibuja oscuros. Los tokens `--ld-*` oscuros de `app/ledger-ds.css` cuelgan de `data-chat-theme="dark"`, un id que ningún tema tiene, así que nunca se aplican. Falta decidir y hacer la cabecera y el cuadro de escribir oscuros con los temas oscuros. |
| 231 | Tema oscuro en escritorio | **Integrado** (ola 25) | Diálogo centrado con vista previa (ya existía) y nota bajo los temas oscuros: mismo contraste mínimo, 4,5:1 para el texto (lo comprueba `theme-contrast.test.ts`). Sin «Sistema». |
| 232 | Más contraste | Función nueva | No existe el modo de más contraste. |
| 233 | Texto al 200 % | **Integrado** (ola 49) | Con el navegador al 200 %, en Ajustes nada se corta: el título de la cabecera y el valor de cada fila se parten en líneas y la fila crece (`LedgerSettingsFull`, `ProfileHeaderCard`). `text_size` no llega al 200 % (solo el texto de los chats, hasta 18 px). Pendiente de captura. |
| 234 | Emoji del sistema o de la app | Función nueva | No existen emoji propios. Tablero marcado [FUNCIÓN PROPUESTA]. |
| 235 | Tamaño del texto en escritorio | **Integrado** (ola 25) | La hoja de 226 en escritorio, con la nota de Ctrl + / Ctrl − (⌘ en Mac) solo desde `md`. Cinco tamaños, no los cuatro del tablero (NORMA §1.6). |

### Wallet y pagos

Nada pendiente (protegidas o integradas).

### Sistema

| N.º | Pantalla | Qué es | Qué falta exactamente |
|---|---|---|---|
| 281 | Estado del servicio | Solo diseño | `StatusBoard`. |
| 282 | Ayuda y reporte de problemas | Función nueva | No existe enviar un problema con datos técnicos. |
| 283 | Estado del servicio en la web | Solo diseño | `StatusBoard` en la web. |
| 284 | Incidente: detalle | **Integrado** (ola 29) | Cada incidencia de `StatusBoard` se abre al tocarla con lo que significa y las comprobaciones de ese día (`incidentChecks`). Fuera del tablero «Actualizaciones» y «Avisarme cuando se resuelva»: no existen. Test: `test/unit/status/status-boards-284-287-296.test.ts`. Sin captura. |
| 287 | Aviso de actualización | **Integrado** (ola 29) | El aviso estaba en `components/ui/GlobalErrorBoundary.tsx` («New version deployed»), no en `public/sw.js`, que se actualiza solo. Ahora es `UpdateNotice`, con las piezas ld-*. Fuera del tablero «Incluye arreglos de seguridad», «no se pierde nada» y «Luego». Test: `test/unit/status/status-boards-284-287-296.test.ts`. Sin captura. |
| 288 | Artículo de ayuda | Función nueva | No hay artículos de ayuda dentro de la app. |
| 289 | Problema enviado | Función nueva | Depende de 282. |
| 290 | Notificación del sistema: mensaje | Función nueva (ola 29) | Notificaciones push en `public/sw.js`. El mapa decía «nueva». Ola 24: el push ya no lleva el texto si las vistas previas están desactivadas, ni sale con No molestar, chat silenciado o avisos desactivados (`pushRelayText`); falta la pantalla. Ola 29: no es solo diseño. El tablero muestra el remitente sin el texto («Solo el nombre»), opción que no existe: hoy el aviso dice «New message» o lleva el texto. Añadirla haría pasar el nombre por nuestro servidor y el servicio push: necesita ficha. |
| 291 | Notificación del sistema: llamada | Falta una parte | Hay avisos de llamada en la app (`components/activities`); falta la notificación del sistema de llamada entrante. |
| 292 | Aviso dentro de la app | Función nueva | No existe el aviso dentro de la app de un mensaje de otro chat. |
| 293 | Instalar la app | Solo diseño | `PWAInstallBanner`. El mapa decía «nueva». |
| 295 | Riesgos de la beta | Solo diseño | `AlphaRiskAck`. |
| 296 | Red de Aztec lenta | **Integrado** (ola 29) | Tarjeta en `StatusBoard` cuando no llega un bloque nuevo en más de 10 min, con los minutos medidos (`slowBlockMinutes`, misma regla que el servidor con `blockState`). No va en la wallet (protegida). Fuera «[MINUTOS] en confirmar» y «tu pago no se pierde»: no se miden. Test: `test/unit/status/status-boards-284-287-296.test.ts`. Sin captura. |
| 298 | Navegación privada detectada | Función nueva | No se detecta la navegación privada. |

## Orden recomendado

1. **Solo diseño** primero, por áreas y sobre los mismos harness que ya se usan (`components/chat/e2e`), con su captura y su test, como las integradas.
2. **Falta una parte**: cada una es una tarea pequeña con su test.
3. **Función nueva** solo con su diseño de datos y API aprobado; muchas tocan privacidad (denuncias, contactos en común, exportar un chat) y deben pasar por PROTOCOLO_MAESTRO §8.
4. Las **decisiones** no se integran hasta que Stefan decida.
5. La wallet y el ID card siguen protegidos.

## Cómo se ha verificado

- Estado y destinos: `docs/design/INTEGRATION_MAP.md` en `main` (4d607f2). Se comprobó que existe cada ruta del mapa.
- Funciones: búsqueda en `app`, `components` y `lib` de cada función que pinta un diseño, revisando a mano los casos dudosos (por ejemplo, el «mosaico» es la prueba humana G8 y no solo el avatar).
- Afirmaciones: las 173 explicaciones de los tableros pendientes, contrastadas una a una con el código. Se corrigieron 20.
- Lienzo regenerado y verificado con `docs/design/canvas/verify/run.py`: 0 hallazgos sin explicar.
- No verificado: que las 40 integradas se vean bien en producción (no hay capturas en el repositorio) ni nada que dependa del servidor desplegado.
