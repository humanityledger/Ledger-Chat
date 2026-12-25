# La entrada aguanta a una multitud detrás de una sola dirección · 25-dic-2026

Revisión interna (cuenta 2). En laboratorio: app compilada, Postgres 16 y Redis reales. Nada tocó producción.

## La cuenta que hay que aguantar
5.000 teléfonos de una operadora que entran por una dirección en 10 minutos son 500 por minuto, con uno o dos intentos en cada paso. Cada persona hace unas ocho peticiones antes de tener sesión (contadas en un navegador, más la copia de su llave cuando el teléfono no la tiene): 4.000 por minuto.

Chrome en Android manda el mismo texto de navegador desde todos los teléfonos, y Safari desde todos los iPhone. Ese texto nombra a una multitud, no a un aparato.

## Qué cambia
| Límite | Antes | Ahora |
|---|---|---|
| Prueba humana, pedir | 30 por minuto y dirección | 6.000, y como mucho 4.500 para un mismo navegador; con más gente, más trabajo |
| Prueba humana, enviar | 20 por minuto y dirección | 1.200 y 900. Solo cuenta lo que trae su trabajo hecho, y una vez |
| Número para firmar, firmar, y la copia de la llave | 30 por minuto y navegador; la copia, 60 cada 10 minutos | 30 (la copia, 60) por persona que pasó la prueba, haga lo que haga el resto; sin pasarla, 1.200 y 900 por dirección |
| Todas las peticiones sin sesión, por instancia | 150 por navegador, 900 por dirección | Entrada: 4.500 y 6.000. El resto: 675 y 900 |
| Vincular un ordenador | 30 cada 10 minutos y dirección | 600 |
| Enlazar un agente | 20 para empezar y 900 para esperar | 200, y 300 por enlace con 9.000 por dirección |
| Borrar la cuenta | 3 por hora y dirección | 3 por hora y cuenta, 120 por dirección |
| Vista previa de enlaces | 30 por minuto y dirección | 30 por cuenta; sin sesión, 30 por dirección |

- Una petición rechazada ya no cuenta, salvo donde alguien podría estar adivinando un secreto y la clave es su propia cuenta: PIN (dos límites), invitación de la alpha, código de la beta, y buscar o aprobar un agente. La lista está en `test/unit/security/refused-requests.test.ts`.
- Contar y apuntar es un solo paso en Redis. Si Redis está lleno, caído o no contesta, cada proceso cuenta por su cuenta, y cada paso espera medio segundo como mucho.
- La conexión con Redis no se da por perdida nunca.
- El trabajo de la prueba humana sube con la gente: 14, 15 y 16 bits (antes 12, y 15 en ráfagas).
- El recibo de la prueba se gasta antes de escribir la cuenta.
- Los rechazos de estas rutas dicen cuánto esperar (`Retry-After`).

## Evidencia
| Medida | `a3a206d` | Esta rama |
|---|---|---|
| 5.000 teléfonos, una dirección, 520 s, registro completo, 3 servidores | 30 por minuto | 4.995 dentro, ningún 429, p95 19 ms |
| Una dirección insistiendo 137 s, 42 por minuto | entran 30 de 96; el último, en el segundo 42 | sigue entrando gente (`refused-requests`) |
| 6.000 peticiones de un programa con Redis lleno, límite 4.500 | | 4.500 dentro |
| Redis no contesta | más de 20 s por petición | 0,5 s la primera, 10 ms las demás |
| Redis apagado 70 s y de vuelta | no vuelve a conectar | conecta solo |

- Los 5 que no entraron: el simulador pulsó con un ritmo demasiado regular y la prueba lo rechazó, como debe.
- Varios aparatos con una cuenta (`scripts/ui/device-keys.mjs`), con un repartidor que cambia de servidor en cada petición: 25 de 25.

## Lo que paga un programa y lo que paga un teléfono
El trabajo por cuenta sube en todos los ritmos que antes eran posibles (`crowd-behind-one-address`). Las medidas completas se han dado al operador en privado.

En un teléfono barato (procesador frenado seis veces, 35.000 intentos por segundo): 14 bits, 0,5 s; 15, 0,9 s; 16, 1,9 s de media y 5,6 s uno de cada veinte. Corre mientras la persona hace la prueba.

## Lo que encontró una revisión ajena, y quedó arreglado
Un revisor que no había visto el razonamiento intentó tumbar esta rama. Antes de la primera versión fusionable:
- Un tiempo máximo en la conexión de Redis dejaba parada la cola de Stripe, que trabaja sobre una copia. Quitado, con una prueba sobre un Redis real (`stripe-queue`).
- La copia de la llave se quedaba con un límite estrecho: 2.750 de 5.000 no habrían entrado. Ya está en la prueba de la multitud.
- Las marcas de un solo uso se piden a Redis siempre, también cuando va lento.
- Un programa gastaba lo de sus vecinos sin hacer trabajo. Ahora tiene que hacerlo.

## Lo que sigue siendo cierto
Quien comparte dirección y navegador con un programa que sí hace el trabajo, o que pide más de 75 veces por segundo, puede quedarse fuera mientras dure. Antes bastaban 30 peticiones por minuto.

## No verificado
- En un teléfono real. En producción. Si producción usa la cola de Stripe.
- La entrada con documento (`personhood/challenge`, 1.500 cada 10 minutos y dirección) no se ha ensanchado: hoy el chat se abre sin documento.
- El aviso de la pantalla cuando se llega al límite: hoy dice «comprueba tu conexión». Pedido a la cuenta 3.
- El contador de visitas de la portada sigue en 10 por minuto y dirección: con mucha gente cuenta de menos.
