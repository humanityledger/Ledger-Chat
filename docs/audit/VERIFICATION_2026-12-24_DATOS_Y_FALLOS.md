# Datos, fallos y varias instancias: comprobaciones del 24-12-2026

Todo en local, con la app compilada, Postgres 16 y Redis reales, y una base de 2,6 GB inventada (un millón de contactos, un millón de avisos, 400.000 miembros de comunidades). Nada tocó producción.

## Fallos que parecían respuestas

Con la base de datos apagada, una veintena de lecturas contestaba 200 con una lista vacía: «no tienes contactos», «no hay solicitudes», «no hay mensajes». Una escritura contestaba «guardado» sin guardar, y la app no volvía a intentarlo. La descarga de tus datos entregaba un archivo con partes vacías como si estuviera completo.

Ahora contestan 503 con un código (`lib/api/store-unavailable.ts`). Las pantallas ya estaban hechas para eso: conservan lo que enseñan y vuelven a preguntar. `test/unit/security/honest-failures.test.ts` lee todas las rutas y rechaza una nueva.

## Consultas

Se pidieron todas las lecturas de la API con sesión y Postgres anotó el plan de cada consulta de más de 4 ms.

| Qué | Antes | Ahora | Por qué |
|---|---|---|---|
| Descargar mis datos | 991 ms | 26 ms | Buscaba la dirección sin distinguir mayúsculas, lo que obliga a leer tablas enteras |
| Mis comunidades y Descubrir | 80 ms | 30 ms | Contaba los miembros de todas las comunidades que existen para enseñar unas pocas |

Quedan dos lecturas enteras: `lib/identity-gate.ts` (un recuento de la red de pruebas, 30 a 76 ms con 200.000 filas) y el total de nombres de usuario de las estadísticas (11 ms).

## Tamaño

Ninguna respuesta de la API salía comprimida de Next.js. Con los mismos datos: Mis comunidades, 31 KB → 2 KB; estado del servicio, 10,7 KB → 1,6 KB; contactos, 22,5 KB → 1,3 KB. Los datos inventados se repiten y se comprimen mejor que los de verdad: el ahorro real será menor. El canal de eventos sigue saliendo línea a línea.

## Averías provocadas

| Avería | Antes | Ahora |
|---|---|---|
| Redis acepta y no contesta | Contactos, 4 a 5,5 s; estados, 8 s; cada vez | La primera llamada espera 1,5 s; las siguientes, menos de 0,02 s |
| Redis apagado | Sigue funcionando | Igual. Vuelve sola en 1 s |
| Postgres apagado | Listas vacías | 503. Vuelve sola en 1 s |
| Otro servicio acepta y no contesta | Hasta 5 minutos esperando | 20 segundos, o 60 si se sube algo |
| Webhook de Stripe con un Redis real (AT-106) | 500 a todo | Sin firma, 400; firmado, 200 y a la cola; repetido, una sola vez |

## Tres instancias a la vez

Entrar en una y usar otra; una solicitud hecha en la 1 avisa a quien escucha en la 3 y se ve en la 2; un ajuste guardado en la 1 se lee en las otras; 40 peticiones repartidas sin bloqueos; cerrar sesión en la 1 la cierra en todas (hasta 15 segundos después: `lib/security/sessionRevocation.ts` lo explica).

## No verificado

- El motor de Prisma que usa producción: el laboratorio usa el adaptador `pg`, así que los tiempos con Postgres colgado no se dan aquí.
- PgBouncer.
- El tamaño real de las tablas de producción.
