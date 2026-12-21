# Correcciones Técnicas para Diapositivas y Conferencias

> **Documento de Auditoría y Alineación Técnica**
> **Fecha:** Actualizado 21 diciembre 2026 (alineado con aviso EF BN254 del 6-dic-2026) | **Versión:** 2.1

---

## 1. UltraHonk (Aztec) vs Afirmaciones Antiguas
- **Afirmación anterior incorrecta:** "UltraHonk es un sistema de pruebas postcuántico que garantiza anonimato eterno contra computadoras cuánticas."
- **Realidad técnica comprobada (actualizada tras el 6-dic-2026):** UltraHonk (implementado en Barretenberg / Aztec) utiliza compromisos de polinomios sobre la curva **BN254**. **No es postcuántico.** Además, el **6 de diciembre de 2026**, Justin Drake y Antonio Sanso (Ethereum Foundation) recomendaron tratar BN254 como **insegura incluso frente a atacantes clásicos** (`https://blog.ethereum.org/2026/12/06/bn254-security-warning`), sin nombrar ataque ni nivel de bits concreto.
- **Corrección en transparencias:** Explicar que UltraHonk ejecuta pruebas client-side en WebAssembly y que BN254 debe presentarse como **dependencia clásica debilitada**, no como "128 bits seguros". Detalle capa por capa: `/docs/bn254` (`lib/security/bn254.ts`). En Aztec, Oxide (open-source desde el 6-dic-2026) añade una segunda comprobación mediante enclave AWS Nitro para fondos puenteados por Oxide (en Ledger Chat: piloto `spike` desactivado para el público general).

---

## 2. Criptografía Postcuántica (ML-KEM y XMTP MLS)
- **Afirmación anterior incorrecta:** "Toda la mensajería es 100% postcuántica y resiste ataques cuánticos en todos sus niveles."
- **Realidad técnica comprobada:** XMTP v3 implementa Messaging Layer Security (MLS, RFC 9420). Las claves de bienvenida (Welcome messages) y el acuerdo inicial pueden encapsularse con ML-KEM (Kyber-768, FIPS 203), pero el intercambio de claves efímero y las firmas de identidad de cartera siguen empleando ECDSA (secp256k1) y Ed25519/X25519.
- **Corrección en transparencias:** Especificar con exactitud el modelo híbrido:
  1. Identidad: Clásica basada en ECDSA (Ethereum Wallet).
  2. Protocolo de Grupo: MLS híbrido (ML-KEM-768 para bienvenida postcuántica + doble trinquete clásico).
  3. Cero afirmaciones no fundamentadas sobre postcuántico generalizado.

---

## 3. Escala y Métricas de Rendimiento
- **Afirmación anterior incorrecta:** "Soporta 8.000 millones de humanos simultáneos en una arquitectura sin servidores."
- **Realidad técnica comprobada:** No hay informe de ejecución real de 50.000 clientes concurrentes archivado en el repositorio (el escenario k6 `B5` sigue especificado para staging, **no verificado** en producción). El límite de miembros en grupos MLS y la capacidad por réplica deben citarse solo con medición real enlazada.
- **Corrección en transparencias:** No citar `p95 < 300ms a 50.000 clientes` ni `400 miembros MLS` como resultados medidos hasta archivar la evidencia real de staging (`docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md`, `B5`). Etiquetarlos siempre como **objetivo de ingeniería / no verificado**.
