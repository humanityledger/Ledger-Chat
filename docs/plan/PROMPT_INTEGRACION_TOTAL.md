# Prompt maestro v2: integrar todo lo que falta de Ledger Chat

Versión 2, 15 de diciembre de 2026, escrita sobre `main` en c217b20 (tras el PR #547, ola 31). Sustituye a la v1 del 14 de diciembre. Sirve para cualquier sesión de Claude, programada o en directo, o para una persona, que vaya a seguir integrando los 300 diseños.

**Qué cambia respecto a la v1:**
- Se elige la ola sola: el mismo mensaje de arranque vale para todas las sesiones (§4).
- Hay un plan cerrado hasta el final: olas 32 a 67 más las decisiones. Así no queda ninguna de las 300 sin destino (§6).
- Las funciones nuevas van en dos pasos: primero la ficha, luego el código cuando el operador la apruebe (§7).
- Cada sesión deja su PR sin conflictos con `main` antes de terminar. Las olas 28 a 31 chocaron en los mismos cuatro sitios (§8).
- Los recuentos salen de `scripts/design/map-status.py`, no de contar a mano (§3).

---

## Mensaje de arranque (copiar y pegar, igual en todas las sesiones)

```
Eres el ingeniero de producto de Ledger Chat. Sigue docs/plan/PROMPT_INTEGRACION_TOTAL.md (v2)
de principio a fin antes de tocar nada. Esta sesión hace UNA ola, la que elija §4.

1. Lee, en este orden: CLAUDE.md, docs/plan/PROTOCOLO_MAESTRO.md §1 y §8, docs/design/NORMA.md,
   el bloque más reciente de EXECUTION_LEDGER.md y este prompt (§1 a §10).
2. Pon el repositorio al día y elige la ola con §4 (PR abiertos, mapa, fichas aprobadas).
   Si hay un PR de ola abierto con conflictos, arréglalo primero (§8) y cuenta eso como trabajo de la sesión.
3. Dime en 5 líneas qué ola es, qué pantallas, en qué orden y qué no tocarás.
4. Integra pantalla por pantalla con la Definición de hecho de §5 (o escribe las fichas de §7
   si la ola es de funciones nuevas sin ficha aprobada).
5. Cierra con §9: verificación, mapa, PENDIENTE y ledger con las cifras de map-status.py,
   merge de origin/main sin conflictos y PR con la plantilla. Push y PR solo si el operador lo ha
   pedido o si esta sesión es una ejecución programada de este prompt.
No inventes datos, no toques la wallet ni el ID card, y para a preguntar ante cualquier duda de
dinero, claves, textos legales o decisiones de producto. En una ejecución programada sin nadie
delante, no preguntes: deja la duda escrita en el PR y en el ledger, y sigue con lo que no dependa de ella.
```

---

## 1. Misión y meta final

Que cada pantalla de Ledger Chat:
- esté a la altura de su diseño del lienzo «Ledger Chat: 300 diseños»;
- haga de verdad lo que dice;
- funcione en español, inglés, ruso, alemán y chino, en móvil y escritorio, en claro y oscuro, con texto grande y sin conexión;
- quede demostrada con test y captura.

Sin romper nada de lo que ya funciona y sin un solo texto que el código no respalde.

**«Todo integrado» significa que cada una de las 300 filas del mapa acaba en uno de estos cuatro estados, con su evidencia:**

| Estado final | Cuántas | Cómo se llega |
|---|---|---|
| **Integrado** | 110 hoy, hasta 240 | Olas 32 a 67 (§6) |
| **Protegido** | 45 (236–280) | No se tocan: wallet e ID card |
| **Integrado tras decisión** o **Retirado por decisión** | 15 | El operador decide (§6, bloque D); luego se integra o se retira el tablero con su motivo |
| **Retirado: fuera de la web** | 229 (icono de la app) | Necesita app nativa; se deja anotado |

Ninguna pantalla se da por integrada sin cumplir §5. Ninguna se retira sin una decisión escrita del operador.

Cuatro reglas por encima de cualquier pantalla:

1. **La verdad del código manda sobre el diseño.** Si el tablero dice algo que el código no hace, se corrige el tablero (`docs/design/canvas/gen`) o se marca `[FUNCIÓN PROPUESTA]`. Nunca se adapta el código a una frase inventada sin decidirlo.
2. **Nunca por debajo de lo integrado.** Si la app ya tiene una pieza más rica que el tablero, se parte de ella (NORMA §1.6).
3. **El aspecto lo dan el tablero y el cristal.** El tablero da la estructura; las piezas `ld-*` llevan los materiales de cristal de `app/glassmorphism.css`. El dock flotante y el compositor de cristal se quedan.
4. **Evidencia o nada.** «Integrado» = código + test + captura revisada + fila del mapa en «Integrado».

---

## 2. Fuentes de verdad, en orden

1. El código de `main` y `deployments/aztec-mainnet.json`.
2. `CLAUDE.md` (reglas §1–§5) y `docs/plan/PROTOCOLO_MAESTRO.md`.
3. `docs/design/NORMA.md`: tokens, tamaños, estados, texto y movimiento.
4. `docs/design/INTEGRATION_MAP.md`: las 300, su destino en el código y su estado. **El mapa manda sobre el estado.**
5. `docs/design/PENDIENTE_2026-12-14.md`: qué falta exactamente en cada pantalla, con evidencia. Da la clase (Solo diseño, Falta una parte, Función nueva, Decisión). Su tabla de resumen de arriba está desfasada: no la uses para contar.
6. El lienzo: tableros en `docs/design/canvas/boards` (se generan con `python3 docs/design/canvas/build.py`) y su verificación en `docs/design/canvas/verify/run.py`.
7. `docs/research/INVESTIGACION_2026-12-14.md`: prioridades con fuentes.
8. Las fichas aprobadas de `docs/plan/fichas/` (§7).

Si dos fuentes chocan, manda la de arriba, y el choque se apunta en el informe.

---

## 3. Estado de partida (15-dic-2026, `main` c217b20)

Sale de `python3 scripts/design/map-status.py --list`. **Vuelve a ejecutarlo al empezar:** si no coincide, manda el script.

| Estado | N.º | Pantallas |
|---|---|---|
| Integradas | 110 | (ver el mapa) |
| Protegidas | 45 | 236–280 |
| **Solo diseño** (la función existe) | 73 | 001 002 004 007 008 009 010 015 019 022 023 027 028 037 039 041 044 045 046 049 053 054 061 064 065 066 067 075 086 094 095 101 106 107 108 119 120 121 122 124 125 127 128 130 131 134 140 143 145 157 162 163 164 165 166 168 170 171 172 176 177 180 188 200 202 209 210 212 213 219 220 230 233 |
| **Falta una parte** | 12 | 029 030 040 043 088 123 193 195 214 221 228 291 |
| **Función nueva** | 45 | 026 034 035 036 048 052 056 060 081 083 087 091 096 097 099 109 110 114 135 139 141 142 144 146 151 154 156 158 173 175 178 196 216 217 222 224 229 232 234 282 288 289 290 292 298 |
| **Decisión del operador** | 8 | 003 016 017 018 021 113 138 207 |
| **Bloqueado por decisión** | 7 | 005 006 058 104 105 159 181 |
| **Total** | 300 | |

**Infraestructura de evidencia que ya existe:**
- **Harness**, solo en builds con `NEXT_PUBLIC_E2E_HARNESS=1` (`components/chat/surface/ChatSurface.tsx`):
  - `/chat?e2e=chatlist` (`&state=empty|loading`);
  - `/chat?e2e=conversation` (`&state=typing|media`; `&sheet=` con los valores de `HARNESS_SHEETS` en `scripts/ui/screenshots.mjs`: burn, safety, saved, schedule, search, notes, contact, report, revoke, forward, call-incoming, call-outgoing, call-live, call-poor, backup, restore, aztec-node);
  - `/chat?e2e=settings` (`&section=` con `SETTINGS_SECTIONS`: profile, identity, security, privacy, help, chat, notifications, calls, storage, payments, about);
  - `payments`, `r8` y `oxide`, para pagos: no se tocan.
- **Fixtures:** `components/chat/e2e/chatFixtures.ts`.
- **Capturas:** `scripts/ui/screenshots.mjs`, a 390×844, 412×915 y 1440×900, claro y oscuro, con movimiento reducido. El workflow `.github/workflows/ui-shots.yml` las publica en la rama `ui-shots`.
- **Tests de tablero:** uno por ola, con el patrón `test/unit/<área>/<tema>-board(s)-<números>.test.ts` (por ejemplo `test/unit/chat/presence-board-103.test.ts` o `test/unit/settings/backup-node-boards-031-032-218.test.ts`). Copia la forma del más parecido.
- **Sin `node_modules` de la app en Linux** (CLAUDE.md §4). Las olas 24 a 31 ejecutaron sus tests con un vitest 2 aparte en `/tmp/vt` (con react, sonner y lucide instalados allí). Hazlo igual si hay red, y di en el informe qué no se pudo ejecutar.

---

## 4. Cómo elegir la ola de esta sesión

Hazlo siempre en este orden y escribe el resultado en las 5 líneas del paso 3 del arranque.

1. **Pon el repositorio al día.** `git fetch origin main` con profundidad acotada y `git log --oneline -10 origin/main`.
2. **Mira los PR abiertos de olas.** Con la API REST (GraphQL no está disponible):
   `gh api 'repos/humanityledger/ledger-chat/pulls?state=open' --jq '.[]|[.number,.head.ref]|@tsv'`.
   Para cada `claude/wave-*`, consulta `mergeable_state`. Si es `dirty`, **arréglalo antes que nada** con §8. Sus pantallas cuentan como ocupadas: no las repitas.
3. **Ejecuta** `python3 scripts/design/map-status.py --list`.
4. **Elige la primera ola de la tabla de §6** que cumpla todo esto:
   - alguna de sus pantallas sigue en «Diseñado» o «Base lista» en el mapa;
   - ninguna está en un PR abierto;
   - sus requisitos están cumplidos: en las de función nueva, la ficha aprobada (§7); en las del bloque D, la decisión escrita.
5. **Si la primera ola elegible es de función nueva y le falta la ficha aprobada,** la sesión escribe las fichas de esa ola (§7) y abre un PR solo de documentos. No escribe código de esa función.
6. **Si no queda ninguna ola elegible:**
   - prepara o actualiza `docs/plan/DECISIONES_PENDIENTES.md` (bloque D);
   - revisa las capturas de las olas ya fusionadas;
   - para. No inventes trabajo.

Una sesión es una ola. Si la ola es grande, haz la mitad y apunta en el ledger qué números quedan. No mezcles olas.

---

## 5. Definición de hecho de una pantalla (checklist)

Para cada número `NNN`:

1. **Lee el tablero.** Ejecuta `python3 docs/design/canvas/build.py` y abre `docs/design/canvas/boards/<archivo>.dc.html` (el nombre está en el mapa). Apunta título, jerarquía, acciones, textos, estados y placeholders.
   - Si un texto choca con el código, corrige primero el generador (`docs/design/canvas/gen/*.py`) y vuelve a pasar `verify/run.py` hasta 0 sin explicar.
   - Lo que el tablero pide y el código no hace va a la lista «Not from the boards» del PR. No se implementa a escondidas.
2. **Lee el destino.** Localiza el componente del mapa con `git grep -n` y lee solo los bloques necesarios (150 líneas como máximo; `LedgerChatV2.tsx` tiene más de 11.000). Anota lo que ya hace mejor que el tablero para conservarlo. Comprueba con `ls` que la ruta del mapa existe.
3. **Planifica el diff y su test antes de escribir:** qué cambia, qué no, y qué test rojo lo demuestra.
4. **Implementa:**
   - con `components/ledger-ds` (`LdHeader`, `LdRow`, `LdCard`, `LdButton`, `LdSheet`, `LdWarn`, `LdStatus`…) o con las clases `ld-*` y `lg-*` que ya usa la pantalla vecina;
   - un `h1` por pantalla y los tamaños de NORMA §3–§4;
   - confirmaciones con `components/chat/ui/ConfirmDialog.tsx`, nunca `window.confirm`;
   - hojas con `useBackLayer` donde ya se use;
   - conserva los `data-testid`, los z-index y el comportamiento existente.
5. **Estados de NORMA §5:**
   - por defecto, cargando (esqueleto sin brillo), vacío, error («No se envió nada» solo si es verdad), sin conexión y sin permiso;
   - texto largo en alemán, texto al 200 % y tema oscuro;
   - 360 px de ancho y escritorio.
6. **Textos:**
   - cada frase nueva pasa por `t()` o `tr()` y entra en `es`, `ru`, `de` y `zh`. En el código, el inglés es la clave;
   - traducción natural, no literal. Ruso, alemán y chino son de máquina, y se dice en el informe;
   - nada que el código no haga. Antes de cualquier frase sobre privacidad o seguridad, busca el código que la respalda;
   - los mensajes de error que hoy salen en inglés se traducen de paso: es la corrección más frecuente de las olas 28 a 31.
7. **Harness y captura:**
   - si la pantalla no se ve en un harness, amplía el que corresponda (fixture en `chatFixtures.ts`, `sheet=` o `section=` nuevo) o crea uno nuevo detrás de `NEXT_PUBLIC_E2E_HARNESS`, con `data-harness-ready`;
   - añade su entrada en `scripts/ui/screenshots.mjs`;
   - sin datos reales ni red.
8. **Tests:**
   - uno de comportamiento (lógica pura en `lib/`, con casos límite);
   - uno de fuente o de harness que fije la estructura: el texto pasa por `t()`, no hay acciones que dependan del hover, el `ConfirmDialog` está, no hay verde heredado…;
   - micro-bucle: mientras editas, solo el test del archivo.
9. **Mapa y PENDIENTE:** la fila del mapa pasa a «Integrado» en el mismo PR, con una nota corta de qué cambió y en qué componente. La fila de PENDIENTE se marca **Integrado** (ola N), con lo que quedó fuera.
10. **Comprueba contra la norma:** contraste de 4,5:1, objetivos de 44 px, sin puntos de color, sin bucles, sin oro fuera de sitio y `reducedMotion`.

Una pantalla que no cumple los 10 puntos se queda en «Diseñado» o «Base lista», y se dice qué falta.

---

## 6. Plan de olas hasta el final

Orden: primero **A** (solo diseño: poco riesgo, mucho impacto visible), luego **B** (una pieza cada una) y después **C** (funciones nuevas, ficha antes que código). **D** corre en paralelo: no es código hasta que el operador decide.

Antes de cada ola, comprueba las filas de sus pantallas en `PENDIENTE_2026-12-14.md`: allí está qué falta exactamente.

### Bloque A: solo diseño (73 pantallas, olas 32 a 52)

| Ola | Tema | Pantallas | Harness |
|---|---|---|---|
| 32 | Entrada I | 001 004 022 023 | componente; `/connect?e2e=` solo si no altera el flujo real |
| 33 | Prueba humana y verificación | 007 008 019 | componente |
| 34 | Recuperación y beta | 002 015 009 010 | componente |
| 35 | Dispositivos | 027 028 037 039 | componente o `settings&section=` nuevo |
| 36 | Lista: archivo, silencio y nuevo chat | 044 053 054 049 | `chatlist` |
| 37 | Búsqueda y escritorio | 045 046 041 061 | `chatlist`, `conversation` a 1440 |
| 38 | Un mensaje | 064 065 101 066 | `conversation` |
| 39 | Medios y notas | 067 086 075 | `conversation&sheet=` |
| 40 | Artículos e historias en escritorio | 094 095 157 | `conversation` y `stories` nuevo |
| 41 | Grupos | 106 107 108 | `/chat?e2e=group` nuevo |
| 42 | Crear una comunidad | 119 131 130 134 | `/chat?e2e=communities` nuevo |
| 43 | Gestionar una comunidad | 120 121 143 128 | `communities` |
| 44 | Dentro de un canal | 124 127 145 | `communities` |
| 45 | Entrada a comunidades y escritorio | 122 140 125 | `communities` |
| 46 | Llamadas I | 162 163 164 168 | `conversation&sheet=call-*` |
| 47 | Ajustes de llamada y vídeo | 165 180 | `settings&section=calls` |
| 48 | Llamadas II | 166 176 177 | `conversation&sheet=call-*` |
| 49 | Llamadas en escritorio | 170 171 172 | `call-*` a 1440 |
| 50 | Contactos y cuenta | 188 200 202 212 | `settings`, `chatlist` |
| 51 | Seguridad y servidor | 209 213 219 220 | `settings&section=security|privacy` |
| 52 | Ajustes en escritorio y apariencia | 210 230 233 | `settings` a 1440 |

**Cuidado con** (de la v1 y de las olas 24 a 31, todavía vigente):
- **001:** fuera el verde `#25D366` de los puntos de paso de `OnboardingFlow`.
- **002 y 015:** el modelo vigente de recuperación es `docs/design/ACCOUNT_RECOVERY_PASSKEY.md`. Solo presentación: no toques `passkey.ts`, `keys.ts` ni la derivación.
- **007 y 008:** la prueba del mosaico es G8 (`HumanGateCard`, `lib/g8/humanGate.ts`) y el recorrido se comprueba en el servidor. No se debilita.
- **009:** hasta el 31-12-2026 se entra también con Ethereum, sin la marca de verificada (`lib/access/ethereum-wallet.ts`). Después de esa fecha ese texto debe desaparecer solo: test con la fecha simulada. `[FECHA DE FIN DE LA BETA]` es del operador: si falta, se queda entre corchetes.
- **010:** `[MÁXIMO DE MIEMBROS]` sale de `cusdcBeta.maxTesters`; no lo escribas de memoria.
- **023:** la sesión dura 7 días (compruébalo en el código antes de escribirlo).
- **041 y 061:** escritorio en tres columnas (72 · 360 · contenido · 360) dentro del cristal, sin perder el dock.
- **064:** el menú de un mensaje tapa el original, no lo duplica. El plazo de edición es de 24 h (`EDIT_WINDOW_MS`).
- **065:** la búsqueda de GIF pasa por nuestro servidor (Tenor con clave; si no, una lista fija). El texto lo dice así.
- **075:** las notas se sincronizan cifradas entre tus dispositivos; no digas «nunca salen del dispositivo».
- **Grupos y comunidades (41 a 45):** en el código son **canales** y el tablero dice «temas». Unifica la palabra visible en los cinco idiomas en la ola 42 y corrige el generador. **122:** el miembro nuevo recibe las publicaciones anteriores (`lib/communities/mls-history-backfill.ts`). **120:** `[TAMAÑO MÁXIMO]` de archivos no está en el código; búscalo y, si no existe, se queda entre corchetes.
- **157:** las historias no van cifradas de extremo a extremo (se guardan en el servidor; los medios, cifrados en reposo). Toda pantalla de historias lo dice, nunca lo contrario. La respuesta en línea depende de 151 (bloque C): sin ella, fuera del tablero.
- **Llamadas (46 a 49):** solo por relay (`webrtc_ip_masking`); sin cifra de latencia (159 y 181 están bloqueadas por eso). **176** dice «calidad baja» con icono y palabra, sin números.
- **188:** la pestaña Contactos vive dentro de `LedgerChatV2`: lecturas acotadas y un componente propio. «Cuenta de 3 días» necesita la edad de la cuenta (091, bloque C): fuera hasta entonces.
- **209:** la huella del relay es `[FUNCIÓN PROPUESTA]`.
- **219 y 220:** cada frase sobre qué ve el servidor debe tener su línea de código. `[PLAZO]` de la IP es del operador (207).
- **230:** pendiente de captura desde la ola 25: revisa que la vista oscura se ve como el tablero.
- **233:** texto al 200 % sin cortes, con `text_size`.

### Bloque B: falta una parte (12 pantallas, olas 53 a 55)

| Ola | Pantallas |
|---|---|
| 53 | 029 030 040 043 |
| 54 | 088 193 195 228 |
| 55 | 123 214 221 291 |

| N.º | Qué falta |
|---|---|
| 029 | Comprobar la duración real del código de enlace y mostrarla. No hay rastro en el código de «2 minutos». |
| 030 | Pantalla de progreso de la primera sincronización (`lib/xmtp/client.ts`, `lib/sync`). |
| 040 | Fila de historias encima de la lista de chats, con el texto corregido: no son de extremo a extremo. |
| 043 | «Deshacer» tras deslizar en `SwipeableConversationRow`, o quitarlo del tablero. |
| 088 | Visor de PDF dentro de la app (hoy se descarga desde `RemoteAttachmentBubble`), sin enviar el archivo a terceros. |
| 123 | Cola de moderación de la comunidad sobre la denuncia que ya existe (090). Es moderación: PROTOCOLO §8 completo. |
| 193 | Comprobar y demostrar con un test que el nombre propio que pones a un contacto solo lo ves tú. |
| 195 | Lo que falta del tablero sobre lo que ya está (modo cuenta de `ReportMessageSheet`): ver la fila de PENDIENTE. `[PLAZO DE RESPUESTA]` es del operador. |
| 214 | Bloqueo con cara o huella mediante una passkey, sobre `biometric_lock`, sin tocar `passkey.ts`. Si no se puede sin tocarlo, se para y se pregunta. |
| 221 | Más contraste (en común con 232) y subtítulos de notas de voz, o marcarlos `[FUNCIÓN PROPUESTA]` en el tablero. |
| 228 | Que `ui_density` tenga efecto visible: las burbujas no usan `.ledger-message-bubble`. Lo demás del tablero, fuera o propuesto. |
| 291 | Notificación del sistema de llamada entrante (`public/sw.js`), con las mismas reglas de privacidad que 290. |

### Bloque C: funciones nuevas (45 pantallas, olas 56 a 67)

**Primero la ficha (§7), luego el código.** Cada ola de C tiene dos fases que pueden caer en sesiones distintas:
- **C-ficha:** PR solo con `docs/plan/fichas/NNN-<tema>.md`.
- **C-código:** cuando la ficha está aprobada, la integración completa con §5.

| Ola | Tema | Pantallas | Toca privacidad, moderación o servidor |
|---|---|---|---|
| 56 | Mensajería I | 083 036 097 099 | 097 y 099 sí |
| 57 | Mensajería II | 081 087 096 060 | 096 y 060 sí (vistas previas) |
| 58 | Lista | 052 056 048 | no (solo dispositivo y sincronización) |
| 59 | Grupos | 109 110 114 | sí (permisos e invitaciones) |
| 60 | Comunidades I | 135 139 144 146 | 139 sí |
| 61 | Comunidades II | 141 142 | sí (moderación e invitaciones) |
| 62 | Historias | 151 158 154 156 | sí |
| 63 | Llamadas | 173 175 178 | sí (enlaces de llamada) |
| 64 | Contactos y seguridad | 196 091 216 | sí, las tres |
| 65 | Ajustes | 217 222 224 232 234 | 222 sí |
| 66 | Ayuda y sistema | 282 288 289 290 292 298 | 282, 289 y 290 sí |
| 67 | Cambio de red de mensajes | 026 034 035 | sí; también necesita la `[FECHA DE CIERRE]` del operador |
| — | Icono de la app | 229 | Necesita app nativa: se marca «Retirado: fuera de la web» cuando el operador lo confirme |

### Bloque D: decisiones del operador (15 pantallas, sin ola de código hasta decidir)

En la primera sesión en la que no haya otra cosa que hacer, o cuando lo pida el operador, crea o actualiza `docs/plan/DECISIONES_PENDIENTES.md`. Para cada tema pone:
- qué hay hoy en el código, con la ruta;
- las opciones, con lo que cuesta cada una;
- la recomendación, marcada como propuesta nuestra (clase d del PROTOCOLO);
- qué pantallas se desbloquean con cada respuesta.

| Tema | Pantallas | Qué se decide |
|---|---|---|
| Verificación sin pasaporte | 003 016 017 018 | ¿Hay otra vía además de ZKPassport (`PERSONHOOD_REQUIRED`)? Si no, se retiran los cuatro tableros. |
| Términos de la beta | 021 | Versión firmada (`ALPHA_TERMS_VERSION`, OD-8, con abogado). Solo propuesta, nunca texto vinculante. |
| Tope de miembros de grupo | 113 | Fijar un número o retirar la pantalla. |
| Comunidades antiguas | 138 | Fecha de borrado de las de solo lectura (`lib/communities/legacy.ts`). |
| Conservación de la IP | 207 (y frases de 219 y 220) | Cuánto tiempo, y publicarlo. |
| Entrar con wallet | 005 006 | Bloqueado por decisión vigente (`docs/design/R6_CIERRE_ENTRADA_ETHEREUM.md`). Se confirma retirar o reabrir. |
| Barra inferior | 058 | Se queda el dock: confirmar retirar el tablero. |
| Crear grupo desde el chat | 104 105 | Confirmar retirar o rehacer sobre la hoja común (182, 183, 186 y 187 ya integradas). |
| Cifra de latencia | 159 181 | Confirmar retirar, o una versión sin números. |

Con una decisión escrita (en el chat o en el doc, con fecha), la pantalla pasa a una ola normal del bloque A, B o C, o a «Retirado por decisión» en el mapa, con el motivo y su tablero marcado en el lienzo.

---

## 7. Fichas de las funciones nuevas

**Regla:** ninguna línea de UI de una función nueva sin su ficha aprobada. La ficha vive en `docs/plan/fichas/NNN-<tema>.md` (una por función; las pantallas que van juntas comparten ficha) y lleva al principio:

```
Estado: Propuesta | Aprobada por el operador (<fecha>) | Rechazada (<motivo>)
Pantallas: NNN, NNN
Clase PROTOCOLO: (d) propuesta nuestra
```

Solo el operador cambia «Propuesta» a «Aprobada», en el PR o en el chat (en ese caso se copia la cita con fecha). Una sesión programada nunca se aprueba sus propias fichas.

**Contenido de cada ficha:**
1. **Hoy:** qué existe, con rutas verificadas con `git grep`. Lo que dice PENDIENTE es un punto de partida, no una prueba.
2. **Qué hace:** comportamiento exacto, estados y casos límite.
3. **Datos:** dónde vive cada dato (dispositivo, canal de sincronización `lib/sync/runtime.ts`, XMTP, servidor o Prisma). Si es servidor, el modelo y la migración.
4. **API:** rutas nuevas con `requireWallet`, `getClientIP` y límite de frecuencia, entradas validadas y respuestas. Comprueba IDOR: solo tus cosas.
5. **Privacidad:** qué sale del dispositivo, qué ve nuestro servidor, qué ve XMTP y qué ve la otra persona. Si el servidor ve algo nuevo, lo dice la pantalla 220.
6. **Ajustes:** cada clave nueva con su valor por defecto en `lib/settings/schema.ts`.
7. **Tests:** la lista de tests y el criterio de aceptación medible.
8. **Textos del tablero que cambian:** lo que el tablero promete y la función no hará.
9. **Riesgos y lo que no se hace.**

**Puntos de partida comprobados el 14 y 15 de diciembre** (verifícalos antes de escribir la ficha):
- **083 aviso de cambio de dispositivo:** una línea de sistema en el chat («Los números de seguridad con Sara han cambiado») con enlace a 072, cuando cambian las instalaciones del contacto. Sin alarma si el cambio es tuyo. Tests: añadir y quitar instalación, propia y ajena.
- **036 enviado desde otro dispositivo tuyo:** una marca discreta en el mensaje, a partir de la instalación de origen si el SDK la da. Si no la da, se dice y se propone retirar.
- **097 enlace a un mensaje:** el enlace solo abre algo dentro de un chat del que ya eres parte; no expone contenido ni identificadores fuera de la app.
- **099 compartir un contacto:** se manda una tarjeta con lo que ese contacto ya hace público (nombre de usuario y enlace de perfil, 191), nunca su dirección si no es pública.
- **081 hilos:** sobre las respuestas citadas que ya existen (080); el hilo es una vista, no un canal nuevo.
- **087 editor de fotos:** en el dispositivo (recortar, girar, tapar). Lo tapado no se puede recuperar en el archivo que se envía: se quitan los metadatos.
- **096 y 060 vistas previas:** hoy las vistas previas las pide el servidor. El ajuste para desactivarlas va con su clave en `schema.ts` y el texto lo dice. 060 lista archivos y enlaces del chat desde lo que ya está en el dispositivo; parte de `CommunityMediaSheet`.
- **052 carpetas y 056 selección múltiple:** solo en el dispositivo y sincronizadas por `lib/sync/runtime.ts`. En 056: archivar, silenciar, marcar como leído y borrar, con `ConfirmDialog` al borrar.
- **048 Novedades:** el registro de cambios de la app (no las Historias de `LedgerUpdatesTab`), generado desde `CHANGELOG`; la ruta `/docs/changelog` ya la usa 287.
- **109, 110 y 114 grupos:** los administradores existen en comunidades (`lib/communities/mls.ts`), no en grupos. Decide si los grupos pasan a ese modelo o se retiran las tres pantallas.
- **135, 139, 144, 146, 141 y 142 comunidades:** sobre `lib/communities`. 139 (transferir la propiedad) necesita confirmación fuerte y un test de que nadie se queda sin dueño. 141 y 142 pasan por PROTOCOLO §8.
- **151 y 158 responder a una historia:** la respuesta va como mensaje normal del chat privado, con una cita de la historia (texto corto o miniatura que no salga del servidor sin cifrar). La bandeja 158 filtra esas respuestas. La historia no es de extremo a extremo; la respuesta sí.
- **154 archivo y 156 silenciar historias:** el archivo es tuyo y vive donde viven tus historias (con su TTL de 24 h: el archivo es otra cosa, y se dice). Silenciar es local y se sincroniza.
- **173, 175 y 178 llamadas:** siempre por relay. El enlace de llamada (178) caduca y no revela quién llama antes de entrar.
- **196 contactos en común:** solo si se puede calcular sin que el servidor aprenda la agenda de nadie. Si no se puede, se propone retirar.
- **091 edad de la cuenta:** la app no la guarda. Hace falta la fecha de alta en el servidor y decidir quién puede verla.
- **216 exportar un chat:** en el dispositivo, a un archivo; con aviso de que el archivo sale sin cifrar. Parte de la copia completa (031 y 032).
- **217, 222, 224, 232 y 234:** 217 excepciones por chat sobre los avisos que ya existen; 222 contador local; 224 generado desde `package-lock.json` en el build; 232 en común con 221; 234 marcado `[FUNCIÓN PROPUESTA]`.
- **282, 288, 289, 290, 292 y 298:**
  - 282 y 289 envían un problema solo con los datos que la persona ve y acepta (como 211);
  - 288 son artículos estáticos dentro de la app;
  - 290: «Solo el nombre» manda el nombre del remitente por nuestro servidor y el servicio de push, así que la ficha decide si se ofrece y cómo se cuenta;
  - 292 es un aviso dentro de la app de un mensaje de otro chat;
  - 298 avisa de la navegación privada sin huellas del navegador.
- **026, 034 y 035 cambio de red:** dependen de `docs/xmtp/SELF_HOSTED_MIGRATION.md` y de la fecha del operador.

---

## 8. Sin conflictos entre olas (obligatorio)

Las olas 28 a 31 chocaron siempre en los mismos cuatro sitios, porque todas añaden al final:
- `lib/i18n/messages/{de,es,ru,zh}.json`;
- el bloque «Estado por sesión» de `EXECUTION_LEDGER.md`;
- las líneas de estado de arriba de `INTEGRATION_MAP.md`;
- las líneas «Actualización» de `PENDIENTE_2026-12-14.md`.

Por eso:

1. **Empieza siempre desde `origin/main` actualizado,** en una rama `claude/wave-<N>-<tema>`.
2. **Antes de abrir o actualizar el PR:** `git fetch origin main` y `git merge origin/main`. Si hay conflictos en esos cuatro sitios, son sumas: se quedan los dos lados.
   - **JSON:** todas las claves de los dos lados. Después, comprueba con Python que se lee, que no hay claves duplicadas y que los cuatro idiomas tienen el mismo conjunto de claves.
   - **Ledger:** las entradas de sesión, de la más nueva a la más antigua.
   - **Mapa y PENDIENTE:** las notas de las dos olas; la cifra de tu ola, recalculada con `map-status.py` después del merge.
   - **Cualquier otro conflicto (código)** se resuelve leyendo los dos lados. Si no está claro, se para y se pregunta.
3. **Al arrancar, arregla primero los PR de ola abiertos con conflictos** (§4, paso 2), con el mismo procedimiento. Haz commit del merge con un mensaje que diga qué se juntó y las cifras, y empuja a la rama del PR.
4. **No escribas en el ledger «PR abiertos sin conflictos»:** eso caduca en cuanto se fusiona otra ola. Escribe solo lo que comprobaste y cuándo.
5. **Las cifras del mapa y de PENDIENTE se escriben como «N filas en «Integrado» según map-status.py»,** nunca contadas a mano.

---

## 9. Verificación y cierre de cada ola

- **Gates de PROTOCOLO §8.1:** primero sin los cambios y luego con ellos, en el D:\ del operador desde PowerShell. En Linux sin `node_modules`, ejecuta lo que se pueda y di qué no.
- **Tests de lo tocado y del diseño:**
  - `test/unit/design/protected-surfaces.test.ts`, `test/unit/design/liquid-glass-ds.test.ts` y `test/unit/ledger-ds/ledger-ds.test.ts`;
  - `test/unit/i18n/*`, `test/unit/settings/settings-sync.test.ts` y `test/unit/chat/chatlist-harness.test.ts`;
  - `test/unit/chat/chat-sheets-design.test.ts` y el test de tablero de la ola.
- **Comprobaciones:** `node scripts/check-forbidden-copy.mjs`, `node scripts/forbidden-patterns.mjs` y `node scripts/env-inventory.mjs --check` si cambiaste variables.
- **Lienzo:** si cambiaste el generador, `python3 docs/design/canvas/build.py && python3 docs/design/canvas/verify/run.py` debe dar 0 sin explicar.
- **Capturas:** el workflow «UI screenshots» en la rama del PR. Revisa a mano cada pantalla de la ola a 390, 412 y 1440 px, en claro y oscuro. Una pantalla sin captura revisada no es «Integrado»: si no se pudo revisar, el PR lo dice y la fila lleva «pendiente de captura».
- **Fallos previos de este entorno:** no bloquean si fallan igual en `main`, pero se dicen en el informe con el comando. El 15-dic fallaban también en `main`: Unit Tests (Vitest), Invariant Tests, PXE Boundary, Static Security Analysis, IP and Watermark, Dependency Security Audit, npm audit y lighthouse.
- **`git cherry -v origin/main <rama>`** antes de abrir el PR, para no duplicar nada ya fusionado.

**Entregables:**
1. **Commits:** uno por pantalla o grupo pequeño de la misma hoja. Título en inglés, como el resto del repositorio: `Contact list (188): …`.
2. **Mapa:** filas a «Integrado» y una línea de estado de la ola con la fecha y la cifra de `map-status.py`.
3. **PENDIENTE:** filas marcadas y una línea «Actualización» con la cifra de `map-status.py`. Si cambió un veredicto, por qué.
4. **EXECUTION_LEDGER:** una sola entrada al cerrar, con lo hecho, «Fixed on the way», «Not from the boards», la evidencia (comandos y resultados) y lo que no se pudo ejecutar.
5. **PR**, con este cuerpo:

```
Wave <N>: <name> — <k> screens integrated

Screens:
- NNN <name> — <component> (<what changed>); harness <URL>, shot <name>
Not integrated in this wave and why: …
Not from the boards (the code does not do it): …
Fixed on the way: …
Texts: <n> new keys in es/ru/de/zh (ru/de/zh machine-translated)
Design source changes: <files in docs/design/canvas/gen> (canvas check: 0 unexplained)
Map: <n> rows in «Integrado» per scripts/design/map-status.py after merging origin/main

Evidence
- Tests: <file> x/x … (before/after on main for any failure)
- check-forbidden-copy, forbidden-patterns: pass
- UI shots: <workflow run> — reviewed at 390/412/1440, light/dark
- Not run here: … (reason)

Risks and limits: …
Decisions needed from the operator: …
```

6. **Resumen en el chat,** de 10 líneas como máximo: qué quedó integrado, qué no y por qué, y qué decisión hace falta del operador.

---

## 10. Reglas que no se rompen

Valen además de `CLAUDE.md` y del PROTOCOLO, palabra por palabra.

**Superficies y decisiones**
- **Protegido:** la wallet privada (236–280, con sus animaciones) y el ID card dorado de persona verificada. `test/unit/design/protected-surfaces.test.ts` falla si cambias uno de sus archivos. Su línea base solo se reescribe si el operador lo pide.
- **Bloqueado por decisión y Decisión del operador** (bloque D): no se integran hasta tener la decisión por escrito.
- **Funciones nuevas:** sin ficha aprobada no hay código (§7).

**Dinero, claves e identidad**
- Ninguna transacción en Aztec Alpha sin aprobación explícita del operador, con cantidad y destino.
- No toques `lib/aztec/wallet/keys.ts`, `passkey.ts` ni la derivación de cuentas.
- No debilites topes, `CUSDC_GATES`, exits-only, G7, `ETHEREUM_ACCESS_UNTIL`, ZKPassport en el servidor, `check:copy` ni `check:patterns`.
- Nunca leas, imprimas ni guardes claves, firmas, frases, códigos de invitación ni `.env`.

**Arquitectura**
- `requireWallet(req)` y `getClientIP(req)` son los únicos extractores válidos en las rutas.
- Cada ajuste nuevo lleva su valor por defecto en `lib/settings/schema.ts`.
- Cero supresiones nuevas: `@ts-ignore`, `@ts-nocheck`, `as any` añadido o `eslint-disable`.
- Locate-before-read y lecturas de 150 líneas como máximo en archivos grandes.
- Sin lookbehind en expresiones regulares (`(?<=`, `(?<!`): Safari antiguo rompe el módulo.

**Textos**
- Todo texto visible pasa por `t()` o `tr()` y entra en los cuatro diccionarios.
- Nunca afirmaciones de auditoría (`audit: null`), entidades legales inventadas ni cifras sin fuente.
- Los textos legales vinculantes solo se proponen para el abogado y el operador (OD-8).
- Los placeholders que no están en el código se quedan entre corchetes y se preguntan.

**Norma visual**
- Tinta, blanco y gris. El oro solo para la verificación humana y lo compartido entre dos personas.
- Los estados llevan siempre icono y palabra, nunca un punto de color.
- Nada palpita ni va en bucle. El movimiento solo responde a lo que hace la persona (120–200 ms) y se apaga con «reducir movimiento».
- Nada por debajo de 12 px, contraste de 4,5:1 o más y objetivos táctiles de 44 px (36 en controles compactos).
- Ninguna acción depende del hover: en el móvil no existe.
- Fuera los colores heredados, como el verde `#25D366` o el azul de acento en los indicadores.

**Git**
- Rama propia `claude/wave-<N>-<tema>`, commits pequeños y `EXECUTION_LEDGER.md` una sola vez, al cerrar.
- Push y PR solo si el operador lo ha pedido en la sesión o si es una ejecución programada de este prompt.
- Nunca se fusiona a `main` desde una sesión: eso lo hace el operador.

---

## 11. Errores que ya se cometieron (no repetirlos)

- **Afirmar algo que el código no hace:** «las historias se cifran como los mensajes», «las notas nunca salen del dispositivo», «Ctrl + N», «los GIF vienen de GIPHY», «no se descarga hasta tocarlo», «queda añadido al momento», «tu pago no se ha perdido», «incluye arreglos de seguridad». Antes de cualquier frase sobre privacidad, seguridad o dinero, busca el código que la respalda.
- **Dar por nueva una función que existe, o al revés:** las historias existían; borrar la cuenta no existía. Busca por comportamiento, no solo por nombre de archivo.
- **Rutas del mapa que no existen.** Comprueba cada una con `ls`.
- **Acciones que solo aparecen con el ratón encima** (Guardar en la bóveda en fotos y vídeos, arreglado en la ola 31).
- **Mensajes de error y de estado en inglés en todos los idiomas** (presencia, copia de seguridad, nodo): búscalos en cada pantalla que toques.
- **Duplicar un PR ya fusionado.** Antes de abrir uno, `git cherry -v origin/main <rama>`.
- **Reemplazos de texto que fallan sin avisar** al cambiar una pieza común (el historial de llamadas perdió sus datos). Comprueba que cada reemplazo encontró su texto.
- **Recuentos contados a mano que no cuadran** (101 en la ola 28, 100 en la 29 y en la 31): usa `map-status.py`.
- **Conflictos por añadir al final de los mismos archivos** en olas abiertas a la vez: §8.
- **Escribir en el ledger que los PR abiertos «no tienen conflictos»:** caduca en horas.
- **Rellenar placeholders de memoria.**

---

## 12. Al terminar todas las olas

- Mapa: 300 filas en Integrado, Protegido, Retirado por decisión o Retirado: fuera de la web, con `map-status.py` como prueba y ninguna en «Diseñado» ni en «Base lista».
- PENDIENTE cerrado: cada fila con su ola o su decisión.
- Informe final en `docs/audit/VERIFICATION_<fecha>.md` (PROTOCOLO §8.5), con:
  - la matriz de flujos de §6;
  - casos límite y pruebas de extremo a extremo;
  - lo que depende de firmas humanas (H1–H6).
- Revisión de traducciones por personas nativas para ru, de y zh antes de anunciar nada.
- Lighthouse y accesibilidad con lector de pantalla real (VoiceOver y TalkBack) en las pantallas principales.
- Pruebas físicas en iPhone Safari y Android Chrome (H6).
