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

## Horas seguidas: ¿crece la memoria?

100 peticiones por segundo sin parar, dos veces, mientras en la misma máquina se provocaban los fallos de `docs/runbooks/gameday.md` y se compilaba:

| Prueba | Peticiones | Fallaron | Memoria |
|---|---|---|---|
| 24 minutos, sin límite | 144.001 | 0 | 1.329 MB al empezar, 1.350 a los 23 minutos, un salto a 1.484 en el último |
| 20 minutos, con el límite de Node en 400 MB | 119.987 | 0 | 506 MB al empezar, 551 como mucho, 524 al acabar |

El salto de la primera no era una fuga: Node pide memoria al sistema mientras le dejan. Con el límite puesto, la misma carga se queda quieta. **Consecuencia:** si Railway cobra por memoria, `NODE_OPTIONS=--max-old-space-size=1024` en el servicio gastaría menos de la mitad para el mismo trabajo. No se ha puesto; es una variable de producción. Veinte minutos no son tres días: la gráfica de una semana sin desplegar es la prueba buena.

## Una página que nadie toca

30 segundos quieta en Chromium, con pantalla de teléfono:

| Página | Trabajo del procesador | Peticiones por minuto |
|---|---|---|
| Portada | 0,8 % | 6 |
| Entrar, cartera | 0,2 a 0,3 % | 6 |
| Laboratorio | 1,2 % | 0 |
| Estado | 1,0 % | 10 |
| Ledger Chat Agent | 0,0 % | 0 |

Ninguna gasta batería mientras está abierta. El chat por dentro no se pudo medir sin una cuenta: su tope de peticiones lo vigila `test/unit/scale/polling-budget.test.ts`.

## Lo que se descarga antes de poder usar cada página

Código comprimido, compilación del 24-12-2026: portada 165 KB, entrar 130, chat 128, cartera 129, documentos 240, escanear 638. Aztec y XMTP no están en esa primera descarga: llegan después. `perf/budgets.json` guarda estas cifras y GitHub rechaza un PR que las pase en más de un 10 %.

## Cómo repetirlo

`scripts/load-tests/` tiene los guiones de k6 y `docs/ops/LOAD_TEST_40K.md` el plan grande, que sigue **sin ejecutar**. Nunca contra ledgerchat.org.
