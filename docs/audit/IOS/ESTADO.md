# App de iPhone: estado

Lo actualiza cada sesión que trabaje con `docs/plan/PROMPT_TESTFLIGHT_Y_LIQUID_GLASS.md`. La fase que toca es la primera que no tiene su puerta en verde.

| Fase | Estado | Puerta | Evidencia |
|---|---|---|---|
| F0 Inventario y decisiones | **Hecha** (15-dic-2026) | T1, T2, T5, T11 y T12 decididas: **verde** | Este archivo, `DECISIONES.md`, `cumplimiento.md`, `licencias.md` |
| F1 Proyecto nativo mínimo | **La siguiente.** Necesita `npm install` (Windows o CI) y un Mac para el iPhone | P1 | — |
| F2 Passkeys nativas | Pendiente | P2 | — |
| F3 Mensajes, medios, Aztec en WKWebView | Pendiente | P3 | — |
| F4 Liquid Glass | Pendiente | P4 | — |
| F5 Push, CallKit, enlaces, Face ID | Pendiente | P5 | — |
| F6 Cumplimiento | Pendiente | P6 | — |
| F7 TestFlight interno | Pendiente | P7 | — |
| F8 Matriz de flujos en dispositivos | Pendiente | P8 | — |
| F9 Externo o App Store | Bloqueada por la vía (§2 del prompt) | — | — |

## 15-dic-2026 — F0, primera sesión (Claude)

