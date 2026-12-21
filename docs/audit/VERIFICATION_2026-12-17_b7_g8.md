# Verificación B7 — circuito G8 fijado (17-dic-2026)

**Rama:** `claude/b7-g8-pin`, sobre #591.

## Hallazgo corregido

`lib/g8/verifier.ts` usaba la API de bb.js de forma incorrecta: pasaba la clave de verificación al constructor de `UltraHonkVerifierBackend` y llamaba a `verifyProof` sin `verificationKey`. En `@aztec-foundation/bb.js` 6.0.0 el constructor recibe una instancia de `Barretenberg` y la clave viaja con la prueba. Con el circuito fijado, **toda prueba honesta habría sido rechazada**. Ahora:

- se crea y se destruye una instancia de `Barretenberg` por verificación;
- la clave es siempre la fijada en el servidor, nunca la del que prueba;
- las siete entradas públicas van en el orden del circuito, como elementos de 32 bytes.

## Fijado

- `scripts/g8/pin-circuit.mjs` calcula, con `@aztec-foundation/bb.js` (el mismo paquete que verifica), la clave UltraHonk del artefacto que compila nargo, y escribe `lib/g8/circuit-pin.json`.
- El workflow «G8 admission circuit»:
  - en ramas `claude/**`, compila, fija y hace commit del pin en la rama;
  - en `main` y en los PR, comprueba que el pin coincide con el circuito compilado.
- Mientras `circuit-pin.json` esté vacío, `G8_CIRCUIT` es `null` y toda prueba se rechaza con `circuit-not-pinned` (fail-closed).

## Pruebas

| Suite | Resultado |
|---|---|
| `test/unit/g8/g8-verifier-pin.test.ts` (nuevo) | 4: lee el pin; entrega a bb.js la clave fijada y las 7 entradas en orden como campos de 32 bytes; una prueba rechazada consume el nonce; un pin mal formado no fija nada |
| `test/unit/g8` completo | 61 en verde |

## Pendiente

- **(c)** El pin real lo escribe la CI tras este push. Cuando llegue, se añade la entrada `internalRelease["g8-admission"]` en un commit aparte.
- **(c)** Una prueba honesta generada con el circuito y verificada de extremo a extremo. Necesita testigos válidos (`Prover.toml` derivado de `lib/g8/hash.ts`); se hará como paso de CI en el siguiente PR de G8.
