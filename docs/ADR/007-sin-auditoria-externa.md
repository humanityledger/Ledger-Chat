# ADR 007: Seguir integrando sin esperar a una auditoría externa

Estado: **decidido por el operador** · Fecha: 17/12/2026, 13:22 (hora de Bucarest) · Clase PROTOCOLO: decisión del operador

## Decisión

En el chat del 17-12-2026 el operador escribió: «no necesitamos auditoría externa porque formamos parte del equipo de Aztec Labs; nosotros mismos damos el aprobado para seguir integrando absolutamente todo lo que falta».

Desde esta fecha, la falta de una auditoría o revisión externa **deja de ser un motivo para no integrar** algo en el código. Eso afecta a:

- la capa post-cuántica de los mensajes (`lib/crypto/pq-envelope`, ML-KEM propio);
- el paso a usuarios de XMTP propio (puerta M6 de `docs/xmtp/SELF_HOSTED_MIGRATION.md`);
- las pruebas de atributos y solvencia;
- los circuitos propios.

## Lo que no cambia

1. **Lo que se dice en público.** `deployments/aztec-mainnet.json` mantiene `"audit": null` y ninguna página dice «auditado» (`CLAUDE.md` §1: solo con un informe firmado por un tercero). Una aprobación interna no es una auditoría y no se presenta como tal.
2. **La afiliación.** `CLAUDE.md` §5 dice que el proyecto no está afiliado a Aztec Labs. Si eso cambia, lo cambia el operador en `CLAUDE.md` y en los textos públicos; un agente no lo afirma.
3. **Los requisitos técnicos.** Sin auditoría, cada pieza sigue necesitando su prueba antes de llegar a los usuarios: vectores oficiales, tests, pruebas con dos instalaciones o en red de pruebas. La decisión quita una espera, no una comprobación.
4. **El valor real.** Ninguna transacción en Aztec Alpha sin la aprobación explícita del operador (importe y destino). Los topes por pago y `CUSDC_GATES` no cambian con esta decisión.

## Primer efecto

El mismo día, X-Wing (`lib/crypto/pq-envelope/xwing.ts`) pasó los tres vectores oficiales del borrador 06 (Apéndice C), así que el bloqueo técnico de la capa post-cuántica queda resuelto. Conectarla a los mensajes es el siguiente paso: será un PR propio, con pruebas de compatibilidad con clientes antiguos.

## Ampliación del 17 de diciembre de 2026: puerta de liberación interna

El operador reiteró por escrito: no se quiere auditoría externa, ni sello de calidad, ni valoración de terceros (tampoco de Aztec Labs).
Donde el código esperaba una auditoría, ahora espera una **puerta de liberación interna** (PLI) del ámbito correspondiente:

- registro: `deployments/aztec-mainnet.json` → `internalRelease`, una entrada por ámbito, añadida por el operador en un commit propio;
- validador fail-closed: `lib/protocol/internal-release.ts`; tests en `test/unit/protocol/internal-release.test.ts`;
- conectada en `lib/protocol/agreement-gate.ts` (ámbito `agreements`), `lib/aztec/agreement-policy.ts` y `components/chat/AgreementComposer.tsx` (ámbito `agreements-cusdc`);
- evidencia mínima por ámbito y plan por fases: `docs/plan/PROMPT_PUERTA_INTERNA_SIN_AUDITORIA.md`.

Sigue sin cambiar lo que dice la sección anterior: `audit: null`, el texto «sin auditoría externa», la aprobación del operador por transacción en Alpha, el guard BN254 del portal y OD-8.

