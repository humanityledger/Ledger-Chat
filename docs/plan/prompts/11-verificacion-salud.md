# Prompt 11 — Verificación de salud y optimización de Ledger Chat antes de cada subida

> Para Claude Code en la raíz de `humanityledger/Ledger-Chat`. Úsalo antes de abrir o fusionar un PR, y después de cada fusión en `main`. Usa el nivel de razonamiento más alto disponible.
> **Lee primero:** `CLAUDE.md`, `docs/plan/PROTOCOLO_MAESTRO.md` §1 y §8, `docs/plan/MEJORAS_100.md`.
> Escrito el 12-dic-2026.

---

## 0. Objetivo

Demostrar con evidencia, no con opiniones, tres cosas:

1. Ledger Chat está sano: nada que funcionaba se ha roto.
2. Está optimizado: cada presupuesto de rendimiento se cumple y está medido.
3. Las reglas del proyecto siguen intactas.

"La mejor optimización posible" no se afirma. Se mide contra presupuestos fijos y se compara con la línea base anterior. Cualquier frase del informe que no tenga una medida o un comando detrás se elimina.

## 1. Reglas (no se rompen)

- Sin transacciones en Aztec Alpha sin la aprobación del operador (importe y destino).
- Nunca leer, imprimir ni registrar firmas, raíces de cuenta, claves, registros de passkey, códigos de invitación ni `.env`.
- No tocar `lib/aztec/wallet/keys.ts`, `passkey.ts` ni la derivación de cuentas.
- No debilitar controles: topes de la beta (`MAX_BETA_TESTERS` = 100), `CUSDC_GATES`, exits-only, G7, `ETHEREUM_ACCESS_UNTIL`, ZKPassport en el servidor, `check:copy`, `check:patterns`.
- Si una verificación falla, se informa y se propone el arreglo. No se maquilla, no se desactiva un test y no se baja un umbral para que pase.

## 2. Línea base (antes de nada)

1. Anota el commit de `main` y el de la rama que verificas: `git rev-parse origin/main HEAD`.
2. Ejecuta las mismas comprobaciones en `main` y en la rama. Un fallo cuenta como del PR solo si no existe en `main`.
3. **Fallos conocidos de la línea base.** Confírmalos; no los des por buenos:
   - Vitest en un entorno sin motor de Prisma: `auth-matrix`, `idor`, `delete-vs-block`, `g8-server`, `multi-document`, `peer-profiles`, `fault-injection`.
   - Depende de la hora: `scheduled`.
   - Anterior a estos PR: `connect-landing`.
   - En CI, sobre `main`: Typecheck/unit tests, IP Protection, Dependency audit, Advanced Security Hardening, Invariant & Security, Lighthouse, Clone Detection.

## 3. Puertas automáticas (todas, en este orden)

| # | Comando | Pasa si |
|---|---|---|
| G1 | `npm run check:copy` | "Copy audit passed" |
| G2 | `npm run check:patterns` | 0 patrones prohibidos |
| G3 | `npx tsc --noEmit -p tsconfig.json` | 0 errores en archivos cambiados (`git diff --name-only origin/main`); el total no crece respecto a `main` |
| G4 | `npx eslint <archivos cambiados>` | 0 errores |
| G5 | `npx vitest run test/unit` | Solo fallan los archivos de la línea base |
| G6 | `npx vitest run test/unit/ui test/unit/activities test/unit/landing` | 100 % verde: presupuesto de movimiento (`motion-budget`, `motion-audit`, `island-motion`, `claims-register`) |
| G7 | `npx vitest run test/unit/payments test/unit/beta` | 100 % verde, salvo `connect-landing` si sigue en la línea base |
| G8 | Test de cobertura i18n | Toda cadena literal de `t()` y `tr()` está en es, ru, de y zh |
| G9 | `node scripts/aztec/check-sdk-single-version.mjs` | Una sola versión de `@aztec-labs/*` (6.0.0) |
| G10 | `npm run build:local` si la máquina tiene memoria suficiente | Compila; anota el tamaño de los chunks principales. Si no hay memoria, dilo; no lo des por hecho |

## 4. Presupuestos de rendimiento

Cada fila se mide. Si no se puede medir en este entorno, se marca "sin medir" y se dice por qué.

