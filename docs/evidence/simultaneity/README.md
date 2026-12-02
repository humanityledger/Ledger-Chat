# Evidencias del cierre de simultaneidad

Aquí van los resultados reales que permiten cerrar los criterios K1–K12 de `docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md` §4. Se comprueban así:

```bash
node scripts/closure/verify-evidence.mjs          # PASS / FAIL / PENDING por criterio; sale con 0 solo si todo es PASS
```

Ningún archivo contiene ids, direcciones, montos ni contenido de mensajes: solo tiempos, booleanos y la etiqueta del par de dispositivos.

| Archivo | Bloque | Cómo se genera | Plantilla | Criterios |
|---|---|---|---|---|
| `b3-sdk.json` | B3 | `node scripts/xmtp/check-sdk.mjs --release --out docs/evidence/simultaneity/b3-sdk.json` tras subir el SDK (o `node scripts/xmtp/pr1-upgrade.mjs <x.y.z>`, que lo hace todo) | `templates/b3-sdk.json` | K1 |
| `b4-<fecha>-<par>.json` (≥ 2 pares: iPhone y Android) | B4 | Consola del dispositivo nuevo: `hlSyncProbe.evidence(...)` más el bloque `manual` (`docs/sync/TWO_DEVICE_VALIDATION.md` §4) | `templates/b4-two-devices.json` | K2–K7 |
| `b5-poll-<fecha>.json`, `b5-live-<fecha>.json` | B5 | k6 con `SUMMARY_FILE=…` (`docs/ops/LOAD_TEST_40K.md` §4), y el bloque `manual` en el de `live` | `templates/b5-load.json` | K10, K11 |
| `b6-<fecha>-<par>.json` | B6 | A mano, siguiendo `docs/aztec/NEW_DEVICE_PAYMENT_CHECK.md` | `templates/b6-aztec.json` | K8 |
| `b8-status-<fecha>.json` | B8 | Respuesta de `GET /api/status/alpha` guardada tal cual, tras 7 días con los flags al 100 % | — | K12 |

K9 (presupuesto de peticiones) no necesita archivo: se calcula del código.

Reglas:

- No se edita a mano un JSON generado por una herramienta. Solo se rellena el bloque `manual`.
- Cada archivo se añade en un PR propio (`docs: evidence <bloque> <fecha>`), con el commit desplegado anotado en la descripción.
- Un FAIL no se borra: se deja el archivo y se añade otro nuevo cuando se corrija, con su fecha. El verificador exige que **todos** pasen, así que antes de cerrar hay que mover los superados a `superseded/`, que no se lee.
