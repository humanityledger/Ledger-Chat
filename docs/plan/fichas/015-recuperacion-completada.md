# Ficha 015: recuperación completada

```
Estado: Propuesta
Pantallas: 015
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 92 (24-dic-2026), bloque B del plan («Falta una parte», ola 53), sobre `main` 98ce1ab. **Necesita decisión** del operador (§9): la pantalla habla de recuperar la cuenta, que es identidad, y su consejo principal («desconéctalo ahora en Ajustes › Dispositivos») no lo puede cumplir el código para un teléfono perdido; cumplirlo sería una función nueva sobre las instalaciones de XMTP y las sesiones del servidor. Sin código hasta que la apruebe.

## 1. Hoy (comprobado con `git grep` en `main` 98ce1ab)

- **El tablero** (`D015.dc.html`): «Cuenta recuperada», «Tus chats se están descargando y descifrando en este teléfono», una tarjeta con Chats · Listos, Comunidades · 3 de 5 y Wallet · Lista, la nota «Si recuperas porque perdiste el teléfono anterior, desconéctalo ahora en Ajustes › Dispositivos» y el botón «Revisar mis dispositivos».
- **No hay señal de recuperación.** Las tres formas de abrir la cuenta en un dispositivo nuevo acaban en `finishSignIn` (`components/landing/ConnectPage.tsx`): la llave de acceso sincronizada por Apple o Google (un inicio de sesión normal), «Crear una llave de acceso en este dispositivo» desde otro dispositivo enlazado (`components/connect/AddThisDevice.tsx`) y el código de otro teléfono (`components/link/PhoneLinkScreen.tsx`). Ninguna sabe si la persona perdió el dispositivo anterior o solo añade otro, y `finishSignIn` lleva directa a los chats.
- **Lo que sí sabe el dispositivo:** que es una instalación nueva y en qué punto está (`lib/sync/device-setup.ts`: `opening`, `ready`, `partial`, con `total` y `opened`). Lo enseñan `components/chat/SyncStatusStrip.tsx` en el móvil y `components/chat/list/FirstSyncPanel.tsx` en el escritorio (030, ola 87).
- **Los mensajes anteriores** llegan solo desde otro dispositivo tuyo que siga abierto y diga que sí (`lib/sync/history-relay.ts`); la ayuda lo dice («Messages sent before a device was added may not appear on it», `lib/docs/pages/ledger-chat.ts`). Si el teléfono anterior se perdió y no hay otro, no llegan, salvo con una copia cifrada (031 y 032).
- **Desconectar un dispositivo:** Ajustes › Dispositivos enlazados (`components/link/LinkedDevicesPanel.tsx`) solo desenlaza **ordenadores enlazados** (revoca su sesión en `/api/auth/link`). Un teléfono con su propia llave de acceso no se puede cerrar desde ahí; la ola 34 ya quitó por eso la fila del teléfono robado de 002 (`AddThisDevice.tsx`, «unlinking applies to linked computers only»). Revocar instalaciones de XMTP solo existe para liberar plazas al llegar a 10 (`revokeXMTPInstallations`, `lib/xmtp/client.ts`), no por elección de la persona.
- **Comunidades y wallet:** nada mide «3 de 5» comunidades listas; la wallet es superficie protegida (236–280) y esta pantalla no puede decir «Lista» sin leerla.

## 2. Qué haría (si se decide que sí)

**Forma B (recomendada), sin datos nuevos:** «Dispositivo nuevo en tu cuenta», no «Cuenta recuperada».
- Cuándo: la primera vez que una instalación nueva pasa a `ready` o `partial` en esta pestaña (`device-setup`), una sola vez por instalación (marca local, como `NewDeviceNotice`).
- Dónde: en el móvil, una hoja sobre la lista con `LdSheet`; en el escritorio, dentro de `FirstSyncPanel`, debajo de la nota.
- Qué dice: el título, la línea de dónde se descifra (`FIRST_SYNC_BODY`), la fila Chats con el estado que ya da `firstSyncView` (icono y palabra) y la de Mensajes anteriores con su texto honesto. Una nota: «¿Has perdido otro dispositivo? Un ordenador enlazado se desenlaza en Ajustes › Dispositivos enlazados. Un teléfono con su propia llave de acceso no se puede cerrar desde aquí.» Botón «Revisar mis dispositivos», que abre `LinkedDevicesPanel` como hoy desde Ajustes, y «Ahora no».
- Fuera del tablero: «Cuenta recuperada», la fila Comunidades («3 de 5») y la fila Wallet.
- Estados: `ready`, `partial` (el texto de `firstSyncView`), sin conexión (la hoja no sale hasta que hay algo cierto que decir), texto largo en alemán, 200 %, oscuro, 360 px.

**Forma C (función nueva aparte):** cerrar un teléfono perdido desde otro dispositivo: revocar su instalación de XMTP (`Client.revokeInstallations`) y su sesión del servidor. Es identidad y claves de mensajería: necesita su propia ficha y la aprobación del operador. Con C, la nota de B pasaría a decir lo que dice el tablero.

**Forma A:** retirar el tablero: 030 y 037 ya cubren el dispositivo nuevo.

## 3. Datos

- B: ninguno nuevo en el servidor. En el dispositivo, una marca por instalación de que la hoja ya salió (`localStorage`, con `try/catch`), como `lib/link/new-device-notice.ts`.
- C: necesitaría la lista de instalaciones de la propia bandeja (`inboxStateFromInboxIds`, ya en uso) y una firma de la cuenta para revocar; sin tabla nueva, pero con la firma de la raíz.

## 4. API

- B: ninguna ruta nueva.
- C: si se cierran también las sesiones de otro teléfono, una ruta con `requireWallet(req)`, `getClientIP(req)` y límite de frecuencia que revoque solo sesiones de **la misma** cuenta (IDOR). Se detalla en su ficha.

## 5. Privacidad

- B: nada sale del dispositivo. La hoja usa lo que ya sabe `device-setup`; 220 no cambia.
- C: XMTP ya conoce las instalaciones de la bandeja; nuestro servidor solo sabría lo que ya sabe de sus sesiones.

## 6. Ajustes

Ninguno. La hoja sale una vez y no se configura.

## 7. Tests y criterio de aceptación

- Lógica pura (`lib/sync/first-sync.ts` o un módulo nuevo): sale solo con `ready` o `partial` de una instalación nueva, nunca con `none` ni con `opening`; una sola vez por instalación; no sale en un dispositivo que ya tenía la cuenta.
- Fuente: el texto pasa por `t()`, no aparecen «recuperada», «3 de 5» ni la wallet, la nota dice que un teléfono no se cierra desde aquí, «Revisar mis dispositivos» abre `LinkedDevicesPanel`, nada depende del hover.
- Harness: `chatlist` con un `setup` fijo (como `harnessFirstSync()`), captura a 390, 412 y 1440 en claro y oscuro.
- Aceptación: en un dispositivo nuevo la hoja sale una vez y nunca promete desconectar un teléfono.

## 8. Textos del tablero que cambian

- «Cuenta recuperada» → «Dispositivo nuevo en tu cuenta» (no se sabe si fue una recuperación).
- «Tus chats se están descargando y descifrando en este teléfono» → el texto de `FIRST_SYNC_BODY` y, para lo anterior, el de `firstSyncView` (los mensajes anteriores pueden no llegar).
- «Comunidades 3 de 5» y «Wallet Lista»: fuera (no se miden; la wallet está protegida).
- «Desconéctalo ahora en Ajustes › Dispositivos»: solo vale para ordenadores enlazados; con un teléfono, fuera hasta C.

## 9. Riesgos, lo que no se hace y decisiones

- **Decisión 1 (el operador):** A (retirar), B (la hoja honesta, sin datos nuevos) o B y después C. Recomendación nuestra: B ahora; C como ficha aparte si se quiere poder cerrar un teléfono perdido.
- **Decisión 2 (el operador):** ¿la hoja sale en cada dispositivo nuevo, también cuando se añade a propósito? Recomendación nuestra: sí, una vez, porque el consejo solo se formula en condicional.
- Riesgo: una hoja tras entrar es una interrupción más en el primer arranque; por eso solo una vez y con «Ahora no».
- No se hace: tocar `finishSignIn`, `passkey.ts`, `keys.ts` ni la derivación de cuentas; leer ni enseñar la wallet; inventar el avance de las comunidades.
