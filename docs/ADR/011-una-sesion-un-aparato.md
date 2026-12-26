# ADR 011 · En la capa post-cuántica de los chats, cada sesión la escribe un solo aparato

- **Estado:** en vigor en el código. La capa sigue **apagada** (`NEXT_PUBLIC_PQ_DM` vacío): hoy ningún mensaje va sellado con ella.
- **Fecha:** 26-dic-2026.
- **Qué es:** `lib/crypto/pq-envelope/session.ts`, `lib/xmtp/pq-bridge.ts` y `lib/chat/pq-store.ts`. Va dentro de MLS y añade un secreto que solo se abre con X-Wing (ML-KEM-768 y X25519).

## Por qué se cambió

La capa se probaba con un guion fijo. Se escribió una máquina de estados con órdenes al azar, se miró con el SDK real cómo da XMTP los chats, y una segunda lectura intentó romperla dos veces. Todo lo que sigue salió **antes** de encenderla.

| Qué pasaba | Qué hace ahora |
|---|---|
| **Un mensaje podía salir sin la capa y sin avisar:** con un segundo dispositivo (XMTP tiene entonces dos conversaciones debajo del mismo chat), si el SDK no decía quién es la otra persona, si el navegador no podía leer su clave, o si otra página acababa de encenderla | Va por pareja de personas. Si no se sabe, no sale: se vuelve a intentar. Una vez encendida, lo que no se puede sellar espera |
| **Dos páginas del mismo navegador podían usar la misma clave** para dos mensajes | El estado lleva un número de revisión: quien llega tarde vuelve a empezar desde lo último |
| **La otra persona podía estorbar:** publicar una clave imposible, coger el nombre de la sesión de mi portátil, echar mis sesiones con las suyas, llenar el móvil de huecos, o enseñar un texto en un aparato y otro distinto en otro | Todo va atado a quien MLS dice que lo mandó, cada persona tiene su parte del espacio, y cada mensaje dice bajo qué secreto va: dos aparatos leen lo mismo, o uno no lee nada |
| **Se perdían mensajes:** los que se anunciaron con la red cortada, el principio de un chat largo, lo que esperaba a un móvil apagado semanas, lo que escribió un móvil que luego se revocó, y todo si el navegador empezaba de nuevo como otro aparato | Se leen |
| **Un móvil revocado seguía abriendo lo nuevo** mientras faltara un aparato por activar la capa | La clave cambia en cuanto falta un aparato, y cada semana |
| **Un mensaje borrado seguía escrito** en la base de la capa | Se borra también de ahí |

## Decisión

1. **Una sesión, un aparato.** Cada aparato sella solo con un secreto que ha sacado él. Antes, quien recibía una sesión podía escribir en ella.
2. **Quién escribe lo dice MLS**, y cada clave va atada a eso. Para leer no hace falta preguntar a la red qué aparatos tiene cada uno.
3. **El secreto de la sesión no se guarda.** Queda una cadena que solo avanza.
4. **Es la versión 2** de `hl.pq_session` y de `hl.pq`. La 1 no salió de las pruebas, así que no se lee.
5. **Apagada es apagada.** Quien mande mensajes de esta capa a alguien que no la tiene no consigue que su móvil calcule, guarde ni busque nada.

Cuesta un anuncio por aparato y semana: unos 1,7 KB por cada aparato que tiene que leerlo.

## Lo que no hace

- **Con una copia del aparato y los mensajes de la red, lo leído se puede volver a abrir durante un tiempo.** La semilla se guarda para lo que llega tarde: unas dos semanas en quien escribe a diario, y hasta unos cien días en quien solo lee.
- **El historial que un aparato pasa a otro de la misma persona va solo con MLS**, no con esta capa.
- Hasta que todos los aparatos de los dos la activan por primera vez, los mensajes salen como hoy.

## Antes de encenderla

- Una pantalla que enseñe la marca `pqDowngrade`: el puente la pone y hoy no la dibuja nadie.
- Decir en la pantalla qué pasa mientras falta un aparato por activarla.
- Sellar también el historial entre aparatos propios, o decirlo.
- Decir en la pantalla que un mensaje espera porque no se puede sellar todavía, y ofrecer apagar la capa en ese chat.
- Dos teléfonos reales con la red de hoy, y otra vez con la propia.

## Cómo se comprueba

- `test/unit/crypto/pq-session-properties.test.ts`: órdenes al azar. Una pasada larga, con `PQ_RUNS=1500`.
- `test/unit/crypto/pq-session-attacks.test.ts` y `test/unit/xmtp/pq-bridge-attacks.test.ts`: cada ataque de la segunda lectura.
- Se estropeó a propósito cada pieza, una por una. Todas hacen fallar alguna prueba menos una, que está protegida dos veces.
