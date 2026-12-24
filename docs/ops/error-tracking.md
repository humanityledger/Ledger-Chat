# Encontrar un error del servidor

Última comprobación: 24-12-2026. Hasta ese día esta página describía un Sentry o GlitchTip que nunca se instaló. No hay ningún servicio externo de errores, y ningún dato sale a terceros.

## Qué queda escrito

Cada error que nadie recoge en una ruta o una página deja **una línea de JSON** en el registro de Railway (`instrumentation.ts`, `lib/ops/errors.ts`):

| Campo | Para qué |
|---|---|
| `event` | Siempre `server_error`: es lo que se busca |
| `code` | Seis letras. El mismo fallo da el mismo código a todo el mundo, así que se puede contar |
| `digest` | El que ve la persona en la pantalla de error. Si te lo manda, búscalo y llegas a la línea |
| `route` | La ruta como está escrita en el código, sin los valores |
| `build` | La versión |
| `error`, `stack` | Limpios, como se explica abajo |

El mismo código se escribe como mucho 10 veces por minuto; el resto solo se cuenta. Los recuentos por día y código viven 14 días en Redis (`topErrors` en `lib/ops/counters.ts`), sin ninguna cuenta.

## Qué no puede salir

Todo pasa por `lib/ops/scrub.ts`: direcciones y claves recortadas, y fuera correos, teléfonos, IP, tokens, cookies, firmas, lo que va detrás de `?` en una dirección y el usuario de la base de datos. Lo comprueba `test/unit/ops/scrub.test.ts`.

El filtro está puesto en la consola del servidor (`lib/ops/console.ts`), así que vale para nuestro código, para Next.js y para las dependencias. `lib/logger.ts` usa el mismo; hasta el 24-12 solo limpiaba su primer argumento.

## Lo que falta

- La mayoría de las rutas escribe frases sueltas y no líneas de JSON: se leen, pero no se pueden contar.
- Lo que escriba el proceso antes de arrancar (`start.sh`, migraciones) no pasa por el filtro.
- Los errores del navegador no se recogen. Guardarlos es una decisión del operador.
