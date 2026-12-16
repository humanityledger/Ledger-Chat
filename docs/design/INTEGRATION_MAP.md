# Mapa de integración de los diseños de Ledger Chat

13 de diciembre de 2026. Cada diseño del lienzo «Ledger Chat» (Claude Design) y el componente o la ruta del repositorio que sustituye o amplía. Cubre los 300 diseños del catálogo; la norma está en `docs/design/NORMA.md` y los componentes base en `components/ledger-ds`.

**14 de diciembre de 2026, decisiones de Stefan:** (1) la wallet privada, con sus animaciones, y el ID card dorado de persona verificada no cambian (`test/unit/design/protected-surfaces.test.ts`); (2) se mantiene el **liquid glass**: los diseños dan la estructura de cada pantalla y las piezas `ld-*` llevan los materiales de cristal de `app/glassmorphism.css` (`test/unit/design/liquid-glass-ds.test.ts`). El dock flotante (Chats | Llamadas | Historias + orbe de Comunidades) y el compositor de cristal se quedan; el 058 no sustituye al dock.

**15 de diciembre de 2026, ola 38 (medios y notas, ola 39 del plan):** integradas 067 (visor de fotos) y 075 (notas privadas): 112 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main`. 086 (cámara) pasa a función nueva: la cámara es la del sistema; ficha `docs/plan/fichas/086-camara-en-la-app.md`. Corregidos de paso dos textos que el código no respaldaba: notas privadas decía «nunca se envían a ningún sitio» (llegan cifradas a tus otros dispositivos) y vaciar las notas decía «en este dispositivo» (se vacían en todos los tuyos).

**16 de diciembre de 2026, ola 48 (seguridad y servidor, ola 51 del plan):** integradas 213 (llave de acceso de respaldo) y 220 (lo que ve nuestro servidor). 209 (relay propio) es función nueva: solo su ficha. 219 (cookies) no tiene aviso que vestir. 160 filas en «Integrado» según `scripts/design/map-status.py`.
**16 de diciembre de 2026, ola 47 (contactos y cuenta, ola 50 del plan):** integradas 188 (lista de contactos), 200 (cuenta y perfil), 202 (seguridad) y 212 (últimos accesos). Rutas del mapa corregidas para 188 y 200. 158 filas en «Integrado» según `scripts/design/map-status.py`.
**16 de diciembre de 2026, ola 46 (llamadas: programar, compartir pantalla y resumen):** integradas 166 (programar una llamada), 171 (compartir pantalla) y 177 (resumen de una llamada terminada, desde el chat); 180 pasa a «Falta una parte». 154 filas en «Integrado» según `scripts/design/map-status.py`.
**16 de diciembre de 2026, ola 45 (entrar en una comunidad y encuestas):** integradas 122 (solicitudes de entrada) y 140 (encuesta en un canal, que no es anónima); 125 pasa a «Falta una parte». 151 filas en «Integrado» según `scripts/design/map-status.py`.
**16 de diciembre de 2026, ola 44 (dentro de un canal):** integradas 124 (el canal como título y el cuadro «Mensaje en #canal»), 127 (publicaciones, con la hora en el idioma de la persona) y 145 (la barra de fijados con el título propio). De paso: la expresión de menciones de `lib/communities/daily.ts` ya no usa lookbehind. 149 filas en «Integrado» según `scripts/design/map-status.py`.
**16 de diciembre de 2026, decisiones del bloque D (delegadas por Stefan):** retiradas 003, 016, 017, 018, 005, 006, 058, 104, 105, 113 y 159; 229 fuera de la web; 138, 181 y 207 pasan a solo diseño; 021 espera la firma del abogado. Detalle en `docs/plan/DECISIONES_2026-12-16.md`. 139 filas en «Integrado» según `scripts/design/map-status.py`.

**16 de diciembre de 2026, ola 43 (gestionar una comunidad, ola 43 del plan):** integradas 120 (ajustes de la comunidad), 121 (miembros y roles), 128 (perfil de un miembro) y 143 (qué puede hacer cada rol): 146 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main` ce8658f (ya con las decisiones del bloque D). 143 es de solo lectura porque los roles son fijos. Corregido de paso: un administrador podía borrar la comunidad por `DELETE /api/chat/communities/:id`; ahora solo la propietaria, como en el resto del código.

