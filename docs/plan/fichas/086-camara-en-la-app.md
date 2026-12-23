# Ficha 086: cámara dentro de la app

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 086
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 38 (15-dic-2026). Integrada en la ola 75 (23-dic-2026), sobre `main` 8efdada; lo hecho, al final («Ola 75: lo que se hizo»).

## 1. Hoy

- La cámara del chat es la del sistema: un `<input type="file" accept="image/*,video/*" capture="environment">` (`components/terminal/LedgerChatV2.tsx`, `cameraRef`, entrada «Camera» del cajón de adjuntos y botón del compositor). Notas privadas usa lo mismo con `accept="image/*"` (`components/chat/PrivateNotesView.tsx`, `camPick`).
- No hay visor propio, ni botón de cambiar de cámara, ni galería, ni grabación de vídeo en la app: todo eso lo pone el sistema operativo, o el selector de archivos en un ordenador.
- Lo que se hace después sí es nuestro (`handleFileUpload` → `prepareAttachmentMessage`, `lib/chat/send-attachment.ts`):
  - las fotos fijas de hasta 20 MB se vuelven a codificar en JPEG en el navegador (`lib/chat/compress-image.ts`), y eso quita los metadatos (EXIF, también la posición GPS);
  - **si el navegador no puede decodificar la foto** (por ejemplo, HEIC en un navegador que no lo lee), o pasa de 20 MB, o es un PNG pequeño, **se envía tal cual, con sus metadatos**;
  - después se cifra en el dispositivo y solo sube el texto cifrado (o va dentro del mensaje XMTP si no hay almacenamiento).
- Por eso el tablero ya no dice «La foto se envía sin ubicación ni datos de la cámara» (no es siempre verdad): ahora dice «La foto se cifra en este dispositivo antes de salir» (`docs/design/canvas/gen/s2.py`).

## 2. Qué haría

Una pantalla de cámara propia, a pantalla completa y oscura, como el tablero:
- título «Foto para <nombre>»; Cerrar; Cambiar de cámara (solo si el dispositivo tiene más de una);
- visor con `getUserMedia({ video })`; disparador de 76 px; Galería (abre el selector actual); Grabar vídeo (`MediaRecorder`), con icono y palabra mientras graba y sin nada que palpite;
- la foto hecha pasa por el mismo `prepareAttachmentMessage` que hoy, sin cambiar el envío;
- sin permiso de cámara: la pantalla de permiso que ya existe para el micrófono (085) con su texto para la cámara; sin cámara: se cae al `<input capture>` de hoy;
- al cerrar o al salir de la pestaña, la cámara se apaga (`track.stop()`), y se comprueba con un test.

Estados: cargando la cámara, sin permiso, sin cámara, grabando, error al enviar («No se envió nada» solo cuando es verdad), texto largo en alemán, 200 % y escritorio (en escritorio se mantiene el selector de archivos).

## 3. Datos

Nada nuevo se guarda. La imagen vive en memoria hasta que se envía o se descarta. Sin servidor nuevo y sin Prisma.

## 4. API

Ninguna ruta nueva. El envío usa las rutas de adjuntos que ya existen.

## 5. Privacidad

- Nada sale del dispositivo hasta pulsar Enviar; sale cifrado, como hoy.
- Una foto hecha con la cámara de la app se dibuja en un canvas: no lleva EXIF ni GPS por construcción. Con eso, para las fotos hechas así, la frase del tablero sí sería verdad.
- Para fotos elegidas de la galería sigue la regla de hoy (se quitan si se pueden volver a codificar). Propuesta: cuando no se pueda, avisar antes de enviar («Esta foto se enviará con sus datos originales»). Eso es texto nuevo de privacidad: El operador decide.
- El servidor no ve nada nuevo: la pantalla 220 no cambia.

## 6. Ajustes

Ninguno nuevo. Si se quisiera elegir «cámara de la app o del sistema», sería una clave nueva en `lib/settings/schema.ts` con su efecto en `test/unit/settings/settings-effects.test.ts`.

## 7. Tests y criterio de aceptación

