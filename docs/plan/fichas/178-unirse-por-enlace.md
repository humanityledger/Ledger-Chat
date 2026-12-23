# Ficha 178: unirse a una llamada por enlace

```
Estado: Propuesta. Necesita decisión del operador (datos nuevos en el servidor, el plazo de caducidad del enlace y qué ve quien lo abre)
Pantallas: 178
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita el 23 de diciembre de 2026 en la ola 82, sobre `main` en b69c7d9. Sin código hasta que el operador decida.

## 1. Hoy (comprobado con `git grep`)

- No hay enlaces de llamada. Una llamada se empieza desde un chat de dos personas (PeerJS + WebRTC en `components/terminal/LedgerChatV2.tsx`, señal por XMTP), o desde una reunión programada dentro de ese chat (`components/chat/MeetingCard.tsx`, `lib/chat/meeting.ts`), que solo pueden abrir las dos personas del chat.
- Las rutas de salas (`app/api/call/room*`, `/api/call/token`) están retiradas y responden 410 (`lib/security/retiredRoutes.ts`). No hay llamadas de grupo (ficha 163, Propuesta).
- El patrón de enlace más cercano es el de las comunidades: `/join/<código>` (pantallas 126 y 133), con el código guardado en el servidor.
- La ola 46 (programar una llamada, 166) dejó fuera «Crear un enlace» por no existir (`EXECUTION_LEDGER.md`, «Not from the boards»).

## 2. Qué haría

- En una reunión programada, la persona que la creó puede «Crear un enlace». Quien lo abre ve una página de Ledger Chat: «Te han invitado a una llamada», la hora, y «Entrar con Ledger Chat».
- Al entrar con su cuenta, la persona queda en la sala de espera (173) y la organizadora la deja pasar o no.
- El enlace caduca (`[PLAZO DEL ENLACE]`, lo fija el operador) y la organizadora puede anularlo.
- Casos límite: enlace caducado o anulado (la misma página que una invitación de comunidad caducada, 133); la organizadora no está conectada (se dice y no se llama a nadie); alguien bloqueado por la organizadora (la misma respuesta que un enlace que no existe, sin decir por qué).

## 3. Datos

- Un modelo nuevo y aditivo en Prisma, `CallLink` (`code` aleatorio, `ownerWallet`, `meetingId`, `kind`, `expiresAt`, `revokedAt`, `createdAt`), con migración nueva y sin tocar ningún dato existente. Se borra a la caducidad.
- El título y la hora de la reunión hoy solo viven cifrados en el chat: ponerlos en la página exige guardarlos en claro en el servidor, o que la página no los diga (ver §5).

## 4. API

- `POST /api/call/link` (crear) y `DELETE /api/call/link/<code>` (anular): `requireWallet(req)`, `getClientIP(req)` y límite de frecuencia; solo la dueña anula su enlace (IDOR).
- `GET /api/call/link/<code>`: público y con límite por IP; responde solo «vale / no vale» y lo que se decida en §5. No reabre las rutas retiradas: es una ruta nueva.

## 5. Privacidad

- Nuestro servidor guardaría quién creó un enlace de llamada y cuándo caduca; la pantalla 220 lo diría.
- La regla del plan (§7 del prompt): el enlace no revela quién llama antes de entrar. Así, la página no enseña el nombre de la organizadora ni el título a quien no ha entrado; el tablero sí los enseña. Decide el operador.
- «La llamada se cifra de extremo a extremo»: la llamada de dos personas va cifrada entre los dos dispositivos (DTLS-SRTP), también por el relay; con más de dos personas depende de 163 (malla o servidor de medios). La frase solo se escribe con el código que la respalde.

## 6. Ajustes

Ninguno de la persona. El plazo es del servicio: una constante del servidor que fija el operador.

## 7. Tests y criterio de aceptación

- Ruta: sin sesión 401; otra cuenta no anula (403/404 igual que un código inexistente); caducado y anulado responden lo mismo; límite de frecuencia; el código no sale en los registros.
- Página: no enseña nada de la organizadora antes de entrar (si así se decide); «Entrar» lleva a /connect y vuelve.
- Aceptación: dos cuentas; A crea el enlace, B lo abre sin sesión, entra, espera, A la deja pasar y hablan; el enlace caducado lleva a la página 133.

## 8. Textos del tablero que cambian

- ««Revisión de planos» · organiza Lucía Romero» solo si el operador decide que la página los enseña.
- «la organizadora decide quién entra» depende de la sala de espera (173, opción B).

## 9. Riesgos y lo que no se hace

- Un enlace que circula es una puerta a la cuenta de la organizadora: sin sala de espera (173) no se hace.
- No se reabren las rutas retiradas de salas (tenían su propio modelo de contraseña y moderación).

## Decisiones que necesita

1. ¿Enlaces de llamada sí o no, y solo para reuniones programadas?
2. `[PLAZO DEL ENLACE]`.
3. ¿La página enseña título, hora y organizadora antes de entrar (dato en claro en el servidor) o nada?
4. Depende de 173 (opción B) y de 163.
