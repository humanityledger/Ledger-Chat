# Medidas de rendimiento

Hasta el 24-12-2026 esta página daba cifras de tráfico (15.000 peticiones por segundo) que nadie había medido. Las de abajo están medidas y dicen dónde.

**Dónde:** un ordenador de 2 núcleos que también generaba la carga, la app compilada, una sola instancia, Postgres 16 y Redis locales, 5,4 millones de filas inventadas. **El procesador de Railway es otro:** sirve para comparar versiones y saber qué se agota primero, no para prometer nada.

## Una instancia, con la mezcla de una pestaña abierta

| Peticiones por segundo | La mitad tarda menos de | 97,5 % menos de | Procesador | Memoria |
|---|---|---|---|---|
| 25 | 31 ms | 100 ms | 21 % de un núcleo | 512 MB |
| 100 | 50 ms | 146 ms | 58 % | 604 MB |
| 186 | 101 ms | 399 ms | 100 % | 796 MB |
| 266 (tope) | 169 ms | 740 ms | 100 % | 1.027 MB |

**Lo primero que se agota es un núcleo de procesador.** Node usa uno por instancia: más instancias, más capacidad; un servidor más grande, no. Las 10 conexiones de Postgres no llegaron a ser el límite, y no hubo ningún error ni corte.

El reparto del tiempo es plano: ninguna función pasa del 5 %, aparte de la memoria (7 %).

## Canal en directo

4.000 conexiones a la vez en una instancia: unos 127 KB cada una, y una petición normal sigue tardando 4 ms. La 4.001 recibe un «vuelve en un minuto» (`MAX_EVENT_STREAMS`). Tras cortarlas todas, 1.000 vuelven en 2,6 segundos sin que quede ninguna fuera.

## 24 minutos seguidos

100 peticiones por segundo sin parar, 144.001 en total, mientras en la misma máquina se provocaban los fallos de `docs/runbooks/gameday.md`: ninguna falló. La memoria empezó en 1.329 MB y acabó en 1.484; el tiempo de la mitad de las peticiones, entre 34 y 50 ms de principio a fin. **No se ve una fuga**, pero 24 minutos no son tres días: la gráfica de memoria de Railway de una semana sin desplegar es la prueba buena.

## Cómo repetirlo

`scripts/load-tests/` tiene los guiones de k6 y `docs/ops/LOAD_TEST_40K.md` el plan grande, que sigue **sin ejecutar**. Nunca contra ledgerchat.org.
