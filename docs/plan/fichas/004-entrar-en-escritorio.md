# Ficha 004: entrar en Ledger Chat (escritorio)

```
Estado: Propuesta
Pantallas: 004
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 92 (24-dic-2026), bloque A del plan («Solo diseño», ola 32), sobre `main` 98ce1ab. Fuera desde la ola 32 porque /connect ya era más rico que el tablero y el tablero pone «Entrar con una wallet de Ethereum» al mismo nivel que la llave de acceso. **Necesita decisión** del operador (§9): es la puerta de entrada a la cuenta (identidad), y qué forma tiene depende de dos interruptores de build que decide el operador. No toca dinero ni claves. Sin código hasta que la apruebe.

## 1. Hoy (comprobado con `git grep` en `main` 98ce1ab)

- **El tablero** (`Connect.dc.html`, escritorio): «Entrar en Ledger Chat», «Tu cuenta vive en tus dispositivos. Elige cómo entrar.», «Entrar con tu llave de acceso», «Entrar con una wallet de Ethereum», «o», «Enlazar desde tu teléfono», la nota «No pedimos correo, teléfono ni contraseña. Nada de lo que hagas aquí se publica en ninguna red.» y «¿Es tu primera vez? Crear una cuenta».
- **/connect tiene dos formas** (`components/connect/ConnectView.tsx`, `Choose`):
  - **`ChatFirst`** (22-12-2026, prompt v8 fase C), solo si `chatWithoutDocument()` (`NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=on` y `NEXT_PUBLIC_HUMAN_GATE`, `lib/access/chat-without-document.ts`): «Sign in to Ledger Chat», «With Face ID, your fingerprint or your screen lock. No phone number and no document.», dos botones (crear la cuenta o abrir la tuya, en el orden que dice `accountHere`) y, cerrado, «Other ways in» con «Use your phone», «Create a passkey on this device», la wallet de Ethereum, las wallets antiguas y ZKPassport. **Aquí la wallet ya no está al nivel de la llave de acceso.**
  - **La forma con ZKPassport** (si no): el material de ZKPassport (fijado por `test/unit/connect/connect-design.test.ts`), «o» y las opciones «Use your phone» y, en la misma lista, «Enter with an Ethereum wallet».
- **La wallet de Ethereum cierra sola el 31-12-2026** (`ETHEREUM_ACCESS_UNTIL`, `lib/access/ethereum-wallet.ts`): desde el 1-1-2027 esa fila pasa a «Take out your money with your Ethereum wallet» (solo la wallet privada, `ethereumExitsOnly`). 005 y 006 se retiraron por decisión del 16-12-2026 por eso mismo. La salida del dinero no se puede quitar (CLAUDE.md §5, exits-only).
- **Lo que el tablero dice y el código no respalda:** «Nada de lo que hagas aquí se publica en ninguna red» (la primera vez que se abre el chat, el cliente de XMTP registra la identidad de mensajería de la cuenta en la red de XMTP, `lib/xmtp/client.ts`, y el inicio de sesión llega a nuestro servidor); «No pedimos correo» es cierto, y el código ya lo dice a su manera.

## 2. Qué haría (si se decide que sí)

**Forma B (recomendada): el tablero sobre `ChatFirst`, sin quitar nada.**
- Solo en la forma `ChatFirst`: el título y la línea del tablero («Tu cuenta vive en tus dispositivos. Elige cómo entrar.»), los dos botones de hoy con su orden, y debajo, fuera de «Other ways in», una sola fila «Enlazar desde tu teléfono» («Use your phone», `onPhone`), como dibuja el tablero.
- La wallet de Ethereum se queda dentro de «Other ways in», no al nivel de la llave de acceso; desde el 1-1-2027 es la salida del dinero y se queda igual.
- La nota: solo «No pedimos correo, teléfono ni contraseña.»; la segunda frase, fuera.
- La forma con ZKPassport no cambia (la fija `connect-design.test.ts`).
- El aviso legal y el de independencia (`INDEPENDENCE_NOTICE`) se quedan tal cual (OD-8).
- Estados: la segunda pulsación de Face ID, «No se abrió ninguna cuenta» (`signinMiss`), el sitio de la llave de respaldo (`backupSite`), sin conexión, texto largo en alemán, 200 %, oscuro y 1440.

**Forma A: retirar el tablero** («Retirado por decisión»): /connect ya hace lo que el tablero pide, y más.

**Forma C: el tablero tal cual,** con la wallet al nivel de la llave de acceso: va contra la decisión R6 y contra 005 y 006; no la recomendamos.

## 3. Datos

Ninguno nuevo.

## 4. API

Ninguna ruta nueva; `finishSignIn` y las rutas de entrada no cambian.

## 5. Privacidad

Nada nuevo sale del dispositivo. 220 no cambia.

## 6. Ajustes

Ninguno.

## 7. Tests y criterio de aceptación

- Fuente: en `ChatFirst`, el título y la línea pasan por `t()`; «Use your phone» sale fuera de «Other ways in» solo en el escritorio; la wallet sigue dentro y, con la fecha simulada del 1-1-2027, dice la salida del dinero; no aparece «se publica en ninguna red».
- `connect-design.test.ts` sin cambios en verde.
- Captura a 1440 en claro y oscuro con `chatWithoutDocument` encendido y apagado.
- Aceptación: nada de lo que hoy se puede hacer en /connect desaparece y la wallet nunca queda al nivel de la llave de acceso.

## 8. Textos del tablero que cambian

- «Entrar con una wallet de Ethereum»: dentro de «Other ways in»; desde el 1-1-2027, «Saca tu dinero con tu wallet de Ethereum».
- «Nada de lo que hagas aquí se publica en ninguna red»: fuera, el código no lo respalda.
- «¿Es tu primera vez? Crear una cuenta»: son los dos botones de hoy, que ya ordenan crear y abrir según el dispositivo.

## 9. Riesgos, lo que no se hace y decisiones

- **Decisión 1 (el operador):** A (retirar) o B (el tablero sobre `ChatFirst`). Recomendación nuestra: B, después del 1-1-2027, cuando la fila de la wallet ya sea solo la salida del dinero.
- **Decisión 2 (el operador):** ¿`ChatFirst` (`NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT`) es la forma que se queda? Si no, 004 no tiene dónde ir y se recomienda A.
- Riesgo: es la primera pantalla de quien llega; cualquier cambio de orden puede llevar a abrir una segunda cuenta por costumbre, que es lo que el orden de `accountHere` evita. B no toca ese orden.
- No se hace: tocar `finishSignIn`, `passkey.ts`, `keys.ts`, la derivación de cuentas, ZKPassport en el servidor, `ETHEREUM_ACCESS_UNTIL` ni los avisos legales.
