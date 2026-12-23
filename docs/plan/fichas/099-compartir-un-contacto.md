# Ficha 099: compartir un contacto

```
Estado: Propuesta. Necesita decisión del operador (identidad de un tercero: qué se comparte de otra persona y si la tarjeta enseña su marca de verificada)
Pantallas: 099
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 22 de diciembre de 2026 en la ola 61, sobre `main` en c29ceb7. Solo ficha: no hay código. La ejecución programada no la aplica porque comparte datos de identidad de una tercera persona (su nombre de usuario y su estado de verificación), y eso lo decide el operador.

## 1. Hoy (comprobado con `git grep`)

- No existe compartir un contacto como tarjeta en el chat. Lo más cercano: el enlace de perfil `https://<sitio>/u#<token>` (191, `app/u/page.tsx` y `/api/chat/username/link`), que cada persona crea para sí misma, y la búsqueda exacta por nombre de usuario (`/api/chat/username/lookup`, `/api/chat/users/search`).
- El tablero D099 dibuja una tarjeta «Estudio Arce · @estudio.arce · verificado» con «Enviar solicitud» y la nota «Se comparte solo el nombre de usuario. Sara tendrá que enviar una solicitud.»
- Los mensajes especiales del chat son texto con prefijo (`__REPLY__`, `__BURN_…`, `__MEETING__::`, `__ARTICLE__::`), reconocidos en `formatMessagePreview` e `isSystemSignal` (`components/terminal/LedgerChatV2.tsx`).

## 2. Qué haría (propuesta)

- En el menú de adjuntar, «Contacto»: elige uno de tus contactos **que tenga nombre de usuario**. Se manda un mensaje `__CONTACT__::{"u":"<nombre de usuario>"}`: solo el nombre de usuario, nunca la dirección ni el nombre que tú le pusiste (193).
- Quien lo recibe ve una tarjeta. El nombre visible y la marca de verificada **no vienen del mensaje** (el remitente podría inventarlos): la app de quien recibe busca el nombre de usuario con la búsqueda exacta que ya existe y enseña lo que el servidor devuelve. «Enviar solicitud» abre el chat nuevo con esa persona, como la búsqueda por nombre de usuario (054).
- Estados: buscando (bloque gris quieto), encontrado, ya no existe ese nombre de usuario («Este nombre de usuario ya no existe»), sin conexión (se ve el nombre de usuario y «Sin conexión»), y la propia persona (sin botón).
- Versiones antiguas de la app verían el texto `__CONTACT__::…`: `formatMessagePreview` lo convierte en «Contacto: @usuario» para la lista, las notificaciones y la búsqueda.

## 3. Datos

- Nada nuevo guardado. El mensaje va por XMTP, cifrado como cualquier otro. Sin Prisma ni migración.

## 4. API

- Ninguna ruta nueva: la tarjeta usa `/api/chat/username/lookup` (ya con sesión y límite de frecuencia). Comprobar en la implementación que esa ruta usa `requireWallet(req)` y `getClientIP(req)`.

## 5. Privacidad

- **Lo que sale:** el nombre de usuario de una tercera persona, a quien tú elijas. Es público (cualquiera puede buscarlo), pero compartirlo es dar a conocer a esa persona a alguien nuevo sin que ella lo sepa.
- **Nuestro servidor:** ve que la cuenta que recibe busca ese nombre de usuario, como en cualquier búsqueda. No ve quién lo compartió ni el mensaje.
- **XMTP:** ve un mensaje cifrado más.
- **La persona compartida:** no se entera; recibe una solicitud si el otro la manda, y puede no aceptarla.

## 6. Ajustes

- Ninguno propuesto. Pregunta abierta: si cada persona debería poder decir «no dejar que me compartan» (habría que guardarlo en el servidor y comprobarlo en la búsqueda, lo que sí cambia la pantalla 220).

## 7. Tests (para cuando se apruebe)

- Codificar y leer `__CONTACT__::` (solo nombres de usuario válidos según `usernameProblem`, nada más en el JSON, tamaño máximo); el remitente no puede imponer nombre ni marca; vista previa en la lista; tarjeta en sus cinco estados; «Enviar solicitud» usa la misma vía que 054; claves en es/de/ru/zh.

## 8. Textos del tablero que cambian

- «verificado» en la tarjeta: solo si el operador decide enseñar la marca de un tercero (la da el servidor de quien recibe, no el mensaje).
- La nota del tablero es cierta con esta propuesta: «Se comparte solo el nombre de usuario. Sara tendrá que enviar una solicitud.»

## 9. Decisiones del operador

1. ¿Se puede compartir a otra persona sin su permiso, siendo su nombre de usuario público? (Signal y WhatsApp lo permiten; Telegram deja ocultar el número.)
2. ¿La tarjeta enseña la marca de verificada de esa persona?
3. ¿Hace falta el ajuste «no dejar que me compartan»?
