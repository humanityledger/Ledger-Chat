# Ficha 219: cookies y consentimiento

```
Estado: Propuesta
Pantallas: 219
Clase PROTOCOLO: (d) propuesta nuestra
```

Escrita en la ola 93 (24-dic-2026), bloque B del plan («Falta una parte», ola 55), sobre `main` fd09269. **Necesita decisión** del operador y del abogado (§9): el aviso es un texto de cumplimiento (cookies, LSSI-CE y ePrivacy) y la Política de cookies que enlaza es texto legal vinculante (`lib/docs/pages/legal.ts`, OD-8). Esta ficha no cambia ese texto: hace el inventario de lo que el código pone de verdad y propone el cambio para que lo revisen. Sin código hasta que se apruebe.

## 1. Hoy (comprobado con `git grep` en `main` fd09269)

- **El tablero** (`D219`, escritorio): título «Cookies», la frase «Solo usamos lo imprescindible para que entres y no se mezclen tus pestañas. Sin publicidad ni rastreo.», tres filas («Necesarias: sesión y seguridad · Siempre», «Analítica · No usamos», «Publicidad · No usamos»), el botón «Entendido» y el enlace «Política de cookies». Es un aviso, no una petición de consentimiento: no hay «Aceptar» ni «Rechazar».
- **No hay aviso dibujado.** `components/privacy/CookieContext.tsx` (montado en `components/layout/AppShell.tsx` para todo el dominio) pone `showBanner` en `true` si falta la marca local `privacy-acknowledged`, pero ningún componente lee `showBanner` y nadie llama a `acceptAll`, `rejectAll` ni `setShowBanner`. La marca local, por tanto, no se escribe nunca. `analytics` y `marketing` están fijados a `false` por tipo.
- **Sin rastreo de terceros en el código:** no hay `@vercel/analytics`, `gtag`, PostHog, Plausible, Sentry, Hotjar, Mixpanel ni Segment en `app`, `components`, `lib`, `middleware.ts` ni `package.json`.
- **La Política de cookies existe** (`lib/docs/pages/legal.ts`, export `cookies`, ruta `/docs/cookies`; `/legal/cookies` redirige ahí), revisada el 4-12-2026 (`REVIEWED`). Dice que todo es técnico, exento de consentimiento por el art. 22.2 de la LSSI-CE, y que «no hay nada que aceptar ni rechazar». La enlazan el pie de la web (`components/landing/site/Chrome.tsx`, `components/landing/v2/SiteFooter.tsx`); dentro del chat no la enlaza nada.

### Inventario de cookies que pone el código

| Cookie | Quién la pone | ¿La leen los scripts? | Duración en el código | En la Política |
|---|---|---|---|---|
| `hl_session` | `app/api/siwe/verify/route.ts`, `app/api/auth/qr-hydrate/route.ts`, `lib/session.ts` (`setSessionCookies`, desde `app/api/auth/refresh`) | No | 7 días (SIWE y QR); 15 min cuando la renueva `setSessionCookies` | Sí, «siete días» |
| `hl_refresh` | `lib/session.ts` | No | 30 días | Sí |
| `human_session`, `ledger_session` | `siwe/verify`, `qr-hydrate`, `app/api/auth/session-heal/route.ts` | No | 7 días | Sí |
| `system_handshake` | `siwe/verify` y `qr-hydrate` (servidor); `components/landing/ConnectPage.tsx` y `components/providers/WalletConnectionBridge.tsx` (7 días), `components/shared/LinkedGate.tsx` (30 días) en el navegador | **Sí**; lleva la dirección de la cuenta | 7 o 30 días | **No** |
| `wallet-auth` | `siwe/verify` | **Sí**; lleva la dirección de la wallet | 7 días | **No** |
| `siwe-nonce` | `app/api/siwe/nonce/route.ts` | No | 10 min (`NONCE_TTL_SEC`) | Sí |
| `qr_init_session` | `app/api/auth/qr-init/route.ts` | No | hasta 5 min | Sí |
| `hl_ph_nonce` | `app/api/personhood/challenge/route.ts` | No | **40 min** (`PERSONHOOD_CHALLENGE_TTL_MS` 10 + `PERSONHOOD_VERIFIED_TTL_MS` 30) | Sí, pero dice «diez minutos» |
| `hl_person_pass` | `lib/personhood/pass.ts` | No | 12 h | Sí |
| `hl_human_gate` | `app/api/g8/humangate/verify/route.ts` (`lib/g8/humanGate.ts`) | No | 5 min (`HUMAN_GATE_RECEIPT_TTL_SEC`) | **No** |
| `hl_devkey` | `app/api/auth/device-key/request/route.ts` | No | 15 min | Sí |
| `hl_beta_pass` | `lib/beta/pass.ts` | No | 12 h | Sí |
| `hl_locale` | `lib/i18n/client.tsx`, `lib/wallet/SettingsEnginePXE.ts` | Sí | **1 año** (`max-age=31536000`) | Sí, pero dice «hasta que la cambies» |

