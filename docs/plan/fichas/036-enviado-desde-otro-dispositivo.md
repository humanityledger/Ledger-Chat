# Ficha 036: mensaje enviado desde otro dispositivo tuyo

```
Estado: Rechazada (26-12-2026, el operador: «Retirar el tablero»; el SDK no da el dispositivo de origen, docs/plan/DECISIONES_2026-12-26.md)
Pantallas: 036
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 22 de diciembre de 2026 en la ola 60, sobre `main` en 9d2ea8a. No se implementa en esta ola: el dato que pide el tablero no existe y las dos salidas son una decisión de producto.

## 1. Hoy (comprobado)

- El tablero 036 marca un mensaje tuyo con «Enviado desde tu MacBook. Aparece aquí porque tus dispositivos comparten la conversación».
- El SDK que usa la app, `@xmtp/browser-sdk` 5.2.0 (`package.json`), da en cada mensaje (`DecodedMessage`) `senderInboxId`, `sentAtNs`, `conversationId`, `kind`, `deliveryStatus` y el contenido. **No da la instalación (dispositivo) que lo envió** (comprobado en `dist/index.d.ts` del paquete publicado). Tampoco hay nombres de dispositivo: `inboxState().installations` solo trae ids y la fecha de alta.
- La app ya distingue tus mensajes de los del otro por `senderInboxId` (`VirtualizedMessageList`, `MessageBubble`), y tus dispositivos se ven en Ajustes › Dispositivos.

## 2. Opciones

1. **Retirar el tablero** («Retirado por decisión»): el dato no existe. Coste cero. Recomendación nuestra.
2. **Marca local aproximada:** este dispositivo guarda los ids de los mensajes que envía él mismo; un mensaje tuyo que no está en esa lista y es posterior a la fecha en que se activó la marca se muestra con «Enviado desde otro dispositivo tuyo» (sin nombre de dispositivo). Coste: un registro en `localStorage` por mensaje enviado, con tope; cuidado con los envíos optimistas (`lib/chat/optimistic-send.ts`), los programados y los reenvíos, que cambian de id; y la marca sería falsa tras borrar los datos del navegador (todo lo anterior aparecería como «otro dispositivo», salvo que solo cuente lo posterior a la activación). Solo dispositivo, nada nuevo sale de él.
3. **Etiqueta dentro del mensaje:** cada envío lleva una marca del dispositivo dentro del contenido cifrado. Lo vería también la otra persona (es contenido del mensaje), cambia el formato de los mensajes y no sirve para los ya enviados. No recomendada.

## 3. Datos, API, privacidad y ajustes

- Opción 1: nada.
- Opción 2: `localStorage` del dispositivo, sin ruta nueva, sin servidor; ningún ajuste nuevo (o uno para ocultar la marca, con su valor por defecto en `lib/settings/schema.ts`).

## 4. Tests (si se elige la opción 2)

Envío desde este dispositivo sin marca; mensaje propio recibido por la sincronización con marca; mensajes anteriores a la activación sin marca; el id optimista y el confirmado cuentan como el mismo; tope del registro.

## 5. Textos del tablero que cambian

«Enviado desde tu MacBook» no se puede decir: no hay nombre de dispositivo. Con la opción 2 sería «Enviado desde otro dispositivo tuyo».

## 6. Qué se pide al operador

Elegir 1 (retirar) o 2 (marca local sin nombre de dispositivo).
