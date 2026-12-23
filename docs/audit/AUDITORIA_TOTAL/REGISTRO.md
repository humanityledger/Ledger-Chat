# Registro de la auditoría total

Auditoría interna. No sustituye a una externa: `"audit"` sigue en `null`.
Programa: `docs/plan/PROMPT_AUDITORIA_TOTAL_2026-12-24.md`. Sesión 1: 23-dic-2026.

**Este repositorio es público.** Un fallo explotable y sin arreglar aparece aquí solo con su número; el detalle lo tiene el operador en privado.

## Fases

| Fase | Estado | Qué falta |
|---|---|---|
| F0 Superficie | En curso | `STRIDE.md`, `ARBOLES.md`, páginas y mensajes de protocolo |
| F1 Urgentes | En curso | AT-000: confirmar el despliegue. AT-001: decisión del operador |
| F2 Identidad y rutas privilegiadas | En curso | IDOR ruta por ruta, unificar extractores, redirecciones |
| F3 Entrada, render y cliente | En curso | Subidas, CSP, service worker, almacenamiento local |
| F4 Criptografía | Sin empezar | |
| F5 XMTP propio | En curso | Cliente SDK 8, pruebas con dos instalaciones, plan de corte |
| F6 Dinero y webhooks | En curso | Topes de cUSDC, retirada de webhooks antiguos |
| F7 Abuso | En curso | Memoria de Redis, SSE, páginas caras |
| F8 Infraestructura y CI | En curso | Servicios de Railway, copias de seguridad, DNS |
| F9 a F15 | Sin empezar | |
| Pasada 2 | Sin empezar | |

## Hallazgos

| ID | Fase | Gravedad | Qué | Quién puede explotarlo | Estado | PR | Test |
|---|---|---|---|---|---|---|---|
| AT-000 | F1 | Alto | Backend XMTP de fly.io sin autenticación. Se apagó dos veces | Cualquiera en Internet | Fusionado. **Falta confirmar el despliegue** | #678, #686 | `xmtp/self-hosted.test.ts` |
| AT-001 | F1 | En privado | Secretos | En privado | Espera al operador | | |
| AT-002 | F2 | Alto | La renovación de la sesión quitaba la marca de ordenador vinculado | Quien consiga que vincules su ordenador | Fusionado | #689 | `security/linked-session-escalation.test.ts` |
| AT-003 | F2 | Alto con HS256 | Los pases firmados servían como sesión | Igual que AT-002 | Fusionado | #689 | El mismo |
| AT-004 | F2 | Medio | Borrar la cuenta no cerraba los demás dispositivos | Quien tenga otro dispositivo de la cuenta | Fusionado | #689 | El mismo |
| AT-005 | F2 | Bajo | Cuatro rutas no miraban la revocación | Quien tenga un token revocado | Fusionado | #689 | El mismo |
| AT-006 | F6 | Medio | El tope diario de regalos gratis se saltaba con peticiones a la vez | Persona con cuenta | PR abierto | #695 | `gifts/free.test.ts` |
| AT-007 | F8 | Medio | 16 vulnerabilidades altas de npm, de dos paquetes | Depende del paquete | PR abierto | #693 | |
| AT-008 | F7 | Medio | Ledger Relay contaba el límite por una cabecera del cliente | Anónimo | PR abierto | #695 | `relay/test/cases.mjs` |
| AT-009 | F7 | Bajo | Ofertas de llamada en espera sin tope común de memoria | Anónimo | PR abierto | #695 | El mismo |
| AT-010 | F7 | Por comprobar | Si hay un CDN delante, los límites por IP de la app cuentan nodos y no personas | | Espera un dato del operador | | |
| AT-011 | F3 | Alto | Un mensaje podía bloquear el chat | Quien pueda escribirte | PR abierto | #697 | `security/hostile-messages.test.ts` |
| AT-012 | F8 | Bajo | Cuatro workflows sin `permissions:` | Una Action comprometida | PR del registro | | |
| AT-013 | F8 | Medio | Los administradores pueden subir a `main` sin PR ni checks, y fly.io y Railway despliegan solos | Una cuenta de administrador comprometida | Espera al operador | | |
| AT-014 | F2 | Decisión | Un ordenador vinculado puede borrar la cuenta entera | Quien use ese ordenador | Espera al operador | | |
| AT-015 | F3 | Bajo | `POST /api/security/csp-report` contesta siempre 400: un 204 no admite cuerpo | Nadie | Confirmado, sin arreglar | | |

Estados: confirmado · PR abierto · fusionado · desplegado · verificado en producción · descartado · aceptado por el operador.

## Campañas

| Campaña | Resultado |
|---|---|
| C1 QR robado y dispositivo vinculado | Llegaba al final (AT-002, AT-003). Rota en `session-heal` y en `isSessionPayload` |
| C2 Contacto malicioso | El chat se bloqueaba (AT-011). Los lectores de mensajes no fallan con 4.000 mensajes hostiles cada uno. Falta probarlo en la burbuja |
| C5 Backend XMTP abierto | Abierto hasta que se despliegue #686 |
| C6 Webhook falsificado | Rota: los cinco webhooks exigen firma y fallan cerrado |
| C8 Carreras | Los regalos caían (AT-006). El canje de la beta aguanta: cada código se marca una sola vez en la base de datos |
| C9 PR malicioso | Rota: no hay `pull_request_target` y las Actions van fijadas por SHA. Excepción obligada: el generador SLSA, que exige etiqueta |
| C4, C7, C10 a C15 | Sin empezar |

## Revisado sin hallazgos en la sesión 1
- Inicio de sesión con cartera (`/api/siwe/verify`): nonce de un solo uso, dominio, caducidad y carteras de contrato.
- Las cuatro rutas `admin`, las once `operator` y las cuatro `internal`: identidad comprobada y secretos comparados en tiempo constante.
- PIN del enclave y su recuperación por correo: intentos contados antes de comparar.
- CSRF en `middleware.ts`.
- Señalización de llamadas: no se puede tomar el identificador de otro sin su token.
- La historia completa del repositorio, con gitleaks: 3.329 commits.
