# Ficha 154: historias archivadas

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas, no fija texto legal, no modera a nadie y no guarda nada nuevo de las historias en el servidor (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 154
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 72 (23-dic-2026), antes del código.

## 1. Hoy

Comprobado con `git grep` sobre `main` e5ac18a:
- Una historia es un texto, una foto o un vídeo de 30 s como máximo. Vive 24 h en nuestro servidor (`TTL_MS` en `app/api/chat/stories/route.ts` y en `app/api/chat/stories/media/route.ts`, que borra los medios caducados). No es de extremo a extremo: los medios van cifrados en reposo con una clave guardada en el propio registro (`lib/chat/status-media.ts`).
- La pestaña Historias (`components/chat/LedgerUpdatesTab.tsx`) enseña tus historias activas en «Mi estado» (`mine`) y las abre en el visor (`components/chat/status/StoryViewer.tsx`). Al pasar las 24 h desaparecen: no queda copia en ningún sitio.
- No existe ningún archivo de historias. Lo que la app guarda en el dispositivo vive en IndexedDB sin cifrar (por ejemplo `lib/chat/indexeddb.ts`), y «Borrar todos los datos» lo quita (`lib/settings/localWipe.ts`).

## 2. Qué hace

- Un ajuste nuevo, «Archivar mis historias», apagado por defecto.
- Encendido, cada dispositivo tuyo que abre la pestaña Historias guarda una copia de tus historias activas: el texto, o la foto o el vídeo ya descifrados (los mismos bytes que enseña el visor). La copia se toma mientras la historia está activa, porque después el servidor ya no tiene el medio.
- En la pestaña Historias, debajo de «Mi estado», una fila «Historias archivadas» abre la hoja del tablero: título, «Solo las ves tú», la cuadrícula con la fecha de cada una, y el interruptor «Archivar mis historias» con su línea.
- La hoja enseña solo las historias que ya han caducado (las activas siguen en «Mi estado»), de la más nueva a la más vieja.
- Tocar una abre su vista grande con «Borrar del archivo» (con `ConfirmDialog`). Al final de la hoja, «Borrar el archivo» lo vacía (también con `ConfirmDialog`).
- Si borras una historia activa (en «Mi estado» o desde el visor), se borra también su copia: borrar es borrar.
- Apagar el interruptor deja de guardar copias nuevas; las que hay se quedan hasta que las borras.

Casos límite: la misma historia vista dos veces (se guarda una vez: la clave es su id); una historia que ya caducó antes de abrir la pestaña (no se puede archivar: el medio ya no está; el texto tampoco llega, porque el servidor ya no la devuelve); un medio que no se descarga o no se descifra (no se guarda nada de esa historia y se vuelve a intentar la próxima vez); almacenamiento lleno o IndexedDB bloqueado (no se guarda y la hoja lo dice con icono y palabra); sin IndexedDB (navegación privada muy restringida): el archivo está vacío y la hoja lo explica igual; otra cuenta en el mismo navegador: cada cuenta tiene su propia base (`ledger-story-archive-<dirección>`).

## 3. Datos

- Dispositivo: IndexedDB `ledger-story-archive-<dirección en minúsculas>`, almacén `stories`, clave `id`. Cada entrada: `id`, `kind` (`text`, `image` o `video`), `text` (solo texto), `blob` y `mime` (solo medios), `createdAt`, `expiresAt`, `savedAt`.
- Sin copia en el servidor, sin Prisma, sin migración. El archivo no se sincroniza entre dispositivos: cada uno guarda lo que vio.
- Ajuste sincronizado: `story_archive` (booleano).
- «Borrar todos los datos» borra también esta base.

## 4. API

Ninguna ruta nueva ni cambiada. La copia sale de lo que ya devuelve `GET /api/chat/stories` y, para los medios, de la misma descarga que hace el visor (`loadStatusMedia`).

## 5. Privacidad

- Sale del dispositivo: nada nuevo de las historias. Para guardar un medio, el dispositivo lo descarga una vez de nuestro servidor, como cuando lo abres en el visor.
- Nuestro servidor: ve el ajuste `story_archive` (sí o no), como el resto de tus ajustes sincronizados. No guarda ni ve el archivo. La pantalla 220 gana la fila «Tus ajustes», que antes faltaba aunque el servidor ya los guardaba (`lib/settings/store.ts`).
- XMTP: nada.
- Las personas que vieron la historia: no reciben nada y no saben que la archivas.
- La copia está sin cifrar en el almacenamiento del navegador, como el historial de chats de este dispositivo. La hoja no dice «cifrado».

## 6. Ajustes

`story_archive: false` en `lib/settings/schema.ts`, con su entrada en `lib/settings/effects.ts` (efecto en `components/chat/LedgerUpdatesTab.tsx`).

## 7. Tests y criterio de aceptación

`test/unit/chat/story-archive-board-154.test.ts`:
- lógica: solo se archivan historias tuyas, activas y que no están ya en el archivo; textos vacíos y tipos desconocidos se descartan; la hoja enseña solo las caducadas, de la más nueva a la más vieja; la fecha sale con `Intl` en el idioma de la app;
- almacén (con `fake-indexeddb`): guardar dos veces la misma deja una; borrar una y vaciar; cada cuenta en su base; borrar la base;
- ajuste: `story_archive` en el esquema con `false` y en el registro de efectos;
- fuente: la pestaña archiva solo con el ajuste encendido, borra la copia al borrar una historia, abre la hoja desde la fila; la hoja es la del tablero (título, «Solo las ves tú», interruptor y su línea), confirma con `ConfirmDialog`, estados con icono y palabra, nada que dependa del hover, textos en es, de, ru y zh; «Borrar todos los datos» borra la base; arnés `sheet=story-archive` y su captura.

Criterio: con el ajuste encendido, una historia que publicas y abres en la pestaña aparece en «Historias archivadas» cuando pasan sus 24 h, también sin conexión, y desaparece si la borras.

## 8. Textos del tablero que cambian

- «Al caducar, se guardan en este dispositivo» pasa a «Cada dispositivo tuyo que abre Historias guarda una copia y la enseña aquí cuando pasan las 24 horas»: la copia se toma antes de caducar y solo en los dispositivos que abren la pestaña.

## 9. Riesgos y lo que no se hace

- No se archiva en el servidor ni se alarga el plazo de 24 h: eso cambiaría lo que guarda nuestro servidor y necesitaría decisión del operador.
- No se vuelve a publicar una historia archivada ni se comparte desde el archivo.
- Sin tope de tamaño propio: manda la cuota del navegador. Un tope sería un dato del operador.
- Las copias de medios ocupan espacio en el dispositivo (hasta 20 MB por historia, `STATUS_MEDIA_MAX_BYTES`).
