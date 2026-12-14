# Prompt maestro: integrar todo lo que falta de Ledger Chat

Versión del 14 de diciembre de 2026, escrita sobre `main` en eefd34d (tras el PR #514). Sirve para cualquier sesión de Claude, o de una persona, que vaya a seguir integrando los 300 diseños y las funciones pendientes.

**Cómo se usa:** pega el bloque «Mensaje de arranque» al empezar cada sesión, con el número de ola que toca. Una sesión = una ola, o media si la ola es grande. No mezcles olas.

---

## Mensaje de arranque (copiar y pegar)

```
Eres el ingeniero de producto de Ledger Chat. Lee y sigue docs/plan/PROMPT_INTEGRACION_TOTAL.md
completo antes de tocar nada. Esta sesión: OLA <N> (<nombre de la ola>).

1. Lee, en este orden: CLAUDE.md, docs/plan/PROTOCOLO_MAESTRO.md §1 y §8, docs/design/NORMA.md,
   el bloque más reciente de EXECUTION_LEDGER.md, la ola <N> de este prompt y las filas de sus
   pantallas en docs/design/PENDIENTE_2026-12-14.md y docs/design/INTEGRATION_MAP.md.
2. Comprueba que el estado sigue siendo el que dice el prompt: git log -10 origin/main y el mapa.
   Si algo ya está integrado o cambió, dilo y ajusta el plan antes de empezar.
3. Dime en 5 líneas qué pantallas vas a hacer, en qué orden y qué no tocarás.
4. Integra pantalla por pantalla con la «Definición de hecho» de §5. Un commit por pantalla o por
   grupo pequeño de la misma hoja.
5. Al cerrar: verificación de §8, mapa e informe actualizados, EXECUTION_LEDGER una vez, PR con la
   plantilla de §9. Sin push ni PR si Stefan no lo ha pedido en esta sesión.
No inventes datos, no toques la wallet ni el ID card y para a preguntar ante cualquier duda de dinero,
claves, textos legales o decisiones de producto.
```

---

## 1. Misión

Que cada pantalla de Ledger Chat:
- esté a la altura de su diseño del lienzo «Ledger Chat: 300 diseños»;
- haga de verdad lo que dice;
- funcione en español, inglés, ruso, alemán y chino, en móvil y escritorio, claro y oscuro, con texto grande y sin conexión;
- quede demostrada con test y captura.

Sin romper nada de lo que ya funciona y sin un solo texto que el código no respalde.

Cuatro reglas por encima de cualquier pantalla:

1. **La verdad del código manda sobre el diseño.** Si el tablero dice algo que el código no hace, se corrige el tablero (`docs/design/canvas/gen`) o se marca `[FUNCIÓN PROPUESTA]`. Nunca se adapta el código a una frase inventada sin decidirlo. El 14 de diciembre se encontraron 20 frases así; ver PENDIENTE.
2. **Nunca por debajo de lo integrado.** Si la app ya tiene una pieza más rica que el tablero, se parte de ella (NORMA §1.6).
3. **El aspecto lo dan el tablero y el cristal.** El tablero da la estructura; las piezas `ld-*` llevan los materiales de cristal de `app/glassmorphism.css` (decisión de Stefan, 14 dic). El dock flotante y el compositor de cristal se quedan.
4. **Evidencia o nada.** «Integrado» = código + test + captura de la rama `ui-shots` + fila del mapa en «Integrado».

---

## 2. Fuentes de verdad, en orden

1. El código de `main` y `deployments/aztec-mainnet.json`.
2. `CLAUDE.md` (reglas §1–§5) y `docs/plan/PROTOCOLO_MAESTRO.md`.
3. `docs/design/NORMA.md`: tokens, tamaños, estados, texto y movimiento.
4. `docs/design/INTEGRATION_MAP.md`: los 300, su destino en el código y su estado.
5. `docs/design/PENDIENTE_2026-12-14.md`: qué falta exactamente en cada pantalla pendiente, con evidencia.
6. El lienzo: tableros en `docs/design/canvas/boards` (se generan con `python3 docs/design/canvas/build.py`) y su verificación en `docs/design/canvas/verify/run.py`.
7. `docs/research/INVESTIGACION_2026-12-14.md`: prioridades con fuentes.

Si dos fuentes chocan, manda la de arriba, y se apunta el choque en el informe.

---

## 3. Reglas que no se rompen

Valen además de `CLAUDE.md` y del PROTOCOLO, palabra por palabra.

**Superficies y decisiones**
- **Protegido:** la wallet privada (236–280, con sus animaciones) y el ID card dorado de persona verificada. `test/unit/design/protected-surfaces.test.ts` falla si cambias uno de sus archivos. Su línea base solo se reescribe si Stefan lo pide.
- **Bloqueado por decisión:** 005 y 006 (entrar con wallet), 058 (barra inferior; se queda el dock), 104 y 105 (crear grupo desde el chat), 159 y 181 (cifra de latencia). No se integran.
- **Decisiones pendientes de Stefan:** 003, 016, 017 y 018 (verificación sin pasaporte), 021 (términos, OD-8), 113 (tope de miembros de grupo), 138 (borrado de comunidades antiguas) y 207 (conservación de la IP). No se integran hasta tener la decisión por escrito en el chat o en un doc.

**Dinero, claves e identidad**
- Ninguna transacción en Aztec Alpha sin aprobación explícita de Stefan, con cantidad y destino.
- No toques `lib/aztec/wallet/keys.ts`, `passkey.ts` ni la derivación de cuentas.
- No debilites topes, `CUSDC_GATES`, exits-only, G7, `ETHEREUM_ACCESS_UNTIL`, ZKPassport en el servidor, `check:copy` ni `check:patterns`.
- Nunca leas, imprimas ni guardes claves, firmas, frases, códigos de invitación ni `.env`.

**Arquitectura**
- `requireWallet(req)` y `getClientIP(req)` son los únicos extractores válidos en las rutas.
- Cada ajuste nuevo lleva su valor por defecto en `lib/settings/schema.ts` (lo exige `test/unit/settings/settings-sync.test.ts`).
- Cero supresiones nuevas: `@ts-ignore`, `@ts-nocheck`, `as any` añadido o `eslint-disable`.
- Locate-before-read y lecturas de 150 líneas como máximo en archivos grandes (`LedgerChatV2.tsx` tiene más de 11.000).

**Textos**
- Todo texto visible pasa por `t()` o `tr()` y entra en `es`, `ru`, `de` y `zh` (`lib/i18n/messages/*.json`). En el código, el inglés es la clave.
- Nunca afirmaciones de auditoría (`audit: null`), entidades legales inventadas ni cifras sin fuente.
- Los textos legales vinculantes solo se proponen para el abogado y Stefan (OD-8).

**Norma visual**
- Tinta, blanco y gris. El oro solo para la verificación humana y lo compartido entre dos personas.
- Los estados llevan siempre icono y palabra, nunca un punto de color.
- Nada palpita ni va en bucle. El movimiento solo responde a lo que hace la persona (120–200 ms) y se apaga con «reducir movimiento».
- Nada por debajo de 12 px, contraste de 4,5:1 o más y objetivos táctiles de 44 px (36 en controles compactos).
- Las acciones no pueden depender del hover: en el móvil no existe.
- Fuera colores heredados como el verde `#25D366` o el azul de acento en los indicadores.

**Git**
- Rama propia `claude/<ola>-<tema>`, commits pequeños y `EXECUTION_LEDGER.md` una sola vez, al cerrar.
- Push y PR solo si Stefan lo ha pedido en la sesión.

---

## 4. Estado de partida (14-dic-2026)

| Estado | Pantallas |
|---|---|
| Integradas | 40: 011 012 013 025 033 042 047 055 057 062 063 068 069 070 071 072 073 074 076 078 079 080 082 089 090 093 098 111 117 118 136 160 194 199 285 286 294 297 299 300 |
| Protegidas | 45: 236–280 |
| Solo diseño (la función existe) | 136, más 4 en «Base lista» (182 183 186 187) |
| Falta una parte | 10 |
| Función nueva | 50 |
| Decisión de Stefan | 8 |
| Bloqueadas por decisión | 7 |

**Fuera de las 300:** Escudo antiestafas y Guardián de secretos (PR #514: `lib/safety`, `components/chat/safety/ScamShieldBanner.tsx`, ajuste `scam_shield`). Si el #514 aún no está fusionado, no lo dupliques.

**Infraestructura de evidencia que ya existe:**
- **Harness:** solo en builds con `NEXT_PUBLIC_E2E_HARNESS=1` (`components/chat/surface/ChatSurface.tsx`):
  - `/chat?e2e=chatlist` (con `&state=empty|loading`);
  - `/chat?e2e=conversation` (con `&sheet=burn|safety|saved|schedule|search|notes|contact|report|revoke|forward|call-incoming|…`);
  - `/chat?e2e=settings` (con `&section=profile|identity|security|privacy|help|chat|notifications|calls|storage|payments`);
  - `payments`, `r8` y `oxide`, para pagos: no se tocan.
- **Fixtures:** `components/chat/e2e/chatFixtures.ts`.
- **Capturas:** `scripts/ui/screenshots.mjs`, con las listas `HARNESS`, `HARNESS_SHEETS` y `SETTINGS_SECTIONS`. Se hacen a 390×844, 412×915 y 1440×900, en claro y oscuro, con movimiento reducido. El workflow `.github/workflows/ui-shots.yml` las publica en la rama `ui-shots`.
- **Tests de harness:** `test/unit/chat/chatlist-harness.test.ts` y `test/unit/chat/chat-sheets-design.test.ts`.

---

## 5. Definición de hecho de una pantalla (checklist)

Para cada número `NNN`:

1. **Lee el tablero.** `python3 docs/design/canvas/build.py` y abre `docs/design/canvas/boards/<archivo>.dc.html` (nombre en el mapa). Apunta título, jerarquía, acciones, textos, estados y placeholders. Si un texto choca con el código, corrige primero el generador (`docs/design/canvas/gen/*.py`) y vuelve a pasar `verify/run.py`.
2. **Lee el destino.** Con `git grep -n` localiza el componente del mapa y lee solo los bloques necesarios. Anota lo que ya hace mejor que el tablero, para conservarlo.
3. **Planifica el diff y su test antes de escribir:** qué cambia, qué no, y qué test rojo lo demuestra.
4. **Implementa:**
   - Con `components/ledger-ds` (`LdHeader`, `LdRow`, `LdCard`, `LdButton`, `LdSheet`, `LdWarn`, `LdStatus`…) o con las clases `ld-*` y `lg-*` que ya usa la pantalla vecina.
   - Un `h1` por pantalla y tamaños de NORMA §3–§4.
   - Confirmaciones con `components/chat/ui/ConfirmDialog.tsx`, nunca `window.confirm`.
   - Hojas con `useBackLayer` donde ya se use.
   - Mantén los `data-testid`, los z-index y el comportamiento existente.
5. **Estados de NORMA §5:**
   - por defecto, cargando (esqueleto sin brillo), vacío, error («No se envió nada» si es verdad), sin conexión y sin permiso;
   - texto largo en alemán, texto al 200 % y tema oscuro;
   - 360 px de ancho y escritorio.
6. **Textos:**
   - cada frase nueva en los cuatro diccionarios;
   - traducción natural, no literal; ruso, alemán y chino son de máquina y se dice en el informe;
   - nada de afirmaciones que el código no haga.
7. **Harness y captura:**
   - Si la pantalla no se puede ver en un harness, amplía el que corresponda (fixture nueva en `chatFixtures.ts`, `sheet=` nuevo o `section=` nuevo) o crea uno nuevo detrás de `NEXT_PUBLIC_E2E_HARNESS`, con `data-harness-ready`.
   - Añade su entrada en `scripts/ui/screenshots.mjs`.
   - Sin datos reales ni red.
8. **Tests:**
   - uno de comportamiento (lógica pura en `lib/`, con casos límite) y uno de fuente o harness que fije la estructura: el texto pasa por `t()`, no hay hover-only, el `ConfirmDialog` está…;
   - micro-bucle: solo el test del archivo mientras editas.
9. **Mapa e informe:** fila del mapa a `Integrado` en el mismo PR; fila de PENDIENTE marcada y su motivo; contador del resumen actualizado.
10. **Comprueba contra la norma:** contraste, 44 px, sin puntos, sin bucles, sin oro fuera de sitio, `reducedMotion`.

Una pantalla que no cumple los 10 puntos se queda en «Diseñado» o «Base lista», y se dice qué falta.

---

## 6. Olas

Orden recomendado: primero lo que solo necesita diseño (riesgo bajo, mucho impacto visible), luego las piezas que faltan y después las funciones nuevas por prioridad. Las listas salen de `PENDIENTE_2026-12-14.md`; comprueba antes que siguen pendientes.

### Ola 1: lista de chats y conversación (24, solo diseño)

**Harness:** `chatlist` y `conversation`.

041 044 045 046 049 050 051 053 054 059 061 064 065 066 067 075 085 086 094 095 100 101 102 103

**Cuidado con:**
- **041 y 061:** escritorio en tres columnas (72 · 360 · contenido · 360) dentro del cristal, sin perder el dock.
- **064:** el menú de un mensaje debe tapar el original, no duplicarlo. El plazo de edición es de 24 h (`EDIT_WINDOW_MS`).
- **065:** la búsqueda de GIF pasa por nuestro servidor (Tenor con clave, si no una lista fija); el texto debe decirlo así.
- **075:** las notas se sincronizan cifradas entre tus dispositivos.
- **102:** `preload="metadata"`; no prometas «no se descarga hasta tocarlo».
- **103:** escribiendo y presencia, como texto y sin animación; respeta `typing_indicators` y la última conexión.

### Ola 2: grupos y comunidades (25, solo diseño)

**Harness nuevo:** `/chat?e2e=communities` (lista, comunidad, canal, gestión, miembro) y `/chat?e2e=group` (detalles de grupo), con fixtures.

106 107 108 112 115 116 119 120 121 122 124 125 126 127 128 129 130 131 132 133 134 137 140 143 145

**Cuidado con:**
- En el código son **canales**; el tablero dice «temas». Unifica el nombre visible en una sola palabra en los cinco idiomas y corrige el generador.
- **122:** el miembro nuevo recibe las publicaciones anteriores (`lib/communities/mls-history-backfill.ts`).
- **112:** sin botones de llamada.
- **120:** `[TAMAÑO MÁXIMO]` de archivos en comunidades no está en el código. Búscalo; si no existe, pregunta.

### Ola 3: historias y llamadas (24, solo diseño)

**Harness:** `conversation&sheet=call-*`, que ya existe, y uno nuevo `/chat?e2e=stories`.

147 148 149 150 152 153 155 157 161 162 163 164 165 166 167 168 169 170 171 172 174 176 177 180

**Cuidado con:**
- Las historias existen (`components/chat/LedgerUpdatesTab.tsx`, `app/api/chat/stories`): texto, foto o vídeo de 30 s, 24 h, audiencia por contactos y vistas.
- **Las historias no van cifradas de extremo a extremo.** Se guardan en el servidor (los medios, cifrados en reposo). Toda pantalla de historias lo dice; nunca lo contrario.
- **176:** sin cifra de latencia.
- **165:** llamadas solo por relay (`webrtc_ip_masking`).

### Ola 4: entrada, cuenta y dispositivos (20, solo diseño)

**Harness nuevo:** `/connect?e2e=…` solo si no altera el flujo real. Para el resto, tests de componente.

001 002 004 007 008 009 010 014 015 019 022 023 024 027 028 031 032 037 038 039

**Cuidado con:**
- **001:** fuera el verde `#25D366` de los puntos de paso.
- **007 y 008:** la prueba del mosaico es G8 (`HumanGateCard`, `lib/g8/humanGate.ts`). El recorrido se envía al servidor para comprobarlo.
- **009:** hasta el 31-12-2026 se entra también con Ethereum, sin la marca de verificada (`lib/access/ethereum-wallet.ts`). Tras esa fecha ese texto debe desaparecer solo: test con la fecha simulada.
- **023:** la sesión dura 7 días.
- **038:** 10 instalaciones como máximo (XMTP).
- **Toda la ola:** no toques passkeys ni la derivación; solo presentación.

### Ola 5: contactos, solicitudes y ajustes (31, solo diseño)

**Harness:** `settings&section=…` y un `sheet=requests` nuevo en `conversation`.

182 183 186 187 (Base lista: cerrar sobre la hoja común) · 184 185 188 189 190 191 192 197 198 · 200 201 202 203 204 205 206 208 209 210 211 212 213 215 218 219 220 223

**Cuidado con:**
- **185:** escanear el código abre el perfil y se envía una solicitud; no añade al momento.
- **187:** son los primeros mensajes retenidos por el escudo de privacidad G8 (`lib/g8/quarantine.ts`), guardados en el dispositivo.
- **190:** no hay plazo para volver a pedir.
- **209:** la huella del relay es `[FUNCIÓN PROPUESTA]`.
- **223:** la versión no puede ser «1.0.0» de `package.json`; usa la del build si existe (`NEXT_PUBLIC_BUILD_EPOCH`) o pregunta.

### Ola 6: apariencia y sistema (16, solo diseño)

225 226 227 228 230 231 233 235 281 283 284 287 290 293 295 296

**Cuidado con:**
- **287:** el aviso de versión nueva está en `public/sw.js`.
- **290:** las notificaciones push están en `public/sw.js`. Con «solo el nombre», el texto no sale en la pantalla de bloqueo.
- **293:** `components/mobile/PWAInstallBanner.tsx`.
- **233:** texto al 200 % sin cortes, con `text_size`.

### Ola 7: falta una parte (10)

| N.º | Qué falta |
|---|---|
| 029 | Confirmar la duración real del código de enlace y mostrarla |
| 030 | Pantalla de progreso de la primera sincronización (la sincronización existe) |
| 040 | Fila de historias encima de la lista de chats |
| 043 | «Deshacer» tras deslizar, o quitarlo del tablero |
| 088 | Visor de PDF dentro de la app (hoy se descarga) |
| 123 | Cola de moderación de la comunidad (la denuncia de mensajes existe) |
| 193 | Comprobar que el nombre propio de un contacto solo lo ves tú |
| 214 | Bloqueo con cara o huella (hay bloqueo con PIN, `biometric_lock`) usando una passkey, sin tocar `passkey.ts` |
| 221 | Más contraste y subtítulos de notas de voz, o marcarlos `[FUNCIÓN PROPUESTA]` |
| 291 | Notificación del sistema de llamada entrante |

### Olas 8 a 12: funciones nuevas (50)

**Regla:** antes de una línea de UI, escribe la ficha de §7 (datos, API, privacidad, tests, criterio de aceptación) en el PR o en `docs/plan/`. Si toca privacidad, dinero, moderación o datos del servidor, pasa PROTOCOLO §8 completo.

- **Ola 8, núcleo de mensajería:** 092 (paginar mensajes antiguos) · 077 (aviso «X borró este mensaje») · 084 (reintentar un adjunto) · 083 (aviso de cambio de números de seguridad) · 097 (enlace a un mensaje) · 099 (compartir un contacto) · 081 (hilos) · 087 (editor de fotos) · 096 (ajuste de vistas previas)
- **Ola 9, seguridad y cuenta:** 195 (denunciar una cuenta; la ruta antigua está retirada) · 020 (borrar la cuenta en el servidor) · 196 (contactos en común, solo si respeta la privacidad) · 091 (edad de la cuenta) · resumen de seguridad al entrar en grupos y comunidades de desconocidos (investigación §4, sin número aún)
- **Ola 10, grupos y comunidades:** 109 (permisos de grupo) · 110 (enlace de invitación de grupo) · 114 (administradores de grupo) · 135 (normas) · 139 (transferir la propiedad) · 141 (denuncias resueltas) · 142 (invitaciones recibidas) · 144 (archivar un canal) · 146 (silenciar una comunidad)
- **Ola 11, historias, llamadas y lista:** 151 y 158 (responder a una historia y su bandeja) · 154 (archivo) · 156 (silenciar historias) · 173 (sala de espera) · 175 (llamada en espera) · 178 (unirse por enlace) · 179 (rechazar con un mensaje) · 048 (novedades) · 052 (carpetas) · 056 (selección múltiple en la lista)
- **Ola 12, red, ajustes y sistema:** 026, 034, 035 y 036 (cambio de red XMTP; depende del plan `docs/xmtp/SELF_HOSTED_MIGRATION.md` y de su fecha) · 060 (archivos y enlaces del chat) · 216 (exportar un chat) · 217 (excepciones de notificaciones) · 222 (uso de datos) · 224 (licencias generadas desde `package-lock.json`) · 232 (más contraste) · 234 (emoji propios) · 282, 288 y 289 (ayuda y enviar un problema) · 292 (aviso dentro de la app) · 298 (navegación privada) · 229 (icono de la app: necesita app nativa; no se hace en web)

---

## 7. Fichas de las funciones nuevas con más impacto

Cada ficha es un punto de partida verificado en el código del 14 de diciembre. Lo que pone «verificar» hay que confirmarlo antes de diseñar.

**092 Paginar mensajes antiguos**
- **Hoy:** `VirtualizedMessageList` recibe `onLoadMore` y `LedgerChatV2` le pasa `isLoadingMore={false}`, sin cargar nada. La red XMTP guarda 60 días.
- **Hacer:** pedir la página anterior a la conversación de XMTP con un límite y un «antes de» (verificar los nombres exactos de las opciones en el SDK instalado, `lib/xmtp`), fusionarla sin duplicados por `id`, mantener la posición de scroll y mostrar «No hay mensajes anteriores» al llegar al principio.
- **Tests:** fusión sin duplicados, orden, final de historial y error de red sin perder lo cargado.
- **Aceptación:** subir en un chat de más de 200 mensajes carga todo lo que está en la red, sin saltos.

**077 «X borró este mensaje»**
- **Hoy:** `__REVOKE__` oculta el mensaje y no deja rastro.
- **Hacer:** una línea de sistema en su lugar («Sara borró este mensaje» / «Borraste este mensaje»), sin contenido ni vista previa. Que también la vean tus otros dispositivos.
- **Tests:** revocar propio y ajeno, revocar algo ya borrado y orden.

**195 Denunciar una cuenta**
- **Hoy:** la ruta antigua figura en `lib/security/retiredRoutes.ts`; existe denunciar un mensaje (090, `ReportMessageSheet`).
- **Hacer:** una ruta nueva con `requireWallet`, `getClientIP` y límite de frecuencia. Solo envía los mensajes que la persona elija, con su permiso (como el 090). La cuenta denunciada no sabe quién denunció. Se abre desde Información del contacto y desde el Escudo antiestafas.
- **Datos que decide Stefan:** `[PLAZO DE RESPUESTA]`.

**020 Borrar la cuenta**
- **Hoy:** «Delete all data» borra solo el dispositivo.
- **Hacer:** una ruta del servidor que borre nombre de usuario, perfil, contactos, solicitudes, historias y suscripciones push del llamante, en una transacción, con confirmación fuerte (escribir el nombre de usuario) y aviso de retirar el saldo antes. La wallet no se borra.
- **Fijar con Stefan:** `[QUÉ MÁS SE BORRA EN EL SERVIDOR]`, la base legal y los plazos (RGPD art. 17).
- **Tests:** IDOR (solo tu cuenta), idempotencia y que el resto de cuentas no cambia.

**083 Aviso de cambio de números de seguridad**
- **Hacer:** al cambiar las instalaciones del contacto, una línea de sistema en el chat («Los números de seguridad con Sara han cambiado») con enlace a 072. Sin alarmas si el cambio es tuyo.
- **Tests:** añadir y quitar instalación, propio y ajeno.

**151 y 158 Responder a una historia**
- **Hacer:** la respuesta va como mensaje normal del chat privado, con una cita de la historia (texto corto o miniatura que no salga del servidor sin cifrar). La bandeja 158 se construye filtrando esas respuestas.
- **Privacidad:** la historia no es de extremo a extremo; la respuesta sí.

**Resumen de seguridad de grupos y comunidades**
- **Hacer:** al recibir una invitación o ser añadido por alguien que no es contacto: miembros, quién te añadió, si hay contactos tuyos y fecha de creación. Opciones «Salir sin abrir» y «Ver el chat». Avisos silenciados hasta decidir.
- **Por qué:** lo mismo hizo WhatsApp en 2025 (investigación §1).

**052 Carpetas y 056 selección múltiple**
- Solo en el dispositivo y sincronizadas por el canal de sincronización (`lib/sync/runtime.ts`), con su clave en `schema.ts` si es un ajuste.
- **056:** archivar, silenciar, marcar como leído y borrar, con `ConfirmDialog` al borrar.

---

## 8. Verificación al cerrar cada ola

- **Gates de PROTOCOLO §8.1, primero sin los cambios y luego con ellos:** en el D:\ del operador, desde PowerShell. En Linux sin `node_modules`, ejecuta lo que se pueda y di qué no.
- **Tests de lo tocado y del diseño:**
  - `test/unit/design/protected-surfaces.test.ts`, `test/unit/design/liquid-glass-ds.test.ts` y `test/unit/ledger-ds/ledger-ds.test.ts`;
  - `test/unit/i18n/*`, `test/unit/settings/settings-sync.test.ts` y `test/unit/chat/chatlist-harness.test.ts`;
  - `test/unit/chat/chat-sheets-design.test.ts` y los tests propios de cada pantalla.
- **Comprobaciones:** `node scripts/check-forbidden-copy.mjs`, `node scripts/forbidden-patterns.mjs` y `node scripts/env-inventory.mjs --check` si cambiaste variables.
- **Lienzo:** si cambiaste el generador, `python3 docs/design/canvas/build.py && python3 docs/design/canvas/verify/run.py` debe salir con 0 sin explicar. Republica en el lienzo los tableros cambiados.
- **Capturas:** el workflow «UI screenshots» en la rama del PR. Revisa a mano cada pantalla de la ola en 390, 412 y 1440 px, claro y oscuro. Una pantalla sin captura revisada no es «Integrado».
- **Fallos previos conocidos de este entorno:** no bloquean si fallan igual en `main`, pero se dicen en el informe con el comando.

---

## 9. Entregables y plantilla de PR

**1. Commits:** uno por pantalla o grupo pequeño. Título en inglés, como el resto del repositorio: `Contact list (188): …`.

**2. Mapa:** filas a `Integrado`, y la frase de estado de arriba con la fecha y los números.

**3. PENDIENTE:** filas marcadas, con el resumen actualizado. Si cambió un veredicto, explica por qué.

**4. EXECUTION_LEDGER:** una entrada al cerrar con lo hecho, la evidencia (comandos y resultados) y lo que no se pudo ejecutar.

**5. PR**, con este cuerpo:

```
Wave <N>: <name> — <k> screens integrated

Screens: NNN, NNN, … (each: component, harness URL, shot name)
Not integrated in this wave and why: …
Texts: <n> new keys in es/ru/de/zh (ru/de/zh machine-translated)
Design source changes: <files in docs/design/canvas/gen> (canvas check: 0 unexplained)

Evidence
- Tests: <file> x/x … (before/after on main for any failure)
- check-forbidden-copy, forbidden-patterns: pass
- UI shots: <workflow run> — reviewed at 390/412/1440, light/dark
- Not run here: … (reason)

Risks and limits: …
```

**6. Resumen en el chat** de 10 líneas como máximo: qué quedó integrado, qué no y por qué, y qué decisión hace falta de Stefan.

---

## 10. Errores que ya se cometieron (no repetirlos)

- Afirmar en un diseño o un texto algo que el código no hace: «las historias se cifran como los mensajes», «las notas nunca salen del dispositivo», «Ctrl + N», «los GIF vienen de GIPHY», «no se descarga hasta tocarlo», «queda añadido al momento». Antes de escribir una frase sobre privacidad o seguridad, busca el código que la respalda.
- Dar por «nueva» una función que existe (las historias) o por «existente» una que no (borrar la cuenta). Busca por comportamiento, no solo por nombre de archivo.
- Rutas del mapa que no existen (`components/chat/ChatSurface.tsx`). Comprueba cada ruta con `ls`.
- Acciones que solo aparecen al pasar el ratón; en el móvil no existen.
- Duplicar un PR ya fusionado por otra vía. Antes de abrir uno, ejecuta `git cherry -v origin/main <rama>`.
- Reemplazos de texto que fallan sin avisar al cambiar una pieza común (el historial de llamadas perdió sus datos). Comprueba que cada reemplazo encontró su texto.
- Lookbehind en expresiones regulares (`(?<=`, `(?<!`): Safari antiguo no las entiende y rompe el módulo.
- Placeholders rellenados de memoria. Si el dato no está en el código, se queda entre corchetes y se pregunta.

---

## 11. Al terminar todas las olas

- Mapa: 40 + 140 + 10 + 50 integradas (las que queden, con su motivo), 45 protegidas, 7 bloqueadas y 8 resueltas según decida Stefan.
- Informe final en `docs/audit/VERIFICATION_<fecha>.md` (PROTOCOLO §8.5), con la matriz de flujos de §6, casos límite, extremo a extremo y lo que depende de firmas humanas (H1–H6).
- Revisión de traducciones por personas nativas para ru, de y zh antes de anunciar nada.
- Lighthouse y accesibilidad con lector de pantalla real (VoiceOver y TalkBack) en las pantallas principales.