- Lógica en `lib/` (elegir cámara, cambiar de cámara, apagar pistas) con un `getUserMedia` falso: la cámara se apaga al cerrar, al ocultar la pestaña y tras enviar; sin permiso o sin cámara se cae al selector.
- La foto del canvas no lleva EXIF (comprobar los bytes del JPEG: sin segmento APP1 `Exif`).
- Test de fuente: un `h1`, botones de 44 px con etiqueta, nada solo en hover, nada en bucle.
- Harness `/chat?e2e=conversation&state=camera` con un `MediaStream` falso y captura en `scripts/ui/screenshots.mjs`.
- Aceptación: en iPhone Safari y Android Chrome (H6) se hace una foto, llega cifrada y sin EXIF, y la cámara queda apagada al cerrar.

## 8. Textos del tablero que cambian

- «La foto se envía sin ubicación ni datos de la cámara» → «La foto se cifra en este dispositivo antes de salir» (hecho en esta ola). Si se aprueba la ficha, se puede volver a decir lo de la ubicación solo para fotos hechas con la cámara de la app.
- Galería y vídeo dependen de lo que permita cada navegador; donde no se pueda, el botón no aparece.

## 9. Riesgos y lo que no se hace

- Safari en iOS limita `getUserMedia` en apps instaladas y pide permiso a menudo: el selector del sistema sigue siendo la vía segura.
- No se toca el envío, el cifrado ni los límites de tamaño.
- No se edita la foto (eso es 087, otra ficha).

## Ola 75: lo que se hizo

- `lib/chat/in-app-camera.ts` (lógica pura) y `components/chat/conversation/CameraSheet.tsx` (`CameraFrame` sin lógica y `CameraSheet` con ella).
- En `components/terminal/LedgerChatV2.tsx`, el botón de cámara del compositor y la entrada «Cámara» del cajón llaman a `openCamera`: en un móvil con `getUserMedia` en una página segura abre la cámara de la app; en un ordenador o sin `getUserMedia`, el `<input capture>` de siempre. Sin conexión, el mismo aviso que al adjuntar.
- La foto se dibuja desde el visor en un lienzo (lado largo de 2048 como máximo, JPEG al 0,9): sin EXIF por construcción. Pasa al editor de 087 y de ahí al envío de siempre (`sendPickedFile` → `prepareAttachmentMessage`).
- Vídeo con `MediaRecorder`, MP4 si el navegador lo graba y si no WebM; el botón no sale si no puede grabar. El micrófono se pide solo al empezar a grabar; si no se concede, se graba sin sonido y la pantalla dice «Sin sonido». El vídeo va al envío de siempre.
- Cambiar de cámara solo con dos o más cámaras (`enumerateDevices`). La cámara frontal se ve como un espejo en el visor; la foto sale sin girar.
- Se apaga todo (`stopStreams`) al cerrar, al ocultar la página (y una grabación en marcha se descarta: «La grabación se detuvo. No se envió nada»), al desmontar y tras la foto o el vídeo. Una cámara que responde tarde a un arranque que ya no es el último se apaga al momento.
- Rechazada: la hoja de permiso de 085 (`PermissionSheet`, `kind: 'camera'`) con «Usar la cámara del sistema» e «Intentarlo de nuevo». Sin cámara, cámara ocupada o fallo: dicho con palabra e icono, con «Usar la cámara del sistema».
- Harness `/chat?e2e=conversation&sheet=camera`, con una cámara hecha de un lienzo (`captureStream`), sin cámara real ni red; captura en `scripts/ui/screenshots.mjs` (pendiente de revisar).
- Test: `test/unit/chat/camera-board-086.test.ts`.

**Lo que no se hizo y por qué:**
- No hay tope de duración del vídeo: el vídeo se guarda en memoria hasta enviarlo y pasa por los límites de tamaño del envío de siempre. Un tope sería una cifra del operador.
- El aviso «Esta foto se enviará con sus datos originales» para fotos de la galería que no se pueden volver a codificar (punto 5) no se hizo: es texto nuevo de privacidad que decide el operador.
- La pantalla no dice «sin ubicación»: se queda la frase del tablero («La foto se cifra en este dispositivo antes de salir»), que vale para fotos y vídeos.
- Notas privadas (`PrivateNotesView`) sigue con la cámara del sistema.
- Sin probar en iPhone Safari ni en Android Chrome (H6), ni con dos clientes.

