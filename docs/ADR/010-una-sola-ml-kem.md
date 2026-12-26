# ADR 010: La ML-KEM que corre es la nuestra, y otras dos la vigilan

Estado: **aceptado** (26/12/2026). No cambia ningún formato ni ninguna clave.

## Contexto

`lib/crypto/ml-kem/ml-kem-768.ts` está escrita aquí a partir de FIPS 203. Su cabecera decía que nada la usaba y que no protegía datos. Dejó de ser verdad el 24 de diciembre: por X-Wing, participa al añadir un dispositivo y al vincular un ordenador (`lib/crypto/hybrid-seal.ts`). Lo mismo decían `docs/AUDIT_SCOPE.md`, `docs/audit/START_HERE.md` y la tabla de riesgos.

La pregunta era si debía correr una publicada, `@noble/post-quantum`, que ya es dependencia. Se partía de que una publicada está revisada. Se comprobó, y no es así.

## Lo medido

| | La nuestra | `@noble/post-quantum` 0.7.1 |
|---|---|---|
| 10.000 semillas al azar: claves, textos cifrados y secretos, con el texto intacto y con un bit cambiado | iguales byte a byte | iguales byte a byte |
| Auditoría externa | ninguna | ninguna: «has not been independently audited yet», en su README. Revisada por sus autores en la 0.6.1 |
| Vectores de NIST (ACVP) y de OpenSSL | pasa, en cada ejecución de los tests | los pasa en su proyecto |
| Al comprimir un valor secreto | multiplica por una constante | divide entre q, y el tiempo de una división puede depender del dato (el caso de KyberSlash) |
| Al rechazar un texto alterado | elige la clave con una máscara | elige con una condición |
| Lo que añade a la página, comprimido | 3,9 KB | 6,7 KB |

Ningún motor de JavaScript promete tiempo constante: las dos filas de en medio son una ventaja, no una garantía.

## Decisión

1. **Sigue corriendo la nuestra**, y solo ella. Cambiarla no traería una revisión externa y sí dos operaciones que dependen del secreto.
2. **Nunca va sola.** En cada uso hay además X25519 y P-256: tienen que caer las tres.
3. **Otras dos la vigilan.** La publicada, con claves nuevas en cada ejecución de los tests (`test/unit/crypto/second-opinion.test.ts`). OpenSSL y la publicada, cada semana y con 2.000 claves (`scripts/security/pq-reverify.mjs`).
4. **El cambio es una línea.** X-Wing recibe la ML-KEM desde fuera (`lib/crypto/pq-envelope/runtime.ts`). Los formatos son los mismos, así que nada guardado deja de abrirse.

## Cuándo se revisa

- Cuando `@noble/post-quantum` tenga una auditoría externa.
- Cuando los navegadores traigan ML-KEM en WebCrypto: esa pasa delante de las dos.
- Si aparece un fallo en cualquiera de las tres.
