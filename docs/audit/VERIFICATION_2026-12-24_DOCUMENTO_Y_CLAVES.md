# Documento propio y claves que no dependen de una sola curva, 24-12-2026

Rama `claude/doc-pq-f0-q5`, sobre `dc28777`. Plan: `docs/plan/PROMPT_DOCUMENTO_SIN_BN254_2026-12-24.md`. No es una auditoría: `audit` sigue en `null`.

## Qué cambia al fusionar

| Pieza | Al fusionar | Para encenderla |
|---|---|---|
| Añadir un dispositivo y vincular un ordenador, sellados con X-Wing y P-256 | **Activa.** Un interruptor sería una vuelta atrás al formato débil | Nada |
| Inventario de curvas y aviso en `/docs` | **Activo** | Nada |
| Verificador de documentos | Apagado: las rutas responden 404 | `PERSONHOOD_CHIP`, lista de países, `DOCUMENT_SEAL_KEY`, app que lea el chip, D1 a D7 |
| Segunda firma al entrar (ML-DSA-65) | Apagada: no se ofrece, no se lee, no se guarda | `PQ_SIGNIN`, ADR 009 |
| Raíz v2 de la wallet privada | Sin conectar | ADR 009 y D8 |
| Claves poscuánticas del servidor | Sin conectar | Raíz hecha por el operador fuera de línea |

Dos tablas nuevas, `PersonhoodChipCheck` y `AccountSignInKey`. Ninguna existente cambia.

## Qué se comprobó

- **Todos los tests:** 7.187 pasan. Los dos que esperaban al operador ya no fallan: ver «Decide el operador».
- **Tipos y estilo:** los mismos 336 avisos de TypeScript que `main` en este entorno, donde falta el cliente de Prisma. ESLint: 0 errores. `npm audit`: 0.
- **Compilación de producción:** termina, y contra ese servidor se probó de principio a fin, con un país, un chip y una base de datos inventados: entrar con las dos firmas; ser rechazado con una; un documento correcto (unos 100 ms); una copia sin chip; una segunda cuenta con el mismo documento; y el modo `shadow`, que no concede nada. Los datos del documento no aparecen ni en el log ni en lo guardado.
- **Navegador:** Chromium 159, dos ventanas: vincular, añadir un dispositivo, cambiar la clave por el camino (rechazado) y la segunda firma, en 20 a 35 ms cada paso.
- **Quitar cada defensa una vez:** se quitaron unas 100, una a una. Los tests notaron casi todas a la primera. Una docena no: se escribió la prueba que faltaba y ahora se notan todas, salvo una que repite otra (el identificador de clave en `lib/document/reading.ts`).
- **Contra otras implementaciones:** el identificador antiguo, contra las funciones de ZKPassport; los documentos, contra los que hace OpenSSL y los ejemplos de ICAO 9303; ML-DSA-65, contra los vectores ACVP del NIST; ML-DSA-65 y 87 y SLH-DSA, contra OpenSSL en los dos sentidos; la raíz v2, contra un cálculo aparte en Python.
- **Migraciones:** las dos nuevas, en un PostgreSQL real, dos veces seguidas. La transacción que escribe las dos huellas no deja nada a medias.

## Lo que se encontró por el camino

- ZKPassport lee el año de nacimiento de quien nació entre 1927 y 1936 como 2027 a 2036: hoy no pueden verificarse.
- Una firma sobre una curva tiene una gemela válida. El identificador de ZKPassport se hace con la firma, así que no basta para impedir una segunda cuenta: por eso hay una huella que solo usa Estado, tipo y número.
- La primera versión de la segunda firma descargaba un archivo aunque estuviera apagada. Si fallaba, nadie entraba. Corregido.

## Decide el operador

1. **Autorizar un importador de X-Wing: hecho.** El operador lo autorizó el 25-12-2026. `"lib/crypto/hybrid-seal.ts"` está en `internalRelease.pq-envelope.importers`, en un commit aparte de #773 (ADR 007).
2. **La tarjeta de identidad: hecho.** El operador ordenó fusionar #774 el 24 y el 25-12-2026. Cambian las palabras cuando el método es un chip. La tarjeta de quien ya está verificado con ZKPassport se dibuja igual, comparada letra por letra en 16 variantes.
3. **D1 a D10** del plan, y los ADR 008 y 009.

## No verificado

- Un pasaporte o un DNI real, y por tanto que las cuentas de hoy se reconozcan con uno. Se confirma en `shadow`: la respuesta debe decir `known: "document"`.
- Un iPhone, un Android y Safari, ni siquiera para vincular y añadir dispositivos, que sí se activan al fusionar.
- La lista de raíces de ningún país real.
- Los documentos que solo prueban su chip con DG14, entre ellos muchos europeos: se rechazan, porque esa comprobación no está escrita.
- Retransmitir a distancia un chip presente: ninguna de las dos autenticaciones lo evita.
- Producción, Railway y Cloudflare.
