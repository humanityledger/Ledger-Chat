# Ficha 026: cambio de red de mensajes (con 034 y 035)

```
Estado: Propuesta. Necesita decisión del operador (la [FECHA DE CIERRE], si hay un periodo con las dos redes a la vez o un corte en una fecha, y qué aprende nuestro servidor de la agenda de cada persona al comprobar quién ya está en la red nueva)
Pantallas: 026, 034, 035
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 24 de diciembre de 2026 en la ola 85, sobre `main` en c1acf8b. Sin código hasta que el operador decida. Es la fase M6 de `docs/xmtp/SELF_HOSTED_MIGRATION.md` vista desde la pantalla: esta ficha no cambia el plan, dice lo que las tres pantallas necesitan de él.

## 1. Hoy (comprobado con `git grep`)

- Todos los mensajes directos van por la red de XMTP Labs: SDK de navegador 5.2.0, entorno `production` (`lib/xmtp/client.ts`, `lib/xmtp/backend.ts`).
- XMTP anunció el 22-10-2026 que esa red cierra «a principios de 2027». Revalidado el 24-12-2026: la única fuente leída (ChainCatcher, 22-10-2026, que cita el blog de XMTP) sigue sin día ni mes; las páginas de xmtp.org no se pudieron leer desde aquí. La fecha exacta no está en el código ni en el plan: `[FECHA DE CIERRE]` sigue entre corchetes.
- `lib/xmtp/backend.ts` elige la red **por build, nunca por persona**: la de Labs por defecto, la nuestra solo con `NEXT_PUBLIC_XMTP_SELF_HOSTED=true` y `NEXT_PUBLIC_XMTP_BACKEND_URL` (declaradas en el `Dockerfile`). Las dos redes no se hablan: todos los de una conversación tienen que estar en la misma.
- El cliente del SDK 8 existe en `lib/xmtp/v8/` (firmante, credenciales de `/api/xmtp/token`, abrir un DM, enviar, recibir, bloqueo por pestaña), probado con un SDK falso. **No está conectado al chat:** solo `lib/xmtp/v8/client.ts` usa `createV8Client`, y `lib/xmtp/v8/load.ts` solo carga el SDK 8 en un build con el interruptor encendido.
- Nuestro backend (`infra/xmtp-backend/README.md`) corre en staging, en Railway, con la imagen `8.0.0-rc5`. Nadie está en él. La puerta de M6 pide versiones estables, M3 a M5 en verde en staging, una revisión externa del cliente nuevo y las páginas de privacidad al día.
- No hay pantalla de cambio de red, ni aviso en la lista (`components/chat/SyncStatusStrip.tsx` solo dice sin conexión, de vuelta y dispositivo nuevo), ni línea de sistema en el chat de «ya está en la red nueva».
- No hay forma de saber hoy si un contacto ya está en nuestra red: en el SDK 5 solo se pregunta a la red de Labs.

## 2. Qué haría

**026 Cambio de red de mensajes** (desde Ajustes y desde el aviso de 035):
- Qué pasa, en una frase cierta: «La red que usamos cierra antes de [FECHA DE CIERRE]. Ledger Chat pasa a su propia red. Cada contacto tiene que abrir la versión nueva una vez para seguir escribiéndoos.»
- «N de M contactos listos»: M son las personas con las que tienes un chat de dos en este dispositivo; N, las que ya tienen cuenta en nuestra red (§3).
- Pendientes, con «Avisar» por persona: manda por el chat que ya tenéis un mensaje normal con el enlace a la app. Guarda en el dispositivo cuándo avisaste («Avisada hace 2 días») y no deja avisar dos veces a la misma persona en `[INTERVALO ENTRE AVISOS]`.
- «Avisar a los N pendientes»: el mismo mensaje a varias personas, con `ConfirmDialog` que dice a cuántas y qué se envía. Es la única acción de la pantalla que llega a otras personas.
- Listos: la lista de quienes ya están, sin acción.

**034 Contacto ya migrado** (dentro del chat):
- Una línea de sistema, solo en tu pantalla: «{nombre} ya está en la red nueva». Sale una vez, cuando la comprobación de §3 cambia de no a sí.
- Lo que se dice del historial depende de §9 (decisión 2): con el plan actual, los mensajes de antes se importan en el dispositivo y se leen, pero no se puede responder en ellos.

**035 Aviso en la lista de chats**:
- Una línea en `SyncStatusStrip`, con su prioridad debajo de sin conexión: «N contactos aún no están en la red nueva. Avísales antes de [FECHA DE CIERRE].» Toca y abre 026. Desaparece cuando N es 0 o pasada la fecha.
- En la fila de un chat pendiente, «Pendiente de pasar a la red nueva» en lugar de la vista previa, solo si el operador lo quiere (ocupa la línea del último mensaje).

**Casos límite:** sin conexión, la comprobación no se hace y se dice «No se pudo comprobar», nunca «0 listos»; un contacto bloqueado no sale ni se puede avisar; un grupo o una comunidad no cuenta (sus miembros pasan uno a uno, y las comunidades MLS se rehacen en M5); el contacto que tiene la cuenta en nuestra red pero no ha abierto el chat cuenta como listo; tras la fecha, 026 dice que la red de antes cerró y lo que queda en el dispositivo se lee y no se envía.

## 3. Datos

- **Quién está listo.** Dos vías, y elige el operador:
  - **A. Preguntar a nuestro backend de XMTP** con el SDK 8 si cada dirección tiene buzón. No hay datos nuevos en Prisma, pero exige cargar los dos SDK a la vez durante el periodo de paso (unos 7 MB más comprimidos, R9 del plan) y nuestro backend ve la lista de direcciones que pregunta cada persona (su `sub` es un HMAC, no la wallet, pero las direcciones preguntadas van en claro).
  - **B. Preguntar a nuestro servidor**: una columna nueva y aditiva en `User`, `xmtpSelfHostedAt DateTime?` (sin valor por defecto, con migración de Prisma nueva, nada se reescribe), puesta la primera vez que `/api/xmtp/token` emite una credencial a esa cuenta. Una ruta responde por un lote de direcciones. No carga el SDK 8 en el build de antes, pero nuestro servidor aprende la agenda del que pregunta.
  - En las dos, la pregunta se hace solo al abrir 026 o como mucho una vez al día para 035, solo por contactos con chat de dos, y el resultado se guarda en el dispositivo.
- **Avisos enviados:** en el dispositivo (`hl.network-change.notified.v1:<dirección>`), dirección del contacto y hora; no se sincroniza.
- **«Usa otra app compatible»:** no hay forma cierta de saberlo (XMTP no dice con qué app escribe alguien). Lo más cerca: el contacto no tiene cuenta en Ledger Chat (`User` no existe), que nuestro servidor ya sabe pero hoy no dice a nadie. Fuera hasta decidir (§8).

## 4. API

- Vía B: `POST /api/xmtp/network-status` con `{ addresses: string[] }` (como mucho 250, el tope de DM del cliente), `requireWallet(req)`, `getClientIP(req)` y `checkRateLimit` por cuenta e IP; nunca una dirección de las cabeceras. Responde solo `{ ready: string[] }`, sin fechas ni nombres. Solo responde por direcciones que sean contactos del que pregunta (`ChatContact` con `owner` = la cuenta de la sesión) o con las que tenga chat, para que no sirva para sondear cualquier cuenta (IDOR). Ni guarda ni registra las direcciones preguntadas. Añadida a `docs/security/routes.csv`.
- Vía A: ninguna ruta nueva; la credencial sale de `/api/xmtp/token`, que ya tiene límite.
- «Avisar» no usa ninguna ruta nueva: es un mensaje de texto por XMTP, como cualquier otro.

## 5. Privacidad

- Qué sale del dispositivo: la lista de contactos que se comprueba (a nuestro backend en A, a nuestro servidor en B). Es justo lo que la ficha 196 evitó: la pantalla 220 y `docs/privacy/DATA_INVENTORY.md` lo dirían antes de activar nada.
- Qué ve la otra persona: solo el aviso, si se lo mandas, y como mensaje tuyo. Nunca se le avisa sola, ni se le dice que la has comprobado.
- El aviso lleva un enlace a nuestra app y nada más (ni código de invitación ni datos de la cuenta).
- R3 del plan: la base de datos del SDK 8 en el navegador no está cifrada. 034 no puede decir que el historial queda «cifrado en este dispositivo».

## 6. Ajustes

Ninguno de la persona. La fecha y el intervalo entre avisos son del servicio: constantes que fija el operador. Si 035 lleva un «No volver a mostrar», sería `network_change_hint` en `lib/settings/schema.ts` (por defecto `true`) con su entrada en el registro de efectos.

## 7. Tests y criterio de aceptación

- Lógica pura (`lib/xmtp/network-change.ts`): cuenta N de M sin grupos, comunidades ni bloqueados; sin conexión es «no comprobado», no 0; no deja avisar dos veces dentro del intervalo; 035 se apaga con N = 0 y pasada la fecha (fecha simulada).
- Ruta (vía B): sin sesión 401; cabeceras falsas no cambian la cuenta; una dirección que no es contacto no sale aunque esté lista; más de 250 es 400; 429 con el límite; nada se guarda.
- Pantalla: el texto pasa por `t()`; `ConfirmDialog` en «Avisar a los N»; estados con icono y palabra; nada solo con el ratón encima.
- Aceptación en staging (M3 a M5 en verde antes): tres cuentas; A y B pasan a la red nueva y C no; A ve «1 de 2 listos», avisa a C, C recibe el aviso por el chat de antes, abre la versión nueva y A ve la línea de 034 y «2 de 2».

## 8. Textos del tablero que cambian

- «Ledger Chat pasa a su propia red de mensajes»: cierto si M6 se hace; «La red que usábamos cierra»: en presente, porque aún la usamos.
- «Tus chats siguen aquí»: los mensajes de antes se leen pero no se responden en ellos (importación de solo lectura del plan). Se dice así.
- «Daniel Kovač · Usa otra app compatible · No podrá seguir»: fuera hasta decidir §3 (no hay dato cierto). La idea es verdad (R4: otras apps de XMTP no llegan a nuestra red) y va en una frase general.
- «Seguís en el mismo chat; el historial anterior se queda en este dispositivo» (034): el chat de la red nueva es otro; el de antes queda de solo lectura y sin cifrar por el SDK (R3). Se dice como sea, tras la decisión 2.
- «Avisada hace 2 días» y «Ver los 3 restantes»: posibles, en el dispositivo.

## 9. Riesgos y lo que no se hace

- No se mueve a nadie con versiones candidatas (`8.0.0-rc5`): la puerta de M6 manda sobre esta pantalla.
- No se cambia la red por persona sin decidirlo: hoy es por build, y por persona exige los dos clientes a la vez (descarga, dos bases de datos, dos fuentes de mensajes en la lista).
- Avisar a muchos contactos es mandar mensajes en nombre de la persona: solo cuando ella lo pulsa, nunca solo.
- No se escribe una fecha de memoria.

## Decisiones que necesita

1. `[FECHA DE CIERRE]` (la que XMTP fije, o la nuestra, antes) y `[INTERVALO ENTRE AVISOS]`.
2. ¿Periodo de paso con las dos redes a la vez (lo que dibuja el tablero) o corte en una fecha por build (lo que dice M6 hoy)? Con corte, 026 y 035 solo tienen sentido después y el aviso por el chat de antes deja de llegar.
3. ¿Cómo se sabe quién está listo: vía A (nuestro backend de XMTP) o vía B (nuestro servidor, columna nueva)? En las dos, nuestro lado ve la lista de contactos que se pregunta.
4. ¿La fila del chat cambia su vista previa por «Pendiente de pasar a la red nueva» (035)?
5. ¿Se dice de alguien que «usa otra app» (con el dato de si tiene cuenta en Ledger Chat) o solo una frase general?
