# Ficha 222: Uso de datos

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 222
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 23 de diciembre de 2026 en la ola 78, sobre `main` en c49375c. Se revierte con una palabra del operador.

## 1. Hoy (comprobado con `git grep`)

- Ajustes › Almacenamiento y datos (`components/chat/LedgerSettingsFull.tsx`, diseño 203) mide lo que la web **guarda** en el dispositivo (`lib/storage/usage.ts`), no lo que **gasta** de red. No hay ningún contador de datos.
- «Ahorro de datos» existe solo para las videollamadas: `call_data_saver` (`lib/settings/schema.ts`; `lib/calls/start-prefs.ts`, diseño 180): 360p a 15 imágenes por segundo. No hay ninguna opción de «sin descargas automáticas»: un archivo se descarga cuando se ve su mensaje.
- Los archivos cifrados pasan por nuestro almacenamiento en estos puntos, todos en código nuestro:
  - subida: `prepareAttachmentMessage` (`lib/chat/send-attachment.ts`), las piezas de `sendLargeFile` (`lib/chat/large-file.ts`) y `uploadStatusMedia` (`lib/chat/status-media.ts`);
  - bajada: `load` de `components/chat/RemoteAttachmentBubble.tsx`, `receiveLargeFile`, `loadStatusMediaBlob` y la copia de un adjunto de las notas privadas (`lib/chat/private-notes.ts`).
- Las llamadas ya leen `RTCPeerConnection.getStats()` cada 2 s para la calidad (`LedgerChatV2`, efecto de `callState === 'active'`).
- Los mensajes van por el cliente de XMTP (WebAssembly en un worker) y la wallet por el nodo de Aztec: ninguno de los dos dice cuántos bytes mueve, y la wallet está protegida.

## 2. Qué hace

- En Almacenamiento y datos, debajo de lo que ocupa el dispositivo, la tarjeta «Uso de datos»:
  - «Este mes», o «Desde 23 de diciembre» si este dispositivo empezó a contar a mitad de mes;
  - «Archivos y fotos» (archivos cifrados que enviaste o abriste) y «Llamadas» (voz y vídeo, enviados y recibidos), en KB, MB o GB como el resto de la pantalla;
  - «Ahorro de datos», interruptor de `call_data_saver`: el mismo ajuste que Llamadas › Calidad de vídeo, sincronizado como ya lo estaba;
  - «Las cifras se cuentan en este dispositivo y no se envían.» y «Los mensajes y la wallet no se cuentan aquí: sus librerías no informan de lo que usan.»
- Estados: cargando (puntos suspensivos, sin brillo); vacío («Aún no se ha contado nada este mes.»); con almacenamiento bloqueado o lleno, la pantalla enseña cero y no cuenta, sin error.
- Casos límite:
  - el día 1 de cada mes, por el reloj del dispositivo, el contador vuelve a cero y cuenta desde ese día;
  - un archivo abierto otra vez sale de la caché del navegador: cuenta una vez al mes por dispositivo (se recuerdan los 1.000 últimos);
  - una llamada cuenta lo que su conexión movió desde la lectura anterior; si el total baja (transporte nuevo tras un cambio de red), cuenta desde cero; si el efecto se repite con la misma conexión, no se cuenta dos veces;
  - cifras no válidas (negativas, no finitas, cero) se ignoran; un solo aviso no suma más de 40 GB.

## 3. Datos

- Un objeto en `localStorage`, clave `ledger_data_usage`: `{ v: 1, month: "AAAA-MM", since, files, calls, seen: [prefijos de 16 hex] }` (`lib/chat/data-usage.ts`).
- Solo en este dispositivo: **no** entra en el canal de sincronización (cada dispositivo gasta su propia red) ni en Prisma ni en XMTP.
- «Borrar todos los datos» lo quita (`lib/settings/localWipe.ts` borra las claves `ledger_*`).

## 4. API

Ninguna ruta nueva. Nada se pide al servidor para esta pantalla.

## 5. Privacidad

- Qué sale del dispositivo: nada. Las cifras y la lista de prefijos de huellas se quedan en el navegador.
- Nuestro servidor, XMTP y las demás personas: nada nuevo. La pantalla 220 no cambia.
- Los prefijos de las huellas (`contentDigest`) solo sirven para no contar dos veces el mismo archivo; ya estaban en los mensajes de este dispositivo.

## 6. Ajustes

Ninguno nuevo. El interruptor usa `call_data_saver`, que ya tiene su valor por defecto y su efecto registrado.

## 7. Tests y criterio de aceptación

`test/unit/settings/data-usage-board-222.test.ts`:
- `monthOf`, `monthStart`, `parseDataUsage`: otra forma = nada contado; mes anterior = cero desde el día 1; `since` dentro del mes; `seen` acotado.
- `addUsage`: suma por tipo; ignora cifras no válidas y tipos desconocidos; cuenta una vez por huella; cambia de mes; tope por aviso; `seen` no pasa de 1.000.
- `recordDataUsage` y `readDataUsage` con un almacenamiento falso, uno que falla al escribir y ninguno: nunca lanzan.
- `callBytesFromStats`: transporte primero, pares de candidatos en Firefox, nada = null. `callBytesDelta`: primera lectura, diferencia, total que baja, conexiones distintas.
- Fuente: cada punto de subida y bajada cuenta después del éxito (y las bajadas con la huella); la llamada cuenta en el bucle de calidad; la tarjeta usa `t()`, piezas `ld-*`, nada en bucle ni con hover, ningún color fuera de los tokens; está en Almacenamiento y datos; la clave empieza por `ledger_` (la borra «Borrar todos los datos»); los cuatro idiomas tienen los textos.

Aceptación: tras enviar una foto y hacer una llamada en un navegador, Ajustes › Almacenamiento y datos › Uso de datos enseña cifras distintas de cero en «Archivos y fotos» y «Llamadas»; en otro dispositivo de la misma cuenta siguen a cero.

## 8. Textos del tablero que cambian

- Fuera «Mensajes» y «Wallet»: no se pueden medir (librerías que no lo dicen) y la wallet está protegida. La pantalla lo dice.
- «Menos calidad en llamadas, sin descargas automáticas» pasa a «Las videollamadas empiezan a 360p y 15 imágenes por segundo»: no hay descargas automáticas que apagar.
- Corregido en el generador (`docs/design/canvas/gen/s4.py`).

## 9. Riesgos y lo que no se hace

- Es una cifra aproximada por abajo: no cuenta cabeceras HTTP de los archivos, ni la última lectura de una llamada (hasta 2 s), ni el tramo final si la pestaña estaba oculta al colgar, ni la pantalla compartida (otra conexión), ni los adjuntos pequeños que viajan dentro del mensaje cuando no hay almacenamiento.
- Un archivo que se vuelve a descargar porque el navegador lo sacó de su caché no se cuenta otra vez ese mes.
- Sin botón de «Restablecer» (no está en el tablero); «Borrar todos los datos» lo pone a cero.
- No se toca la wallet ni el nodo de Aztec.
