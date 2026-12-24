# Simulacros

Un simulacro es provocar un fallo a propósito, en local, y ver si alguien se entera, qué ve la gente y cuánto tarda en volver. **Nunca en producción.** La página anterior describía un equipo, un entorno de pruebas y LiveKit; no existe nada de eso.

## Lo que se ha provocado

24-12-2026, app compilada en local, con Postgres y Redis de verdad. Lo que depende de Railway (cuánto tarda en reiniciar, en cambiar de versión) no se puede medir aquí.

| Se rompe | Qué ve la gente | Quién se entera | Vuelve |
|---|---|---|---|
| Postgres parado | Un error claro; conserva lo que tenía | La vigilancia, en 5 a 10 minutos | 1 segundo después de arrancar |
| Redis parado o colgado | Nada: 1,5 segundos una vez, y después normal | La vigilancia | 1 segundo |
| Un corte a mitad de una limpieza | Nada | El latido de la tarea | La termina la siguiente |
| Una versión que muere a los 20 segundos | La página no abre | `post-deploy.yml` si está muerta cuando pregunta. La vigilancia de dentro muere con ella: **hace falta la de fuera** | 4 segundos por reinicio |
| Sin memoria (límite de 260 MB y 60 peticiones a la vez) | La página no abre | Igual. El registro dice `heap out of memory` | 4 segundos. Con 512 MB aguantó 6.151 peticiones sin un fallo |
| Disco de la base de datos lleno | **Nada al principio**: leer, guardar y entrar siguen bien | **Nadie, y `/api/health` da 200** | — |
| …y sigue entrando gente | Postgres se para. Error 500 | La vigilancia | 0,2 segundos después de ampliar el disco; no se perdió lo guardado |
| `JWT_SECRET` cambiado | Todo el mundo sale; al volver a entrar, todo está | — | Al entrar |
| Media copia de seguridad | — | `restore-drill.sh` la rechaza | — |

**Lo que enseñó el disco lleno:** no avisa. Por eso la vigilancia mira ahora cuánto ocupa la base de datos (`OPS_DB_ALERT_GB`), cuántas conexiones quedan y la memoria de Redis.

## Interruptores, probados

| Interruptor | Resultado |
|---|---|
| `MAINTENANCE_MODE=on` | `/api/status/summary` dice `maintenance: on, manual` y la app cubre el chat |
| `AZTEC_VALUE_MODE=exits-only` | `/api/aztec/value-mode` dice `exits-only`: no salen pagos nuevos, y recuperar lo tuyo sigue abierto |
| `STRICT_START=1` sin un secreto | No arranca y dice cuál falta |

## El tuyo, cada tres meses

Veinte minutos, sin tocar producción:

1. Restaura una copia real siguiendo `backup.md` y apunta cuánto tardas.
2. Abre Railway en el teléfono y llega hasta el botón de volver a la versión anterior, **sin pulsarlo**. ¿Cuánto has tardado?
3. Comprueba que te llega un aviso: pide a la vigilancia de fuera uno de prueba.
4. Lee `oncall.md` entero. Si algo ya no es verdad, dilo.

| Fecha | Qué | Cuánto tardé | Qué cambié |
|---|---|---|---|
| | | | |
