# Cuánta gente cabe

Hasta el 24-12-2026 esta página daba precios para 100.000 y 1.000.000 de personas sin ningún cálculo. Esto se puede rehacer con `docs/ops/metrics.md` y `node scripts/load-tests/budget.mjs`.

| | Con el canal en directo | Preguntando cada poco |
|---|---|---|
| Lo que pide una pestaña abierta (30 % escondidas) | 0,042 peticiones por segundo | 0,150 |
| Pestañas por instancia al 60 % de un núcleo (156 peticiones por segundo) | 3.700 | 1.000 |
| Lo que lo limita | Las 4.000 conexiones y unos 127 KB cada una | El procesador |

**Es un cálculo sobre una medida de laboratorio,** no una prueba en Railway. Una pestaña abierta no es una persona: hay quien tiene tres.

| Personas a la vez | Instancias, con margen para que una falle |
|---|---|
| 1.000 | 2 |
| 10.000 | 4 a 5 |
| 40.000 | 12 a 13. Exige antes la prueba de `docs/ops/LOAD_TEST_40K.md` |

El precio por mes no se pone: depende del plan y del consumo, y el operador lo ve en Railway.

## Lo que se acaba antes que el servidor

Lo que publicaban los proveedores en diciembre de 2026. Qué plan tiene cada cuenta lo sabe el operador.

| Proveedor | Plan gratuito | Al pasarse |
|---|---|---|
| **Reown** (WalletConnect), para entrar con wallet | 500 personas al mes si entran con su propio sistema de firma, y 2,5 millones de consultas | [Pausa el proyecto](https://docs.reown.com/appkit/paid-plans/starter): **nadie más conecta una wallet**. El siguiente plan, [desde 89 dólares al mes](https://reown.com/enterprise) |
| **Resend**, los correos | [100 al día](https://resend.com/pricing.md) y 3.000 al mes | No salen más ese día, tampoco los avisos al operador |

Ledger Chat firma la entrada con su propio código y consulta la red por otros servidores, así que lo normal es gastar poco de la cuota de Reown. Con `NEXT_PUBLIC_ONE_CLICK_AUTH=true` la firma pasa a ser la de Reown y sí cuenta cada persona: antes de encenderlo, mira el plan. Quien entra con llave de acceso no gasta nada.

## Si viene mucha gente de golpe

1. Mira `/status` y el procesador en Railway. Si pasa del 80 %, añade una instancia: `docs/infra/multi-replica.md`.
2. Si son verificaciones nuevas, `PERSONHOOD_DAILY_NEW_MAX` las limita por día; `0` las detiene.
3. Si es la base de datos, `docs/runbooks/database.md`.
4. `MAINTENANCE_MODE=on` cierra el chat con un aviso. Es lo último.
