# Prompt 08 — Verificar y ampliar el catálogo de fallos entre dos personas

> Para Claude Code en la raíz de `humanity-ledger`. Usa el nivel de razonamiento más alto disponible.
> **Lee antes, en este orden:**
> 1. `CLAUDE.md` (reglas §1–§5; ahorro de tokens §2; entorno Windows §4);
> 2. `docs/plan/PROTOCOLO_MAESTRO.md` §0–§4;
> 3. `docs/plan/ERRORES_ENTRE_PERSONAS.md` completo.
>
> Este prompt no sustituye a esos documentos: los aplica.

---

## 1. Punto de partida (compruébalo, no lo supongas)

- `docs/plan/ERRORES_ENTRE_PERSONAS.md` tiene un catálogo **E-101…E-1006** y una sección de verificación con estados confirmados y casos nuevos. Cada fila tiene:
  - ID;
  - qué pasa;
  - causa;
  - estado "Hoy" (✅ cubierto, 🟡 parcial, ❌ no cubierto, ❓ a verificar);
  - mejor respuesta.
- **Comprueba con `git log` y `git status`** si el parche `ledger-chat-pr-completo.patch` (F1–F5, E-401) está aplicado en tu rama. Si no lo está, dilo y trabaja sobre lo que haya.
- **Prioridades ya identificadas:** E-401, E-404, E-501/E-502, E-703, E-704, E-105, E-412, E-110. Empieza por las que no estén cerradas con evidencia.

## 2. Reglas (además de `CLAUDE.md` y del protocolo)

1. **Evidencia o nada.** Un estado ✅ exige archivo y línea, más un test que pase o la salida de un comando. Sin evidencia: ❓. Nunca des nada por cubierto porque "debería".
2. **No inventes código, rutas ni mensajes.** Cita lo que existe; si algo no existe, dilo.
3. **Dinero real:** ninguna transacción en Aztec Alpha sin aprobación del operador. Reproduce con tests, la red simulada o el sandbox.
4. **Intocable sin propuesta aprobada:** derivación de cuentas (`keys.ts`, `passkey.ts`), topes de la beta, `CUSDC_GATES`, exits-only, G7, `ETHEREUM_ACCESS_UNTIL`, ZKPassport en el servidor, textos legales (OD-8). Ahí entregas propuesta, no código.
5. **Ahorro de tokens** (`CLAUDE.md` §2): localiza con `git grep -n` antes de leer; lee por tramos de ≤150 líneas; filtra la salida de los tests.
6. **Textos de la interfaz:** al catálogo de errores, en los 5 idiomas (en, es, ru, de, zh), y que pasen `npm run check:copy`. Sin jerga ("nullifier", "PXE", "note") delante del usuario.

## 3. Método

### 3.1 Verificar lo que ya existe

Para cada fila del catálogo:

- localiza el código que la decide;
- confirma o corrige "Hoy", con archivo:línea y el test;
- busca variantes: otra superficie (chat, panel de la wallet, QR, `/wallet` con acceso por wallet de Ethereum), otro dispositivo, otro token, la red de pruebas frente a Alpha.

### 3.2 Modelar el pago como dos máquinas de estado acopladas

Así se descubren los casos que nadie ha escrito.

- **Estados de A:**
  - sin cuenta;
  - cuenta sin Fee Juice;
  - preparando;
  - probando;
  - enviado (pendiente);
  - incluido;
  - fallido (motivo);
  - desconocido (pestaña cerrada o sin red).
- **Estados de B:**
  - sin buzón XMTP;
  - sin wallet abierta;
  - remitente desconocido;
  - sincronizando;
  - nota encontrada;
  - visto en el saldo;
  - visto en Activity;
  - tarjeta incluida o recibida;
  - solicitud marcada como pagada.
