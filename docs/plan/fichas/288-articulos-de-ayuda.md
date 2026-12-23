# Ficha 288: artículos de ayuda dentro de la app

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 288
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 23 de diciembre de 2026 en la ola 66, sobre `main` en c29ceb7. Se revierte con una palabra del operador.

## 1. Hoy (comprobado con `git grep`)

- Ajustes › Cuenta tiene «Ayuda y estado del servicio», que abre `/status` (estado de los servicios, no artículos), y «Soporte y denuncias», que abre `/support` (escribir a Ledger Chat). `components/chat/LedgerSettingsFull.tsx`, `SETTINGS_SECTIONS`.
- La documentación pública (`lib/docs/pages/*`, `/docs`) explica el producto, pero no hay ningún artículo de «qué hago si…» dentro de la app.
- Lo que cada paso del tablero nombra existe en el código:
  - la barra «Estás sin conexión. Los mensajes se enviarán cuando vuelvas a conectarte» de `LedgerChatV2` (`isOffline`);
  - Ajustes › Privacidad › «Direcciones bloqueadas» (`BlockListModal`): los mensajes de una cuenta bloqueada se descartan (`blockedPeersRef` en `LedgerChatV2`);
  - un chat silenciado recibe los mensajes, sin aviso (`ledger_muted_<chat>`);
  - el primer mensaje de alguien nuevo puede quedar en Solicitudes de contacto › Filtradas hasta que lo aceptes (`lib/g8/quarantine.ts`, `ContactRequestsPanel`);
  - Información del contacto › «Verificar el cifrado» compara los números de seguridad (`ContactInfoPanel`, `EncryptionInfoSheet`);
  - Ajustes › Notificaciones: «Este dispositivo» (`lib/push/pushStatus.ts`), «Notificaciones de mensajes» (`notifications_private`), «No molestar» (`do_not_disturb`), «Chats silenciados», y la nota de iPhone y iPad sobre la pantalla de inicio (`needsHomeScreenForPush`).
- El paso 4 del tablero («envía el diagnóstico desde Ayuda») no existe: enviar un problema con datos técnicos es la función 282, sin hacer.

## 2. Qué hace

- Ajustes › Cuenta gana una fila «Artículos de ayuda» («Qué hacer si no llegan mensajes o avisos»), justo debajo de «Ayuda y estado del servicio». Abre en el mismo panel la lista de artículos; cada uno es una fila con su título.
- Un artículo (el tablero 288): el título como `h2`, los pasos numerados y, debajo, «¿Te ha servido?» con «Sí» y «No».
  - «Sí»: «Nos alegra que te haya servido.» y nada más.
  - «No»: «Escríbenos desde Soporte y denuncias y cuéntanos qué has probado.» con el enlace a `/support`.
  - La respuesta no se envía ni se guarda: se dice debajo («Tu respuesta no se envía a ningún sitio»).
- «Volver a los artículos» regresa a la lista.
- Dos artículos, cada paso respaldado por el código del punto 1:
  1. «No me llegan los mensajes de alguien».
  2. «No me llegan los avisos de mensajes».
- Estados: los artículos son código, así que no hay carga, error ni vacío de red. Sin conexión se leen igual. Si la lista quedara vacía (un error de programación), el panel dice «Todavía no hay artículos» (lo fija un test).
- Casos límite: un artículo sin pasos o con un paso de más de 240 caracteres no pasa el test; los identificadores son únicos.

## 3. Datos

Ninguno nuevo. Los artículos viven en `lib/help/articles.ts` (código) y sus textos en `lib/i18n/messages/{es,de,ru,zh}.json`. Nada en Prisma, en el canal de sincronización ni en XMTP. Nada en el dispositivo: la respuesta a «¿Te ha servido?» vive solo mientras el panel está abierto.

## 4. API

Ninguna. No hay ruta nueva ni petición de red.

## 5. Privacidad

- Qué sale del dispositivo: nada. Abrir un artículo o responder «Sí» o «No» no hace ninguna petición.
- Qué ve nuestro servidor: nada nuevo; la pantalla 220 no cambia.
- XMTP y las demás personas: nada.

## 6. Ajustes

Ninguno nuevo.

## 7. Tests y criterio de aceptación

`test/unit/settings/help-articles-board-288.test.ts`:
- `HELP_ARTICLES`: identificadores únicos, de 3 a 6 pasos por artículo, ningún paso de más de 240 caracteres, el último paso lleva a Soporte y denuncias.
- `helpArticle(id)` devuelve el artículo o `null` con un identificador desconocido.
- Cada título y cada paso tiene su traducción en es, de, ru y zh.
- Cada pantalla o ajuste que nombra un paso existe con ese nombre en el código (la barra sin conexión, «Direcciones bloqueadas», «Filtradas», «Verificar el cifrado», «Notificaciones de mensajes», «No molestar», «Chats silenciados»).
- Ningún paso promete el diagnóstico de 282.
- El panel: textos por `t()`, «Sí» y «No» como botones de 44 px, el enlace a `/support`, la nota de que la respuesta no se envía, ningún `fetch`, nada que dependa del hover y nada en bucle; la fila en `SETTINGS_SECTIONS` sin `href`.

Aceptación: en el harness `/chat?e2e=settings`, Artículos de ayuda › «No me llegan los mensajes de alguien» muestra los cinco pasos, y «No» muestra el enlace a Soporte y denuncias, sin ninguna petición de red.

## 8. Textos del tablero que cambian

- «Si sigue igual, envía el diagnóstico desde Ayuda» pasa a «Si sigue igual, escríbenos desde Ajustes › Soporte y denuncias»: el diagnóstico es la función 282, sin hacer.
- «Mira si esa persona está bloqueada o silenciada» se parte en lo que hace cada cosa: bloquear descarta los mensajes; silenciar los deja llegar sin aviso.
- Se añade un paso que el tablero no tiene y que es la causa más frecuente en Ledger Chat: el primer mensaje de alguien nuevo espera en Solicitudes de contacto › Filtradas.
- «Comparad los números de seguridad» dice dónde: Información del contacto › Verificar el cifrado.

## 9. Riesgos y lo que no se hace

- Riesgo: que un paso deje de ser verdad si cambia una pantalla. El test busca en el código cada nombre que un paso usa, así que el cambio de nombre lo rompe.
- No se envía la respuesta «¿Te ha servido?» (haría falta una ruta y decidir qué se guarda).
- No se buscan artículos ni se enlazan desde otras pantallas: son dos, y el lugar es Ajustes.
- No se traen artículos de la documentación pública: esa es otra cosa (explica el producto) y se traduce en el servidor.