| Área | Presupuesto | Cómo se mide |
|---|---|---|
| Animaciones | Ningún keyframe anima propiedades que repinten (salvo las excepciones listadas en `motion-budget.test.ts`) | G6 |
| Reduce Motion | `MotionConfig reducedMotion="user"` en la raíz y `@media (prefers-reduced-motion)` en cada hoja con animaciones | G6 y lectura del CSS cambiado |
| Bucles `requestAnimationFrame` | Se detienen cuando no hay nada que animar o la pestaña está oculta | `grep -rn requestAnimationFrame components` y revisión de cada bucle nuevo |
| Lista de mensajes | Ventana de 60 y luego 40 (`MESSAGE_WINDOW`) | Test existente |
| Primer chunk del chat | No crece respecto a `main` | G10 o `perf-baseline.yml` |
| LCP de la landing | ≤ 2,5 s en Lighthouse móvil | `lighthouse.yml` (comparar con `main`) |
| INP del chat | ≤ 200 ms al abrir chat, wallet y hojas | Traza en un Android de gama media (M-007); "sin medir" si no hay dispositivo |
| CLS | ≤ 0,05 en un chat con imágenes | Lighthouse o traza |

## 5. Salud funcional (matriz)

Para cada flujo: el test que lo cubre, su resultado y, si se ha probado a mano, cómo. Nada de "debería funcionar".

1. **Acceso:** ZKPassport, passkey y wallet de Ethereum hasta `ETHEREUM_ACCESS_UNTIL` (31-12-2026 23:59 UTC).
2. **Chat:** enviar, recibir, borrar, bloquear, solicitudes de contacto (la hoja sube y baja con fluidez), sincronización entre tres dispositivos.
3. **Ya no se pueden crear grupos desde el chat** (PR5): no queda el botón de la cabecera, ni la opción de "More", ni la del estado vacío, ni la del contacto. Los grupos existentes siguen funcionando.
4. **Wallet privada:**
   - recibir aparece como "In" (F1);
   - el escáner QR acepta direcciones de Aztec;
   - el estado "included" se muestra;
   - registro de remitentes.
5. **Solicitudes de pago:**
   - abierta, pagada, caducada y otra red;
   - margen de 5 min (E-115);
   - aviso de "ya pagada desde otro dispositivo" (E-412), que bloquea el envío hasta confirmar.
6. **Beta:** topes, exits-only, comprobación del destinatario en cUSDC, `/api/beta/cusdc/request`.
7. **Landing:** versión breve y `/how-it-works` públicos; sin animaciones que repinten.
8. **Dynamic Island:** se expande y se contrae; la respiración en vivo es solo opacidad.

## 6. Revisión del diff (humana, por ti)

Lee el diff completo de la rama contra `main` y responde por escrito:

- ¿Algún cambio toca dinero, claves, topes o identidad? Si es así, ¿tiene un test que lo pruebe?
- ¿Algún texto visible nuevo carece de traducción, o promete algo sin evidencia (`check:copy` no lo detecta todo)?
- ¿Algún import o componente queda huérfano tras borrar código (por ejemplo, `CreateGroupModal`, iconos)?
- ¿Algún `transition-all`, `filter: blur` animado o `box-shadow` animado nuevo?
- ¿El cambio es el más pequeño que resuelve el problema?

## 7. CI en GitHub

1. Abre o actualiza el PR y espera a que terminen los checks.
2. Compara cada check con el mismo check en el último commit de `main`.
3. Un check que falla en el PR y no en `main` bloquea. Lee su log, arréglalo y vuelve a empezar desde §3.
4. Los PR apilados (PR6 sobre PR5) se fusionan en orden: primero el de abajo. Después de fusionar el primero, actualiza la base del segundo a `main` y espera su CI.

## 8. Informe (formato fijo)

```
VERIFICACIÓN — <rama> @ <sha> contra main @ <sha> — <fecha UTC>
Puertas G1–G10: <tabla con resultado y comando>
Presupuestos: <tabla con valor medido o "sin medir: motivo">
Matriz §5: <flujo → test → resultado>
Diferencias con la línea base: <lista; vacía si no hay>
Revisión del diff §6: <respuestas>
CI: <check → PR / main>
Veredicto: LISTO PARA FUSIONAR | BLOQUEADO (motivo y arreglo propuesto)
```

## 9. Cuándo parar y preguntar al operador

- Un arreglo exigiría tocar claves, derivación de cuentas, topes o controles de la beta.
- Una comprobación necesita una transacción en Alpha.
- Un check de CI falla en el PR y en `main` de forma distinta y no se puede explicar.
- Falta un dato que solo el operador tiene (por ejemplo, un dispositivo físico para M-007).
