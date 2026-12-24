# Operaciones: qué quedó demostrado

24-12-2026. Resumen de una jornada de trabajo sobre lo que mantiene viva la app. El detalle de cada parte está en los otros informes de ese día; los hallazgos, en `docs/ops/REGISTRO_OPERACIONES.md`. Todo se probó en local. **Producción solo se leyó.**

No es una auditoría externa y no la sustituye.

## Las doce frases

| # | Frase | Hoy | Falta |
|---|---|---|---|
| 1 | Una caída avisa al teléfono en 5 minutos | **A medias.** El aviso sale entre 5 y 10 minutos si el servidor sigue vivo | `OPS_ALERT_WALLETS`, y un vigilante de fuera para cuando no lo está |
| 2 | Si la vigilancia se para, también avisa | **A medias.** `/api/health?strict=1` pasa a 503 | Alguien de fuera que lo mire |
| 3 | Una copia restaurada y la app sobre ella | **A medias.** Con datos inventados, tres veces e idéntica | Una copia real |
| 4 | Lo que está en rojo no llega a producción | **No.** Railway no espera | Una casilla en Railway, o «Enable auto-merge» siempre |
| 5 | Volver a la versión anterior en 5 minutos | **No ensayado.** Los pasos están escritos | Que el operador lo haga una vez |
| 6 | Lo caducado se borra a su hora | **A medias.** 253.408 filas en 14 segundos en local; en producción solo cuenta | `OPS_JOBS=on`, después de restaurar una copia |
| 7 | Cada error deja rastro, sin datos personales | **Sí** | — |
| 8 | La caída de un proveedor no tumba el resto | **A medias.** Postgres y Redis, provocados | R2, XMTP y TURN no se pueden cortar aquí |
| 9 | Funciona igual con tres instancias | **Sí,** en local | — |
| 10 | Lo programado en GitHub, en verde o con aviso | **A medias.** El aviso existe; tres flujos siguen en rojo desde antes | Que corran el lunes con los arreglos |
| 11 | Ningún manual describe lo que no existe | **Sí,** y un test lo vigila | — |
| 12 | Otra persona repite todo y le sale igual | **No.** Lo ha repetido quien lo hizo | Una sesión nueva, sin leer esto |

**Tres sí, seis a medias, tres no.** De las nueve que faltan, seis (de la 1 a la 6) esperan algo que solo puede hacer el operador.

## Lo que nadie había visto

Encontrado al final, buscando fuera de la lista:

1. **Un disco lleno no avisaba.** La salud decía 200 hasta que Postgres se paraba. Ahora se vigila lo que ocupa (`OPS_DB_ALERT_GB`).
2. **Los avisos llegaban a un solo aparato:** el último en activarlos se los quitaba a los demás, sin decirlo. Va en un PR aparte.
3. **La librería de la wallet arrancaba en todas las páginas,** también en las que solo se leen, y contactaba con su fabricante en cada visita. Va en un PR aparte.
4. **Nadie recibía aviso de que caducaran el dominio o el certificado.** Ahora, cada lunes.

## Lo que no se ha comprobado

- Nada en un teléfono real: ni avisos, ni llamadas, ni volver tras una hora en segundo plano. Diez pruebas de diez minutos en `docs/COMPATIBILIDAD.md`.
- Firefox: no se puede instalar aquí.
- El chat por dentro con 500 conversaciones: hace falta una cuenta y la red de XMTP.
- La capacidad de Railway: las cifras son de un ordenador de dos núcleos.
- Que el correo no caiga en la carpeta de no deseados: lo dirá `expiries.yml` el primer lunes.

## Qué mirar, y cada cuánto

| Cuándo | Qué | Minutos |
|---|---|---|
| Cada semana | Los avisos que te hayan llegado de GitHub y sigan abiertos. `/status`, los 90 días | 5 |
| Cada mes | Restaurar una copia (`docs/runbooks/backup.md`). Factura de Railway. Cuotas de `docs/infra/capacity.md` | 45 |
| Cada tres meses | El simulacro de `docs/runbooks/gameday.md`. Quién tiene acceso a cada cuenta. Una llave del segundo factor de reserva que funcione | 40 |
