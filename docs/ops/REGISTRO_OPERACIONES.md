# Registro de operaciones

Estados: abierto · PR abierto · fusionado · comprobado en producción · descartado · espera al operador.

| Id | Hallazgo o mejora | Antes | Después | Estado | PR |
|---|---|---|---|---|---|
| OP-01.1 | Una persona verificada perdía el chat el 1 de enero | 403 en casi toda la API con el pase caducado | Se renueva y se repite sola | fusionado | #748 |
| OP-01.2 | Un corte de la base de datos decía «no verificada» | Retiraba el pase | 503, no lo toca | fusionado | #748 |
| OP-01.3 | `/fees` cerrada a quien sale con sesión abierta | — | — | espera al operador | — |
| OP-02.1 | La alarma corre cada 8 horas | Mediana 475 min | Dentro del servidor, 5 min | fusionado | #750 |
| OP-02.2 | Vigilante externo | Ninguno | — | espera al operador | — |
| OP-03.1 | Restaurar una copia, en local | Nunca | 5,4 millones de filas, 17 s, idénticas | fusionado | #754 |
| OP-03.2 | Restaurar una copia real | Nunca | — | espera al operador | — |
| OP-04.1 | Cada despliegue se comprueba | Nadie miraba | 14 preguntas | fusionado | #754 |
| OP-04.2 | Arrancar sin un secreto | Lo inventaba | No arranca, con `STRICT_START=1` | fusionado; encenderlo, operador | #754 |
| OP-04.3 | Railway no espera a las comprobaciones | — | — | espera al operador | — |
| OP-05.1 | Lo caducado no se borraba | Estados, sesiones y retos se quedaban | 253.408 filas en 14 s, con `OPS_JOBS=on` | fusionado; encenderlo, operador | #750 |
| OP-06.1 | Descargar mis datos | 991 ms | 26 ms | fusionado | #751 |
| OP-06.2 | Mis comunidades y Descubrir | 80 ms | 30 ms | fusionado | #751 |
| OP-07.1 | Redis colgado | 4 a 8 s por lista | 1,5 s la primera, 0,02 s las demás | fusionado | #751 |
| OP-07.2 | Tres instancias | Sin probar | Funcionan | fusionado | #751 |
| OP-08.1 | Un error no se podía encontrar | — | Código y línea limpia | fusionado | #750 |
| OP-08.2 | El registro llevaba cookies y direcciones | Next.js escribía el error en bruto | Filtro en la consola | fusionado | #750 |
| OP-09.1 | Fallos disfrazados de lista vacía | 15 rutas | 0, con un test | fusionado | #751 |
| OP-09.2 | Llamadas sin tiempo máximo | 43 | 0 en el servidor | fusionado | #751 |
| OP-10.1 | Avisos en varios aparatos | Solo el último en activarlos | Todos, hasta 10; y ninguno que ahora use otra cuenta | PR abierto | `avisos-en-todos-tus-aparatos` |
| OP-10.2 | Llamada real, correo y archivos | Sin probar | Diez pruebas escritas; el correo, cada lunes | espera al operador | `docs/COMPATIBILIDAD.md` |
| OP-11.1 | Fallos programados sin avisar | 3 con 6 de 6 | Abren un aviso | fusionado | #755 |
| OP-11.2 | Tests obligatorios | Minuto 9 | Unos 3 minutos, por medir | fusionado | #755 |
| OP-12.1 | Recarga en mitad de un pago | Se perdía la prueba | Espera a que termine | fusionado | #755 |
| OP-12.2 | Respuestas de la API | Sin comprimir | Comprimidas | fusionado | #751 |
| OP-12.3 | Tope de peso por página (M-015) | Nada lo impedía | 11 páginas, con un 10 % de margen | PR abierto | `ops-manuales-verdaderos` |
| OP-12.4 | ¿Está Aztec en la primera descarga del chat? (M-014) | Sin medir | No: 128 KB, menos que la portada | medido | `ops-manuales-verdaderos` |
| OP-14.1 | Cuánta gente cabe | Cifras inventadas | Medido en laboratorio | PR abierto | `ops-manuales-verdaderos` |
| OP-14.2 | Cuotas de Reown y Resend | Nadie las conocía | En `docs/infra/capacity.md` | el plan, operador | `ops-manuales-verdaderos` |
| OP-15.1 | Dominio y certificado | Nadie avisaba | Cada lunes, con un mes de margen | PR abierto | `ops-manuales-verdaderos` |
| OP-15.2 | Qué pasa al cambiar cada secreto | Supuesto | Probado con seis: solo `JWT_SECRET` cierra sesiones | PR abierto | `ops-manuales-verdaderos` |
| OP-15.3 | Si el operador no está | Nada escrito | `docs/runbooks/continuidad.md` | PR abierto; la lista privada, operador | `ops-manuales-verdaderos` |
| OP-16.1 | Documentos que describían otra app | 14 | Reescritos | PR abierto | `ops-manuales-verdaderos` |
| OP-16.2 | Los manuales pueden volver a mentir | Nada lo impedía | Un test mira archivos, enlaces y variables | PR abierto | `ops-manuales-verdaderos` |
| OP-17.1 | Un disco lleno no avisaba | Salud en 200 hasta que Postgres se para | La vigilancia mira tamaño, conexiones y memoria | PR abierto; el umbral, operador | `ops-manuales-verdaderos` |
| OP-17.2 | Simulacros | Ninguno | 9, con lo que se vio | PR abierto | `ops-manuales-verdaderos` |
| OP-19.1 | La librería de la wallet, en todas las páginas | Arrancaba y contactaba con su fabricante también al leer | Solo donde se conecta una wallet | PR abierto | `wallet-solo-donde-hace-falta` |
| OP-19.2 | `/beta` se dibujaba dos veces | El nombre al azar del servidor no era el del navegador | Una vez | PR abierto | `ops-manuales-verdaderos` |
| AT-106 | Webhook de Stripe | 500 a todo | Funciona | fusionado | #751 |

## Lo que se probó y no se hizo

- **Calentar cada versión antes de darle gente.** Las 40 primeras peticiones a una instancia recién arrancada van bien, con medio segundo la más lenta. No compensa.
- **Alargar el pase de verificación de 12 horas a 30 días.** Más simple, pero una cuenta dada de baja seguiría entrando un mes.
- **Vigilar desde GitHub con un proceso siempre encendido.** Gasta máquina sin fin y no es para eso; un servicio gratuito lo hace mejor.
- **Que el servidor se niegue a arrancar con una migración a medias, por defecto.** Ya se hizo en noviembre y dejó siete despliegues fuera (#81 a #87). Queda como opción.
