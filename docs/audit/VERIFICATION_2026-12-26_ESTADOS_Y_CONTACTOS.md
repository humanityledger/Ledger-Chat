# Quién ve tu estado · 26-dic-2026

Revisión interna (cuenta 2). En laboratorio, con Postgres 16 real. Nada tocó producción.

## Qué cambia
- Tu estado lo ven las personas que tienes guardadas y que también te tienen a ti. Antes bastaba con que tú las tuvieras guardadas.
- Con un bloqueo, en cualquiera de los dos sentidos, no se ve: ni el estado, ni que lo has visto, ni la última vez.
- La consulta de bloqueos mira solo a las personas de esa lista (`blockedAmong`). Si no se puede leer, no se enseña nada de los demás.
- «Última vez» guardada como «todo el mundo» vale lo que dice Ajustes: «Mis contactos». La primera pantalla de una cuenta deja de ofrecer «todo el mundo», que Ajustes no tiene.
- La app guarda la lista de contactos entera, hasta 5.000. Antes solo las 200 primeras.
- 240 guardados por hora y cuenta, y 12 por minuto. El tope no se pasa con varias peticiones a la vez.

## Medición
| Qué | Resultado |
|---|---|
| 20 guardados a la vez, con 4.900 filas | 5.000 filas, ninguna de más. Antes, 6.900 |
| Guardar 4.900 contactos nuevos | 975 ms |
| Mandar otra vez los mismos | 277 ms |
| Un bloqueo con 8.000 filas de bloqueos de la otra persona | Se respeta en las seis lecturas. Antes, según la lectura |

Con otras pruebas en marcha en la misma máquina: los tiempos son un techo.

## Pruebas
`test/unit/chat/status-audience.test.ts`, contra las rutas de verdad. Cada condición nueva, quitada una a una: siempre cae una prueba. Dos pruebas de antes cambian de forma y no de exigencia: una admite una transacción que no sea de una fila por contacto, y la otra lee también las traducciones de `<idioma>.d`.

## Lo que se decidió no cambiar
Una foto o una información que su dueño enseña a todo el mundo la sigue viendo alguien bloqueado. El bloqueo promete que sus mensajes y llamadas no llegan, y que no se le avisa; quitarle la foto sería avisarle.

## Lo que encontraron dos vueltas de una segunda lectura
Arreglado aquí: la lista cortada en 200, el bloqueo que se salía de la consulta, la respuesta cuando los bloqueos no se leen, el tope que se pasaba, la espera corta cuando la base está ocupada, y los textos. Pedido a la cuenta 1: la parte del cliente, en privado.

## No verificado
- Dos teléfonos reales.
- Cuántas personas dejan de ver algún estado: depende de cuántas se tienen guardadas en un solo sentido, y eso no se ha contado en producción.
