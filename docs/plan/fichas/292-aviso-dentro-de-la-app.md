# Ficha 292: aviso dentro de la app

```
Estado: Aprobada por delegación del operador (16-12-2026): no mueve dinero, no toca claves ni la derivación de cuentas y no fija texto legal (docs/plan/DECISIONES_2026-12-16.md, «Funciones nuevas»)
Pantallas: 292
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 23 de diciembre de 2026 en la ola 68, sobre `main` en 8d38bd3. Se revierte con una palabra del operador. Tampoco toca identidad, moderación ni datos del servidor: el aviso se dibuja en el dispositivo y no sale de él.

## 1. Hoy (comprobado con `git grep`)

- PENDIENTE decía «No existe el aviso dentro de la app de un mensaje de otro chat». **Sí existe**, con otro nombre: la isla de actividades (`components/activities/Island.tsx`, `lib/activities`). Cuando llega un mensaje a un chat que no está abierto, `components/terminal/LedgerChatV2.tsx` (rama «Belongs to a different (background) conversation») llama a `notifyMessage(nombre, abrir)` (`lib/activities/hooks.ts`).
- La actividad `message` (`lib/activities/types.ts`) solo lleva `from` (un `DisplayName`: una línea, 32 caracteres como mucho) y `count`. **Ningún campo puede llevar el texto de un mensaje**: es una regla de construcción del modelo («Privacy by construction»), con su test (`test/unit/activities/missed-call.test.ts`, el nombre que en realidad es un mensaje se corta).
- Se dibuja en `components/activities/presentations.tsx`, caso `message`: una marca con el icono de burbuja, el nombre y «Nuevo mensaje» (o «{n} nuevos» si la misma persona escribe más: `lib/activities/store.ts` suma en vez de apilar). Se va sola a los 4 s; al tocarla se abre ese chat (`Island.tsx`, `runAction(id, 'open')`); se aparta deslizando hacia arriba.
- No sale con No molestar (`do_not_disturb`), con el chat silenciado (`ledger_muted_<chat>`) ni con los avisos de mensajes apagados (`notifications_private === false`); tampoco para mensajes propios desde otro dispositivo, mensajes de control (`__…`), personas bloqueadas ni remitentes que retiene el escudo de G8 (`g8Hold`). La condición estaba escrita en línea dentro de `LedgerChatV2`, sin test.
- Lo que no está bien hoy: lo que oye un lector de pantalla (`spoken`, `announce`) va en inglés en los cinco idiomas, y la marca es un icono genérico en vez de las iniciales de quien escribe, que es lo que dibuja el tablero.

## 2. Qué hace (tras esta ola)

- **El aviso es la isla.** No se crea un segundo aviso: la isla es la pieza más rica que ya tiene la app (NORMA §1.6) y la misma que usan las llamadas (168) y los pagos.
- Marca con las **iniciales** de quien escribe (como el tablero, «SR»), el nombre y «Nuevo mensaje» / «{n} nuevos». Tocarla abre el chat.
- La regla de cuándo sale pasa a una función pura, `showsInAppNotice()` en `lib/activities/in-app-notice.ts`, que usa `LedgerChatV2` en el mismo sitio, con el mismo resultado que antes.
- Lo que dice al lector de pantalla pasa por `t()`: «Nuevo mensaje de {from}», «{n} mensajes nuevos de {from}».
- Casos límite: el chat abierto nunca recibe aviso (va por la otra rama); varios mensajes seguidos de la misma persona suman uno solo; un nombre larguísimo o con saltos de línea se corta en una línea (`toDisplayName`); unas iniciales de una dirección `0x…` salen de sus dos primeros caracteres.

## 3. Datos

- Nada nuevo. Ni Prisma, ni canal de sincronización, ni XMTP, ni ajustes nuevos. El aviso vive en la memoria de la pestaña (`useActivities`) y desaparece con ella.

## 4. API

- Ninguna ruta nueva.

## 5. Privacidad

- Sale del dispositivo: nada. Nuestro servidor no ve nada nuevo (220 no cambia). XMTP: nada. La otra persona: nada (no hay acuse de que se vio el aviso).
- **Nunca el texto del mensaje**, aunque las vistas previas estén encendidas: el modelo no lo puede llevar. El nombre sí sale, también con las vistas previas apagadas, porque ese ajuste habla del sistema operativo (pantalla de bloqueo, centro de notificaciones, push: `lib/privacy/defaults.ts`) y la app abierta ya enseña ese nombre en la lista de chats.

## 6. Ajustes

- Ninguno nuevo. Usa `do_not_disturb`, `notifications_private` y el silencio de cada chat, que ya tienen su valor por defecto en `lib/settings/schema.ts`.

## 7. Tests y criterio de aceptación

- `test/unit/activities/in-app-notice-board-292.test.ts`:
  - `showsInAppNotice`: sale solo para un mensaje de otra persona, que no es de control, no retenido por G8, sin No molestar, sin silencio y con avisos encendidos; cada condición por separado lo apaga.
  - Dos mensajes de la misma persona dan un aviso con cuenta 2; el aviso se va solo a los 4 s; tocarlo ejecuta «abrir» una vez.
  - Un texto de mensaje pasado como nombre se corta a una línea de 32 caracteres como mucho.
  - Fuente: `LedgerChatV2` llama a `notifyMessage` solo detrás de `showsInAppNotice` y solo en la rama de los chats en segundo plano; la presentación `message` usa `initials(from)`, pasa `spoken` y `announce` por `tr()` y no lee ningún texto de mensaje.
- Aceptación: los cuatro tests de la ola de siempre en verde y este 100 %; las claves nuevas en es/de/ru/zh.

## 8. Textos del tablero que cambian

- El tablero D292 enseñaba el texto del mensaje («Te paso el borrador esta noche.»). La app no lo enseña nunca: el generador (`docs/design/canvas/gen/s4.py`) pasa a «Nuevo mensaje».
- El tablero es una tarjeta blanca bajo la cabecera; la app usa la isla (cápsula oscura arriba). Se queda la isla.

## 9. Riesgos y lo que no se hace

- Mensajes de un grupo: el aviso nombra lo que da `resolveContactName` para el id del grupo, que a menudo es el id acortado y no el nombre del grupo ni de quien escribió. Queda apuntado; cambiarlo toca la resolución de nombres de grupos, fuera de esta ola.
- No se añade un ajuste para apagar solo el aviso dentro de la app: el tablero no lo pide.
