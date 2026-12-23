# Ficha 282: contar un problema (y 289, problema enviado)

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 282, 289
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 23 de diciembre de 2026 en la ola 71, sobre `main` en ae905c6. Se revierte con una palabra del operador. No toca identidad ni moderación de terceros: es un ticket de Soporte de la propia persona, que ya existía. Sí hace que nuestro servidor vea algo nuevo, y solo si la persona lo activa: los datos técnicos de §3, que la pantalla 220 ya cuenta.

## 1. Hoy (comprobado con `git grep`)

- **Soporte existe** (16-12-2026): `/support` (`components/support/SupportCenter.tsx`), tickets en Prisma (`SupportTicket`, `SupportMessage`), rutas `app/api/support/tickets` (crear y listar los tuyos) y `app/api/support/tickets/[id]` (leer, responder, cerrar), todas por la persona de la sesión (`getVerifiedCaller`, que comprueba la revocación) y con límite (5 tickets al día por persona, en Redis y contados en la base). La categoría «Algo no funciona» (`bug`) ya existe. El operador contesta en el ticket y la persona lo ve como una conversación.
- **No existe** adjuntar datos técnicos ni una pantalla de «problema enviado»: al enviar, la app abre el ticket.
- **No existe** un registro de errores de la app: `components/ui/ErrorSuppressor.tsx` solo escucha un error de WalletConnect.
- La versión en marcha es el día de la compilación (`NEXT_PUBLIC_BUILD_EPOCH`, Acerca de, 223).
- El aviso de fallos de seguridad está en `/trust#disclosure` y `public/.well-known/security.txt`.
- Los artículos de ayuda están en Ajustes › Artículos de ayuda (288).

## 2. Qué hace (tras esta ola)

- **Soporte › Contar un problema** (botón en la lista de Soporte, y `/support?category=bug`): «¿Qué falla?» (Mensajes, Llamadas, Comunidades, Cuenta y dispositivos, Otra cosa), «Qué ha pasado», el interruptor **«Adjuntar datos técnicos»**, apagado de entrada, y **«Ver qué se envía»**, que despliega exactamente las líneas que se añadirían. «Enviar» se activa con 10 caracteres. Debajo, «Informar de un fallo de seguridad» lleva a `/trust#disclosure`.
- Se envía como un ticket `bug` con el asunto «Problema: <lo que falla>» en el idioma de la persona.
- **Problema enviado (289):** estado «Enviado» con icono y palabra, «Problema enviado», la referencia del ticket y si se añadieron datos o no; «Abrir el ticket» y «Volver a Soporte».
- Estados: enviando («Enviando…»), error (la banda de Soporte con el motivo; «The ticket was not sent» es verdad: no se creó nada), sin sesión (el mensaje de Soporte de siempre), sin errores guardados («Ninguno en esta pestaña»).
- Casos límite: un error repetido se guarda una vez; como mucho 5; los de más de un día no se ofrecen; almacenamiento lleno o bloqueado, en memoria; un navegador desconocido es «Other» sin versión.

## 3. Datos

- **En el dispositivo:** los últimos errores de esta pestaña (`sessionStorage`, clave `ledger_support_errors`; si no se puede, en memoria), ya limpiados al guardarlos. Se borran al cerrar la pestaña. Los recoge `installErrorCapture` desde `ErrorSuppressor`, que está en toda la app (`AppShell`).
- **Lo que se envía si se activa** (`lib/support/diagnostics.ts`): el día de la compilación, la familia y la versión mayor del navegador, la familia del sistema y hasta 5 errores con los minutos antes de enviar. Nada más: ni el agente de usuario entero, ni la pantalla, ni el idioma, ni la IP aparte de la que ya ve el servidor.
- **Limpieza de los errores** (`redactErrorText`), en el dispositivo y otra vez en el servidor: enlaces, correos, direcciones 0x, texto entre comillas de 8 caracteres o más, fichas de 20 o más que llevan una cifra o son hexadecimales, y series de 5 cifras o más. Máximo 160 caracteres. Si aun así parecen una frase de recuperación o una clave (`lib/safety/secret-guard.ts`), los errores no se guardan.
- **En el servidor:** una nota más en el ticket (`SupportMessage` con `author: 'system'`), escrita por el servidor a partir de los campos comprobados (`sanitizeDiagnostics` y `diagnosticsNote`), nunca texto de la app. Sin migración: usa las tablas que ya existen. Se borra con el ticket.

