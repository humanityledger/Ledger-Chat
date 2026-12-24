# ADR 008: Verificar el documento con código propio, sin BN254

Estado: **propuesto.** El operador pidió empezar todas las fases el 24/12/2026. El código está escrito y apagado (`PERSONHOOD_CHIP` vacío); encenderlo espera su aprobación de las decisiones D1 a D7.

## Contexto

La verificación de una persona es hoy una prueba de ZKPassport sobre BN254. La Ethereum Foundation recomendó el 6/12/2026 tratar esa curva como insegura, también frente a atacantes sin ordenador cuántico. `PROTOCOLO_MAESTRO.md` §1.5 prohíbe debilitar «ZKPassport en el servidor». Este ADR lo sustituiría, no lo debilitaría.

## Decisión propuesta

1. El servidor comprueba directamente la firma que el Estado puso en el chip (autenticación pasiva de ICAO 9303) y que el chip está presente. Un documento que no puede probarlo se rechaza en todos los modos.
2. No se cambia BN254 por otra curva de pruebas. No hay prueba con curva.
3. La política de algoritmos está en un archivo (`lib/document/policy.ts`) y manda el eslabón más débil de la cadena.
4. La cuenta, el nombre verificado y la tarjeta se conservan: el identificador antiguo se calcula desde el chip.
5. ZKPassport sigue siendo la única vía hasta que el operador encienda la nueva, y se cierra después a cuentas nuevas (`PERSONHOOD_ZKPASSPORT_NEW=off`). Mientras las dos estén abiertas, la seguridad es la de la más débil.

6. Se enciende por pasos con `PERSONHOOD_CHIP`: `shadow` comprueba y cuenta; `recheck` es solo para cuentas ya verificadas; `on` abre cuentas nuevas y espera a D2, porque sin rostro quien tenga tu documento podría abrir una con él, y tú ya no.
7. Una cuenta que solo tiene chip entra al chat, sin marca dorada, sin pagos y sin credencial. La comprobación del rostro con ZKPassport las añade.
8. La lista de países y la clave del servidor están vacías en el repositorio: aunque alguien encienda el modo, no se lee ningún documento hasta que se añadan.

## Lo que cuesta

- El servidor ve, en memoria y durante una petición, más datos que hoy: número de documento, sexo y caducidad.
- Sin comprobar el rostro, lo verificado es el documento, no quien lo sostiene.
- Leer el chip necesita una app nativa. La web no puede.
- Alguien tiene que mantener la lista de raíces de los Estados (`docs/design/DOCUMENT_ROOTS.md`).
- Falta la autenticación de chip por DG14. Los documentos que solo tienen esa quedan fuera: no se ha escrito porque no hay con qué probarla, ni un chip real ni vectores oficiales.
- La autenticación activa no evita que alguien retransmita a distancia un chip que tiene delante en ese momento.

## Lo que no cambia

`audit: null`, los topes de la beta, `CUSDC_GATES`, el freno `PERSONHOOD_DAILY_NEW_MAX` y la derivación de cuentas.
