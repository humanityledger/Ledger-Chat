# Verificación — arranque, visibilidad y documentación (Android, iOS, PC) — 18-Dic-2026

Prompt: Claude Doc «PROMPT — Comprobación de arranque, visibilidad y documentación de Ledger Chat
(Android, iOS y PC)». Rama `claude/arranque-visibilidad`, desde main `e6bf198` (con el PR #612 ya
fusionado).

## Resumen

- P0 corregidos con test: V01, V04 y V05 (bucle de recarga, logo sin fin, almacenamiento que no abre).
- P1 corregidos con test: V02, V03, V06, V07, V08, V12, y V37 (nuevo: los botones de los errores de
  sesión no salían fuera del inglés).
- Documentación: DOC02 es cierta, sin cambios. DOC01 queda como decisión del operador.
- Sin probar: las demás filas V necesitan dispositivo real o el entorno desplegado (más abajo).
  No se dan por buenas.
- No se ha tocado nada de `keys.ts`, `passkey.ts`, derivación de cuentas, CSP, middleware, G8,
  migraciones ni dependencias. Ninguna supresión nueva.

## Casos corregidos

| ID | Prioridad | Qué cambia | Test | Commit |
|---|---|---|---|---|
| V01 | P0 | Si un chunk falla siempre, como máximo 2 recargas automáticas en 2 min. Después, un panel traducido con «Volver a cargar». Si el fallo se repite justo después de una recarga, el panel sale en vez de dejar la página rota sin decir nada. La página que ya está recargando ignora más errores (`lib/boot/chunk-recovery.ts`, script en línea de `app/layout.tsx`). | system/boot-chunk-recovery, system/sw-build-caches (guarda) | 5a7361f, 450f5c3 |
| V04 | P0 | «Loading your account» y la descarga del chat usan `BootWait`: a los 12 s, un aviso y «Volver a cargar». La espera sigue, así que no interrumpe a un móvil lento. | system/boot-waits-and-storage | 5a7361f |
| V05 | P0 | DeviceChecks abre una base IndexedDB de prueba. Si el navegador la rechaza, se añade a la página de funciones que faltan. Si la respuesta es lenta, no bloquea a nadie. | system/boot-waits-and-storage | 5a7361f |
| V02 | P1 | El worker se registra como `/sw.js?v=<build>`: cada despliegue instala uno nuevo, que borra las páginas guardadas por el anterior. Sin red ya no se sirve una página vieja cuyos scripts no existen. | system/sw-build-caches (worker en un ámbito simulado) | c498862 |
| V03 | P1 | Los scripts, fuentes y `.wasm` (con hash en el nombre) comparten una caché entre builds, limitada a las 600 entradas más recientes. | system/sw-build-caches | c498862, 450f5c3 |
| V06 | P1 | En una ventana privada donde `localStorage` no guarda, la app lo avisa una vez por pestaña: nada queda al cerrar la ventana y cómo seguir con la sesión iniciada. En la mayoría de navegadores actuales `localStorage` sí funciona en privado, así que el aviso solo sale cuando de verdad se usa el respaldo. | system/boot-waits-and-storage | c517f4b |
| V07 | P1 | Un solo manifiesto: `public/manifest.json` es igual que `app/manifest.ts`, y desaparece el bloqueo en vertical en tabletas, plegables y ordenadores. | system/manifests-agree | 457007f |
| V08 | P1 | Los errores de sesión dicen en lenguaje llano qué pasó y qué hacer: firma rechazada, 10 dispositivos, módulo no descargado, WebAssembly bloqueado y fallo genérico. Están en es, ru, de y zh. | system/init-error-kinds | 3d138c6 |
| V37 | P1 | Nuevo. PadlockLoader elegía sus botones buscando palabras inglesas dentro del mensaje ya traducido. En es, ru, de y zh, el error de límite de dispositivos no ofrecía «Borrar este dispositivo y reintentar», ni los errores de wallet «Reconectar». Ahora se compara con cada texto conocido en inglés y en el idioma de la persona (`lib/chat/init-errors.ts`). | system/init-error-kinds | 3d138c6 |
| V12 | P1 | Las notificaciones que escribe el propio worker («New message»…) salen en el idioma de la persona. La página le pasa sus traducciones, que el worker conserva entre actualizaciones. | system/sw-push-language (worker en un ámbito simulado) | c45a94a |

La guarda de V01 en `sw-build-caches` lee el script en línea, que no se puede ejecutar fuera del
navegador; la decisión de recargar o parar sí tiene test de comportamiento (`decideChunkRecovery`).

## Documentación

| ID | Veredicto | Evidencia |
|---|---|---|
| DOC01 | Decisión del operador | Hay 25 enlaces a `github.com/humanityledger/Humanity-Ledger`, y se trabaja en `humanityledger/Ledger-Chat`, que es público. Una copia guardada de la página de Humanity-Ledger (5-nov) lo muestra público y sin redirección. Falta decidir cuál es el repositorio que se enseña; los enlaces no se han cambiado. |
| DOC02 | Cierta, sin cambios | «Expires after five minutes» (entrar en el ordenador con el teléfono) corresponde a `app/api/auth/qr-init/route.ts`, donde la vida es como máximo 300 s. «Two minutes» (añadir un teléfono desde el ordenador) corresponde a `LINK_CODE_TTL_SEC = 120`. Son dos flujos distintos y los dos textos son correctos. |
| DOC03–DOC06 | Sin revisar en esta tanda | Siguen pendientes tal como los describe el prompt. |

## Sin probar (necesitan dispositivo o entorno desplegado)

V09, V10, V11, V13–V36. Varias solo se pueden comprobar fuera de `localhost`, porque allí el
service worker se desinstala solo: V02, V03, V10, V12 y V25 deben confirmarse también en el entorno
desplegado. V13 (68 usos de `h-screen`/`100vh`) no se ha cambiado a ciegas: una sustitución global
por `dvh` puede chocar con `KeyboardViewport` y hay que medirla en el iPhone y el Redmi.

## Evidencia

Los tests se ejecutaron con un shim de vitest sobre Node 22, porque no hay `node_modules`.

| | pasan | fallan | no cargan |
|---|---|---|---|
| main e6bf198 (chat, calls, payments, aztec, sync, xmtp, privacy, settings, g8, i18n, beta) | 1872 | 58 | 84 |
| esta rama, los mismos directorios | 1872 | 58 | 84 |
| main, `test/unit/system` | 14 | 0 | 0 |
| esta rama, `test/unit/system` | 45 | 0 | 0 |

Los fallos son los mismos en main y en la rama, y no hay ninguna diferencia por archivo fuera de los
tests nuevos. tsc parcial sobre los archivos cambiados: ningún error nuevo, salvo `process` en
`lib/pwa/sw-url.ts`, que sale porque aquí no está `@types/node`.

- `check:copy` y `check:patterns` pasan, y la cobertura de i18n también (ninguna traducción pendiente).
- Pendiente en tu entorno: `vitest run` completo, `tsc --noEmit`, `next build`, eslint, los tests de
  Playwright de visibilidad que describe el prompt y las pruebas en dispositivo de la matriz.

## Nota sobre el origen de los commits

Los commits 5a7361f, 457007f, c45a94a, 3d138c6 y c498862 aparecieron en este espacio de trabajo
entre las 11:53 y las 11:58, hechos por otra ejecución de Claude, sin subir y fuera de esta
conversación. Se revisaron línea a línea y sus tests pasan. Encima van 450f5c3 (dos huecos
cerrados en V01 y V03) y c517f4b (V06).
