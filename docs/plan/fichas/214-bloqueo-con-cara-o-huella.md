# Ficha 214: bloqueo de la app con cara o huella

```
Estado: Propuesta
Pantallas: 214
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 88 (24-dic-2026), bloque B del plan («Falta una parte», ola 55), sobre `main` 6ea38af. **Necesita decisión** del operador (§9): el prompt pide hacerlo «mediante una passkey, sobre `biometric_lock`, sin tocar `passkey.ts`; si no se puede sin tocarlo, se para y se pregunta». Se puede sin tocar `passkey.ts`, pero cualquier forma de hacerlo usa WebAuthn junto a la llave de acceso que guarda la raíz de la cuenta, y la forma que de verdad protege necesita guardar en el servidor una clave pública nueva por dispositivo. Eso es identidad y claves: solo ficha. Sin código hasta que la apruebe.

## 1. Hoy (comprobado con `git grep` en `main` 6ea38af)

- **El bloqueo existe solo con PIN y está apagado en producción.** El ajuste sincronizado `biometric_lock` (por defecto `false`, `lib/settings/schema.ts`) hace que `LedgerChatV2.tsx` enseñe `PinPrompt` antes del chat, y `PinPrompt` comprueba el PIN en el servidor (`/api/auth/enclave-pin`, con límite de intentos). Pero solo si `pinLockEnabled()` (`lib/auth/pin-lock.ts`), es decir, con `NEXT_PUBLIC_ENCLAVE_PIN_LOCK=on`, que está apagado desde el 11-11-2026. Sin eso, Ajustes › Seguridad ni siquiera enseña el interruptor.
- **El desbloqueo dura lo que dura la página:** `isBiometricallyUnlocked` es estado de React; se pide al abrir la app y no vuelve a pedirse al volver de otra app. No hay «Bloquear tras» (lo dice el comentario de 202 en `LedgerSettingsFull.tsx`).
- **«Ocultar en el selector de apps»** ya existe con otro nombre: «Privacidad de la pantalla» (`anti_screenshot`), que tapa la conversación cuando la ventana pierde el foco o se oculta. Se enlaza, no se duplica.
- **Las llaves de acceso de hoy:** la de la cuenta (`lib/aztec/wallet/passkey.ts`, `rpId` del sitio, `userVerification: 'required'`, PRF para envolver la raíz) y la del archivo de un mensaje (`lib/chat/record-passkey.ts`, PRF). Ninguna se usa para bloquear la pantalla. El navegador no deja saber si se usó cara, huella o el código del teléfono: solo que hubo verificación del usuario.

## 2. Qué haría (si se decide que sí)

- **Ajustes › Seguridad › Bloqueo de la app** (visible siempre, no solo con el PIN):
  - «Pedir la llave de acceso al abrir» (interruptor, sobre `biometric_lock`);
  - «Bloquear»: Al salir de la app, 1 minuto, 15 minutos, 1 hora (`LdRadioGroup`); cuenta desde que la página deja de estar visible (`visibilitychange`);
  - «Ocultar en el selector de apps»: el mismo interruptor de Privacidad de la pantalla.
- **La pantalla de bloqueo:** la marca, «Ledger Chat está bloqueado», un botón «Desbloquear» que pide la llave de acceso (el sistema enseña cara, huella o el código del dispositivo) y, si el navegador no tiene llaves de acceso o la persona cancela, «Cerrar sesión» (vuelve a /connect, que sí exige la cuenta). Nunca un «Saltar».
- Con el PIN encendido por build, el PIN sigue como hoy; la llave de acceso es otra vía, no la sustituye.
- Estados: sin llaves de acceso en este navegador (el interruptor sale apagado y dice por qué), cancelado, error, sin conexión (opción B: no se puede desbloquear sin red, y se dice), texto largo y escritorio.

## 3. Datos y las dos formas posibles

- **A. Solo en el dispositivo.** `navigator.credentials.get` con `userVerification: 'required'` y la llave de la cuenta (sin PRF: no se lee ni se desenvuelve nada), y el resultado se da por bueno en el dispositivo. Sin datos nuevos en el servidor. **Es una cortina, no una cerradura:** quien tenga el navegador abierto con las herramientas de desarrollo la quita, igual que `anti_screenshot`. Y las cuentas que entraron con Ethereum (hasta el 31-12-2026) pueden no tener llave de acceso.
- **B. Comprobado en el servidor**, como el PIN. Una llave de acceso propia del bloqueo, creada en ese dispositivo (`navigator.credentials.create`, `residentKey: 'discouraged'`), y su clave pública en una tabla nueva, aditiva: `AppLockCredential { id, wallet, credentialId, publicKey, createdAt, lastUsedAt }`. El servidor da un reto y comprueba la firma antes de abrir la sesión del chat. Protege de verdad, pero es una segunda llave de acceso de Ledger Chat en el gestor de contraseñas de la persona (se confunde con la de la cuenta), son datos nuevos de identidad en el servidor y la sesión pasa a depender de ella.
- En las dos, el plazo de «Bloquear» es un ajuste nuevo: `app_lock_after: 'leave' | '1m' | '15m' | '1h'`, por defecto `'leave'`, con su entrada en el registro de efectos. Se sincroniza como los demás: hoy cada clave de `lib/settings/schema.ts` entra en la sincronización y no hay ajustes solo de un dispositivo.

## 4. API

- **A:** ninguna.
- **B:** `POST /api/auth/app-lock/register` y `POST /api/auth/app-lock/verify` (reto y respuesta), con `requireWallet(req)`, `checkRateLimit` con la wallet y `getClientIP(req)` (5 intentos cada 5 minutos, como el PIN en `app/api/auth/enclave-pin/route.ts`), solo sobre las credenciales de **esa** wallet (IDOR), retos de un solo uso que caducan, y `DELETE` para quitar la de un dispositivo.

## 5. Privacidad

- **A:** nada sale del dispositivo; el sistema operativo hace la verificación y el navegador solo dice «sí» o «no».
- **B:** el servidor guarda una clave pública y un identificador de credencial por dispositivo, y sabe cuándo se desbloquea la app. Lo dice la pantalla 220. Ninguna huella ni cara sale nunca del dispositivo (WebAuthn no las da).

## 6. Ajustes

- `app_lock_after` (por defecto `'leave'`, sincronizado), en `lib/settings/schema.ts` y en `test/unit/settings/settings-effects.test.ts`. `biometric_lock` cambia de efecto: el registro lo dice.

## 7. Tests y criterio de aceptación

- Lógica pura: cuándo toca bloquear según `app_lock_after` y el tiempo oculto (0, justo antes y justo después del plazo, reloj hacia atrás); sin llaves de acceso, el interruptor no se enciende; cancelar no abre.
- **B**, ruta con sesión y Prisma simulados: sin sesión 401; credencial de otra wallet 403; reto repetido o caducado 400; firma mala 401; 429 al pasar el límite; cabeceras de dirección falsificadas no cambian nada.
- Fuente: no se importa nada de `lib/aztec/wallet/passkey.ts` ni de `keys.ts`; no se pide PRF; el PIN sigue igual con `NEXT_PUBLIC_ENCLAVE_PIN_LOCK=on`.
- Aceptación en un iPhone con Safari y un Android con Chrome reales (H6): encender, salir 2 minutos con «1 minuto», volver, se pide la cara o la huella; cancelar deja el chat tapado.

## 8. Textos del tablero que cambian

- «Pedir Face ID al abrir»: la web no sabe si es Face ID, Touch ID, la huella o el código del teléfono. «Pedir la llave de acceso al abrir», y la nota explica que el sistema pide cara, huella o código.
- «Si alguien coge tu teléfono desbloqueado, no podrá abrir Ledger Chat sin tu cara o tu huella»: solo es verdad con la opción B, y con el código del dispositivo también se abre. Con A: «Tapa Ledger Chat hasta que confirmes que eres tú. No sustituye al bloqueo del teléfono.»
- «La vista previa sale en blanco»: es Privacidad de la pantalla, que la tapa, no la deja en blanco en todos los sistemas.

## 9. Riesgos, lo que no se hace y decisiones

- **Decisión 1 (el operador):** A (cortina en el dispositivo, sin datos nuevos) o B (cerradura comprobada en el servidor, con una tabla nueva de credenciales). Recomendación nuestra: A primero, con el texto honesto de §8, porque no toca identidad ni el servidor; B solo si el bloqueo debe proteger de alguien con acceso al navegador.
- **Decisión 2 (el operador):** ¿el bloqueo se enseña siempre, o sigue atado al PIN (`NEXT_PUBLIC_ENCLAVE_PIN_LOCK`)? Recomendación nuestra: siempre, con la llave de acceso.
- **Decisión 3 (el operador):** qué hacer con las cuentas sin llave de acceso (entrada con Ethereum hasta el 31-12-2026): sin bloqueo, o con el PIN si está encendido.
- Riesgo: con A, la palabra «bloqueo» promete más de lo que hace; por eso el texto de §8. Con B, perder el dispositivo deja una credencial huérfana en el servidor (se quita desde otro dispositivo o caduca sin uso).
- No se hace: tocar `passkey.ts`, `keys.ts` ni la derivación de cuentas; pedir PRF; guardar nada biométrico; bloquear la wallet (protegida, 236–280).
