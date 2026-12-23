# Decisiones del bloque D (16-12-2026)

Estado: **decidido por delegación**. El operador, en el chat del 16-12-2026 (09:59, hora de Bucarest): «Ola tras ola hasta llegar a las 300 pantallas, por favor, y decide todo por mí». Cada decisión toma la opción más segura y se revierte con una palabra del operador. Clase PROTOCOLO: (d) propuesta nuestra, aceptada por delegación.

Regla de la delegación: no se decide nada que mueva dinero, toque claves o la derivación de cuentas, ni texto legal vinculante (OD-8). Eso sigue esperando al operador y, en lo legal, al abogado.

| Pantallas | Qué hay en el código | Decisión | Estado en el mapa |
|---|---|---|---|
| 003, 016, 017, 018 | Toda cuenta verificada pasa por ZKPassport (`PERSONHOOD_REQUIRED`, `lib/personhood/config.ts`); no hay avales ni comprobación de cuenta veterana. | Solo ZKPassport. No se añade otra vía: debilitaría «una persona, una cuenta» (CLAUDE.md §5). | Retirado por decisión |
| 005, 006 | La entrada con una wallet de Ethereum cierra el 31-12-2026 (`ETHEREUM_ACCESS_UNTIL`, `docs/design/R6_CIERRE_ENTRADA_ETHEREUM.md`, decisión R6 del 13-12). | Se retiran: dos pantallas para una entrada que se cierra en dos semanas. | Retirado por decisión |
| 058 | El dock flotante (`CrystalNavBar`). | Se queda el dock (prompt §1, regla 3). | Retirado por decisión |
| 104, 105 | Los grupos se crean con la hoja común (182, 183, 186 y 187, integradas). | Se retiran; no se rehace un segundo camino. | Retirado por decisión |
| 113 | No hay tope de miembros de grupo en el código. | Se retira: no se inventa un tope. Si un día existe, vuelve como pantalla nueva. | Retirado por decisión |
| 138 | Comunidades antiguas en solo lectura (`lib/communities/legacy.ts`, decisión del 25-11-2026: nada se borra ni se mueve). | No hay fecha de borrado. La pantalla se integra sin ella. | Diseñado (solo diseño) |
| 159 | `LiveLatency` y las cifras de latencia. | Se retira: las llamadas van solo por relay y no se enseñan cifras. | Retirado por decisión |
| 181 | Calidad baja durante la llamada (176). | Se integra sin cifras: «Relay lento» con icono y palabra, en la ola de 176. | Diseñado (solo diseño) |
| 207 | Ajustes de privacidad; la app ya dice «Retention periods are not published yet». | No se publica un plazo de conservación de la IP que el código no cumpla. La pantalla se integra con lo que el código hace. | Diseñado (solo diseño) |
| 229 | Icono de la app. | Fuera de la web: necesita app nativa. | Retirado: fuera de la web |
| 021 | `ALPHA_TERMS_VERSION` vacía hasta que haya términos firmados. | **No decidido**: necesita la firma del abogado y del operador (OD-8, H4). | Diseñado (espera firma) |

## Funciones nuevas (bloque C)

Cada ficha de `docs/plan/fichas/` que escriba una sesión de este encargo puede llevar «Aprobada por delegación del operador (16-12-2026)» si no mueve dinero, no toca claves ni la derivación de cuentas, y no fija texto legal vinculante. Las demás se quedan en «Propuesta». La ficha dice siempre qué sale del dispositivo y qué ve nuestro servidor.

## Lienzo

Los tableros retirados siguen en `docs/design/canvas`; marcarlos como retirados en el generador queda para una sesión de lienzo.
