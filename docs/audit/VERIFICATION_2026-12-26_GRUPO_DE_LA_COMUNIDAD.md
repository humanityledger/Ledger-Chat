# Cada comunidad toca solo su propio grupo cifrado · 26-dic-2026

Revisión interna (cuenta 2). En laboratorio. Nada tocó producción. Cierra C2-017, bloqueante; el detalle se da en privado hasta que se publique. Toca carpetas de la cuenta 1 por ser bloqueante.

## Qué cambia
- Antes de añadir a alguien, sacarlo, nombrar administradores o entregar el historial, la app pregunta al propio grupo si es el de esa comunidad: el dueño de la comunidad tiene que estar dentro y llevarlo, como superadministrador o como administrador (`lib/communities/own-channel.ts`).
- El servidor no acepta para un canal un grupo que ya es de otro (`lib/communities/group-ids.ts`).
- En Gestionar → Canales, «Sincronizar miembros» ofrece rehacer un canal que su dueño no lleva.

## Lo que contesta el motor real
Con `@xmtp/wasm-bindings` 1.6.6, tres personas y un nodo de la red en memoria:

| Pregunta | Respuesta |
|---|---|
| Un miembro cualquiera cambia la descripción del grupo | Sí, y los demás la ven |
| Un miembro cualquiera se nombra administrador o superadministrador | No: los demás siguen viendo la lista de antes |
| Alguien a quien se saca del grupo sigue en la lista de administradores | Sí. Por eso se mira también que esté dentro |

Por eso no cuentan ni el nombre, ni la descripción, ni la fecha del grupo.

## Evidencia
- Pruebas nuevas: `own-group` y `group-in-use`. Cada condición nueva, quitada una a una (18): siempre cae una prueba, menos una defensa que no cambia el resultado.

## Lo que encontraron tres vueltas de una segunda lectura, y quedó arreglado
- La primera versión se fiaba del nombre y la descripción, y eso dejaba a un miembro evitar su expulsión.
- El historial salía por otro camino sin hacer la pregunta.
- La pantalla de gestión ofrecía rehacer un canal sano cuando el dispositivo no lo podía leer. Ahora hace falta un «no» seguro, recién preguntado a la red.
- Un fallo de red al buscar a alguien quitaba al dueño de la lista de administradores.
- El aviso a quien administra decía que nadie tenía el canal, y abrir la comunidad no ofrecía rehacerlo. Ahora dice lo que pasa y dónde se arregla.
- Rehacer un canal esperaba a la red sin límite. Ahora, doce segundos.

## Lo que se nota
Un canal cuyo dueño no lo lleva se queda como está: nadie entra ni sale hasta que un administrador lo rehace. Pasa si el dueño borró su cuenta y la comunidad pasó a un miembro que no era administrador, o si un administrador creó el canal y no se llegó a nombrar al dueño. A quien administra se le avisa y se le dice dónde. Las entradas anteriores se quedan en los dispositivos que las tienen.

## No verificado
- Dos teléfonos reales y la red de producción.
- Cuántas comunidades de hoy tienen un canal que su dueño no lleva: el servidor no lo sabe.
- Queda un caso rebuscado abierto, en privado.
