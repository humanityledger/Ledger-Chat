# Verificación: /lab en inglés y más fácil de entender (24 dic 2026)

Revisión interna. No es una auditoría externa. El diseño y sus límites no cambian: `docs/research/BLIND_MAILBOXES.md`.

| Afirmación | Evidencia |
|---|---|
| `/lab` sale en inglés para todos | `test/unit/i18n/fixed-locale.test.ts`, y la app compilada con `Accept-Language: es` y `hl_locale=es`: `<html lang="en">` |
| Ninguna otra página cambia de idioma | La misma prueba: solo `/lab` tiene idioma fijo, y la cabecera de un visitante se descarta |
| El truco de los ocho buzones es cálculo real | `test/unit/blind/trick.test.ts`: los 8 buzones con las 256 tiradas posibles |
| Un servidor solo no aprende nada en ese ejemplo | La misma prueba: recibe cada lista posible exactamente una vez, se pida el buzón que se pida |
| Las cifras de la gráfica y la tabla son las del documento | La misma prueba las compara con `BLIND_MAILBOXES.md` y `THREAT_MODEL.md` |
| Lo que se escribe en la demostración no sale del navegador | Chromium: tras cargar la página y usarla entera, las únicas peticiones fueron las del icono de la pestaña |
| Cabe a 320, 390 y 1280 puntos | Capturas revisadas; sin desborde ni errores en la consola |

Texto corregido: «they know everything» contradecía al documento. Los dos servidores juntos saben quién habla con quién, no lo que se dice.

No verificado: iPhone y Android reales, y un lector de pantalla. `/lab` sigue sin indexarse y sin enlace desde la aplicación.
