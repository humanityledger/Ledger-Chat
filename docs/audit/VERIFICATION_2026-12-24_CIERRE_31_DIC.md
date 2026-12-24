# El cierre del 31 de diciembre, ensayado el 24-12-2026

La entrada sin verificar termina el 31-12-2026 a las 23:59:59 UTC (la 1:59:59 del 1 de enero en Rumanía). La fecha y la regla no cambian: después, una cuenta sin verificar abre solo `/wallet`, para sacar lo suyo (R6, opción B). La app se compiló en local y se movió el reloj del servidor y del navegador.

## Lo que se encontró

| Qué | A quién | Antes | Ahora |
|---|---|---|---|
| El pase de ZKPassport dura 12 horas y solo se renovaba al abrir el chat. Hasta el 31 no se exige; un segundo después, sí | **Personas verificadas** con la pestaña abierta o la app dormida más de 12 horas | 403 en casi todas las API hasta recargar | Se renueva cada 4 horas y al volver. Si aun así llega un 403, se renueva y la petición se repite sola |
| Al abrir la app con el pase caducado | Personas verificadas, una vez al día o más | Una tarjeta «Ya estás verificado» durante 6 segundos | Vuelve sola a la página que abrió |
| La página abierta que cruza la hora | Cuentas sin verificar | Dejaba de funcionar sin decir nada | Un aviso con las dos salidas: verificarse o abrir la private wallet. No interrumpe un pago en curso |
| Si la base de datos no contestaba, `/api/personhood/status` decía «no verificada» y retiraba el pase | Personas verificadas, durante un corte | Desde el 1 de enero, un corte de segundos las habría mandado a verificarse otra vez | Contesta 503 y no toca el pase. Quien decide dejar entrar sigue cerrando ante la duda |

## Qué responde el servidor

Un segundo antes y uno después, con la app compilada:

| Cuenta | `/chat`, `/communities`, `/settings` | `/wallet` | API del chat |
|---|---|---|---|
| Sin verificar, 1 s antes | Abre | Abre | 200 |
| Sin verificar, 1 s después | A verificarse | Abre | 403 |
| Verificada, con pase o sin él, después | Abre | Abre | 200 |
| Sin sesión | Igual antes y después | A entrar | 401 |

Una cuenta que entra por primera vez con su wallet de Ethereum cinco segundos después abre `/wallet` y no el chat.

## Cómo repetirlo

`test/unit/personhood/pass-keeper.test.ts`, `access-ended.dom.test.ts`, `test/unit/access/r6-boundary.test.ts`. El ensayo con navegador movió el reloj del proceso con una biblioteca precargada, sin tocar el código.

## Decide el operador

**`/fees` con la sesión abierta.** Quien saca su dinero paga la comisión de red. `/fees` está abierta sin sesión, pero una cuenta sin verificar **con** sesión es enviada a verificarse. Hoy se resuelve cerrando sesión o abriendo el enlace en la app de la wallet. Añadir `/fees` a lo que abre después de la fecha es una línea en `lib/access/ethereum-wallet.ts`; no se ha cambiado porque es una regla de acceso ya decidida.

## No verificado

- Una salida real de dinero después de la fecha (Aztec Alpha mueve valor: ninguna transacción).
- Un iPhone y un Android reales que duermen más de 12 horas.
- Cuántas verificaciones por minuto aguanta el servidor de producción. El código deja 4 a la vez (`PERSONHOOD_VERIFY_CONCURRENCY`) y su comentario dice unos 2 segundos cada una, es decir, unas 120 por minuto; sin medir. Quien no cabe espera hasta 40 segundos y reintenta solo.
