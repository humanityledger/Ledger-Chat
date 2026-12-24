# Verificación: /lab en inglés y más fácil de entender (24 dic 2026)

Revisión interna. No es una auditoría externa. El diseño y sus límites no cambian: `docs/research/BLIND_MAILBOXES.md`.

| Afirmación | Evidencia |
|---|---|
| `/lab` sale en inglés para todos | `test/unit/i18n/fixed-locale.test.ts`, y la app compilada con `Accept-Language: es` y `hl_locale=es`: `<html lang="en">` |
| Ninguna otra página cambia de idioma | La misma prueba: solo `/lab` tiene idioma fijo, y la cabecera de un visitante se descarta |
| El truco de los ocho buzones es cálculo real | `test/unit/blind/trick.test.ts`: los 8 buzones con las 256 tiradas posibles |
| Un servidor solo no aprende nada en ese ejemplo | La misma prueba: recibe cada lista posible exactamente una vez, se pida el buzón que se pida |
| La tabla «Who sees what» dice lo que dicen los documentos | La misma prueba la compara con `BLIND_MAILBOXES.md` y `THREAT_MODEL.md` |
| Las cifras de los despertares son las del documento | `test/unit/blind/wake.test.ts` compara cada una con las tablas de `WAKEUP_PRIVACY.md`, y `npm run blind:presence` repetido el 24 dic da las mismas, una a una |
| Lo que se escribe en la demostración no sale del navegador | Chromium: tras cargar la página y usarla entera, las únicas peticiones fueron las del icono de la pestaña |
| Cabe a 320, 390 y 1280 puntos | Capturas revisadas; sin desborde ni errores en la consola |

## Unión con los despertares (#728)

El #727 y el #728 se fusionaron antes de terminar esta revisión, así que las correcciones van en un PR aparte. Comprobado sobre el `main` del 24-12-2026 a las 04:53: puerta completa, `next build` y la página a 390, 320 y 1280.

- La página tenía dos gráficas del mismo hueco con modelos distintos (82 % en un día; 100 % en catorce). Queda la de los despertares, que además enseña el arreglo.
- La espera en un iPhone se calculaba siempre con el 67 % de los despertares, que solo vale para 20 minutos. Con 5 minutos la página decía unos 5 de espera; a dos despertares por hora son unos 28. Ahora sale de `appleShare`.
- «El ataque se mueve menos que la diferencia entre tiradas» no lo sostenían los datos: va de 1,1 a 2,0 % con errores de 0,1 a 0,2. La página y el documento dan ahora ese rango.
- «Cualquier mensajería de hoy» y «la aplicación va a toda velocidad» sonaban a hecho. Ahora dicen lo que son: un modelo y un diseño.
- Autores corregidos: Talek es de Cheng y otros; en Express faltaban Corrigan-Gibbs y Zaharia; Myco no citaba a nadie.
- En la gráfica, el valor queda junto a su etiqueta en el móvil, y todas las barras miden sobre pistas iguales.

Texto corregido: «they know everything» contradecía al documento. Los dos servidores juntos saben quién habla con quién, no lo que se dice.

No verificado: iPhone y Android reales, y un lector de pantalla. `/lab` sigue sin indexarse y sin enlace desde la aplicación.
