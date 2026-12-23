# Verificación: moderación, soporte, visibilidad y marcas de monedas (16-12-2026)

Rama: `claude/moderation-and-support`, sobre `main` 3eb8068. Prompt: `docs/plan/PROMPT_MODERACION_Y_SOPORTE.md` (v2).

## A. Verificado en código y en la sandbox

| Qué | Evidencia |
|---|---|
| Reglas puras (operadores, claves de denuncia, evidencia, transiciones de comunidad, Descubrir, unirse y bloqueos, suspensiones, agrupación, referencia de ticket, detector de secretos, estados de ticket, respuesta sin ver) | `test/unit/moderation/moderation-and-support.test.ts`, 27 tests en verde |
| Contratos de rutas: operador obligatorio en `/api/operator/*`, tickets ajenos → 404, identidad solo de la sesión, ticket urgente por un menor, puertas en crear, unirse, Descubrir, ajustes, invitación, miembros, borrar y estados; `bindPerson` → `SUSPENDED`; borrado de `CommunityPost` | el mismo archivo, más `test/unit/moderation/store-moderation.test.ts` actualizado |
| Tests existentes ajustados al cambio | `manage-and-pins`, `community-boards-120-121-128-143` (fila «Report this community»), `chat-sheets-design` (cuerpo de la denuncia con texto opcional) |
| Conjunto amplio (`test/unit/` de moderation, communities, i18n, ledger-ds, design, personhood, payments, settings, security, link y chat) | 2019 en verde y 3 en rojo. Los rojos no son nuevos: `chat/bubble-meta` también falla en `main` en esta sandbox; `chat/scheduled` depende de la hora (conocido, `RELEVO_OLAS_2026-12-16.md`); `chat-sheets-design` ya está corregido y en verde |
| Superficie protegida | `test/unit/design/protected-surfaces.test.ts` en verde: `WalletUI.tsx` vuelve a ser el de `main` |
| `.env.example` | `node scripts/env-inventory.mjs --check` en verde (añade `SUPPORT_WEBHOOK_URL`) |
| `check:patterns`, `check:copy` | en verde |
| `check:routes` | inventario regenerado; ahora reconoce `getVerifiedCaller`, `requireOperator` y `operatorFor` |
| TypeScript | `tsc --noEmit` completo: ningún error en los archivos tocados salvo los que causa la falta de cliente Prisma generado en la sandbox (el mismo tipo de error que ya tiene `main` aquí) |
| ESLint en los archivos nuevos y cambiados | 0 errores; queda 1 aviso previo en `NativeCryptoSendModal.tsx` (dependencia `tr`) |
| `next build` con `NEXT_PUBLIC_E2E_HARNESS=1` | sale con 0 dos veces, la segunda tras el arreglo de los botones de 44 px |
| Visibilidad (§6 del prompt) | `scripts/ui/moderation-screens.mjs` contra la build, 9 pantallas × 7 tamaños (320, 390, 412, 768, 1280, 1366×600, 1920): **63/63 sin problemas** en normal, con la letra raíz al doble y con `prefers-color-scheme: dark`. Informes en `docs/audit/screens/2026-12-16-moderation/report*.json` |
| Fallo de las capturas del operador (hoja que se salía por arriba) | antes del arreglo, el título y Cerrar de Dispositivos vinculados quedaban fuera de la pantalla; ahora la hoja mide como mucho `100dvh` y desplaza por dentro. La primera pasada encontró además Cerrar y Actualizar con menos de 44 px, ya corregidos |
| Marcas de monedas | ETH, USDT y DAI con su SVG (CC0, sin scripts ni enlaces, test); USDC y cUSDC con la marca de Circle que ya existía. Comprobado en las capturas del selector de token de propinas |

## B. Lo que no se pudo verificar aquí y por qué

- **Base de datos real:** en la sandbox no hay Postgres ni motores de Prisma. La migración es aditiva (`IF NOT EXISTS`) y se aplica sola al arrancar (`prisma migrate deploy`). Hay que comprobar en staging: denunciar, retirar «hola», suspender a la propietaria e intentar crear y unirse desde otra cuenta.
- **Sesión real en `/support` y `/operator`:** las capturas usan el harness `/chat?e2e=support|operator`, con la API respondida por la prueba. En producción hay que comprobar el middleware (sesión y personhood) en esas dos páginas.
- **Tema oscuro del chat:** el modo oscuro de la app es un interruptor (`[data-chat-theme="dark"]`), no `prefers-color-scheme`. La pasada «dark» solo prueba la preferencia del sistema.
- **Letra grande:** se emuló doblando el tamaño raíz. El zoom del navegador al 200 % equivale a anchos de 640 px o menos, cubiertos por 320–768.
- **Hardware real (lista para el operador):** iPhone 16e (Safari), Redmi Note 13 Pro 4G (Chrome), Samsung de gama baja, los dos ASUS. En cada uno:
  1. Ajustes › Perfil › Dispositivos vinculados con varios ordenadores: el título y Cerrar a la vista; la lista se desplaza.
  2. Ajustes › Pagos: las cuatro marcas.
  3. Denunciar un mensaje con y sin «Incluir el texto».
  4. Gestionar una comunidad › Denunciar.
  5. `/support`: abrir, responder y cerrar.
  6. `/operator` (con tu wallet en `ADMIN_ADDRESSES`): retirar una comunidad de prueba y ver el aviso desde otra cuenta.
- **WebKit:** no hay WebKit en la sandbox; solo se usó Chrome.
- **Insignia de cámara del perfil:** su área de toque se amplió a 44 px después de la última build; no se recapturó.

## C. Riesgos y límites

- Una suspensión no corta los mensajes directos (XMTP de igual a igual) ni el acceso a la cuenta o al dinero. Es una decisión: lo social del servidor sí se corta.
- Las comprobaciones de suspensión fallan abiertas si la tabla no existe todavía.
- Los tickets no están cifrados de extremo a extremo, y el formulario lo dice.
- El texto legal vinculante no se ha tocado. La propuesta está en `docs/legal/BORRADOR_MODERACION_DSA.md`.
