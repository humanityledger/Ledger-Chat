# B4: validación con dos dispositivos reales

Estado: 2 de diciembre de 2026. Protocolo reproducible para medir los criterios 1–6 y 14 del plan de cierre (`docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md` §4) con un dispositivo **nuevo** y otro **antiguo** de la misma cuenta. El resultado se guarda como JSON en `docs/evidence/simultaneity/` y lo comprueba `scripts/closure/verify-evidence.mjs`.

## 1. Material

| Qué | Detalle |
|---|---|
| Cuenta | Cuenta de prueba con ZKPassport hecho, al menos 15 chats 1:1 (3 vacíos), 2 grupos y 1 comunidad con otro miembro en línea |
| Dispositivo antiguo | PC con Chrome, con sesión abierta y los chats anteriores |
| Dispositivo nuevo | Móvil sin datos de Ledger Chat (navegación privada, o datos del sitio borrados). Repetir con iPhone (Safari) y Android (Chrome) |
| Relojes | Ambos en hora automática. La sonda no depende de ello, pero las capturas sí |
| Modo de depuración | En **los dos**, en la consola: `localStorage.setItem('hl.debug.sync','1')` y recargar |

## 2. Qué capturar

| Medida | Cómo | Dónde queda |
|---|---|---|
| Tiempo hasta abrir los DM con todos los contactos | Automático en el nuevo: `[hl-sync] boot` y `timings.bootMs` | Evidencia JSON |
| **Tiempo hasta tener todos los chats (tramo de 8 s)** | Automático: `[hl-sync] full` y `timings.fullMs`; en el servidor, `full_lt2s` / `full_lt8s` | Evidencia JSON y `/api/status/alpha` |
| Latencia entre los dos dispositivos | `await hlSyncProbe.run(20)` en el nuevo, con el antiguo abierto y en primer plano | `probe.oneWayMs.p50/p95` |
| Mensajes visibles | Cronómetro de pantalla (vídeo a 60 fps de los dos dispositivos uno junto al otro) en V4 | Nota en el JSON (`manual`) |
| Historial antiguo (solo con PR-1 y el flag) | `[hl-sync] history-pull { ok: true }` y la hora del primer mensaje antiguo en pantalla | `manual.historyS` |

Nada de esto incluye direcciones, ids ni contenido: el JSON lleva solo tiempos y la etiqueta del par de dispositivos que escribe quien hace la prueba.

## 3. Pasos

| Paso | Acción | Criterio |
|---|---|---|
| V1 | En el nuevo: abrir `/connect`, entrar por QR y aprobar en el antiguo. Cronometrar desde la aprobación | — |
| V2 | Esperar a `[hl-sync] full` en la consola del nuevo | `fullMs` < 8.000; todos los chats, también los vacíos; grupos y comunidad presentes |
| V3 | `await hlSyncProbe.run(20)` en el nuevo | `answered` = 20; `oneWayMs.p50` < 2.000 y `oneWayMs.p95` < 3.000 |
| V4 | 10 mensajes del antiguo al nuevo y 10 del nuevo al antiguo, con los dos abiertos, más reacción, edición, borrado y respuesta | Todos llegan; cada uno < 3 s en el vídeo; sin duplicados |
| V5 | Leer un chat en el antiguo | El contador del nuevo baja en < 3 s |
| V6 | Borrar un chat en el nuevo | Desaparece en el antiguo y no reaparece sin un mensaje nuevo |
| V7 | (PR-1 y flag) Nuevo con el antiguo abierto | Mensajes anteriores en < 2 min |
| V8 | (PR-1 y flag) Cerrar el antiguo, borrar los datos del nuevo y repetir V1–V2 | Los chats aparecen en < 8 s; el historial antiguo, al abrir el antiguo, en < 2 min |
| V9 | Modo avión 2 min en el nuevo con un chat abierto; mientras, el antiguo envía 3 mensajes | Al volver la red, llegan sin recargar |
| V10 | Cerrar la pestaña del nuevo 2 s después de V1 y volver a abrir | Se completa sin repetir el QR; `full` aparece |
| V11 | (2 dic. 2026) Con el antiguo abierto **en segundo plano** y SSE activo, abrir en el nuevo una comunidad MLS en la que solo esté esta persona | "Canal cifrado: aún no añadido" desaparece en < 10 s; un post escrito en espera sale solo. Anotar el tiempo del vídeo |
| V12 | Repetir V11 con el antiguo cerrado durante 1 min y abrirlo después | A los 45 s se ve la explicación de R2; al abrir el antiguo, el nuevo entra en < 10 s |
| V13 | Durante V12, modo avión 30 s en el nuevo | La tarjeta pasa a "No tienes conexión…"; al volver la red vuelve a avisar sola y, con el antiguo abierto, entra en < 10 s |
| V14 | En el nuevo, justo después de V1 | Sobre la lista de chats: "Preparando este dispositivo: abriendo tus N chats…" y luego "Tus chats ya están en este dispositivo…" durante 12 s; nunca se queda en "abriendo" |