- **Recorre el producto A × B, más el estado del chat** (mensaje enviado, no enviado, no renderizado, en otro dispositivo) y los eventos que lo cambian: red, tiempo, cerrar o suspender la pestaña, otro dispositivo, una actualización desplegada, el corte del 31-12-2026.
- **Cada combinación** en la que una persona crea una cosa y la otra otra distinta, o en la que el dinero o el mensaje pueden perderse, atascarse o duplicarse, es un caso del catálogo.

### 3.3 Recorrer capas y superficies

UI y textos, lógica de negocio, almacenamiento local (`localStorage`, OPFS), sincronización del PXE, red y relay, Fee Juice y comisiones privadas, cUSDC y la beta, QR, passkeys y recuperación, contactos y G7, notificaciones, varias pestañas y varios dispositivos, sin conexión, concurrencia, reloj del dispositivo, precisión de importes, idiomas, accesibilidad, comunidades (comprueba si permiten pagos), Oxide (piloto), y escala (10, 100 y 1.000 contactos; 100 frente a 10.000 usuarios).

### 3.4 Personas y engaños

Suplantación por nombre, @username liberado y reutilizado, solicitudes falsas, "págame primero", pago fuera del chat, pérdida de dispositivo, passkey borrada, revocada o sin sincronizar, navegador sin PRF, wallet de Ethereum distinta de la que creó la cuenta.

## 4. Formato de cada fila nueva o corregida

| Campo | Contenido |
|---|---|
| ID | Continúa la numeración del bloque; una variante lleva sufijo (E-401b) |
| Qué pasa | Lo que vive la persona, en una frase |
| Causa | Técnica y precisa, con archivo:línea |
| Hoy | ✅/🟡/❌/❓, con la evidencia (test o comando) |
| Impacto | P0 (dinero perdido o atascado, o bloquea a dos personas), P1 (fricción alta o soporte), P2 (molestia), P3 (raro) |
| Mejor respuesta | Prevenir, reparar solo o un toque; en el momento justo; sin jerga |
| Propuesta | Cambio concreto: archivo, función y test. "Propuesta para el operador" si toca reglas intocables |

**Prioridad** = frecuencia esperada × gravedad × número de personas afectadas. Explica la puntuación de los diez primeros.

## 5. Implementación

- Arregla tú los P0 y P1 de ingeniería pura: test rojo → arreglo → test verde → `npm run test:run`, tipos y lint.
- Commits pequeños, uno por caso.
- Todo mensaje nuevo pasa por el catálogo único de errores (si aún no existe `lib/errors/catalog.ts`, créalo integrándolo con `humanError` sin cambiar los textos que ya pasan `check:copy`).
- Lo que toque dinero real, identidad o la derivación de cuentas: propuesta en el documento y nada de código.

## 6. Entregables

1. **`docs/plan/ERRORES_ENTRE_PERSONAS.md` actualizado:**
   - filas verificadas con evidencia;
   - filas nuevas;
   - sección "Próximos 15", ordenada por prioridad, con su puntuación.
2. **Informe** en `docs/audit/ERRORES_ENTRE_PERSONAS_<fecha>.md` con:
   - qué se verificó y cómo;
   - qué se arregló (commit y test);
   - qué quedó en propuesta;
   - qué no se pudo verificar y por qué.
3. **Verificación** `PROTOCOLO_MAESTRO.md` §8 antes de proponer el PR. Borrador de PR sin abrirlo.
4. **Resumen en el chat** de un máximo de 10 líneas: los 5 cambios que más facilitan la vida a dos personas y los 3 riesgos mayores que quedan.

## 7. Cuándo parar y preguntar

- Una corrección exige tocar algo de §2.4.
- Una verificación necesita dinero real.
- Dos fuentes de verdad se contradicen. Ejemplo ya resuelto (E-112): `docs/PERSONHOOD.md` decía que la entrada con wallet de Ethereum solo abría `/wallet`, mientras el código la abre a toda la app hasta el 31-12-2026 por decisión del 8-dic.
- Un test que fallaba antes sigue fallando sin relación con tu cambio: anótalo y sigue.
