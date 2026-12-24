# Tres averías reales, y qué las impediría hoy

Escrito el 24-12-2026 leyendo los commits. Cuánta gente lo notó no consta: entonces no se medía. Sin culpables: en los tres casos, el código hacía lo que se le pidió.

## 1. Siete versiones que no llegaron (13 y 14 de noviembre)

- **Qué pasó.** Desde el #81 hasta el #88, unas 14 horas, ningún despliegue salió adelante. Railway decía «service unavailable». La versión anterior siguió en marcha.
- **Por qué.** Una migración antigua fallaba siempre, y el #81 hizo que el arranque se detuviera ante una migración a medias. La intención era buena: no servir con la base de datos rota.
- **Por qué no se vio antes.** Nadie miraba si la versión nueva había llegado; se siguió fusionando encima.
- **Hoy.** `post-deploy.yml` pregunta a la versión nueva si es la que se fusionó. Una migración a medias no impide arrancar, y `/api/health?strict=1` lo dice. `STRICT_START` es opcional por esto mismo.

## 2. El chat no se abría (10 de noviembre)

- **Qué pasó.** La pantalla del chat fallaba al dibujarse: usaba una variable antes de crearla. Se arregló en un commit urgente el mismo día.
- **Por qué no se vio antes.** Ni los tipos ni los tests lo detectan: solo falla al abrir la pantalla en un navegador, y ninguna comprobación lo hacía.
- **Hoy.** GitHub abre Ajustes, pagos y las pantallas en un navegador en los PR que tocan esas partes.
- **Lo que sigue faltando.** La comprobación de después del despliegue no entra en el chat, porque necesitaría una cuenta de prueba en producción. Lo cubre el primer minuto del operador: abrir la app y mandar un mensaje.

## 3. Un PIN correcto que no entraba (13 de octubre)

- **Qué pasó.** Gente con el PIN bien escrito quedaba bloqueada 15 minutos.
- **Por qué.** La dirección de la cuenta se guardaba a veces con mayúsculas y a veces sin ellas, y el PIN se mezclaba con ella. Dos formas de escribir lo mismo daban dos resultados.
- **Por qué no se vio antes.** Solo fallaba a quien lo creaba entrando de una manera y lo usaba entrando de otra.
- **Hoy.** La dirección se pasa a minúsculas antes de mezclarla. El mismo error seguía haciendo lentas otras consultas hasta esta semana: `lib/security/address-spellings.ts` y `test/unit/scale/no-full-scans.test.ts` lo cierran.

## Lo que tienen en común

En las tres, **el primero en enterarse fue una persona**, no un aviso. Es lo que cambian la vigilancia de `docs/ops/alerts.md` y la comprobación de cada despliegue.