## 4. Qué se ve en la consola y cómo confirmarlo

Con `hl.debug.sync = 1`, el dispositivo nuevo escribe estas líneas. No llevan ids, direcciones ni contenido.

| Momento | Línea esperada | Se confirma si |
|---|---|---|
| Al cargar | `[hl-sync] probe ready: hlSyncProbe.help()` | Aparece en los dos dispositivos. Si no, el modo de depuración no está activo: repetir §1 y recargar |
| Contactos abiertos (V1) | `[hl-sync] B4 bootMs=2100 ms < 8000 OK` | Termina en `OK` (K3) |
| Todos los chats (V2) | `[hl-sync] B4 fullMs=4200 ms < 8000 OK` | Termina en `OK` (K2). Con `FAIL`, anotarlo en `notes` y seguir: el archivo se guarda igual |
| Sonda (V3) | `[hl-sync] B4 probe 20/20 answered; one way p50 650 ms, p95 1400 ms (need < 2000 / < 3000)` | 20/20, p50 < 2000 y p95 < 3000 (K4). Con menos de 20/20, el otro dispositivo no tiene la depuración activa o está en segundo plano |
| En cualquier momento | `hlSyncProbe.status()` imprime una tabla K2–K7 con `PASS`, `FAIL` o `MISSING` y el motivo | Antes de guardar, todo en `PASS` salvo K5 cuando no hay PR-1 |

Si `fullMs` no aparece en 2 minutos, ejecutar `hlSyncProbe.status()`: K2 dirá `MISSING` y la causa está en `docs/sync/HOW_SYNC_WORKS.md` §5.

## 5. Guardar la evidencia

En el dispositivo nuevo, tras V10, desde DevTools (Chrome) o el Web Inspector (Safari, con el iPhone conectado al Mac):

```js
copy(hlSyncProbe.json('iphone15-safari+mbp-chrome', {
  v2AllChats: true,     // V2: todos los chats, también los vacíos, grupos y comunidad
  v4AllDelivered: true, // V4: los 20 mensajes y las acciones llegaron, sin duplicados
  v4MaxS: 2.1,          // V4: el peor tiempo del vídeo, en segundos
  v5ReadS: 1.2,         // V5: segundos hasta que baja el contador
  v6NoGhost: true,      // V6: el chat borrado no reaparece
  v9Recovered: true,    // V9: llegan los 3 mensajes sin recargar
  v10Resumed: true,     // V10: se completa sin repetir el QR
  historyS: null,       // V7: segundos, solo con PR-1 y el flag; si no, null
  notes: ''             // texto libre: se borran automáticamente direcciones, ids, correos y números largos
}))
```

- `json()` imprime la tabla K2–K7 y el nombre del archivo: `docs/evidence/simultaneity/b4-<fecha>-<par>.json` (también con `hlSyncProbe.fileName('<par>')`).
- Un campo con el tipo equivocado (por ejemplo `'2.1'` en vez de `2.1`) se guarda como `null` y la consola avisa: `[hl-sync] B4 manual fields fixed: …`. Corregirlo y volver a ejecutar.
- Se pega el portapapeles tal cual en el archivo. No se edita a mano después.
- El par se escribe sin espacios: `<móvil>-<navegador>+<pc>-<navegador>`. Hacen falta dos pares distintos (iPhone y Android).

Después, `node scripts/closure/verify-evidence.mjs` indica qué criterios quedan cubiertos.

## 6. Si algo falla

Seguir `docs/sync/HOW_SYNC_WORKS.md` §5. Anotar en `manual.notes` qué paso falló. Un fallo de V2 o V3 bloquea B5 y la activación del historial al 100 %.
