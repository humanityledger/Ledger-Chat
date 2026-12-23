# Ficha 087: editar una foto antes de enviarla

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 087
Clase PROTOCOLO: (d) propuesta nuestra
```

Ola 63, 23-12-2026. Escrita sobre `main` c29ceb7.

## 1. Hoy

- Una foto elegida con la cámara o la galería (`cameraRef` y `galleryRef` en `components/terminal/LedgerChatV2.tsx`, `handleFileUpload`) se envía en el acto, sin vista previa ni editor.
- `lib/chat/send-attachment.ts` (`prepareAttachmentMessage`) vuelve a codificar las fotos de hasta 20 MB con `lib/chat/compress-image.ts` (`shrinkPhoto`), lo que quita los metadatos cuando el navegador puede decodificarla; después cifra el archivo en el dispositivo y sube solo el texto cifrado (o lo manda dentro del mensaje de XMTP si ocupa 700 KB o menos y el almacenamiento falla).
- No existe ningún editor: `git grep -n -i "crop\|recortar"` en `components` y `lib` no da nada de fotos.
- Un mensaje de adjunto no lleva texto (`lib/chat/remote-attachment.ts`): no hay pie de foto.

## 2. Qué hace

- Al elegir una foto fija (JPEG, PNG, WebP, HEIC/HEIF) de hasta 20 MB con la cámara o la galería, se abre el editor encima del chat, en oscuro como el tablero. Los documentos (clip), los vídeos, los GIF y las fotos de más de 20 MB siguen como hoy.
- Herramientas, en el orden del tablero:
  - **Recortar:** se ve la foto entera y se arrastra para elegir la parte que se envía; «Girar» da un cuarto de vuelta; «Toda la foto» quita el recorte.
  - **Dibujar:** trazo blanco a mano.
  - **Tapar:** se arrastra un rectángulo que se pinta de tinta opaca (`#15171c`).
  - **Texto:** una línea (80 caracteres como máximo), blanca con borde oscuro; se coloca tocando la foto o con «Añadir» (al centro).
- «Deshacer» quita el último cambio, sea cual sea. Cerrar con cambios pide confirmación (`ConfirmDialog`: «¿Descartar los cambios?»); sin cambios cierra sin preguntar. Escape y «atrás» del móvil (`useBackLayer`) hacen lo mismo que cerrar.
- **Enviar sin cambios** manda el archivo elegido por el mismo camino de antes (`prepareAttachmentMessage`).
- **Enviar con cambios** dibuja de nuevo la foto desde sus píxeles y los cambios en un lienzo aparte, la codifica como un JPEG nuevo (calidad 0,92, 2048 px como máximo en el lado largo) y manda ese archivo por el mismo camino.
- Cambiar de chat con el editor abierto lo cierra sin enviar nada; la foto se manda siempre al chat en el que se eligió.
- Estados: abriendo (bloque gris sin brillo y «Abriendo la foto…»), lista, preparando («Preparando…», botón desactivado), error al abrir (el navegador no puede decodificarla, por ejemplo HEIC fuera de Safari: «Esta foto no se puede editar en este navegador» con «Enviar tal cual» y «Cancelar»), error al preparar («No se pudo preparar la foto. No se envió nada.», y se puede volver a intentar). Sin conexión el editor no se abre: sale el aviso de siempre.

## 3. Datos

- Todo en memoria del navegador mientras el editor está abierto: la foto decodificada en un lienzo y la lista de cambios (`lib/chat/photo-edit.ts`, `editReducer`, 200 cambios como máximo y 2000 puntos por trazo). Nada se guarda en `localStorage`, en el canal de sincronización, en XMTP ni en el servidor.
- Sin cambios de Prisma ni migraciones.

## 4. API

Ninguna ruta nueva. El editor no hace ninguna petición; el envío es el de siempre (`/api/chat/attachments` con el archivo ya cifrado, o XMTP).

## 5. Privacidad

- Sale del dispositivo: lo mismo que hoy, el archivo cifrado. Con cambios, ese archivo es la foto nueva: lo tapado es pintura en sus píxeles, lo recortado no está y los metadatos de la cámara (EXIF, con la posición GPS si la había) no pasan, porque la imagen se codifica desde cero. El original no se envía.
- Nuestro servidor ve lo mismo que hoy: un bloque cifrado y su tamaño. La pantalla 220 no cambia.
- La otra persona recibe la foto editada y nada del original.
- Límite que se dice: sin cambios se envía la foto como antes, y sus metadatos solo se quitan si `compress-image.ts` puede volver a codificarla. Por eso el texto «sin los datos de la cámara» sale solo cuando hay cambios.
- Tapar es opaco a propósito: un difuminado o un pixelado se pueden revertir en parte, y el texto del tablero «Difuminar» prometería más de lo que protege.

## 6. Ajustes

Ninguno. No hay interruptor para saltarse el editor: «Enviar» sin tocar nada manda la foto tal cual.

## 7. Tests y criterio de aceptación

`test/unit/chat/photo-edit-board-087.test.ts`:
- qué archivos abren el editor (tipos, 0 bytes, límite de 20 MB, parámetros en el tipo);
- tamaño de trabajo (no amplía, 2048 en el lado largo, redondeo);
- rectángulos (esquinas en cualquier orden, recorte a los bordes, mínimo de 8 px, valores no finitos);
- giros: ida y vuelta de coordenadas en los cuatro giros, con y sin recorte, y tamaño de salida;
- `hasEdits`: sin cambios, cuatro giros, recorte igual a la foto entera, deshacer hasta el principio;
- texto: caracteres de control, espacios, 80 caracteres, texto vacío no añade nada;
- reductor: deshacer, reiniciar, máximo de cambios, trazo vacío;
- dibujo con un contexto falso: la foto se dibuja una vez y antes que cualquier marca; tapar es `fillRect` opaco después de la foto; el recorte recorta (clip) y el giro transforma; la foto enviada no lleva contorno ni lo que se está arrastrando;
- nombre del archivo nuevo (`.jpg`, sin barras);
- fuente: textos por `t()` y en los cuatro idiomas, `ConfirmDialog`, sin `window.confirm`, sin acciones solo con el ratón encima, `data-chat-theme="dark"`, el envío con cambios sale del lienzo y no del original, sin peticiones de red; en `LedgerChatV2` solo cámara y galería abren el editor;
- marcado del marco (`PhotoEditorFrame`): un `h1`, las cuatro herramientas con icono y palabra y `aria-pressed`, estados de carga y error.

Aceptación: con cambios, el archivo que llega a `prepareAttachmentMessage` es un `image/jpeg` nuevo salido del lienzo; sin cambios, es el archivo elegido. Los tests anteriores pasan.

## 8. Textos del tablero que cambian

- «Difuminar» pasa a «Tapar» (pintura opaca; ver §5). Generador corregido (`docs/design/canvas/gen/s2.py`).
- El campo «Añade un comentario» se quita: un adjunto no lleva texto. En su lugar, «Enviar» y la frase de lo tapado.

## 9. Riesgos y lo que no se hace

- No hay pie de foto, ni filtros, ni pegatinas, ni editar varias fotos a la vez, ni editar vídeos.
- El texto no se mueve después de ponerlo (se deshace y se vuelve a poner).
- El recorte es libre, sin proporciones fijas ni asas en las esquinas.
- Una foto muy grande se edita a 2048 px en el lado largo; es lo mismo a lo que `compress-image.ts` la reduce al enviarla.
- En un móvil con poca memoria, decodificar una foto de 20 MB puede fallar: sale el estado de error con «Enviar tal cual».