Además, `lib/security/sessionCookies.ts` borra al cerrar sesión nombres antiguos que el código ya no pone (`next-auth.*`, `human.refresh-token`, `auth_token`…), y `lib/security/verifiedCaller.ts` todavía lee `human.access-token`.

- **Un tercero que no está en la Política:** un mensaje de ubicación (`LocationBubble`, `components/chat/MessageBubble.tsx`) carga un marco de `www.openstreetmap.org` al mostrarse. OpenStreetMap recibe la IP de quien mira y las coordenadas del mapa. Si pone cookies propias en ese marco: **no verificado**.
- **CLAUDE.md §3** pide retirar `system_handshake` y `wallet-auth`. Hoy siguen vivas y las leen `ConnectPage`, `TitaniumGate`, `LinkedGate`, `PWAInstallBanner`, `lib/auth/session-check.ts`, `app/scan/page.tsx` y `UniversalScanModal`. Retirarlas toca la entrada y la sesión: es otra tarea, no esta pantalla.

## 2. Qué haría (si se decide que sí)

**Paso 0, común a A y B (texto legal, lo redacta el abogado):** poner la Política al día con el código. Propuesta de cambio para revisar, no aplicada:
- añadir `system_handshake` («recuerda en este navegador qué cuenta tiene la sesión abierta; los scripts de la página la pueden leer; siete o treinta días»), `wallet-auth` («la dirección de la wallet con la que entraste; los scripts la pueden leer; siete días») y `hl_human_gate` («recibo de la prueba humana del mosaico; los scripts no la pueden leer; cinco minutos»);
- `hl_ph_nonce`: «cuarenta minutos», no «diez»;
- `hl_locale`: «un año, o hasta que cambies de idioma»;
- `hl_session`: «siete días; quince minutos cuando se renueva con la cookie de renovación»;
- una línea sobre el mapa de OpenStreetMap de los mensajes de ubicación (lo que ve ese tercero), si el abogado lo considera necesario.

**Forma A (recomendada), sin aviso:** retirar el tablero. La Política ya dice que no hay nada que aceptar; un aviso en cada primera visita añade una pantalla sin decisión que tomar. Se enlaza la Política desde Ajustes › Privacidad (una fila «Política de cookies» que abre `/docs/cookies`, como las demás páginas de ayuda) para que sea fácil de encontrar dentro del chat.

