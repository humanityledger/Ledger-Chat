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
| Latencia entre los dos dispositivos | `await hlSyncProbe.run(20)` en el nuevo, con el antiguo abierto | `probe.oneWayMs.p50/p95` |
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

## 4. Guardar la evidencia

En el dispositivo nuevo, tras V3:

```js
copy(JSON.stringify({ ...hlSyncProbe.evidence('iphone15-safari+mbp-chrome', 'new'),
  manual: { v2AllChats: true, v4AllDelivered: true, v4MaxS: 2.1, v5ReadS: 1.2, v6NoGhost: true, v9Recovered: true, v10Resumed: true, historyS: null } }, null, 2))
```

Pegarlo en `docs/evidence/simultaneity/b4-<fecha>-<par>.json` (formato en `templates/b4-two-devices.json`). Después, `node scripts/closure/verify-evidence.mjs` indica qué criterios quedan cubiertos.

## 5. Si algo falla

Seguir `docs/sync/HOW_SYNC_WORKS.md` §5. Anotar en `manual.notes` qué paso falló. Un fallo de V2 o V3 bloquea B5 y la activación del historial al 100 %.
