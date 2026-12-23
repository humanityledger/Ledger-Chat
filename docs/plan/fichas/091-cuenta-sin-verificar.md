# Ficha 091: chat con alguien sin verificar

```
Estado: Propuesta. Necesita decisión del operador: toca la identidad (qué se dice de una persona que no ha verificado) y enseñaría a otros un dato nuevo del servidor (cuándo se creó una cuenta). Fuera de la delegación del 16-12-2026 por eso; sin código
Pantallas: 091
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 83 (23-dic-2026), ola 64 del plan («Contactos y seguridad»), sobre `main` ebd0e83.

## 1. Hoy (comprobado con `git grep` en `main` ebd0e83)

- **La marca dorada** sale solo de un enlace con ZKPassport (`PersonhoodBinding`; `GoldTickFor` en `components/personhood/GoldTick.tsx`). Sin marca no hay palabra: la app no escribe «sin verificar» en el chat. En Solicitudes (183) sí dice «Verificada» o «Sin verificar» (`ContactRequestsPanel`, `verifiedStatus`).
- **Quién puede escribir sin estar verificado:** hasta el 31-12-2026 a las 23:59:59 UTC (`ETHEREUM_ACCESS_UNTIL`, `lib/access/ethereum-wallet.ts`, decisiones del operador del 7, 8 y 13-12-2026), cualquier cuenta que entró sin verificar usa todo Ledger Chat sin la marca. Después, esa cuenta solo abre su wallet y el relay del nodo (`EXIT_PATHS`); el chat le pide ZKPassport. Dentro de Ledger Chat, a partir del 1-1-2027, no queda nadie sin verificar que pueda escribir.
- **Primeros mensajes de desconocidos:** los retiene el escudo de privacidad (`lib/g8/quarantine.ts`, diseño 187) hasta que los aceptas; no suenan ni avisan.
- **La edad de la cuenta:** `User.createdAt` existe en `prisma/schema.prisma`, pero ninguna ruta la devuelve a otra persona y la app no la enseña en ningún sitio (188 y 183 ya la dejaron fuera por eso).
- **Bloquear y Responder** existen: el menú del chat y la ficha del contacto bloquean (`/api/chat/blocks`); responder es escribir.

## 2. Qué haría (según la opción)

El tablero: en la conversación, encima del primer mensaje, «@jpastor · Sin verificar · cuenta de 3 días», el aviso «No es una persona verificada y la cuenta es muy nueva. Ten cuidado con enlaces, pagos y peticiones de datos.» y los botones «Bloquear» y «Responder».

- **(a) Retirar el tablero** (recomendado, clase d). Desde el 1-1-2027 no hay en Ledger Chat cuentas sin verificar que escriban, y quedan ocho días. El escudo (187) ya separa los primeros mensajes de desconocidos.
- **(b) Aviso sin la edad, hasta la fecha:** en un chat con alguien sin la marca, mientras `ethereumAccessOpen()`, una nota con icono y palabra: «No es una persona verificada. Ten cuidado con enlaces, pagos y peticiones de datos.», con «Bloquear» (el de siempre, con `ConfirmDialog`). Desaparece sola al cerrar el acceso (test con la fecha simulada). No añade datos ni rutas. Necesita que el operador acepte qué se dice de una persona, aunque sea verdad.
- **(c) Con la edad de la cuenta:** una ruta nueva que diga, de una dirección con la que ya tienes un chat, si la cuenta tiene menos de N días (nunca la fecha). Es un dato nuevo que el servidor enseña de cada persona a quien le escribe; el umbral N lo fija el operador.

## 3. Datos

- (a) Ninguno.
- (b) Ninguno: la marca ya se consulta (`GoldTickFor`) y la fecha es una constante.
- (c) Ninguno nuevo en Prisma (`User.createdAt`), pero sí una respuesta nueva.

## 4. API

- (a) y (b): ninguna.
- (c): `GET /api/chat/users/account-age?with=0x…` con `requireWallet(req)`, `getClientIP(req)` y límite de frecuencia; solo si quien pregunta tiene un chat o una solicitud con esa dirección (IDOR); responde `{ newAccount: boolean }` con el umbral del operador, nunca la fecha.

## 5. Privacidad

- (b): nada sale del dispositivo; la otra persona no sabe que lo ves.
- (c): nuestro servidor enseña, a quien te escribe y a quien escribes, si tu cuenta es nueva. La pantalla 220 tendría que decirlo.

## 6. Ajustes

Ninguno en (a) y (b). En (c), quizá «Que otros vean si mi cuenta es nueva», que decide el operador.

## 7. Tests y criterio de aceptación (si se aprueba b)

- Lógica: la nota sale solo con el acceso abierto (fecha simulada antes y después del 31-12-2026 23:59:59 UTC), solo en chats privados y solo si la otra persona no tiene la marca; nunca en los tuyos ni en grupos.
- Pantalla: texto con `t()` en los cuatro idiomas, icono y palabra, «Bloquear» con `ConfirmDialog`, sin hover.
- Aceptación en Alpha con dos cuentas propias, una sin verificar, antes de la fecha.

## 8. Textos del tablero que cambian

- «cuenta de 3 días»: no existe; solo con (c).
- «Sin verificar» en la cabecera: hoy la app no lo escribe; solo con (b) o (c).

## 9. Riesgos y lo que no se hace

- Decir de alguien que «no es una persona verificada» puede leerse como sospecha: el texto lo decide el operador.
- (b) dura ocho días; el coste de mantenerla después es cero porque se apaga sola, pero no aporta nada desde el 1-1-2027.
- No se hace nada hasta que el operador elija.
