# Ficha 088: visor de PDF dentro de la app

```
Estado: Aprobada por el operador (26-12-2026), forma C con `[N]` = 50 páginas: «pdf.js, tope 50» (docs/plan/DECISIONES_2026-12-26.md)
Pantallas: 088
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 88 (24-dic-2026), bloque B del plan («Falta una parte», ola 54), sobre `main` 6ea38af. **Necesita decisión** del operador (§9): la ola 52 lo dejó fuera porque cada forma de enseñar un PDF descifrado dentro de la app cambia la seguridad de la página (la CSP o un lector de terceros que interpreta archivos que manda otra persona). Ninguna toca dinero, claves ni identidad, pero elegir entre ellas es una decisión de seguridad que no toma una ejecución programada. Sin código hasta que la apruebe.

## 1. Hoy (comprobado con `git grep` en `main` 6ea38af)

- Un PDF llega como `hl.attachment` y lo dibuja `components/chat/RemoteAttachmentBubble.tsx`: baja el cifrado de nuestra ruta, comprueba el resumen, lo descifra en el dispositivo y mira sus bytes (`lib/chat/file-sniff.ts` reconoce `%PDF`). Los archivos (`kind: "file"`) **solo se descargan**: el blob se crea como `application/pdf` (el resto como `application/octet-stream`) y un enlace con `download` lo guarda. Hasta 20 MB (`MAX_ATTACHMENT_BYTES`, `lib/chat/remote-attachment.ts`).
- La CSP (`middleware.ts`) tiene `frame-src 'self' https:`, `object-src 'none'` y `worker-src 'self' blob:`. Un `<iframe>` o un `<object>` con el `blob:` del PDF no carga.
- `pdfjs-dist` 5.4.296 ya está en `package-lock.json`, pero solo como dependencia de `pdf-parse`, que usa un script (`scripts/check-document.ts`); nada de la app lo carga.
- `navigator.share` ya se usa para compartir texto (`ContactRequestsPanel.tsx`, `CommunityManage.tsx`), nunca archivos.

## 2. Qué haría (si se decide que sí)

- Tocar un PDF abre una hoja a pantalla completa (`LdSheet`, Escape y Volver la cierran) con: el nombre del archivo, «Página N de M · tamaño», las páginas una debajo de otra, «Buscar en el PDF» y «Abrir con…» (opción C) o «Descargar».
- El archivo no sale del dispositivo: se dibuja desde los bytes ya descifrados. Los enlaces del PDF no se abren solos: al tocarlos, la app pregunta antes de salir, con la dirección completa (pieza nueva: los mensajes no tienen hoy ese aviso).
- Estados: descifrando, PDF dañado o con contraseña («No se puede abrir este PDF. Puedes descargarlo.»), muy grande (más de `[N] páginas`, ver decisión 2), sin conexión (si ya está en la caché, se abre), texto largo, tema oscuro (la página del PDF sigue en blanco; el marco, no) y escritorio.

## 3. Las tres formas posibles

- **A. `frame-src blob:` en la CSP** y un `<iframe>` con el visor del navegador. Poco código, pero deja enmarcar cualquier `blob:` del origen, no solo PDF; un `sandbox` en el iframe no sirve, porque Chrome no abre PDF en iframes con `sandbox`. Además el visor de Chrome en Android y el de Safari en iOS dentro de un iframe no son fiables (no verificado aquí). La desaconsejamos.
- **B. Pestaña nueva con el visor del navegador** (`window.open` del `blob:`). Sin tocar la CSP ni añadir código de terceros, y «Buscar» lo da el navegador. Pero sale de la app (el tablero no), el `blob:` hereda la CSP de la página con `object-src 'none'` y no está comprobado que Chrome y Safari abran así el PDF (**no verificado**: hay que probarlo en H6 antes de decidir), y en la app instalada (PWA) la pestaña nueva se abre fuera.
- **C. Lector propio en el dispositivo con pdf.js** (`pdfjs-dist`, Apache-2.0, ya en el árbol), cargado solo al abrir un PDF, con su worker servido desde nuestro sitio (cabe en `worker-src 'self'`), `isEvalSupported: false` y una versión igual o posterior a la que corrige CVE-2024-4367 (ejecución de código desde un PDF con fuentes manipuladas, arreglada en 4.2.67). Es lo que dibuja el tablero, dentro de la app y con búsqueda propia. Cuesta peso (del orden de 1 MB entre lector y worker, solo cuando se abre un PDF; cifra a medir en el build) y añade un intérprete de archivos ajenos que hay que mantener al día.
- En las tres: sin datos nuevos en el servidor, sin rutas nuevas y sin ajustes.

## 4. API

Ninguna. El PDF sale de la ruta de adjuntos que ya existe y se descifra como hoy.

## 5. Privacidad

- Nada nuevo sale del dispositivo: ni el archivo, ni su nombre, ni qué páginas se leen. Ningún visor externo (Google, Microsoft) ni servicio de conversión.
- «Abrir con…» (C) usa `navigator.share({ files })` donde el sistema lo ofrece: el archivo sale **descifrado** hacia la app que elija la persona, y la hoja lo dice antes («Se abrirá sin cifrar en la app que elijas»). Donde no hay, «Descargar», como hoy.

## 6. Ajustes

Ninguno.

## 7. Tests y criterio de aceptación

- Lógica pura: qué abre el visor (solo `kind: "file"` cuyos bytes son `%PDF`; un archivo que dice ser PDF y no lo es sigue siendo «solo descarga»); el texto de página y tamaño; el límite de páginas.
- C: el lector se carga con `import()` solo al abrir un PDF (test de fuente: no está en el paquete del chat); `isEvalSupported: false`; la versión de `pdfjs-dist` es igual o posterior a 4.2.67; un enlace del PDF no navega sin la confirmación; un PDF dañado da el estado de error, no una excepción.
- A: el test de la CSP (`middleware.ts`) fija exactamente qué se añade a `frame-src`.
- Pantalla: textos con `t()`, hoja con Escape y Volver, objetivos de 44 px, nada solo en hover.
- Aceptación en H6 (iPhone Safari y Android Chrome reales) y en escritorio: un PDF de 14 páginas enviado entre dos cuentas propias se abre dentro de la app, se busca una palabra y se descarga; la pestaña de red no muestra ninguna petición fuera de nuestro sitio.

## 8. Textos del tablero que cambian

- «contrato-v3.pdf», «Página 2 de 14 · 2,4 MB» son ejemplos; el tamaño sale de `contentLength`.
- «Abrir con…»: solo donde el sistema permite compartir archivos; si no, «Descargar».
- «Buscar en el PDF»: con C, la propia; con B, la del navegador; con A, depende del navegador.

## 9. Riesgos, lo que no se hace y decisiones

- **Decisión 1 (el operador):** A, B o C. Recomendación nuestra: C, porque es la única que se queda dentro de la app sin abrir la CSP, y el riesgo de pdf.js se acota con la versión, `isEvalSupported: false` y su carga solo al abrir un PDF. B, como paso intermedio, solo si la prueba de H6 demuestra que el `blob:` se abre en una pestaña con nuestra CSP.
- **Decisión 2 (el operador):** `[N]`, el máximo de páginas que se dibujan antes de proponer la descarga (los adjuntos ya están limitados a 20 MB).
- Riesgos: un PDF malicioso contra el lector (C) o contra el visor del navegador (A, B); por eso los PDF nunca se abren solos, solo al tocarlos, como hoy la descarga. El peso de C en conexiones lentas.
- No se hace: editar, firmar ni rellenar PDF; miniaturas en la burbuja (necesitarían dibujar el PDF sin que la persona lo pida); enviar el PDF a ningún servicio.
