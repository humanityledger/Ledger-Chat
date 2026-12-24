# Algo va mal: el primer cuarto de hora

Para **una persona con un teléfono**. No hay turnos ni suplente.

## Dos minutos: ¿es grave?

Abre `https://ledgerchat.org/status` y luego la app, en ese orden.

| Lo que ves | Qué es | Qué haces |
|---|---|---|
| No abre ni `/status` | El servidor entero | Railway → la app. Grave |
| `/status` en rojo en base de datos o entrada | Nadie puede entrar | Grave |
| Aztec o XMTP en rojo, lo demás en verde | No depende de nosotros | Avisa a la gente y espera |
| Todo verde y una persona con un problema | Un caso suelto | Puede esperar a mañana |
| Dinero que no aparece | Casi siempre es sincronización: el saldo sigue en Aztec | Contéstale hoy |
| Alguien ve datos de otro | **Lo peor** | Cierra el chat (abajo) y escribe todo lo que sepas |

## Los cinco pasos

1. **¿Acabas de fusionar algo?** Vuelve atrás primero y pregunta después: `rollback.md`.
2. **Mira qué dice** `https://ledgerchat.org/api/health?strict=1`: `db` → `database.md`; `redis` → `redis.md`; `migrations` → `MIGRATIONS.md`; `watch` → la vigilancia se ha parado, reinicia el servicio.
3. **Cuéntalo** si dura más de 10 minutos. Los textos están abajo.
4. **Apunta la hora** de cada cosa que hagas, aunque sea en un mensaje a ti mismo.
5. **Compruébalo** entrando tú, mandando un mensaje y recibiendo otro. `/status` en verde no basta.

## Cerrar el chat

`MAINTENANCE_MODE=on` en Railway lo cubre con un aviso; al quitarlo, la gente vuelve sola. Úsalo si seguir abierto hace daño: datos cruzados, mensajes que se pierden, pagos que salen mal. **No** porque algo vaya lento.

## Cuándo dormir

Si la gente puede entrar y escribir, lo demás espera a mañana. Un arreglo a las 4 de la mañana, sin nadie que lo mire, es como empiezan los incidentes grandes.

## Qué decir

| Momento | Español | English |
|---|---|---|
| Lo sabemos | Hay un problema y ya lo estamos mirando. Te contamos en una hora. | Something is wrong and we are looking at it. More in an hour. |
| Seguimos | Seguimos con ello. Puedes [lo que funciona]; todavía no [lo que no]. | Still on it. You can [what works]; not yet [what does not]. |
| Resuelto | Resuelto a las [hora]. Fue [causa en una frase]. | Fixed at [time]. It was [cause, one sentence]. |
| Se ha perdido algo | Hemos perdido [qué] entre las [hora] y las [hora]. Tus conversaciones siguen en tu dispositivo. Esto es lo que tienes que hacer: [un paso]. | We lost [what] between [time] and [time]. Your conversations are still on your device. What to do: [one step]. |
| Los mensajes están bien | Tus mensajes no se han visto afectados. | Your messages were not affected. |

La última frase, **solo si es verdad**: la causa está en nuestro servidor o en la base de datos, nadie ha visto nada de otra persona, y has comprobado que un mensaje enviado durante el problema llega.

Deutsch: «Es gibt ein Problem, wir arbeiten daran. Mehr in einer Stunde.» · Русский: «Есть проблема, мы ею занимаемся. Подробности через час.» · 中文：「出现了问题，我们正在处理。一小时内更新。」

`/status` vive en el mismo servidor que la app: **si se cae todo, no se puede avisar ahí**. Decide hoy dónde lo dirías (una red social, un correo) y apúntalo aquí: ____.

## Si se han visto datos de personas

El reglamento europeo da **72 horas** desde que lo sabes para avisar a la autoridad de protección de datos, si hay riesgo para la gente. Guarda los registros antes de tocar nada, apunta la hora en que te enteraste y llama a tu abogado ese día. Esto no es consejo legal.

## Al día siguiente

Copia `docs/postmortems/template.md`. Una página: qué vio la gente, por qué, por qué no lo vimos antes y qué lo impide ahora.