**Hecho:**
- Prompt v1.1 fusionado en `main` (PR #549, 566b6a0).
- Railway desplegó ese commit sin errores en `humanity-ledger` y `ledger-relay` (despliegues 4c5f5092 y 8bfbe120, estado SUCCESS).
- Fuentes de §14 leídas el mismo día; sin cambios desde la redacción.
- Comprobaciones en el código para §7: ver `cumplimiento.md`. Licencias de las dependencias: ver `licencias.md`.

**Hallazgos nuevos de esta sesión** (no estaban en el prompt):
1. **El archivo de dominios asociados pasaría por el middleware.**
   - El matcher de páginas de `middleware.ts` no excluye `/.well-known/`, y `/.well-known/` no está en `PUBLIC_PATHS` ni en `PUBLIC_PREFIXES`.
   - Sin sesión, una página no pública recibe una redirección 303 a `/connect`.
   - Apple pide `apple-app-site-association` sin sesión: así, las passkeys y los enlaces universales no funcionarían en la app.
   - Por la misma razón, `/.well-known/security.txt` (que ya existe en `public/`) probablemente también redirige hoy. Visto en el código, no comprobado desde fuera: la petición desde aquí no llegó.

   Arreglo en F2, con test, junto con el archivo (necesita el Team ID). `security.txt` se puede arreglar ya, en el mismo cambio.
2. **Hay un inicio de sesión con Google configurado** (`lib/auth.ts`, NextAuth, «solo para el portal de estado y suscripciones»), con `/api/auth/[...nextauth]` vivo y sin retirar. Ninguna pantalla lo llama hoy. Para 2.5.19 (nada dormido) y 4.8 (un login social obliga a ofrecer otro equivalente con privacidad): decidir si se retira o si se documenta y queda fuera de la app (D-G en `DECISIONES.md`).
3. **La propina (272) cumple 3.2.1(vii) tal como está:** `SendTipModal` envía la transferencia desde la wallet de Ethereum de quien da directamente a la dirección de quien recibe (`sendTransactionAsync` o `transfer` del token), sin comisión nuestra. Lo único que se paga aparte es el gas de la red.
4. **Los tokens de prueba no se dan por tareas:** «Get test tokens» es una acción voluntaria del monedero de prueba, sin valor y sin relación con invitar o publicar (`components/zk/ZkWalletPanel.tsx`). La ruta antigua de «airdrop» de alta (`/api/auth/complete-signup`) y la de referidos (`/api/referrals`) están retiradas (`lib/security/retiredRoutes.ts`).
5. **El borrado de la cuenta ya incluye las suscripciones push web** (`lib/account/deletion.ts`, `PushSubscription`). Los tokens de APNs tendrán que entrar igual (F5).
6. **Lo que hace falta para la revisión y aún no existe:**
   - 195, denunciar una cuenta: en «Base lista», le faltan los motivos del tablero y el plazo;
   - 123, la cola de moderación: «Diseñado»;
   - la página de soporte;
   - el inventario de datos (B5, `docs/audit/VERIFICACION_TOTAL/datos.md` no existe).

**No hecho en esta sesión, y por qué:**
- F1 y siguientes: esperan las decisiones de F0.
- `npm install` (para alinear Capacitor): la red de paquetes no está disponible en esta sesión. Se hace en F1 desde Windows o en el CI.
- Informe de licencias del paquete compilado de la app: necesita un build (F1). `licencias.md` dice lo que se puede saber sin él.

## 15-dic-2026 — F0, decisiones y primeros cambios (Claude)

**Decisiones del operador** (en el chat, anotadas en `DECISIONES.md`):
- T1: cuenta *Individual*, así que vía I (TestFlight interno con la app entera).
- T2: `org.ledgerchat.app`, «Ledger Chat».
- T5: GitHub Actions y un Mac.
- T6: barra de pestañas nativa en iOS.
- T11: solo iPhone.
- T12: iOS 18.
- T13: soporte en `help@ledgerchat.org`.
- D-G: retirar el login con Google.

**Cambios en el código** (rama `claude/ios-f0-inventory`):
- **D-G hecho.** Fuera el proveedor de Google de `lib/auth.ts`. `/api/auth/signin/google` y `/api/auth/callback/google` responden 410 en el borde (`lib/security/retiredRoutes.ts`). Las rutas de sesión siguen servidas.
- **Hallazgo 1 arreglado.** `/.well-known/` es un prefijo público en `middleware.ts`: `security.txt` y el futuro `apple-app-site-association` se sirven sin sesión. El segundo dominio de passkeys de respaldo no cambia: se trata antes que esto.
- **T13 hecho en la web.** Tarjeta «Help with Ledger Chat» con `help@ledgerchat.org` en `/docs/contact`, a donde ya lleva `/support` (`retiredRoutes.ts`), traducida en `lib/i18n/docs/{es,ru,de,zh}.json`. URL de soporte para App Store Connect: `https://ledgerchat.org/docs/contact`. **Antes de ponerla en la ficha: comprobar que `help@ledgerchat.org` recibe correo.**

**Evidencia** (vitest no está instalado aquí; mismos archivos de test, con un ejecutor mínimo propio sobre esbuild, `/tmp/run`):
- `test/unit/ios/store-f0.test.ts`: 4/4 (nuevo).
- `test/unit/i18n/docs-coverage.test.ts`: 15/15.
- `test/unit/auth/connect-wallet-only.test.ts`: 9/9.
- `test/unit/beta/beta-application.test.ts`: 7/8; el que falta usa `toMatchObject`, que el ejecutor mínimo no tenía, e igual en `main`.
- `scripts/check-forbidden-copy.mjs` y `scripts/forbidden-patterns.mjs`: pasan.

**No ejecutado aquí:**
- la Vitest completa, `tsc` y `next build` (sin `node_modules`; los ejecuta el CI del PR);
- `test/unit/security/backup-domain.test.ts`, que no carga con el ejecutor mínimo (usa `vi` y `NextRequest` de verdad).

**Siguiente, F1** (desde Windows con `node_modules`, o en el CI):
- alinear Capacitor;
- `capacitor.config.ts` con `appId: org.ledgerchat.app` y el origen fijo;
- `ios/`;
- workflow de GitHub Actions;
- pico de las dos variantes de §5.2.

**Hace falta del operador para F1–F2:**
- el Team ID (developer.apple.com › Account › Membership details), para `apple-app-site-association`;
- crear la clave de API de App Store Connect y guardarla en los secretos de GitHub;
- un Mac con Xcode 26 o posterior y el iPhone.