**16 de diciembre de 2026, ola 42 (llamadas, olas 46 y 48 del plan):** integradas 162 (videollamada), 165 (ajustes de llamadas) y 176 (calidad baja): 142 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main` 4207f22. 163 (llamada de grupo) es función nueva: ficha `docs/plan/fichas/163-llamada-de-grupo.md`, propuesta. 164 (llamada que no conecta) pasa a «Falta una parte» y 168 (llamada minimizada) se queda en «Diseñado»: ver `PENDIENTE_2026-12-14.md`.

Estados añadidos: **Protegido** (la pantalla es la wallet o el ID card: no se toca su aspecto), **Bloqueado por decisión** (005/006 entrar con wallet, 058 barra inferior: se queda el dock, 104/105 crear grupo desde el chat, 159/181 cifra de latencia).

**16 de diciembre de 2026, ola 40 (grupos, ola 41 del plan):** integradas 106 (detalles del grupo) y 107 (conversación de grupo en escritorio): 112 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main`. 108 (añadir personas) resultó ser función nueva: solo su ficha. Corregido de paso: la información de un grupo mostraba su id como «Dirección de la wallet» y ofrecía verificar un número de seguridad que solo existe entre dos personas.
**15 de diciembre de 2026, ola 36 (búsqueda y escritorio):** integradas 041 (lista de chats en escritorio, sin chat abierto) y 061 (la tercera columna de la conversación): 112 filas en «Integrado» según `scripts/design/map-status.py` en esta rama sobre `main` (sin las olas 32 a 35, abiertas). 045 y 046 son función nueva: ficha propuesta en `docs/plan/fichas/045-busqueda-local.md`, sin código hasta que Stefan la apruebe.
**15 de diciembre de 2026, ola 35 (dispositivos y lista):** integradas 039 (qué se trae a un dispositivo nuevo), 044 (chats archivados) y 053 (chats silenciados): 113 filas en «Integrado» según `scripts/design/map-status.py` en esta rama sobre `main` (sin las olas 32 a 34, abiertas). 049 y 054 no entran: ver `PENDIENTE_2026-12-14.md`.
**15 de diciembre de 2026, ola 34 (recuperación y enlace de dispositivos):** integradas 002 (recuperar la cuenta), 027 (escanear para enlazar) y 028 (aprobar un dispositivo nuevo): 113 filas en «Integrado» según `scripts/design/map-status.py` sobre `main` a33ca21 (119 con las olas 32 y 33, #553 y #554, fusionadas). 015 se queda en «Diseñado» (no hay pantalla tras recuperar) y 037 pasa a función nueva (nadie avisa de un dispositivo enlazado). Ver `PENDIENTE_2026-12-14.md`.
**15 de diciembre de 2026, ola 32 (entrada I):** integradas 001 (bienvenida), 022 (idioma al empezar) y 023 (sesión caducada): 113 filas en «Integrado» según `scripts/design/map-status.py`. 004 no se integró: /connect es más rico que el tablero y su opción de wallet depende de la decisión de 005 y 006. 023 vive en `PinPrompt`, no en `ConnectView`. Ver `PENDIENTE_2026-12-14.md`.
**15 de diciembre de 2026, ola 31 (conversación):** integradas 059 (archivo grande recibido), 102 (vídeo dentro del chat) y 103 (escribiendo y presencia): 110 filas en «Integrado» en el mapa al unir `main` con las olas 28 a 30. 103 quita la animación en bucle de «escribiendo» y traduce la línea de presencia, que salía en inglés en todos los idiomas. Ver `PENDIENTE_2026-12-14.md`.
**15 de diciembre de 2026, ola 37 (un mensaje, ola 38 del plan):** integradas 064 (menú de un mensaje), 065 (emoji, stickers y GIF), 066 (nota de voz) y 101 (sticker en el chat): 114 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main`. Corregido de paso: la búsqueda y las secciones del panel de emoji salían en inglés en todos los idiomas. Quedan fuera «Pausar» y «escuchar antes de enviar» (066), que la grabadora no hace. Ver `PENDIENTE_2026-12-14.md`.
**15 de diciembre de 2026, ola 33 (verificación y beta):** integradas 009 (acceso a la beta), 010 (solicitud de beta enviada) y 019 (verificación completada): 113 filas en «Integrado» según `scripts/design/map-status.py` en esta rama sobre `main` a33ca21 (la ola 32, PR #553, sigue abierta). 007 y 008 no se integraron: están pendientes de decisión de Stefan. 019 vive en la cabecera de Ajustes › Privacidad; la bienvenida tras verificar es `IdentityWelcome`, protegida. Ver `PENDIENTE_2026-12-14.md`.
**14 de diciembre de 2026, ola 28 (contactos):** integradas 184, 185, 191 y 192 (101 integradas en el mapa). 188 (lista de contactos) no se integró: la pestaña Contactos vive dentro de `LedgerChatV2` y merece su propia ola, y su «Cuenta de 3 días» necesita la edad de la cuenta, que la app no guarda (091, función nueva).

**16 de diciembre de 2026, ola 41 (crear una comunidad, ola 42 del plan):** integradas 119 y 131 (crear una comunidad en dos pasos), 130 (nuevo canal) y 134 (solicitud de entrada enviada): 114 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main`. Palabra unificada: «canal» (como dice la app en los cinco idiomas) en lugar de «tema» en los tableros de comunidades (`docs/design/canvas/gen`). Corregido de paso: el progreso al crear un canal era una barra en bucle.

**14 de diciembre de 2026, ola 25 (apariencia):** integradas 225, 231 y 235 (91 integradas en el mapa). 228 no tiene efecto visible (`ui_density` no llega a ninguna burbuja) y 230 es la conversación real en tema oscuro: quedan en «Diseñado». Ver `PENDIENTE_2026-12-14.md`.

**14 de diciembre de 2026, ola 24 (Ajustes):** integradas 201 (nombre de usuario), 208 (notificaciones) y 215 (liberar espacio). Corregido de paso: el aviso push llevaba el texto del mensaje a nuestro servidor aunque las vistas previas estuvieran desactivadas. Recuento del mapa: 88 integradas, 155 diseñadas, 1 con base lista, 45 protegidas, 7 bloqueadas, 2 por decisión y 2 función nueva.

**14 de diciembre de 2026, olas 9 a 15 (PR #521 a #528):** integradas 014, 050, 051, 085, 112, 115, 116, 126, 133, 137, 147, 150, 155, 161, 167, 174, 179, 182, 183, 187, 189, 190, 197, 198, 204, 206 y 223. Corregido: 045/046 son función nueva (no hay búsqueda global) y 007/008 necesitan decisión (otra prueba humana).

**14 de diciembre de 2026, ola 8 (primera parte):** 077 y 092 integradas; ver `docs/design/PENDIENTE_2026-12-14.md` § Integradas en la ola 8.

**14 de diciembre de 2026, verificación contra el código:** qué falta exactamente para cada pantalla pendiente, con su evidencia, en `docs/design/PENDIENTE_2026-12-14.md`.

Los 300 están **diseñados y verificados** en el lienzo (informe en `docs/design/VERIFICACION_2026-12-13.md`). Estados: **Diseñado** (en el lienzo, sin código), **Base lista** (usa `components/ledger-ds`), **Integrado** (en producción con tests). Integrados el 14 dic: 093, 117, 118, 160, 199 (y todas las secciones de Ajustes con las piezas ld-*), 286, 297. Pasada de legibilidad en todas las pantallas no protegidas (grises a 4,5:1 o más, nada por debajo de 12 px). Base lista: la hoja compartida de Solicitudes y Nuevo grupo (182, 183, 186, 187). «nueva» = no hay componente; necesita diseño de datos y de API antes que UI.

**15 de diciembre de 2026, ola 30 (copia del historial y nodo):** integradas 031, 032 y 218 (107 filas en «Integrado» en el mapa al unir `main` con las olas 28 y 29). Los fallos de la copia salían en inglés; ahora se traducen. Tableros 032 y 218 corregidos en `docs/design/canvas/gen`.
**15 de diciembre de 2026, ola 29 (sistema):** integradas 284 (detalle de incidencia), 287 (aviso de actualización) y 296 (red de Aztec lenta): 100 integradas en el mapa de `main` con esta ola. 290 queda en «Diseñado»: su «Solo el nombre» es una función nueva que toca la privacidad.

**14 de diciembre de 2026, ola 26 (historias):** integradas 148, 149, 152 y 153 (95 integradas en el mapa, con la ola 25). 157 (historias en escritorio) no se integró: su «Responder a Sara» es responder a una historia (151, función nueva).

**16 de diciembre de 2026, ola 39 (artículos e historias en escritorio, ola 40 del plan):** integradas 094 (editor de artículos), 095 (lectura de un artículo) y 157 (historias en escritorio): 113 filas en «Integrado» según `scripts/design/map-status.py` con esta ola sobre `main`. Corregido de paso: el editor decía «cifrado de extremo a extremo» también en un canal de comunidad que todavía publica por nuestro servidor, y cerrar justo después de escribir perdía lo último del borrador.

### Entrada y cuenta

| N.º | Diseño | Formato | Archivo del lienzo | Componente o ruta | Estado |
|---|---|---|---|---|---|
| 001 | Bienvenida sin asistencia | Móvil | `Main.dc.html` | `components/chat/LedgerChatOnboarding.tsx` (ola 32: paso 1 con la estructura del tablero, «Paso n de N» en palabras, tres datos en una ld-card y una acción; fuera el verde heredado #20bd5a y el icono que giraba en bucle. Omitidos la comprobación «Disponible» del nombre y el paso de recuperación, que el código no tiene, y «Siempre avisamos antes de enviar dinero»; tablero corregido. OnboardingFlow no se monta en ningún sitio. Pendiente de captura) | Integrado |
| 002 | Recuperar la cuenta | Móvil | `Recuperar.dc.html` | `components/connect/AddThisDevice.tsx` (ola 34: es la misma pantalla que 014, donde el código ofrece las dos vías; se añade «Si algo ha ido mal» con «No tienes ninguna de las dos» y «Cómo funciona la recuperación»; omitida la fila del teléfono robado: desenlazar solo vale para ordenadores enlazados; corregido el tablero: una cuenta nueva se rechaza, una persona tiene una sola cuenta; pendiente de captura: sin harness) | Integrado |
| 003 | Persona verificada sin pasaporte | Móvil | `Verificacion.dc.html` | `components/g8/HumanVerificationCenter.tsx` (decisión delegada de Stefan, 16-12-2026, `docs/plan/DECISIONES_2026-12-16.md`: solo ZKPassport; no hay avales ni cuenta veterana) | Retirado por decisión |
| 004 | Entrar en Ledger Chat | Escritorio | `Connect.dc.html` | `components/connect/ConnectView.tsx` (no integrado en la ola 32: /connect ya es más rico que el tablero, con el material de ZKPassport fijado por `test/unit/connect/connect-design.test.ts`, y el tablero pone «Entrar con una wallet de Ethereum» al mismo nivel que la llave de acceso, que es lo que decide el bloqueo de 005 y 006; necesita decisión de Stefan) | Diseñado |
| 005 | Entrar con una wallet de Ethereum | Móvil | `D005.dc.html` | `components/connect/ConnectView.tsx` (decisión delegada de Stefan, 16-12-2026, `docs/plan/DECISIONES_2026-12-16.md`: la entrada con Ethereum cierra el 31-12-2026, R6) | Retirado por decisión |
| 006 | Firma rechazada en la wallet | Móvil | `D006.dc.html` | `components/connect/ConnectView.tsx` (decisión delegada de Stefan, 16-12-2026, `docs/plan/DECISIONES_2026-12-16.md`: la entrada con Ethereum cierra el 31-12-2026, R6) | Retirado por decisión |
| 007 | Prueba humana del mosaico | Móvil | `Mosaico.dc.html` | `components/connect/HumanGateCard.tsx` (pendiente de decisión de Stefan: el tablero es un mosaico de avatares; `HumanGateCard` es otra prueba: cambiarla no es solo diseño) | Diseñado |
| 008 | Mosaico no superado | Móvil | `D008.dc.html` | `components/connect/HumanGateCard.tsx` (pendiente de decisión de Stefan: como 007) | Diseñado |
| 009 | Acceso a la beta | Escritorio | `BetaAcceso.dc.html` | `components/beta/BetaGateView.tsx` (ola 33: «Qué necesita invitación» con las tres filas del tablero en ld-card y estados con icono y palabra, y la frase de la entrada con Ethereum solo hasta `ETHEREUM_ACCESS_UNTIL`, con `lib/beta/access-summary.ts`; se apaga sola después. Omitida [FECHA DE FIN DE LA BETA], que el código no tiene; tablero corregido. El código de cuatro bloques, el aviso técnico y el pase se quedan: son más ricos que el tablero. Pendiente de captura) | Integrado |
| 010 | Solicitud de beta enviada | Móvil | `D010.dc.html` | `components/beta/BetaRequestForm.tsx` (ola 33: tarjeta con «Enviada · Hoy, hh:mm» y «Plazas · Hasta N», con N = capacidad del servidor, nunca por encima de `MAX_BETA_TESTERS`; «Ir a mis chats» solo si la cuenta puede abrirlos; fuera el oro del círculo. Omitido «Te avisaremos por aquí»: la respuesta llega por correo; tablero corregido. El cuestionario salía en inglés en todos los idiomas: traducido. Pendiente de captura) | Integrado |
| 011 | Abierto en otra pestaña | Escritorio | `OtraPestana.dc.html` | `components/chat/OpenElsewhere.tsx` | Integrado |
| 012 | Dispositivo desconectado | Móvil | `Revocado.dc.html` | `components/chat/RevokedDeviceBanner.tsx` | Integrado |
| 013 | Mantenimiento | Escritorio | `Mantenimiento.dc.html` | `components/status/MaintenanceGate.tsx` | Integrado |
| 014 | Recuperación: llave no encontrada | Móvil | `D014.dc.html` | `components/connect/AddThisDevice.tsx` | Integrado |
| 015 | Recuperación completada | Móvil | `D015.dc.html` | `components/connect/ConnectView.tsx` (no integrada en la ola 34: tras recuperar, la app entra directa en los chats y no hay pantalla intermedia; el avance «Comunidades 3 de 5» necesita la sincronización del primer arranque, 030) | Diseñado |
| 016 | Avales: pedir un aval | Móvil | `D016.dc.html` | `components/g8/HumanVerificationCenter.tsx` (decisión delegada de Stefan, 16-12-2026, `docs/plan/DECISIONES_2026-12-16.md`: solo ZKPassport; no hay avales ni cuenta veterana) | Retirado por decisión |
| 017 | Avales: dar un aval | Móvil | `D017.dc.html` | `components/g8/HumanVerificationCenter.tsx` (decisión delegada de Stefan, 16-12-2026, `docs/plan/DECISIONES_2026-12-16.md`: solo ZKPassport; no hay avales ni cuenta veterana) | Retirado por decisión |
| 018 | Cuenta veterana: comprobando | Móvil | `D018.dc.html` | `components/g8/HumanVerificationCenter.tsx` (decisión delegada de Stefan, 16-12-2026, `docs/plan/DECISIONES_2026-12-16.md`: solo ZKPassport; no hay avales ni cuenta veterana) | Retirado por decisión |
| 019 | Verificación completada | Móvil | `D019.dc.html` | `components/g8/HumanVerificationCenter.tsx` (ola 33: cabecera de Ajustes › Privacidad con la estructura del tablero: «Eres persona verificada», tu avatar y tu nombre con la marca dorada y la palabra, y la nota de lo que no se guarda; «Comprobando tu verificación» mientras responde el servidor. Omitidos «Puedes escribir a quien solo acepta personas verificadas» (no existe ese ajuste), «solo que lo verificaste» (el servidor guarda dos huellas con clave) y «Hecho»; tablero corregido. La bienvenida tras verificar es `IdentityWelcome`, protegida: no se toca. Pendiente de captura) | Integrado |
| 020 | Borrar la cuenta: confirmación | Móvil | `D020.dc.html` | `components/settings/DeleteAccountSheet.tsx`, `app/api/user/account/route.ts`, `lib/account/deletion.ts`, `app/account/delete/page.tsx` | Integrado |
| 021 | Aceptar los términos de la beta | Móvil | `D021.dc.html` | `components/beta/BetaRequestForm.tsx` | Diseñado |
| 022 | Elegir idioma al empezar | Móvil | `D022.dc.html` | `components/i18n/LanguagePicker.tsx` (ola 32: variante `start` en el paso 1 de `LedgerChatOnboarding`; la lista se abre en el sitio, dice que se puede cambiar luego en Ajustes y marca «Traducido por máquina» en ru, de y zh con `lib/i18n/languageHint.ts`; la misma marca en Ajustes. Elegir recarga la página en ese idioma; el «Continuar» del tablero es el «Comenzar configuración» del paso. Pendiente de captura) | Integrado |
| 023 | Sesión caducada | Móvil | `D023.dc.html` | `components/chat/pin/PinPrompt.tsx` (ola 32: la fase sin sesión, tras un 401, es «Volver a iniciar sesión», sin teclado y con una acción a /connect; /connect no sabe por qué llegas. Sin plazo fijo: la cookie dura 7 días y `/api/auth/session-heal` la renueva hasta 30 días desde que entraste; tablero corregido. Pendiente de captura) | Integrado |

### Dispositivos y sincronización

| N.º | Diseño | Formato | Archivo del lienzo | Componente o ruta | Estado |
|---|---|---|---|---|---|
| 024 | Dispositivos enlazados | Móvil | `Dispositivos.dc.html` | `components/link/LinkedDevicesPanel.tsx` | Integrado |
| 025 | Mensajes sin conexión | Móvil | `Bandeja.dc.html` | `components/chat/SyncStatusStrip.tsx` | Integrado |
| 026 | Cambio de red de mensajes | Móvil | `Migracion.dc.html` | `lib/xmtp/backend.ts (pantalla nueva)` | Diseñado |
| 027 | Nuevo dispositivo: escanear | Móvil | `EnlazarEscanear.dc.html` | `components/link/PhoneLinkScanner.tsx` (ola 34: «Enlazar este dispositivo», dónde está el código y qué pasa después; la ventana queda quieta: fuera el barrido en bucle, las esquinas que respiraban, el oro y el verde; estados con icono y palabra; cerrar a 44 px; pendiente de captura: sin harness) | Integrado |
| 028 | Aprobar un dispositivo nuevo | Móvil | `EnlazarAprobar.dc.html` | `components/link/DeviceKeyApprover.tsx`, `lib/link/request-time.ts` (ola 34: el dispositivo y cuándo lo pidió, el código bajo «Comprueba que coincide» y el aviso; mismas respuestas; fuera el spinner en bucle y el título de la pestaña que parpadeaba; el código es de 10 caracteres, no de 6 cifras; pendiente de captura: sin harness) | Integrado |
| 029 | Enlace caducado | Móvil | `D029.dc.html` | `components/link/PhoneLinkScanner.tsx` | Diseñado |
| 030 | Sincronización del primer arranque | Escritorio | `SyncInicial.dc.html` | nueva | Diseñado |
| 031 | Copia de seguridad del historial | Móvil | `CopiaHistorial.dc.html` | `components/chat/settings/HistoryBackupSheet.tsx`, `lib/backup/messages.ts` (ola 30: la copia es la página, con una acción «Descargar la copia», y restaurar es una fila; los fallos ya se traducen; se queda la descarga RGPD de lo que guarda el servidor) | Integrado |
| 032 | Restaurar una copia | Móvil | `D032.dc.html` | `components/chat/settings/HistoryBackupSheet.tsx` (ola 30: página propia con Atrás, el archivo elegido con su tamaño, la frase y «Restaurar»; sin la fecha de creación del tablero: va dentro del archivo cifrado; el archivo es `.lcarchive`, no `.lcbak`) | Integrado |
| 033 | Desconectar un dispositivo: confirmación | Móvil | `D033.dc.html` | `components/chat/ui/ConfirmDialog.tsx` en `LinkedDevicesPanel` | Integrado |
| 034 | Cambio de red: contacto ya migrado | Móvil | `D034.dc.html` | `components/chat/SyncStatusStrip.tsx` | Diseñado |
| 035 | Cambio de red: aviso en la lista de chats | Móvil | `D035.dc.html` | `components/chat/SyncStatusStrip.tsx` | Diseñado |
| 036 | Conflicto: mensaje enviado desde otro dispositivo | Móvil | `D036.dc.html` | `components/chat/SyncStatusStrip.tsx` | Diseñado |
| 037 | Dispositivo nuevo detectado | Móvil | `D037.dc.html` | `components/link/LinkedDeviceApprover.tsx` (función nueva, vista en la ola 34: ningún dispositivo avisa a los demás de que se ha enlazado uno; `LinkedDeviceApprover` es la petición de firma de un ordenador enlazado, otra pantalla) | Diseñado |
| 038 | Límite de 10 dispositivos | Móvil | `D038.dc.html` | `components/link/LinkedDevicesPanel.tsx` (límite real: 5 ordenadores enlazados, MAX_DEVICES; al enlazar otro se cierra el más antiguo. Las 10 instalaciones de XMTP son otro límite) | Integrado |
| 039 | Qué se trae a un dispositivo nuevo | Móvil | `D039.dc.html` | `components/link/LinkedDevicesPanel.tsx` + `components/link/NewDeviceCarry.tsx`, `lib/link/new-device-carry.ts` (ola 35: tarjeta «Qué se trae a un dispositivo nuevo» en Dispositivos enlazados, cada fila con icono y palabra y la nota de las notas privadas; tablero corregido: las notas privadas sí llegan, cifradas; los mensajes anteriores, con una copia; pendiente de captura) | Integrado |

### Lista de chats y navegación

| N.º | Diseño | Formato | Archivo del lienzo | Componente o ruta | Estado |
|---|---|---|---|---|---|
| 040 | Historias en la lista de chats | Móvil | `HistoriasLista.dc.html` | `components/terminal/LedgerChatV2.tsx` | Diseñado |
| 041 | Lista de chats en escritorio | Escritorio | `EscritorioLista.dc.html` | `components/terminal/LedgerChatV2.tsx` + `components/chat/list/ChatPickPane.tsx`, `lib/chat/shortcut-keys.ts` (ola 36: sin chat abierto, la marca de la app, «Elige un chat», dónde se descifran los mensajes y los dos atajos que existen, Ctrl/⌘ K solo con un chat abierto y Ctrl/⌘ /, con «Ver todos los atajos»; se queda «Nuevo chat»; fuera las líneas de especificación en inglés, que decían que las llamadas van «de igual a igual» con el relay activado por defecto; la lista y sus filtros ya estaban integrados (040, 042, 057); harness `/chat?e2e=chatlist` a 1440, captura del workflow «UI screenshots» en 03c66a43 revisada: a 1440 claro y oscuro salen iguales, como en las demás olas; a 390 y 412 la pieza no se muestra) | Integrado |
| 042 | Filtros: no leídos, grupos, comunidades | Móvil | `ChatsFiltros.dc.html` | `components/chat/list/ChatListChrome.tsx` (ChatListFilters; Pagos se queda, NORMA §1.6) | Integrado |
| 043 | Acciones al deslizar | Móvil | `ChatsDeslizar.dc.html` | `components/chat/SwipeableConversationRow.tsx` | Diseñado |
| 044 | Chats archivados | Móvil | `ChatsArchivados.dc.html` | `components/terminal/LedgerChatV2.tsx` + `components/chat/list/ArchivedChats.tsx` (ola 35: entrada «Archivados» con el número, cabecera con Volver, título y «3 chats», y la nota; al deslizar dentro dice «Mover a la bandeja de entrada»; omitido el interruptor «Mantener archivados»: el código siempre los mantiene; harness `/chat?e2e=chatlist&state=archived`, pendiente de captura) | Integrado |
| 045 | Búsqueda global | Escritorio | `BusquedaGlobal.dc.html` | `components/chat/LedgerChatSearchModal.tsx` (función nueva: no hay búsqueda global; `LedgerChatSearchModal` no se monta en ningún sitio; ficha en `docs/plan/fichas/045-busqueda-local.md`, ola 36, propuesta pendiente de aprobación de Stefan) | Diseñado |
| 046 | Búsqueda sin resultados | Móvil | `D046.dc.html` | `components/terminal/LedgerChatV2.tsx` (función nueva: depende de 045; misma ficha, `docs/plan/fichas/045-busqueda-local.md`) | Diseñado |
| 047 | Primer uso: lista vacía | Móvil | `ChatsVacio.dc.html` | `components/chat/list/ChatListChrome.tsx` (ChatListInboxEmpty) | Integrado |
| 048 | Novedades (registro de cambios de la app; no es la pestaña de Historias, `LedgerUpdatesTab`) | Móvil | `Novedades.dc.html` | nueva | Diseñado |
| 049 | Escáner universal | Móvil | `Escaner.dc.html` | `components/scan/UniversalScanModal.tsx` | Diseñado |
| 050 | Escáner: código no reconocido | Móvil | `D050.dc.html` | `components/scan/UniversalScanModal.tsx` | Integrado |
| 051 | Permiso de cámara denegado | Móvil | `D051.dc.html` | `components/scan/UniversalScanModal.tsx` | Integrado |
| 052 | Carpetas de chats | Móvil | `D052.dc.html` | `components/terminal/LedgerChatV2.tsx` | Diseñado |
| 053 | Chats silenciados | Móvil | `D053.dc.html` | `components/chat/settings/MutedChatsSheet.tsx`, `lib/chat/muted-list.ts` (ola 35: desde Ajustes › Notificaciones › Chats silenciados; cada chat con hasta cuándo y «Activar sonido» visible; mismo almacén sincronizado que la lista; harness `/chat?e2e=conversation&sheet=muted`, pendiente de captura) | Integrado |
| 054 | Nuevo chat | Móvil | `D054.dc.html` | `components/chat/LedgerChatUserSearch.tsx` | Diseñado |
| 055 | Cargando la lista | Móvil | `D055.dc.html` | `components/chat/list/ChatListChrome.tsx` (ChatListLoading) | Integrado |
| 056 | Selección múltiple en la lista | Móvil | `D056.dc.html` | `components/terminal/LedgerChatV2.tsx` | Diseñado |
| 057 | Chats fijados | Móvil | `D057.dc.html` | `components/chat/list/ChatListChrome.tsx` (ChatListSection; sin límite de fijados, la app no lo tiene) | Integrado |
| 058 | Barra de navegación inferior | Móvil | `D058.dc.html` | `components/chat/CrystalNavBar.tsx` (decisión delegada de Stefan, 16-12-2026, `docs/plan/DECISIONES_2026-12-16.md`: se queda el dock) | Retirado por decisión |

### Conversación

| N.º | Diseño | Formato | Archivo del lienzo | Componente o ruta | Estado |
|---|---|---|---|---|---|
| 059 | Archivo grande reanudable | Móvil | `ArchivoGrande.dc.html` | `components/chat/LargeFileBubble.tsx` (la tarjeta del archivo recibido; omitidos «En pausa», «Reanudar» y «Solo con wifi»: no existen, cada parte reintenta sola y la subida se sigue en un aviso) | Integrado |
| 060 | Archivos y enlaces del chat | Móvil | `ArchivosChat.dc.html` | `components/chat/ChatDetailsPanel.tsx` | Diseñado |
| 061 | Conversación en escritorio, tres columnas | Escritorio | `ConversacionEscritorio.dc.html` | `components/terminal/LedgerChatV2.tsx` + `components/chat/ChatDetailsPanel.tsx`, `ContactInfoSections` (ola 36: la tercera columna a 360 desde 1400 px; cabecera del tablero: avatar, nombre como título con la marca dorada, dirección como metadato y «Persona verificada» con icono y palabra; secciones en tarjetas; «Silenciar»/«Activar sonido» traducidos; se queda todo lo que ya tenía (acciones, glifos de seguridad, información del contacto); omitido el @usuario: el perfil que lee la columna no lo trae; harness `/chat?e2e=conversation` a 1440, captura del workflow «UI screenshots» en 03c66a43 revisada: a 1440 claro y oscuro salen iguales, como en las demás olas; a 390 y 412 la pieza no se muestra) | Integrado |
| 062 | Conversación uno a uno | Móvil | `Conversacion.dc.html` | `components/chat/MessageBubble.tsx` + `components/chat/surface/ChatSurface.tsx` | Integrado |
| 063 | Hoja de adjuntos | Móvil | `Adjuntos.dc.html` | `components/terminal/LedgerChatV2.tsx (composer)` | Integrado |
| 064 | Menú de un mensaje | Móvil | `MenuMensaje.dc.html` | `components/terminal/LedgerChatV2.tsx` (el menú de acciones del mensaje; el mapa apuntaba a `components/chat/ui/ContextMenu.tsx`, que es el menú de las filas de comunidades. Orden del tablero: Responder, Reenviar, Copiar, Fijar, Guardar, Detalles, Editar y borrar al final; se conservan Responder en un hilo, Seleccionar, Ledger Studio, los pagos y Denunciar. Bajo «Editar», el tiempo que queda de las 24 h (`editTimeLeft` en `lib/chat/message-authority.ts`). Se queda el menú junto al dedo en lugar de repetir el mensaje encima; sin captura: el harness no abre este menú) | Integrado |
| 065 | Emoji, stickers y reacciones | Móvil | `Expresiones.dc.html` | `components/chat/ExpressionPicker.tsx` (una línea al pie por pestaña, `lib/chat/expression-notes.ts`: emoji del sistema; la búsqueda de GIF pasa por nuestro servidor hasta GIPHY y las imágenes se cargan desde GIPHY. Es GIPHY, no Tenor: sin clave el panel dice que los GIF no están activados. Traducidas la búsqueda y las secciones de emoji, que salían en inglés; sin captura) | Integrado |
| 066 | Nota de voz | Móvil | `NotaVoz.dc.html` | `components/chat/CustomAudioPlayer.tsx` + la grabación en `components/terminal/LedgerChatV2.tsx` («Grabando» con icono y palabra, sin el punto que palpitaba, y «Se cifra en este dispositivo antes de enviarse». Omitidos «Pausar» y «escucharla antes de enviarla»: la grabadora no tiene pausa y enviar la envía. Reproductor: una sola duración parado y «1×» con objetivo de 36 px; sin captura) | Integrado |
| 067 | Visor de fotos y vídeos | Móvil | `VisorMedia.dc.html` | `components/chat/MediaViewer.tsx` (ola 38: sale del portal de `LedgerChatV2`; pantalla oscura con un `h1` de quién la envió, la línea del grupo y la hora (`lib/chat/media-viewer.ts`), Cerrar de 44 px, Escape, y abajo Responder (cita el mensaje) y Guardar (la descarga de antes), con icono y palabra; sin el zoom animado. Fuera: «3 de 14» (no hay galería del chat), Reenviar (reenviar una foto manda solo el texto «Foto»), Borrar y Más opciones (siguen en el menú del mensaje) y el pie de foto (los mensajes de foto no llevan texto). Los vídeos se reproducen en el chat. Harness `/chat?e2e=conversation&state=viewer`; pendiente de captura) | Integrado |
| 068 | Reenviar a… | Móvil | `Reenviar.dc.html` | `components/chat/ForwardSheet.tsx` | Integrado |
| 069 | Mensajes guardados | Móvil | `Guardados.dc.html` | `components/chat/SavedMessagesModal.tsx` | Integrado |
| 070 | Programar un mensaje | Móvil | `ProgramarMensaje.dc.html` | `components/chat/ScheduleMessageSheet.tsx` | Integrado |
| 071 | Mensajes temporales del chat | Móvil | `Temporales.dc.html` | `components/chat/BurnTimerSheet.tsx` | Integrado |
| 072 | Números de seguridad | Móvil | `NumerosSeguridad.dc.html` | `components/chat/EncryptionInfoSheet.tsx` | Integrado |
| 073 | Información del contacto | Móvil | `InfoContacto.dc.html` | `components/chat/ContactInfoPanel.tsx` | Integrado |
| 074 | Búsqueda dentro del chat | Móvil | `BuscarEnChat.dc.html` | `components/chat/InChatSearch.tsx` | Integrado |
| 075 | Notas privadas | Móvil | `NotasPrivadas.dc.html` | `components/chat/PrivateNotesView.tsx` (ola 38: el título es el `h1`; la nota de arriba dice la verdad, «Se cifra en este dispositivo y solo llega a tus otros dispositivos. Nadie más puede leerlo, tampoco nosotros» (`syncPrivateNoteOp`, adjuntos grandes como texto cifrado); cada nota es una ld-card con «Hoy, 08:12» arriba (`lib/chat/note-when.ts`) y sus acciones siempre visibles a 36 px (antes solo con el ratón encima en escritorio); la casilla de la lista es una checkbox de 44 px; esqueleto quieto al cargar; «Grabando…» con icono, sin el punto que palpitaba; vaciar con `ConfirmDialog`, que dice que se vacían también tus otros dispositivos. Se conserva lo que el tablero no tiene: buscar, fijar, destacar, copiar, exportar, archivos y audio. Harness `sheet=notes`; pendiente de captura) | Integrado |
| 076 | Borrar para todos: confirmación | Móvil | `D076.dc.html` | `components/chat/ui/ConfirmDialog.tsx` (desde el menú del mensaje) | Integrado |
| 077 | Mensaje editado y borrado | Móvil | `D077.dc.html` | `components/chat/MessageBubble.tsx` (editado), `components/chat/VirtualizedMessageList.tsx` + `lib/chat/revoked-tombstone.ts` (borrado) | Integrado |
| 078 | Selección múltiple | Móvil | `D078.dc.html` | `components/terminal/LedgerChatV2.tsx` (selección) + `VirtualizedMessageList` (renderVersion) | Integrado |
| 079 | Mensaje fijado | Móvil | `D079.dc.html` | `components/chat/MessageBubble.tsx` | Integrado |
| 080 | Respuesta citada | Móvil | `D080.dc.html` | `components/chat/MessageBubble.tsx` | Integrado |
| 081 | Hilo de respuestas | Móvil | `D081.dc.html` | `components/chat/MessageBubble.tsx` | Diseñado |
| 082 | Mensaje que no se pudo descifrar | Móvil | `D082.dc.html` | `components/chat/MessageBubble.tsx` | Integrado |
| 083 | El contacto cambió de dispositivo | Móvil | `D083.dc.html` | `components/chat/ContactInfoPanel.tsx` | Diseñado |
| 084 | Adjunto que falló | Móvil | `D084.dc.html` | `components/chat/RemoteAttachmentBubble.tsx` | Integrado |
| 085 | Permiso de micrófono denegado | Móvil | `D085.dc.html` | `components/chat/PermissionSheet.tsx` | Integrado |
| 086 | Cámara para enviar una foto | Móvil | `D086.dc.html` | `components/terminal/LedgerChatV2.tsx` (`cameraRef`; función nueva desde la ola 38: la cámara es la del sistema, `<input capture>`, y la app no tiene visor, disparador ni cambio de cámara. Ficha `docs/plan/fichas/086-camara-en-la-app.md`, Propuesta. El tablero ya no promete «sin ubicación ni datos de la cámara»: se quitan solo cuando la foto se puede volver a codificar, `lib/chat/compress-image.ts`) | Diseñado |
| 087 | Editar una foto antes de enviar | Móvil | `D087.dc.html` | `components/chat/MessageBubble.tsx` | Diseñado |
| 088 | Visor de PDF | Móvil | `D088.dc.html` | `components/chat/MessageBubble.tsx` | Diseñado |
| 089 | Mensajes programados | Móvil | `D089.dc.html` | `components/chat/ScheduledMessagesSheet.tsx` | Integrado |
| 090 | Denunciar un mensaje | Móvil | `D090.dc.html` | `components/chat/ReportMessageSheet.tsx` | Integrado |
| 091 | Chat con alguien sin verificar | Móvil | `D091.dc.html` | `components/chat/MessageBubble.tsx` | Diseñado |
| 092 | Cargando mensajes antiguos | Móvil | `D092.dc.html` | `components/terminal/LedgerChatV2.tsx` (primera carga), `components/chat/VirtualizedMessageList.tsx` («N mensajes anteriores») | Integrado |
| 093 | Atajos de teclado | Escritorio | `Atajos.dc.html` | `components/chat/KeyboardShortcutsModal.tsx` | Integrado |
| 094 | Artículo: editor | Escritorio | `D094.dc.html` | `components/chat/article/ArticleEditor.tsx` (ola 39: el título de la pantalla es su único `h1` y el del artículo en la vista previa, `h2`; nota con candado antes de enviar: «se cifra de extremo a extremo, igual que un mensaje; solo lo leen los miembros del chat o de la comunidad»; en un canal que todavía publica por nuestro servidor dice que no es una conversación privada y la cabecera deja de decir «cifrado de extremo a extremo» (`encrypted`, desde `CommunityReader`); «Guardar borrador» y Cerrar guardan el borrador al momento (antes se perdía lo escrito en los últimos 400 ms); las herramientas de cada bloque y el «+» siempre visibles (antes solo con el ratón encima); «Demasiado largo» y los errores con icono y palabra; botones `ld-btn` e `ld-icon-btn`. Fuera: «Publicar en Noir y contratos» es Enviar (el editor no conoce el nombre del canal); tablero corregido. Harness `/chat?e2e=conversation&sheet=article-editor`; capturas revisadas a 390 y 1440 px) | Integrado |
| 095 | Artículo: lectura | Escritorio | `D095.dc.html` | `components/chat/article/ArticleReader.tsx` + `ArticleView.tsx` (ola 39: un solo `h1` con el título y debajo la línea «8 min de lectura · 1650 palabras»; texto a 17 px dentro de 720 px; Cerrar, Índice y Copiar texto con `ld-icon-btn` y `ld-btn`; pesos hasta 600; «Fórmula con un error» salía en inglés en todos los idiomas y ahora se traduce y la lee el lector de pantalla. Fuera: «Comentar en el tema» y «Compartir en un chat» (el lector no puede; un artículo se reenvía desde su mensaje) y el autor y la comunidad (la tarjeta no los pasa al lector); tablero corregido con [FUNCIÓN PROPUESTA]. Harness `sheet=article`; capturas revisadas a 390 y 1440 px) | Integrado |
| 096 | Enlace con vista previa desactivada | Móvil | `D096.dc.html` | `components/chat/LedgerLinkPreview.tsx` | Diseñado |
| 097 | Copiar el enlace de un mensaje | Móvil | `D097.dc.html` | `components/chat/LedgerLinkPreview.tsx` | Diseñado |
| 098 | Información de entrega de un mensaje | Móvil | `D098.dc.html` | `components/terminal/LedgerChatV2.tsx` (detalles del mensaje) | Integrado |
| 099 | Compartir un contacto | Móvil | `D099.dc.html` | `components/chat/MessageBubble.tsx` | Diseñado |
| 100 | Programar una reunión desde el chat | Móvil | `D100.dc.html` | `components/chat/ScheduleMeetingSheet.tsx` (sin «Avisar 10 min antes» como opción: el botón Unirme ya se abre 10 min antes) | Integrado |
| 101 | Sticker en el chat | Móvil | `D101.dc.html` | `components/chat/ExpressionPicker.tsx` (pestaña Stickers: los efectos se reproducen al tocar el sticker, y al llegar solo con «Efectos de stickers» activado, que viene apagado; fuera el punto de color del paquete. El sticker dentro del chat, `StickerBubble` en `MessageBubble.tsx`, no cambia; sin captura) | Integrado |
| 102 | Vídeo dentro del chat | Móvil | `D102.dc.html` | `components/chat/InlineVideo.tsx` (también en `RemoteAttachmentBubble`; se queda el reproductor del navegador en lugar del botón de reproducir del tablero, para no cambiar el comportamiento; sin captura: el harness no lleva un vídeo real) | Integrado |
| 103 | Escribiendo y presencia | Móvil | `D103.dc.html` | `components/chat/PresenceLine.tsx` + `components/chat/VirtualizedMessageList.tsx` (`TypingIndicator.tsx` no se montaba en ningún sitio: retirado; omitida la nota «solo lo ven tus contactos»: el aviso de escribiendo se envía como mensaje `__TYPING__` a la persona del chat, sea o no contacto) | Integrado |

### Grupos

| N.º | Diseño | Formato | Archivo del lienzo | Componente o ruta | Estado |
|---|---|---|---|---|---|
| 104 | Crear un grupo: miembros | Móvil | `D104.dc.html` | `components/chat/CreateGroupModal.tsx` (decisión delegada de Stefan, 16-12-2026, `docs/plan/DECISIONES_2026-12-16.md`: se crea el grupo con la hoja común, 182/183/186/187) | Retirado por decisión |
| 105 | Crear un grupo: nombre y ajustes | Móvil | `D105.dc.html` | `components/chat/CreateGroupModal.tsx` (decisión delegada de Stefan, 16-12-2026, `docs/plan/DECISIONES_2026-12-16.md`: se crea el grupo con la hoja común, 182/183/186/187) | Retirado por decisión |
| 106 | Detalles del grupo | Móvil | `D106.dc.html` | `components/chat/ContactInfoPanel.tsx` (hoja, móvil) + `components/chat/ChatDetailsPanel.tsx` (columna, escritorio) + `lib/chat/group-roster.ts` (ola 40: un grupo ya no se muestra como un contacto: título «Información del grupo», bajo el nombre «Grupo · 4 personas» en lugar de su id como si fuera una dirección, tarjeta «Miembros» con el número y los nombres leídos de `group.members()` en este dispositivo (`readGroupRoster`), «Chat favorito», sin «Dirección de la wallet» ni «Verificar el cifrado» (el número de seguridad compara a dos personas), y el temporizador dice que se aplica a lo que tú envías al grupo. Fuera: enlace de invitación (110), permisos (109), administración (114) y «Salir del grupo» (`leaveGroup` existe pero no está conectada ni probada con dos clientes); tablero marcado [FUNCIÓN PROPUESTA]. Harness `/chat?e2e=group&view=info`; pendiente de captura) | Integrado |
| 107 | Conversación de grupo | Escritorio | `D107.dc.html` | `components/chat/conversation/ConversationHeader.tsx` + `components/terminal/LedgerChatV2.tsx` + `components/chat/ChatDetailsPanel.tsx` (ola 40: bajo el nombre del grupo, quién está («Ana G., Jonas K., María L. y tú»; más de tres: «y N más») en lugar de «Toca para ver la información» o su id; el nombre abre la información del grupo; sin «Verificar» en un grupo; la columna de detalles con «Grupo · N personas» y los miembros; el nombre de cada remitente ya estaba. Fuera: el botón «Miembros» aparte (el nombre ya lo abre). Harness `/chat?e2e=group` a 1440; pendiente de captura) | Integrado |
| 108 | Añadir personas al grupo | Móvil | `D108.dc.html` | `components/chat/ChatDetailsPanel.tsx` (ola 40: función nueva, no solo diseño: ninguna pantalla llama a `addGroupMember` para un grupo de chat; ficha `docs/plan/fichas/108-anadir-personas-al-grupo.md`, necesita decisión de Stefan sobre quién puede añadir y el tope 113) | Diseñado |
| 109 | Permisos del grupo | Móvil | `D109.dc.html` | `components/chat/ChatDetailsPanel.tsx` | Diseñado |
| 110 | Enlace de invitación del grupo | Móvil | `D110.dc.html` | `components/chat/ChatDetailsPanel.tsx` | Diseñado |
| 111 | Salir del grupo: confirmación | Móvil | `D111.dc.html` | `components/chat/ui/ConfirmDialog.tsx` (menú de la lista) | Integrado |
| 112 | Te han quitado del grupo | Móvil | `D112.dc.html` | `components/terminal/LedgerChatV2.tsx` + `lib/xmtp/groups.ts` (isGroupActiveFor) | Integrado |
| 113 | Grupo lleno | Móvil | `D113.dc.html` | `components/chat/ChatDetailsPanel.tsx` (decisión delegada de Stefan, 16-12-2026, `docs/plan/DECISIONES_2026-12-16.md`: el código no tiene tope de miembros y no se inventa uno) | Retirado por decisión |
| 114 | Administradores del grupo | Móvil | `D114.dc.html` | `components/chat/ChatDetailsPanel.tsx` | Diseñado |
| 115 | Mensajes temporales del grupo | Móvil | `D115.dc.html` | `components/chat/ChatDetailsPanel.tsx` (el temporizador es tuyo, para tus mensajes en el grupo: no es del grupo entero) | Integrado |
| 116 | Silenciar un grupo | Móvil | `D116.dc.html` | `components/chat/ChatDetailsPanel.tsx` | Integrado |

### Comunidades

| N.º | Diseño | Formato | Archivo del lienzo | Componente o ruta | Estado |
|---|---|---|---|---|---|
| 117 | Comunidad con canales | Móvil | `Comunidad.dc.html` | `components/chat/LedgerCommunitiesTab.tsx` | Integrado |
| 118 | Mis comunidades | Móvil | `Comunidades.dc.html` | `components/chat/LedgerCommunitiesTab.tsx` | Integrado |
| 119 | Crear una comunidad | Móvil | `ComunidadCrear.dc.html` | `components/communities/CreateCommunitySheet.tsx` (ola 41: «Paso 1 de 2» con palabras en lugar de puntos; nombre, descripción y «¿Quién puede unirse?» (privada con invitación o pública en Descubrir) en el mismo paso; nota de que la aprobación de cada persona se activa después en Gestionar › Moderación y modo lento. Omitido: la imagen, que la creación no guarda, y «Con aprobación» como opción de creación, que es un ajuste. Pendiente de captura) | Integrado |
| 120 | Ajustes de la comunidad | Móvil | `ComunidadAjustes.dc.html` | `components/communities/CommunityManage.tsx` (ola 43, Gestionar: las mismas filas en grupos, las de la propietaria y la administración bajo «Administración» y salir o borrar aparte; debajo del nombre, tu rol; en Miembros, cuántas personas tienen rol y, para la administración, cuántas solicitudes de entrada esperan; en Moderación, el modo lento cuando está activo. Omitido: la imagen, las denuncias abiertas (123), el tamaño máximo de archivos y la caducidad y los usos del enlace, que el código no tiene (`[FUNCIÓN PROPUESTA]` en el tablero). Pendiente de captura) | Integrado |
| 121 | Miembros y roles | Móvil | `ComunidadMiembros.dc.html` | `components/communities/CommunityManage.tsx` (ola 43, Gestionar › Miembros: «Administración · N» (propietario, administradores y moderadores) y «Miembros · N», búsqueda sobre la lista ya cargada y la nota de que ningún rol puede leer los chats privados. El mapa decía `MemberSheet.tsx`, donde vive la lista del lector, sin cambios de estructura. Omitido: silenciar 24 h y «Ver los N restantes», que el código no tiene. Pendiente de captura) | Integrado |
| 122 | Solicitudes de entrada | Móvil | `ComunidadSolicitudes.dc.html` | `components/communities/CommunityManage.tsx` (ola 45: en Gestionar › Miembros cada solicitud lleva avatar y, en palabras, si es persona verificada o no y cuándo lo pidió; la línea de lo que pasa al aceptar es cierta para cada tipo de comunidad (MLS: las publicaciones anteriores llegan desde los dispositivos de los miembros, cifradas para la persona). Fuera: «invitado por» y «en 2 comunidades contigo» (no se guardan) y «Rechazar las 5» y «Aceptar verificadas» (sin acción en lote). Harness `/chat?e2e=communities&view=members`) | Integrado |
| 123 | Moderación | Móvil | `ComunidadModeracion.dc.html` | `components/communities/CommunityManage.tsx` | Diseñado |
| 124 | Mensajes de un canal | Móvil | `ComunidadTema.dc.html` | `components/communities/CommunityReader.tsx` (ola 44: `CommunityReader` con varios canales: el canal abierto es el título («#general») y debajo «comunidad · N members»; el cuadro dice «Message in #general»; en el móvil Gestionar es su icono para que quepa el nombre. La palabra visible sigue siendo «canal», como en el código. Fuera: hilos con «6 respuestas · última hace 5 min» (las respuestas citan, no hay hilos). Harness `/chat?e2e=communities&view=reader`; capturas locales revisadas a 390 y 1440) | Integrado |
| 125 | Comunidad en escritorio | Escritorio | `D125.dc.html` | `components/chat/LedgerCommunitiesTab.tsx` | Diseñado |
| 126 | Unirse con una invitación | Escritorio | `D126.dc.html` | `app/join/[code]/page.tsx` | Integrado |
| 127 | Publicaciones de un canal | Escritorio | `D127.dc.html` | `components/chat/LedgerCommunitiesTab.tsx` (ola 44: el lector ya pinta cada publicación con autor, hora, título y cuerpo, centrado a 720 px en escritorio; «Hoy» y «Ayer» salían en inglés en todos los idiomas: ahora pasan por `tr`. Fuera: «Comentar · 12» y «Guardar» (no existen). Harness `&view=reader` a 1440) | Integrado |
| 128 | Perfil de un miembro | Móvil | `D128.dc.html` | `components/communities/MemberSheet.tsx` (ola 43: «Perfil del miembro · comunidad», dirección y fecha de entrada en una línea, el rol como fila, «Enviar un mensaje privado» como única acción principal con lo que pasa si no habéis hablado (espera en Solicitudes); Pagar, Añadir y Copiar como secundarias; insignias de rol sin azul ni violeta. El mapa decía `CommunityManage.tsx`. Omitido: el nombre de usuario, las comunidades en común y silenciar 24 h. Pendiente de captura) | Integrado |
| 129 | Estadísticas para la administración | Escritorio | `D129.dc.html` | `components/chat/CommunityAnalytics.tsx` (cifras en tarjetas ld; sin la frase «sin leer ningún mensaje»: en comunidades cifradas las cifras se calculan leyendo los canales en el dispositivo) | Integrado |
| 130 | Crear un canal | Móvil | `D130.dc.html` | `components/communities/CommunityManage.tsx` (ola 41, Gestionar › Canales: «Nuevo canal» con el nombre de la comunidad debajo, «Nombre» y «Crear el canal»; el progreso es una línea fija con icono en lugar de una barra en bucle. Omitido: «Para qué es», porque ninguna pantalla muestra la descripción de un canal, y «Quién escribe», porque los canales no tienen permisos propios. La ruta del mapa decía `LedgerCommunitiesTab.tsx`. Pendiente de captura) | Integrado |
| 131 | Crear una comunidad: primeros canales | Móvil | `D131.dc.html` | `components/communities/CreateCommunitySheet.tsx` (ola 41: «Paso 2 de 2» con el canal #general que el servidor crea con cada comunidad (principal, cifrado de extremo a extremo), «Podrás añadir más en Gestionar › Canales», el mensaje de bienvenida y «Crear «nombre»». Omitido: elegir canales sugeridos al crear y «Solo administración», que el código no hace (`[FUNCIÓN PROPUESTA]` en el tablero). Pendiente de captura) | Integrado |
| 132 | Archivos de la comunidad | Móvil | `D132.dc.html` | `components/communities/CommunityMediaSheet.tsx` (sin autor ni tema por archivo: la lista no los guarda; tamaño y fecha) | Integrado |
| 133 | Invitación caducada | Móvil | `D133.dc.html` | `app/join/[code]/page.tsx` | Integrado |
| 134 | Solicitud de entrada enviada | Móvil | `D134.dc.html` | `components/communities/JoinRequestSentSheet.tsx` (ola 41: hoja «Solicitud enviada» en lugar de un aviso que desaparecía, desde `LedgerCommunitiesTab.tsx` y desde el enlace `?join=` de `LedgerChatV2.tsx`: la administración decide, mientras tanto no ves las publicaciones y, aprobada, aparece en Tus comunidades. Omitido: «Te avisaremos aquí» (no se envía ningún aviso al aprobar) y «Retirar la solicitud» (no hay ruta para retirarla). Pendiente de captura) | Integrado |
| 135 | Normas de la comunidad | Móvil | `D135.dc.html` | `components/communities/CommunityManage.tsx` | Diseñado |
| 136 | Expulsar a un miembro: confirmación | Móvil | `D136.dc.html` | `components/chat/ui/ConfirmDialog.tsx` en `CommunityManage` y `MemberSheet` | Integrado |
| 137 | Modo lento activo | Móvil | `D137.dc.html` | `components/communities/CommunityReader.tsx` | Integrado |
| 138 | Comunidad antigua en solo lectura | Móvil | `D138.dc.html` | `components/chat/LedgerCommunitiesTab.tsx` (decisión delegada de Stefan, 16-12-2026, `docs/plan/DECISIONES_2026-12-16.md`: nada se borra, sin fecha de borrado; decisión del 25-11-2026) | Diseñado |
| 139 | Transferir la propiedad | Móvil | `D139.dc.html` | `components/communities/CommunityManage.tsx` | Diseñado |
| 140 | Encuesta en un canal | Móvil | `D140.dc.html` | `components/chat/LedgerCommunitiesTab.tsx` (ola 45: la encuesta (`PollCard` en `PostBody`) dice «No es anónima: los miembros ven quién votó qué» (cada voto es una publicación); el tablero decía «votación anónima» y no lo es. Resultados en gris, sin el azul heredado. Fuera: fecha de cierre (se cierra a mano). Harness `&view=reader` con una encuesta) | Integrado |
| 141 | Moderación: denuncias resueltas | Móvil | `D141.dc.html` | `components/communities/CommunityManage.tsx` | Diseñado |
| 142 | Invitaciones a comunidades recibidas | Móvil | `D142.dc.html` | `components/chat/LedgerCommunitiesTab.tsx` | Diseñado |
| 143 | Permisos de un rol | Móvil | `D143.dc.html` | `components/communities/CommunityManage.tsx` (ola 43, Gestionar › Miembros › «Qué puede hacer cada rol»: un selector de rol y cada permiso con icono y palabra, leídos de `ROLE_ABILITIES` (`lib/communities/roles.ts`), cada uno atado a su comprobación del servidor en el test. Solo lectura: los roles son fijos, así que no hay interruptores ni «Guardar» (`[FUNCIÓN PROPUESTA]` en el tablero). De paso, la ruta que borra una comunidad dejaba hacerlo a un administrador: ahora solo a la propietaria. Pendiente de captura) | Integrado |
| 144 | Canal archivado | Móvil | `D144.dc.html` | `components/chat/LedgerCommunitiesTab.tsx` | Diseñado |
| 145 | Anuncio fijado | Móvil | `D145.dc.html` | `components/chat/LedgerCommunitiesTab.tsx` (ola 44: la barra de fijados muestra el título propio de la publicación fijada si lo tiene, y si no, su texto; un toque lleva a ella. Fuera: «Fijado por» (el servidor guarda cuándo, no quién), «Añadir a mi calendario» (las publicaciones no tienen fecha de evento) y comentarios. Harness `&view=reader`) | Integrado |
| 146 | Silenciar una comunidad | Móvil | `D146.dc.html` | `components/chat/LedgerCommunitiesTab.tsx` | Diseñado |

### Historias

| N.º | Diseño | Formato | Archivo del lienzo | Componente o ruta | Estado |
|---|---|---|---|---|---|
| 147 | Ver una historia | Móvil | `HistoriaVisor.dc.html` | `components/chat/status/StoryViewer.tsx` | Integrado |
| 148 | Crear una historia | Móvil | `HistoriaCrear.dc.html` | `components/chat/LedgerUpdatesTab.tsx` + `app/api/chat/stories` (ola 26: «Nueva historia», una acción principal «Publicar 24 horas» y quién la verá como una fila que abre 149) | Integrado |
| 149 | Quién ve tu historia | Móvil | `HistoriaAudiencia.dc.html` | `components/chat/LedgerUpdatesTab.tsx` + `app/api/chat/stories` (ola 26: paso propio en la misma hoja con la audiencia que acepta la API; sin «Mis contactos, salvo…», «Permitir respuestas» ni aviso de capturas: la API no los tiene) | Integrado |
| 150 | Vistas de tu historia | Móvil | `HistoriaVistas.dc.html` | `components/chat/LedgerUpdatesTab.tsx` + `app/api/chat/stories` | Integrado |
| 151 | Respuesta a una historia | Móvil | `HistoriaResponder.dc.html` | `components/chat/status/StoryViewer.tsx` | Diseñado |
| 152 | Crear una historia con foto | Móvil | `D152.dc.html` | `components/chat/LedgerUpdatesTab.tsx` + `app/api/chat/stories` (ola 26: vista previa en ld-card y nota: se guarda en nuestro servidor, cifrada en reposo, y deja de estar disponible a las 24 h) | Integrado |
| 153 | Historia caducada | Móvil | `D153.dc.html` | `components/chat/status/StoryViewer.tsx`, `lib/chat/story-expiry.ts` (ola 26: el visor muestra «Esta historia ya no está» con Cerrar en vez de cargarla; «Volver al chat» del tablero es Cerrar, porque el visor se abre desde Historias) | Integrado |
| 154 | Historias archivadas | Móvil | `D154.dc.html` | `components/chat/LedgerUpdatesTab.tsx` + `app/api/chat/stories` | Diseñado |
| 155 | Lista de quién puede ver | Móvil | `D155.dc.html` | `components/chat/LedgerUpdatesTab.tsx` + `app/api/chat/stories` | Integrado |
| 156 | Silenciar las historias de alguien | Móvil | `D156.dc.html` | `components/chat/LedgerUpdatesTab.tsx` + `app/api/chat/stories` | Diseñado |
| 157 | Historias en escritorio | Escritorio | `D157.dc.html` | `components/chat/status/StoryViewer.tsx` (ola 39: desde 1024 px la historia va en un marco de 420 × 760 en el centro de una página oscura, con Anterior y Siguiente visibles de 44 px a los lados (Anterior desactivado en la primera); en el móvil, igual que antes; `h1` para lectores de pantalla; fuera el degradado azul de las historias de texto y el peso 620. «Responder a Sara» del tablero es «Responder en el chat», que abre el chat privado (147): responder a la propia historia es 151, función nueva; tablero corregido. Harness `sheet=story`; capturas revisadas a 390 y 1440 px) | Integrado |
| 158 | Respuestas a tu historia | Móvil | `D158.dc.html` | `components/chat/LedgerUpdatesTab.tsx` + `app/api/chat/stories` | Diseñado |

### Llamadas

| N.º | Diseño | Formato | Archivo del lienzo | Componente o ruta | Estado |
|---|---|---|---|---|---|
| 159 | Diagnóstico de llamada | Móvil | `Llamada.dc.html` | `components/chat/call/CallScreens.tsx` + `components/chat/LiveLatency.tsx` (decisión delegada de Stefan, 16-12-2026, `docs/plan/DECISIONES_2026-12-16.md`: sin cifras de latencia) | Retirado por decisión |
| 160 | Historial de llamadas | Móvil | `LlamadasHistorial.dc.html` | `components/chat/LedgerChatCallHistory.tsx` | Integrado |
| 161 | Llamada entrante | Móvil | `LlamadaEntrante.dc.html` | `components/chat/call/CallScreens.tsx` | Integrado |
| 162 | Videollamada | Móvil | `Videollamada.dc.html` | `components/terminal/LedgerChatV2.tsx` (pantalla de llamada) + `components/chat/call/CallChrome.tsx` (ola 42: la barra de arriba de la videollamada dice el tiempo, «Llamada cifrada» con candado (DTLS-SRTP) y la conexión con icono y palabra: «Buena calidad», «Calidad baja» o «Reconectando…», no solo las barras del botón; los avisos flotantes sobre el vídeo salen solo mientras esa barra está oculta, para que el estado se diga una vez; la imagen pequeña dice «Tú» (o el nombre, si se intercambian). Fuera: Cambiar de cámara y Compartir pantalla siguen en la imagen pequeña y en Más (compartir pantalla solo existe en un ordenador). La llamada de vídeo no tiene harness: pendiente de captura) | Integrado |
| 163 | Llamada de grupo | Móvil | `LlamadaGrupo.dc.html` | `components/chat/call/CallScreens.tsx` (función nueva: no hay llamadas de grupo; las rutas de salas están retiradas (410) y `GroupCallBubble` dice que no existen. Ficha `docs/plan/fichas/163-llamada-de-grupo.md`, propuesta) | Diseñado |
| 164 | Llamada que no conecta | Móvil | `LlamadaFallida.dc.html` | `components/chat/call/CallScreens.tsx` (falta una parte: hoy un fallo de conexión es un aviso emergente y la llamada se cierra (`connectFailedRef` en `LedgerChatV2`); no hay pantalla con «Volver a llamar» y «Escribir», ni el motivo por relay del tablero) | Diseñado |
| 165 | Ajustes de llamadas | Móvil | `LlamadasAjustes.dc.html` | `components/chat/LedgerSettingsFull.tsx` (ola 42: grupo «Red» con «Pasar siempre por relay», el mismo interruptor `webrtc_ip_masking` de antes, con el pie que dice cuándo hay relay TURN; nota de dónde están, durante la llamada, la supresión de ruido, el ahorro de datos y la salida de sonido; Vibración se queda. Fuera, porque el código no los tiene: «Quién puede llamarte», el nombre del relay y el micrófono y el sonido de este dispositivo como ajustes fijos; tablero corregido. Harness `/chat?e2e=settings&section=calls`) | Integrado |
| 166 | Programar una llamada | Móvil | `LlamadaProgramar.dc.html` | `components/chat/ScheduleMeetingSheet.tsx` (ola 46: título, día y hora, una fila «Con» con la persona del chat, «Solo audio» o «Vídeo», y antes del botón la nota de qué pasa con la invitación: mensaje cifrado en este chat, Unirme diez minutos antes, nada en un calendario salvo desde la tarjeta; colores en tokens `--ld-*` y el error con icono. Fuera, porque el código no los tiene: «Crear un enlace» (178, función nueva) y «Avisar 10 min antes» (no hay aviso); tablero corregido. Harness `/chat?e2e=conversation&sheet=meeting`) | Integrado |
| 167 | Llamando | Móvil | `D167.dc.html` | `components/chat/call/CallScreens.tsx` | Integrado |
| 168 | Llamada minimizada | Móvil | `D168.dc.html` | `components/activities/CallWindow.tsx` + `Island.tsx` (no integrada en la ola 42: la llamada minimizada es la isla y la ventana flotante, más ricas que la barra del tablero, y el tablero dibuja una llamada de grupo, que no existe (163)) | Diseñado |
| 169 | Tarjeta de reunión en el chat | Móvil | `D169.dc.html` | `components/chat/MeetingCard.tsx` (sin «No podré» ni «Mensaje»: no existen; Unirme en tinta, sin verde) | Integrado |
| 170 | Videollamada en escritorio | Escritorio | `D170.dc.html` | `components/chat/call/CallScreens.tsx` | Diseñado |
| 171 | Compartir pantalla | Escritorio | `D171.dc.html` | `components/chat/call/CallChrome.tsx` (`ScreenShareBar`, ola 46: mientras compartes, «Compartes tu pantalla con …», «Solo se comparte lo que elegiste en el navegador, sin sonido» (`getDisplayMedia` con `audio: false`) y «Dejar de compartir» de 36 px, en lugar de la píldora de 12 px. Fuera: el nombre de la ventana (el navegador no lo da) y «las notificaciones se ocultan» (nada lo hace); tablero corregido. Harness `/chat?e2e=conversation&sheet=call-sharing`) | Integrado |
| 172 | Llamada de grupo en escritorio | Escritorio | `D172.dc.html` | `components/chat/call/CallScreens.tsx` (función nueva, como 163: ficha `docs/plan/fichas/163-llamada-de-grupo.md`) | Diseñado |
| 173 | Sala de espera de una reunión | Escritorio | `D173.dc.html` | `components/chat/MeetingCard.tsx` | Diseñado |
| 174 | Permisos de cámara y micrófono | Móvil | `D174.dc.html` | `components/chat/PermissionSheet.tsx` | Integrado |
| 175 | Llamada en espera | Móvil | `D175.dc.html` | `components/chat/call/CallScreens.tsx` | Diseñado |
| 176 | Calidad baja | Móvil | `D176.dc.html` | `components/chat/call/CallScreens.tsx` (ola 42: con conexión débil, nota `ld-note` con icono y palabra bajo la barra, «Conexión débil: el sonido puede cortarse.», y el estado «Calidad baja» con su icono; sin cifras de retardo ni de pérdida (159 y 181, bloqueadas). Fuera: «Hemos bajado la calidad» (en una llamada de voz el código no la baja), «Tu red» y «Ver diagnóstico»; tablero corregido. Harness `/chat?e2e=conversation&sheet=call-poor`) | Integrado |
| 177 | Llamada terminada: resumen | Móvil | `D177.dc.html` | `components/chat/call/CallSummarySheet.tsx` + `components/chat/MessageBubble.tsx` (ola 46: una llamada terminada en el chat abre su resumen: duración, quién llamó, de qué hora a qué hora, «Llamar otra vez» y «Volver al chat», con la nota de que no se graba; sale de `callSummaryOf` en `lib/chat/callLog.ts`. Fuera: calidad, ruta y datos usados (no se conservan tras la llamada); tablero corregido. De paso: «Ringing» y «Started …» se traducen y el botón de devolver la llamada deja el verde heredado. Harness `/chat?e2e=conversation&sheet=call-ended`) | Integrado |
| 178 | Unirse a una llamada por enlace | Escritorio | `D178.dc.html` | `components/chat/MeetingCard.tsx` | Diseñado |
| 179 | Rechazar con un mensaje | Móvil | `D179.dc.html` | `components/chat/call/CallScreens.tsx` | Integrado |
| 180 | Ajustes de vídeo | Móvil | `D180.dc.html` | `components/chat/LedgerCallsTab.tsx` | Diseñado |
| 181 | Relay lento durante la llamada | Móvil | `D181.dc.html` | `components/chat/LedgerCallsTab.tsx` (decisión delegada de Stefan, 16-12-2026, `docs/plan/DECISIONES_2026-12-16.md`: se integra sin cifras, con icono y palabra, junto a 176) | Diseñado |

### Contactos y solicitudes

| N.º | Diseño | Formato | Archivo del lienzo | Componente o ruta | Estado |
|---|---|---|---|---|---|
| 182 | Bandeja de solicitudes | Móvil | `Solicitudes.dc.html` | `components/chat/ContactRequestsPanel.tsx` | Integrado |
| 183 | Detalle de una solicitud | Móvil | `SolicitudDetalle.dc.html` | `components/chat/ContactRequestsPanel.tsx` (sin comunidades en común ni antigüedad de la cuenta: el código no los tiene) | Integrado |
| 184 | Añadir un contacto | Móvil | `SolicitudEnviar.dc.html` | `components/chat/LedgerChatUserSearch.tsx` (resultados como filas de una ld-card, verificación con icono y palabra, «Otras formas» abre el escáner y tu código; sin spinner, sin verde heredado ni insignias de nivel; la nota dice lo que hace la búsqueda: coincidencias por el principio del @usuario, el nombre o la dirección. Omitido «No hay directorio que se pueda recorrer»: hay otras rutas que listan cuentas) | Integrado |
| 185 | Código de contacto | Móvil | `ContactoQR.dc.html` | `components/chat/profile/ProfileShare.tsx` (`ProfileSharePanel`: la tarjeta protegida sin cambios; enlace, acciones y restablecer en ld-cards; restablecer con `ConfirmDialog`; carga sin pulso. Se mantiene el texto del código: quien tiene el enlace ve tu @usuario y puede abrir un chat contigo) | Integrado |
| 186 | Primer chat tras aceptar | Móvil | `SolicitudAceptada.dc.html` | `components/chat/ContactRequestsPanel.tsx` | Integrado |
| 187 | Solicitudes filtradas | Móvil | `SolicitudesFiltradas.dc.html` | `components/chat/ContactRequestsPanel.tsx` | Integrado |
| 188 | Lista de contactos | Móvil | `D188.dc.html` | `components/chat/list/ContactsList.tsx`, en la pestaña Contactos de `components/terminal/LedgerChatV2.tsx` (ola 47: cuántos contactos, «Verificados» con la marca dorada y su nombre verificado, y «Sin verificar» con el nombre que guardaste, de la A a la Z, `lib/chat/contacts-list.ts`; la ruta anterior del mapa, `ContactRequestsPanel`, es la de solicitudes. Fuera, porque el código no los tiene: «Buscar contactos» (la pestaña no busca; 054), el @usuario (un contacto guardado solo tiene nombre y dirección) y «Cuenta de 3 días» (091, función nueva); tablero corregido. Harness `/chat?e2e=chatlist&state=contacts`, pendiente de captura) | Integrado |
| 189 | Solicitud enviada, pendiente | Móvil | `D189.dc.html` | `components/chat/ContactRequestsPanel.tsx` (sin «Retirar la solicitud»: no hay API) | Integrado |
| 190 | Solicitud rechazada | Móvil | `D190.dc.html` | `components/chat/ContactRequestsPanel.tsx` | Integrado |
| 191 | Perfil público web | Escritorio | `D191.dc.html` | `app/u/page.tsx` (la ruta del mapa no era esta pantalla; estructura del tablero con ld-card y un h1. Omitidos nombre, foto y marca de verificada: la página nunca pregunta al servidor de quién es el enlace, lo hace el chat tras entrar) | Integrado |
| 192 | Compartir tu perfil | Móvil | `D192.dc.html` | `components/chat/profile/ProfileShare.tsx` (mismo panel que 185: enviar por otra app, copiar enlace, guardar imagen y color como filas. Omitido «Perfil público activado / Si lo quitas»: no existe ese interruptor; lo que hay es restablecer el enlace) | Integrado |
| 193 | Editar un contacto | Móvil | `D193.dc.html` | `components/chat/ContactRequestsPanel.tsx` | Diseñado |
| 194 | Bloquear: confirmación | Móvil | `D194.dc.html` | `components/chat/ui/ConfirmDialog.tsx` (info del contacto) | Integrado |
| 195 | Denunciar una cuenta | Móvil | `D195.dc.html` | `components/chat/ContactInfoPanel.tsx` › `components/chat/ReportMessageSheet.tsx` (modo cuenta), `app/api/moderation/report/route.ts` | Base lista |
| 196 | Contactos en común | Móvil | `D196.dc.html` | `components/chat/ContactRequestsPanel.tsx` | Diseñado |
| 197 | Por qué no importamos tu agenda | Móvil | `D197.dc.html` | `components/chat/ContactRequestsPanel.tsx` | Integrado |
| 198 | Invitar a quien no usa Ledger Chat | Móvil | `D198.dc.html` | `components/chat/ContactRequestsPanel.tsx` (el texto lleva solo el sitio, nunca tu enlace privado) | Integrado |

### Ajustes

| N.º | Diseño | Formato | Archivo del lienzo | Componente o ruta | Estado |
|---|---|---|---|---|---|
| 199 | Ajustes | Móvil | `Ajustes.dc.html` | `components/chat/LedgerSettingsFull.tsx` | Integrado |
| 200 | Cuenta y perfil | Móvil | `AjustesCuenta.dc.html` | `components/chat/LedgerSettingsFull.tsx` (`profileCardBody`) y `components/chat/profile/ProfileShare.tsx` (ola 47: «Cambiar foto» en palabras bajo la foto, «Nombre» y «Sobre ti» como campos con su etiqueta y «Editar» siempre a la vista, que antes solo salía con el ratón encima, y «Persona verificada» con icono y palabra cuando el nombre viene del documento; se quedan la dirección, el saldo, el nombre de usuario y «Borrar la cuenta». La ruta anterior del mapa, `LedgerChatProfile`, es la ficha de otra persona. Nota del tablero corregida: el nombre y la foto los ven también tus contactos y tus grupos, y no se ha encontrado ningún «directorio» que lo respalde. Harness `/chat?e2e=settings`, sección profile, pendiente de captura) | Integrado |
| 201 | Nombre de usuario y enlace | Móvil | `AjustesUsuario.dc.html` | `components/chat/profile/ProfileShare.tsx` (`UsernameEditor`) | Integrado |
| 202 | Seguridad | Móvil | `AjustesSeguridad.dc.html` | `components/chat/LedgerSettingsFull.tsx`, pestaña Seguridad (ola 47: bloqueo con PIN donde existen los PIN, «En este dispositivo» con «Privacidad de pantalla», el mismo ajuste `anti_screenshot` que en Privacidad, y «Actividad › Últimos accesos» (212), antes de Cifrado, Red, Registros y Zona de peligro, que se quedan. Fuera, porque el código no los tiene: la lista de llaves de acceso con sus fechas, «Quitar» una llave y «Bloquear tras»; Face ID pasa a PIN, que es lo que pide el código; tablero corregido y marcado [FUNCIÓN PROPUESTA]. Harness `/chat?e2e=settings`, sección security, pendiente de captura) | Integrado |
| 203 | Almacenamiento y datos | Móvil | `AjustesAlmacenamiento.dc.html` | `components/chat/LedgerSettingsFull.tsx` (por tipo de almacenamiento del navegador, no por vídeos o fotos; sin descarga automática ni ahorro de datos en llamadas: no existen) | Integrado |
| 204 | Idioma | Móvil | `AjustesIdioma.dc.html` | `components/i18n/LanguagePicker.tsx` | Integrado |
| 205 | Chats y mensajes temporales | Móvil | `AjustesChats.dc.html` | `components/chat/LedgerSettingsFull.tsx` (sin «Guardar fotos en la galería» ni «Exportar un chat»: no existen; el 216 es función nueva) | Integrado |
| 206 | Bloqueados | Móvil | `AjustesBloqueados.dc.html` | `components/chat/LedgerSettingsFull.tsx` (sin «Bloquear a alguien» desde aquí: se bloquea desde la información del chat) | Integrado |
| 207 | Privacidad granular | Móvil | `Privacidad.dc.html` | `components/chat/LedgerSettingsFull.tsx` (decisión delegada de Stefan, 16-12-2026, `docs/plan/DECISIONES_2026-12-16.md`: sin plazo de la IP hasta que el código lo cumpla; el texto dice que no está publicado) | Diseñado |
| 208 | Notificaciones | Móvil | `Notificaciones.dc.html` | `components/chat/LedgerSettingsFull.tsx` (Notificaciones; `app/settings/notifications` redirige ahí) | Integrado |
| 209 | Ledger Relay propio | Móvil | `Relay.dc.html` | Sin destino todavía (ola 48: función nueva. `NodeChoiceSheet` es el nodo de Aztec de la wallet, 218; el relay de las llamadas es el TURN del operador, `/api/calls/ice`, y no se puede elegir otro. Ficha `docs/plan/fichas/209-relay-propio.md`, Propuesta; la huella del tablero no se puede comprobar desde una página web) | Diseñado |
| 210 | Ajustes en escritorio | Escritorio | `D210.dc.html` | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 211 | Diagnóstico de mensajería | Móvil | `D211.dc.html` | `components/chat/settings/MessagingStatusPanel.tsx` (sin fila de versión: la versión en marcha está en Acerca de, 223) | Integrado |
| 212 | Últimos accesos | Móvil | `D212.dc.html` | `components/link/LastAccessPanel.tsx`, desde Seguridad › Actividad (ola 47: el dispositivo que guarda la cuenta, «Ahora», y cada ordenador vinculado por su última actividad, `lib/link/last-access.ts`, con la misma respuesta que Dispositivos vinculados; solo lectura, y el aviso lleva a Dispositivos vinculados para desvincular. La nota dice qué es esa hora: cambia cuando el ordenador abre Dispositivos vinculados o pide una firma al teléfono (`touchDevice`). Fuera, porque el servidor no lo guarda: con qué llave entró cada dispositivo («llave de iCloud») y quitar su llave; tablero corregido. Captura `harness-settings-last-access-390x844`, pendiente) | Integrado |
| 213 | Añadir una llave de acceso | Móvil | `D213.dc.html` | `components/link/BackupPasskeyCard.tsx`, en Dispositivos vinculados (ola 48: tarjeta con tokens, «Paso N de 3», dónde conviene guardarla, el error con icono y la espera como palabra en el botón en lugar de una rueda; los tres pasos no cambian. Fuera: elegir en la app «En este dispositivo» o «Llave física USB o NFC», porque lo elige el navegador o el teléfono; pendiente de captura: solo se ve con sesión de llave de acceso y dominio de respaldo) | Integrado |
| 214 | Bloqueo de la app | Móvil | `D214.dc.html` | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 215 | Liberar espacio | Móvil | `D215.dc.html` | `components/chat/LedgerSettingsFull.tsx` | Integrado |
| 216 | Exportar un chat | Móvil | `D216.dc.html` | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 217 | Excepciones de notificaciones | Móvil | `D217.dc.html` | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 218 | Nodo de Aztec | Móvil | `D218.dc.html` | `components/chat/settings/NodeChoiceSheet.tsx` (ola 30: nodo público o propio como grupo de radio y una acción; sin «Recomendado» ni «Comprobar y guardar»: el nodo se comprueba al abrir la wallet, no al guardar; tablero corregido) | Integrado |
| 219 | Cookies y consentimiento | Escritorio | `D219.dc.html` | `components/privacy/CookieContext.tsx` (ola 48: no integrado. Falta una parte: `CookieProvider` guarda `showBanner`, pero ningún componente lo dibuja, así que no hay aviso que vestir. Antes de dibujarlo hace falta inventariar las cookies reales (sesión, pase de la beta, `system_handshake`, conexión de wallet) y decidir el texto con el abogado, porque es un texto de cumplimiento (OD-8)) | Diseñado |
| 220 | Lo que ve nuestro servidor | Móvil | `D220.dc.html` | `components/chat/settings/ServerSeesPanel.tsx` desde Perfil y dispositivos › Quién ve qué (ola 48: «No puede leerlo» y «Sí lo ve», cada fila con icono y palabra y con sus archivos de prueba en `lib/privacy/server-sees.ts`; «Lista completa» abre /docs/data-inventory. `DisclosurePanel` era el panel de un pago. Fuera: «Nunca», porque los mensajes por la vía de respaldo del servidor no van cifrados; los importes de los pagos, que necesitan su propia revisión; el [PLAZO] de la IP, que decide Stefan (207); «y en Novedades», que no existe (048); pendiente de captura) | Integrado |
| 221 | Accesibilidad | Móvil | `D221.dc.html` | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 222 | Uso de datos | Móvil | `D222.dc.html` | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 223 | Sobre Ledger Chat | Móvil | `D223.dc.html` | `components/chat/settings/AboutPanel.tsx` (versión = compilación y commit en marcha) | Integrado |
| 224 | Licencias de código abierto | Móvil | `D224.dc.html` | `components/chat/LedgerSettingsFull.tsx` | Diseñado |

### Apariencia

| N.º | Diseño | Formato | Archivo del lienzo | Componente o ruta | Estado |
|---|---|---|---|---|---|
| 225 | Tema | Móvil | `Apariencia.dc.html` | `components/chat/ThemePickerSheet.tsx`, `lib/chat/themes.ts` (`chatThemeHint`). Se conservan los 40 temas en vez de Claro/Oscuro/Sistema (NORMA §1.6). Sin «Sistema», «Reducir movimiento» (sigue al sistema, sin interruptor) ni «Más contraste» (232): no existen; «Icono de la app» es 229 | Integrado |
| 226 | Tamaño del texto | Móvil | `AparienciaTexto.dc.html` | `components/chat/LedgerSettingsFull.tsx` | Integrado |
| 227 | Fondo de los chats | Móvil | `AparienciaFondo.dc.html` | `components/chat/WallpaperPickerSheet.tsx` (sin «Usar una foto tuya» ni «Mismo fondo en todos los chats»: no existen) | Integrado |
| 228 | Burbujas y densidad | Móvil | `AparienciaDensidad.dc.html` | `components/chat/LedgerSettingsFull.tsx` | Diseñado |
| 229 | Icono de la app | Móvil | `AparienciaIcono.dc.html` | nueva (iOS/Android nativo) (decisión delegada de Stefan, 16-12-2026, `docs/plan/DECISIONES_2026-12-16.md`: necesita app nativa) | Retirado: fuera de la web |
| 230 | Tema oscuro, vista | Móvil | `AparienciaOscuro.dc.html` | `components/chat/ThemePickerSheet.tsx` | Diseñado |
| 231 | Tema oscuro en escritorio | Escritorio | `D231.dc.html` | `components/chat/ThemePickerSheet.tsx` (diálogo centrado con vista previa; nota bajo los temas oscuros, respaldada por `test/unit/chat/theme-contrast.test.ts`). Sin «Sistema»: no existe | Integrado |
| 232 | Más contraste | Móvil | `D232.dc.html` | `components/chat/ThemePickerSheet.tsx` | Diseñado |
| 233 | Texto al 200 % | Móvil | `D233.dc.html` | `components/chat/ThemePickerSheet.tsx` | Diseñado |
| 234 | Emoji del sistema o de la app | Móvil | `D234.dc.html` | `components/chat/ThemePickerSheet.tsx` | Diseñado |
| 235 | Tamaño del texto en escritorio | Escritorio | `D235.dc.html` | `components/chat/LedgerSettingsFull.tsx` (hoja de 226 con cinco tamaños, no cuatro; nota de Ctrl + / Ctrl − solo desde `md`). El mapa apuntaba a `ThemePickerSheet` | Integrado |

### Wallet y pagos

| N.º | Diseño | Formato | Archivo del lienzo | Componente o ruta | Estado |
|---|---|---|---|---|---|
| 236 | Wallet en escritorio | Escritorio | `WalletEscritorio.dc.html` | `components/zk/wallet/WalletUI.tsx` | Protegido |
| 237 | Inicio de la wallet | Móvil | `WalletInicio.dc.html` | `components/zk/wallet/WalletUI.tsx` | Protegido |
| 238 | Crear la wallet privada | Móvil | `WalletCrear.dc.html` | `components/zk/WalletCreation.tsx` | Protegido |
| 239 | Enviar un pago en un chat | Móvil | `PagoEnviar.dc.html` | `components/chat/ZkMoneyModal.tsx` | Protegido |
| 240 | Revisar antes de enviar | Móvil | `PagoRevisar.dc.html` | `components/chat/PaymentDisclosure.tsx` | Protegido |
| 241 | Enviando: prueba en curso | Móvil | `PagoProbando.dc.html` | `components/chat/ProvingStatus.tsx` | Protegido |
| 242 | Pago enviado | Móvil | `PagoEnviado.dc.html` | `components/chat/ZkMoneyModal.tsx` | Protegido |
| 243 | Pago fallido: no se envió nada | Móvil | `PagoFallido.dc.html` | `components/chat/ZkMoneyModal.tsx` | Protegido |
| 244 | Solicitar un pago | Móvil | `PagoSolicitar.dc.html` | `components/chat/PaymentRequestComposer.tsx` | Protegido |
| 245 | Tarjeta de pago en el chat | Móvil | `PagoTarjeta.dc.html` | `components/chat/PaymentCard.tsx` | Protegido |
| 246 | Tarjeta de solicitud en el chat | Móvil | `PagoSolicitudTarjeta.dc.html` | `components/chat/PaymentRequestCard.tsx` | Protegido |
| 247 | Recibir | Móvil | `WalletRecibir.dc.html` | `components/zk/wallet/ReceiversCard.tsx` | Protegido |
| 248 | Actividad de pagos | Escritorio | `WalletActividad.dc.html` | `components/settings/PaymentHistory.tsx` | Protegido |
| 249 | Detalle de un pago | Móvil | `PagoDetalle.dc.html` | `components/zk/wallet/WalletActivity.tsx` | Protegido |
| 250 | Crear un acuerdo | Móvil | `D250.dc.html` | `components/chat/AgreementCard.tsx` | Protegido |
| 251 | Acuerdo en el chat | Móvil | `D251.dc.html` | `components/chat/AgreementCard.tsx` | Protegido |
| 252 | Reclamar un acuerdo | Móvil | `D252.dc.html` | `components/chat/AgreementCard.tsx` | Protegido |
| 253 | Reembolsar un acuerdo | Móvil | `D253.dc.html` | `components/chat/AgreementCard.tsx` | Protegido |
| 254 | Pago por tiempo | Móvil | `D254.dc.html` | `components/chat/AgreementCard.tsx` | Protegido |
| 255 | Pago por tiempo en curso | Escritorio | `D255.dc.html` | `components/chat/AgreementCard.tsx` | Protegido |
| 256 | Depositar desde Ethereum | Escritorio | `WalletDepositar.dc.html` | `components/zk/wallet/oxide/OxideDeposit.tsx` | Protegido |
| 257 | Retirar a Ethereum | Móvil | `D257.dc.html` | `components/zk/wallet/WalletUI.tsx` | Protegido |
| 258 | Comisión pública: consentimiento | Móvil | `ComisionPublica.dc.html` | `components/zk/wallet/PublicFeeConsent.tsx` | Protegido |
| 259 | Comisión: enlace para que paguen | Móvil | `D259.dc.html` | `components/zk/wallet/PublicFeeConsent.tsx` | Protegido |
| 260 | Centro de seguridad de la wallet | Móvil | `WalletSeguridad.dc.html` | `components/zk/wallet/SecurityCenter.tsx` | Protegido |
| 261 | Límites de la beta | Móvil | `WalletLimites.dc.html` | `components/beta/PaymentsAvailability.tsx` | Protegido |
| 262 | Pagos nuevos en pausa | Móvil | `PagosPausa.dc.html` | `components/zk/PrivateWalletStatus.tsx` | Protegido |
| 263 | Recarga necesaria para pagar | Móvil | `D263.dc.html` | `components/zk/wallet/WalletUI.tsx` | Protegido |
| 264 | Saldo privado y saldo público | Móvil | `WalletSaldos.dc.html` | `components/zk/wallet/WalletUI.tsx` | Protegido |
| 265 | Mover a tu saldo público | Móvil | `D265.dc.html` | `components/zk/wallet/WalletUI.tsx` | Protegido |
| 266 | Activos disponibles | Móvil | `D266.dc.html` | `components/zk/wallet/WalletUI.tsx` | Protegido |
| 267 | WalletConnect: conectar | Móvil | `D267.dc.html` | `components/walletconnect/SessionRequestModal.tsx` | Protegido |
| 268 | WalletConnect: firmar | Móvil | `D268.dc.html` | `components/walletconnect/SessionRequestModal.tsx` | Protegido |
| 269 | WalletConnect: sesiones activas | Móvil | `D269.dc.html` | `components/walletconnect/SessionRequestModal.tsx` | Protegido |
| 270 | Wallet de Ethereum conectada | Escritorio | `D270.dc.html` | `components/walletconnect/SessionRequestModal.tsx` | Protegido |
| 271 | Factura privada | Móvil | `D271.dc.html` | `components/zk/wallet/WalletUI.tsx` | Protegido |
| 272 | Propina en una comunidad | Móvil | `D272.dc.html` | `components/chat/SendTipModal.tsx` | Protegido |
| 273 | Tesorería de la comunidad | Escritorio | `D273.dc.html` | `components/zk/wallet/WalletUI.tsx` | Protegido |
| 274 | Pagos en el chat: privacidad | Móvil | `D274.dc.html` | `components/zk/wallet/WalletUI.tsx` | Protegido |
| 275 | Historial exportado | Móvil | `D275.dc.html` | `components/zk/wallet/WalletUI.tsx` | Protegido |
| 276 | Tokens de prueba de la beta | Móvil | `D276.dc.html` | `components/zk/wallet/WalletUI.tsx` | Protegido |
| 277 | Comprobante privado de un pago | Móvil | `D277.dc.html` | `components/zk/wallet/WalletUI.tsx` | Protegido |
| 278 | Pago recibido: aviso | Móvil | `D278.dc.html` | `components/chat/IncomingPaymentNotifier.tsx` | Protegido |
| 279 | Pagar a alguien sin wallet | Móvil | `D279.dc.html` | `components/zk/wallet/WalletUI.tsx` | Protegido |
| 280 | Acuerdo vencido | Móvil | `D280.dc.html` | `components/chat/AgreementCard.tsx` | Protegido |

### Sistema, estado y ayuda

| N.º | Diseño | Formato | Archivo del lienzo | Componente o ruta | Estado |
|---|---|---|---|---|---|
| 281 | Estado del servicio | Móvil | `Estado.dc.html` | `components/status/StatusBoard.tsx` (estado con icono y palabra, sin puntos ni pulso) | Integrado |
| 282 | Ayuda y reporte de problemas | Móvil | `Ayuda.dc.html` | nueva | Diseñado |
| 283 | Estado del servicio en la web | Escritorio | `D283.dc.html` | `components/status/StatusBoard.tsx` (estado con icono y palabra, sin puntos ni pulso) | Integrado |
| 284 | Incidente: detalle | Móvil | `D284.dc.html` | `components/status/StatusBoard.tsx` (cada incidencia se abre al tocarla: qué significa para ti y las comprobaciones de ese día, cada estado con icono y palabra; `incidentChecks` en `lib/status/logic.ts`. Sin «Actualizaciones» ni «Avisarme cuando se resuelva»: las incidencias salen de las mediciones, nadie las escribe y no hay aviso para ellas) | Integrado |
| 285 | Sin conexión en toda la app | Móvil | `D285.dc.html` | `components/chat/SyncStatusStrip.tsx` | Integrado |
| 286 | Error inesperado | Móvil | `D286.dc.html` | `app/error.tsx` + `app/global-error.tsx` | Integrado |
| 287 | Aviso de actualización | Móvil | `D287.dc.html` | `components/ui/GlobalErrorBoundary.tsx` (`UpdateNotice`: sale cuando no se puede cargar una parte del código, lo normal tras publicar una versión; «Actualizar ahora» recarga y «Qué cambia» abre `/docs/changelog`. Sin «Incluye arreglos de seguridad», «no se pierde nada» ni «Luego»: nada lo respalda y la página no puede seguir sin ese código. `public/sw.js` se actualiza solo, sin aviso) | Integrado |
| 288 | Artículo de ayuda | Móvil | `D288.dc.html` | nueva | Diseñado |
| 289 | Problema enviado | Móvil | `D289.dc.html` | nueva | Diseñado |
| 290 | Notificación del sistema: mensaje | Móvil | `D290.dc.html` | `public/sw.js` (notificaciones push; función nueva: no existe la opción «Solo el nombre» y hoy el aviso nunca lleva el remitente sin el texto; añadirla haría pasar el nombre por nuestro servidor y el servicio push, así que necesita ficha) | Diseñado |
| 291 | Notificación del sistema: llamada | Móvil | `D291.dc.html` | nueva | Diseñado |
| 292 | Aviso dentro de la app | Móvil | `D292.dc.html` | nueva | Diseñado |
| 293 | Instalar la app | Móvil | `D293.dc.html` | `components/mobile/PWAInstallBanner.tsx` | Integrado |
| 294 | Navegador no compatible | Escritorio | `D294.dc.html` | `components/system/DeviceChecks.tsx` + `lib/system/deviceChecks.ts` | Integrado |
| 295 | Riesgos de la beta | Móvil | `D295.dc.html` | `components/chat/AlphaRiskAck.tsx` (sin «Tú guardas las claves»: hay recuperación con passkey y con otro dispositivo, así que esa frase no es cierta) | Integrado |
| 296 | Red de Aztec lenta | Móvil | `D296.dc.html` | `components/status/StatusBoard.tsx` (tarjeta arriba de la página de estado cuando no llega un bloque nuevo en más de 10 min, con los minutos medidos y enlace al grupo de Aztec; misma regla que el servidor, `blockState` y `slowBlockMinutes`. No va en la wallet, que está protegida. Sin «[MINUTOS] en confirmar» ni «tu pago no se pierde»: no se mide el tiempo de confirmación) | Integrado |
| 297 | Página no encontrada | Escritorio | `D297.dc.html` | `app/not-found.tsx` | Integrado |
| 298 | Navegación privada detectada | Móvil | `D298.dc.html` | nueva | Diseñado |
| 299 | Sin espacio en el dispositivo | Móvil | `D299.dc.html` | `components/system/DeviceChecks.tsx` + `lib/system/deviceChecks.ts` | Integrado |
| 300 | Reloj del dispositivo desajustado | Móvil | `D300.dc.html` | `components/system/DeviceChecks.tsx` + `lib/system/deviceChecks.ts` | Integrado |

285 diseños tienen ya un componente o ruta donde integrarse; 15 son pantallas nuevas.

## Orden de integración

1. Base: `app/ledger-ds.css` y `components/ledger-ds` (este cambio). No cambia ninguna pantalla.
2. Pantallas de una pieza que ya existen y no tocan dinero: Estado, Novedades, Atajos, Archivados, Bloqueados, Idioma. Un PR por pantalla, con su test y captura en móvil y escritorio.
3. Ajustes y Apariencia (dentro de `LedgerSettingsFull.tsx`, por secciones).
4. Conversación y lista de chats (`LedgerChatV2.tsx`, `MessageBubble.tsx`): las de más uso; detrás de un ajuste hasta comparar rendimiento y memoria con los presupuestos de `docs/ops/slo.md`.
5. Comunidades, Llamadas, Solicitudes e Historias.
6. Wallet y pagos, al final: cada pantalla mantiene sus textos de `lib/payments/disclosure.ts` y sus tests de valor (`test/unit/aztec/*`, `test/unit/protocol/*`) sin cambiar ni una condición.

Las pantallas marcadas «nueva» no tienen componente: necesitan diseño de datos y de API antes que UI.