**Forma B, aviso informativo de una vez:** el tablero, sin cambiar lo que hace la app.
- Un componente `CookieNotice` que lee `showBanner` de `useCookieConsent()` y llama a `acceptAll` (que solo guarda `privacy-acknowledged`) con «Entendido». Abajo a la izquierda en el escritorio y como hoja baja en el móvil, por encima del dock y por debajo de las hojas y diálogos (z-index de los avisos, sin tapar el compositor).
- Texto: el del abogado. Propuesta de partida, con lo que el código respalda: «Solo usamos las cookies necesarias para que entres y para la seguridad de tu cuenta. Sin publicidad ni analítica.» Fuera del tablero: «para que no se mezclen tus pestañas» (ninguna cookie hace eso) y «ni rastreo», si el abogado entiende que el marco de OpenStreetMap lo contradice.
- Filas con icono y palabra (`ld-row`, `ld-meta`): «Necesarias: sesión y seguridad · Siempre», «Analítica · No usamos», «Publicidad · No usamos». Ningún interruptor: no hay nada que activar (`CookieConsentState` lo fija por tipo).
- Botón `ld-btn` «Entendido» y enlace «Política de cookies» a `/docs/cookies`. Escape no lo cierra sin marcarlo (no es un diálogo), y no bloquea la página.
- Estados: primera visita (se ve), ya visto (no se ve), almacenamiento local bloqueado (se ve y se cierra en esta pestaña; vuelve en la siguiente visita), sin conexión (igual), texto largo en alemán, 200 %, oscuro, 360 px.

## 3. Datos

Solo en el dispositivo: la marca `privacy-acknowledged` en `localStorage`, que ya existe en el código. Nada nuevo en el servidor, en Prisma ni en la sincronización. La forma A no guarda nada.

## 4. API

Ninguna ruta nueva.

## 5. Privacidad

Nada sale del dispositivo: el aviso no se envía ni se registra en el servidor. La pantalla 220 (qué ve el servidor) no cambia. La Política de cookies sí cambia con el paso 0, y eso es lo que el abogado revisa.

## 6. Ajustes

Ninguna clave nueva en `lib/settings/schema.ts`: la marca de aviso visto no es un ajuste de la persona y no se sincroniza entre dispositivos (la Política es por navegador).

## 7. Tests y criterio de aceptación

- Lógica (B): con `localStorage` vacío `showBanner` es `true`; tras «Entendido» es `false` y `privacy-acknowledged` vale `1`; con `localStorage` que lanza, el aviso se cierra en la pestaña sin romper la página; `consent.analytics` y `consent.marketing` siguen siendo `false` después de `acceptAll`.
- Inventario: un test que recorre `app` y `lib` buscando `cookies.set(` y `document.cookie =` y falla si aparece un nombre que no está en la tabla de la Política. Así la Política no vuelve a quedarse atrás.
- Fuente (B): el texto pasa por `t()`, no hay interruptores, el enlace va a `/docs/cookies`, no hay `window.confirm` ni nada que solo se vea con el ratón encima.
- Criterio: la Política lista cada cookie que el código pone con su duración real, aprobada por el abogado, y (B) el aviso sale una vez por navegador y no vuelve tras «Entendido».

## 8. Textos del tablero que cambian

- «para que no se mezclen tus pestañas»: ninguna cookie hace eso. Fuera.
- «Sin rastreo»: el código no carga rastreadores, pero el marco de OpenStreetMap de las ubicaciones habla con un tercero. Lo decide el abogado.
- «Necesarias: sesión y seguridad»: correcto para todas las del inventario salvo `hl_locale`, que es una preferencia. El abogado decide si va aparte.

## 9. Riesgos, lo que no se hace y decisiones

- **No se toca** `lib/docs/pages/legal.ts` ni ningún texto vinculante (OD-8), ni las cookies de sesión, ni `system_handshake` y `wallet-auth` (su retirada es otra tarea, sobre la entrada).
- **Riesgo:** la Política publicada hoy no lista tres cookies que el código pone (dos de ellas legibles por los scripts y con la dirección de la cuenta) y da dos duraciones que no coinciden con el código. Eso pasa con o sin aviso, y es lo más urgente de esta ficha.
- **Decisiones:** (1) el abogado y el operador: el cambio de la Política del paso 0; (2) el operador: A (sin aviso, enlace en Ajustes) o B (aviso de una vez), y en B el texto final del abogado; (3) si el marco de OpenStreetMap se cuenta en la Política o se cambia por un mapa que no llame a un tercero (función aparte).
