# Mapa operativo

24-12-2026. «Operador» quiere decir que no se puede saber desde el repositorio.

## Piezas

| Pieza | Hace | Si cae | Avisa | Copia | Se acaba |
|---|---|---|---|---|---|
| App (Railway) | Todo lo que se ve | No abre nada | Vigilante externo: **falta** | GitHub | Un núcleo por instancia |
| Postgres (Railway) | Cuentas, contactos, comunidades | No se entra | Sí, en 5 a 10 min | Diaria, semanal y mensual desde el 1-12; sin confirmar hoy | Disco, conexiones |
| PgBouncer (Railway) | Reparte conexiones | Como Postgres | Igual | No hace falta | — |
| Redis (Railway) | Límites, avisos, copias | Casi nada | Sí | No hace falta | Memoria |
| R2 (Cloudflare) | Fotos y archivos cifrados | No cargan | **No** | Operador | Coste |
| XMTP Labs | Los mensajes de todos | No se envía | Fallos de envío, en 24 h | En los dispositivos | **Cierra a principios de 2027** |
| `ledgerchat-xmtp` (fly.io) | Servidor propio, pruebas | Nada hoy | Programa «XMTP propio» | Ese programa | — |
| Nodo de Aztec | Saldos y pagos | La cartera espera | Sí, a los 10 min | No aplica | — |
| ZKPassport | Verificar personas | Nadie nuevo entra | Solo en `/status` | No aplica | — |
| WalletConnect | Conectar una wallet | Se entra con llave de acceso | **No** | No aplica | Cuota gratuita: `docs/infra/capacity.md` |
| TURN | Llamadas difíciles | Algunas fallan | **No** | No aplica | Coste |
| Resend | Correos | No llegan | **No** | No aplica | 100 al día en el plan gratuito |
| Avisos del navegador | Notificaciones | No llegan | Solo en `/status` | No aplica | — |
| Anthropic | Ledger Chat Agent | El agente lo dice | No hace falta | No aplica | La paga cada persona |
| GitHub | Código y comprobaciones | No se despliega | Sí, en media hora (`lib/ops/github.ts`) | Copias de trabajo | — |
| La web corre lo que hay en `main` | «2 horas» (GitHub lo retrasa cuando va cargado) | `site-follows-main.yml` | Cuando se fusione su PR |
| Dominio y certificado | La dirección | **Nadie llega** | Un mes antes, cada lunes | — | Operador |

## Lo que ocurre solo

| Tarea | Cada | Dónde | Estado el 24-12 |
|---|---|---|---|
| Vigilancia | 5 min | `lib/ops/watch.ts` | Corre desde el #750. Avisa si hay `OPS_ALERT_WALLETS` o `OPS_ALERT_EMAIL` |
| Borrar lo caducado | 6 h | `lib/ops/clean.ts` | **Solo cuenta** hasta poner `OPS_JOBS=on` |
| Borrar solicitudes de la alpha | 1 día | `scripts/alpha/purge.mjs` | Operador: necesita un servicio en Railway |
| Copia de Postgres | 1 día, 1 semana, 1 mes | Railway | Activas el 1-12-2026. Nunca se ha restaurado una |
| Dominio y certificado | 1 semana | `expiries.yml` | Cuando se fusione su PR |
| Alarma de la alpha | «30 min» | GitHub | Cada 8 horas de media |
| Comprobar cada despliegue | Cada uno | `post-deploy.yml` | Cuando se fusione su PR |

## Fechas

| Cuándo | Qué |
|---|---|
| **31-12-2026, 23:59:59 UTC** | Termina la entrada temporal con wallet de Ethereum. El chat sigue abierto sin documento. Ensayado; hoja en `docs/runbooks/acceso-1-enero-2027.md` |
| Principios de 2027 | XMTP Labs cierra su red (`docs/plan/PROMPT_XMTP_PROPIO_2026-12-24.md`) |
| Operador | Dominio, certificados, llaves de Apple y Google, tarjeta de Railway |

## Lo primero que hay que saber de Railway

1. ¿Siguen activas las copias de Postgres del 1 de diciembre? ¿Cuánto duran?
2. ¿Existe alguna tarea programada?
3. ¿Están los ocho nombres de `docs/DEPLOYMENT.md`?
4. `SHOW max_connections;` y cuántas se usan.
5. ¿Espera a las comprobaciones antes de desplegar?
6. Cuánto ocupa la base de datos y cuánto disco queda: el 75 % del disco es `OPS_DB_ALERT_GB`.
7. Cuánto guarda los registros.
8. Región del servicio.
9. ¿Hay réplica de lectura?
10. Quién más tiene acceso, y con segundo factor.