## 4. API

- Ninguna ruta nueva. `POST /api/support/tickets` acepta `diagnostics` opcional, solo en la categoría `bug`; el resto de campos se ignoran. El que llama sale de la sesión (`getVerifiedCaller`, como todo Soporte desde el 16-12-2026; no se cambia aquí) y el límite sigue siendo el de Soporte.
- IDOR: el ticket es de quien lo crea (`wallet` de la sesión); leerlo sigue filtrando por esa persona.

## 5. Privacidad

- Sale del dispositivo solo si la persona activa el interruptor y envía, y solo lo que ve en «Ver qué se envía».
- Nuestro servidor lo ve y el operador lo lee para contestar: los tickets no son de extremo a extremo, como dice ya el formulario. La pantalla 220 (`lib/privacy/server-sees.ts`) gana la fila «Los tickets de soporte que escribes y los datos técnicos que decides adjuntar a un problema».
- XMTP no ve nada; nadie más lo ve.

## 6. Ajustes

- Ninguno nuevo: el interruptor es de cada envío y no se guarda.

## 7. Tests y criterio de aceptación

- `test/unit/support/problem-report-boards-282-289.test.ts`:
  - `parseUserAgent`: Chrome, Safari, Chrome en iOS, Edge, Firefox, Samsung, Opera y desconocidos.
  - `redactErrorText`: enlaces, correos, direcciones, texto entre comillas, fichas, números largos, controles y tope; dos pasadas dan lo mismo; sin lookbehind.
  - Errores de la pestaña: los más nuevos primero, sin repetir, 5 como mucho, nada de más de un día, guardados ya limpios, en memoria si el almacenamiento falla; escucha `error` y `unhandledrejection` y se quita.
  - Servidor: solo campos conocidos, errores limpiados otra vez, nada válido es nada; solo en `bug`; errores con pinta de frase fuera; el ticket empieza con las palabras de la persona y después la nota del servidor.
  - Pantallas dibujadas con `react-dom/server`: el interruptor apagado, «Ver qué se envía» con las líneas, «Problema enviado» con la referencia; todos los textos por `t()` en los cuatro diccionarios; nada en hover ni en bucle; sin plazo de respuesta.
  - Conexiones: Soporte abre el formulario y solo manda los datos con el interruptor; la ruta conserva su extractor y su límite; 220; capturas y harness.
- Aceptación: los cuatro tests de siempre en verde, este al 100 % y `moderation-and-support` y `security-server-boards-213-220` igual que en `main`.

## 8. Textos del tablero que cambian

- «Nunca mensajes, contactos ni direcciones» pasa a decir qué se quita de los errores: no se puede prometer «nunca» sobre el texto de un error, sí enseñarlo antes.
- «Respondemos en este chat en [PLAZO DE RESPUESTA]» y «Te contestamos en el chat de Soporte en [PLAZO DE RESPUESTA]»: la respuesta llega en el ticket; el plazo lo decide el operador y la app no lo dice.
- «sin mensajes ni contactos» (289) pasa a «solo los datos técnicos que viste en «Ver qué se envía»».
- El buscador y la lista de artículos del tablero 282 no están en esta pantalla: los artículos viven en Ajustes › Artículos de ayuda (288).

## 9. Riesgos y lo que no se hace

- La limpieza es por reglas: un texto raro dentro de un error podría pasar. Por eso el interruptor empieza apagado y la persona ve las líneas antes de enviar.
- No se guarda el agente de usuario entero ni datos del dispositivo que lo identifiquen mejor.
- Decisión pendiente del operador: el plazo de respuesta de Soporte, si se quiere publicar.
