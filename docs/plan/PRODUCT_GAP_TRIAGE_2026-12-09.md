# Triage de la lista de 100 huecos: qué entra ahora y qué no

9 de diciembre de 2026. Cada punto de la lista del operador se ha contrastado con `main` en `c2b4c38` (merge de #482). Donde este documento y `docs/audit/START_HERE.md` discrepen sobre el estado de la red, manda START_HERE.

## Veredicto

1. La lista describe un proyecto más verde de lo que es el repositorio. Unos 30 puntos ya están hechos o casi (rate limiting, status page, búsqueda, private fees escritas, passkeys, cifrado de adjuntos, versión mínima de cliente desde hoy). Otros 15 están en código y apagados a la espera de una persona, unos fondos o un dispositivo.
2. Solo unos 12 puntos se pueden cerrar hoy solo con código. El resto depende del operador (variables, fondos, dos personas, dispositivos), de terceros (auditor, abogado, Apple/Google, aseguradora) o de Aztec y XMTP.
3. El riesgo más grave **no está en la lista**: la red de XMTP Labs, que transporta todos los mensajes directos, cierra a principios de 2027 (anuncio del 22 oct 2026). La migración propia está en M1–M2 de M0–M7 y el SDK 8 sigue en release candidate. La apertura mundial del 1 de enero de 2027 coincide con ese cierre.
4. Varios puntos de la lista chocan entre sí. Con el backend XMTP propio, la interoperabilidad con otros clientes (punto 112) desaparece, porque las redes autoalojadas no se interconectan. «CI/CD con gates» (78) choca con desplegar a `main` sin esperar a los checks.
5. Ningún punto convierte esto en un «producto final» sin auditoría externa (1–3, 8) y sin meses de uso real (115). Eso no se acelera con código.

## Clases

| Clase | Significa |
|---|---|
| **A** | Integrable ahora con código, sin nadie más |
| **B** | Integrable ahora, pero necesita al operador: una variable, fondos, un dispositivo físico o una segunda persona |
| **C** | Bloqueado por un tercero: auditor, abogado, tienda de apps, aseguradora, dinero |
| **D** | Depende de Aztec o de XMTP |
| **E** | No aplica tal como está escrito, o ya está hecho |

Estado: **Hecho**, **Parcial** (existe en código, apagado o sin probar de verdad) o **Falta**.

## 1. Seguridad y auditorías

| # | Punto | Estado real | Clase | Siguiente paso |
|---|---|---|---|---|
| 1 | Auditoría externa de los contratos aztec-nr | Falta. `"audit": null`; ningún auditor contratado (START_HERE, 8 dic) | C | Contratar. El paquete para el revisor ya existe: `docs/audit/EXTERNAL_REVIEW_PACKAGE.md` |
| 2 | Auditoría del cliente (wallet, PXE) | Falta. RISK-04 abierto | C | Mismo paquete, ámbito P1 de START_HERE §2 |
| 3 | Auditoría del servidor | Falta | C | Incluir `app/api/alpha/*`, `lib/beta/*`, auth |
| 4 | Auditoría XMTP + Aztec (G7) | Falta. Spec en `docs/aztec/G7_BINDING_SPEC.md` | C | Pedir feedback a Aztec Labs (START_HERE §6) |
| 5 | Revisión formal de riesgos residuales | Parcial. Registro vivo `docs/security/RESIDUAL_RISKS_2026-12-04.md` | A | Fila STALE-TAB añadida en este PR (cerrada por el suelo de versión) |
| 6 | Bug bounty con recompensas reales | Parcial. `docs/BUG_BOUNTY.md`, `security.txt` válido hasta 2027; sin dinero | C | Decidir presupuesto. Sin auditoría previa, un bounty paga lo que una auditoría encontraría más barato |
| 7 | Programa de recompensas continuo | Falta | C | Después del 6 |
| 8 | Segunda auditoría independiente | Falta | C | Después del 1 |
| 9 | Auditoría de infraestructura y CI/CD | Parcial. Actions fijadas por SHA, SLSA real, `npm ci --ignore-scripts` | C | La auditoría; en código queda el digest de la imagen Docker (B, necesita acceso al registro) |
| 10 | Auditoría de dependencias críticas | Parcial. `npm audit` con highs (prisma, effect, next) | A* | *Necesita red para `npm install`; este entorno no la tiene. Siguiente sesión con red |
| 11 | Passkeys y recuperación | Parcial. PRF, dispositivos enlazados, dominio de respaldo (apagado). Nunca probado en un dispositivo real (PASSKEY-DEVICE) | B | Una sesión física iPhone + Android (H6 del EXECUTION_LEDGER) |
| 12 | Pentest de frontend y pagos | Falta | C | — |
| 13 | DoS en el cliente | Parcial. Límites de RAM medidos, LRU acotados, frameBudget | A | Medir en móvil de gama baja (B) |
| 14 | Límites y caps que no se puedan saltar | Hecho en servidor y en bytecode (OD-2). Gate de beta comprobado en servidor antes de cada pago | E | — |
| 15 | Fees y PrivateFPC | Parcial. Escrito, apagado, sin fallback silencioso (A-9; el registro de riesgos ya lo marca cerrado en código) | B+C | Prueba en preview con fondos (`docs/PRIVATE_FEES.md` §3) y revisión externa |

## 2. Pruebas con usuarios reales

| # | Punto | Estado real | Clase | Siguiente paso |
|---|---|---|---|---|
| 16 | Pagos entre dos personas distintas (R8) | Falta | B | `docs/alpha/R8_SESSION.md`; nada externo lo bloquea |
| 17 | Binding G7 entre dos usuarios | Falta (G7-R8) | B | Misma sesión que el 16 |
| 18 | Escrow y streams entre dos usuarios | Solo testnet; rechazados en Alpha mientras `audit` sea null | B (testnet) / C (Alpha) | Hacerlo en testnet ya |
| 19 | Recuperación en dispositivos reales | Falta | B | Sesión física |
| 20 | Llamadas con TURN entre redes restrictivas | Parcial. TURN de Cloudflare, Ledger Relay propio | B | Prueba con 4G + wifi corporativa |
| 21 | Stress test con más de 100 usuarios | Parcial. Evidencia k6 v2 preparada (B5), sin ejecutar en staging | B | Staging de pago + k6 |
| 22 | Pérdida de dispositivo y recuperación de fondos | Falta | B | Con el 19 |
| 23 | Onboarding sin asistencia | Falta | B | Cinco personas ajenas, grabado |
| 24 | Pagos recibidos como actividad | Parcial. Con cUSDC el cobro no se lista y las solicitudes quedan «announced» (CUSDC-RECV) | A | Siguiente PR de código: listar las notas recibidas de AIP-20 |
| 25 | Edge cases (red inestable, wallet desconectada) | Parcial. Fail-closed en red cambiada, artefacto sin pin y límites ilegibles | A | Añadir casos de corte a mitad de prueba |

## 3. Features core

| # | Punto | Estado real | Clase | Siguiente paso |
|---|---|---|---|---|
| 26 | Escrow en Aztec Alpha | Escrito, 28 TXE; rechazado en Alpha mientras `audit` sea null | C | Auditoría (P-02, OD-1) |
| 27 | Payment streams en Alpha | Ídem, 36 TXE | C | Ídem |
| 28 | Portal Ethereum desplegado y auditado | Escrito, 36 casos Hardhat; sin desplegar (OD-1, ola 2) | C | Revisión externa, Safe 2-de-3 (OD-6) |
| 29 | Deposit/withdraw por el portal | Parcial. Oxide en piloto: depósito y retirada reales el 7 dic | B+D | Oxide depende de un enclave de terceros: decidir si es camino o puente temporal |
| 30 | Private fees | Ver 15 | B | — |
| 31 | Varios stablecoins | Parcial. cUSDC (beta), DAI vía Oxide (piloto) | B+D | Cada token nuevo necesita su pin de clase y su cap |
| 32 | Solicitudes de pago fiables | Parcial (ver 24) | A | — |
| 33 | Historial completo y sincronizado | Parcial. Por dispositivo; el PXE es local | D | Multi-dispositivo depende de reconstruir el PXE en cada uno |
| 34 | Migrar comunidades antiguas a MLS | Parcial. Antiguas en solo lectura, re-creación en MLS opcional; posts viejos legibles por el servidor (LEGACY-PLAINTEXT) | B | Decisión irreversible del operador: exportar y borrar |
| 35 | Invitaciones y salida de beta cerrada | Parcial. Acceso con wallet de Ethereum abierto hasta el 31 dic | B | Decisión de producto, ligada al 99 |
| 36 | Contactos verdaderamente privados | Parcial. El servidor conoce el registro de usernames | D | M4 de la migración XMTP (handles) |
| 37 | Archivos grandes | Parcial. Cifrado en el navegador, R2 solo con cifrado | A | Subida por trozos y reanudable |
| 38 | Push fiables en todos los dispositivos | Parcial. Web Push detrás de VAPID; iOS solo con PWA instalada | B | Fijar claves VAPID; nativo en 41–42 |
| 39 | Modo offline | Parcial. Service worker network-first, IndexedDB | A | Cola de salida visible |
| 40 | Sincronización multi-dispositivo | Parcial. Enlace por QR, instalaciones XMTP (máx. 10) | B | Prueba física |

## 4. Apps nativas

| # | Punto | Estado real | Clase | Siguiente paso |
|---|---|---|---|---|
| 41 | iOS en App Store | Falta. `@capacitor/*` en dependencias, sin carpeta `ios/` | C | Cuenta de Apple Developer de la S.L.; la revisión de Apple para pagos cripto es larga |
| 42 | Android en Google Play | Falta. Sin carpeta `android/` | C | Ídem en Google |
| 43 | Apps firmadas y verificadas | Falta | C | Con 41–42 |
| 44 | Deep links y universal links | Parcial. `/connect#link=…` y enlace a MetaMask; sin `apple-app-site-association` ni `assetlinks.json` | C | Solo tienen sentido con 41–42 |
| 45 | Notificaciones nativas | Falta | C | Con 41–42 y M5 de XMTP |
| 46 | Compartir del sistema | **Hecho hoy.** Ledger Chat aparece en el menú Compartir de la PWA instalada; el service worker guarda lo compartido en el dispositivo y nunca llega al servidor; nada se envía solo | E | Probar en Android con la PWA instalada (B). iOS no soporta share targets en PWAs |
| 47 | Hardware wallets | Parcial. El inicio de sesión acepta cualquier wallet EVM, también por MetaMask + Ledger; las claves de Aztec se derivan en el navegador | D | Aztec no tiene soporte de hardware wallet. No prometerlo |
| 48 | Desktop nativo | Falta (`docs/electron/security.md`, sin app) | E | La PWA instalable cubre el caso |

## 5. UX y producto

| # | Punto | Estado real | Clase | Siguiente paso |
|---|---|---|---|---|
| 49 | Onboarding para no técnicos | Parcial | B | Depende del 23 |
| 50 | Riesgos y limitaciones explicados | Hecho. `lib/privacy/disclosure.ts` antes de cada pago, `/docs/bn254`, `/status` | E | — |
| 51 | Recuperación simple y segura | Parcial (ver 11) | B | — |
| 52 | Errores y estados de carga | Parcial. `humanError` traduce cada fallo a «qué pasó y si se envió algo» | A | — |
| 53 | Pendiente o confirmado visible | Parcial (ver 24) | A | — |
| 54 | Búsqueda de mensajes | Hecho. `InChatSearch`, `LedgerChatSearchModal` | E | — |
| 55 | Fijados y archivos de nivel competitivo | Parcial | A | — |
| 56 | Temas | Hecho, por decisión: blanco con selector claro/oscuro | E | — |
| 57 | Accesibilidad real | Parcial. Lighthouse en rojo (no requerido) | A | Hacer verde el job de Lighthouse |
| 58 | Idiomas completos con páginas legales | Parcial. Cinco idiomas, ru/de/zh traducidos por máquina; legales solo en inglés | B+C | Revisión nativa; legales por OD-8 con el abogado |
| 59 | Tutoriales in-app | Falta | A | — |
| 60 | Primer pago guiado | Parcial. Consentimiento de beta, aviso de fee, huella | A | — |

## 6. Escalabilidad e infraestructura

| # | Punto | Estado real | Clase | Siguiente paso |
|---|---|---|---|---|
| 61 | Miles de usuarios concurrentes | Parcial. 1 réplica; CPU media 0,005 vCPU (27 nov) | B | Réplicas ≥2, `DATABASE_URL_UNPOOLED` (pendiente desde el 27 nov) |
| 62 | Monitoreo y alertas | Parcial. `/api/status/alpha`, alertas `personhood_spike`, workflows diarios | B | Conectar las alertas a un canal que alguien lea |
| 63 | Backups y DR | Parcial. Procedimiento mensual en `docs/ops/alerts.md` (copias de Railway, restaurar aparte, anotar en `docs/ops/restore-log.md`); nunca ensayado | B | Primer ensayo de restauración |
| 64 | Plan de respuesta a incidentes | Hecho, con partes de diseño. `docs/INCIDENT_RESPONSE.md`, `docs/alpha/INCIDENT.md`, `AZTEC_VALUE_MODE` | E | Ampliado hoy con el suelo de versión |
| 65 | Rate limiting y anti-abuso | Hecho. `lib/security/rateLimiter.ts`, `getClientIP`; ya no quedan lecturas directas de `x-forwarded-for` fuera del helper y del middleware | E | — |
| 66 | Escalar señalización de llamadas | Parcial. Ledger Relay propio (helm, docker) | B | Desplegar con réplicas |
| 67 | Costes sostenibles | Falta | C | Modelo de negocio (88) |
| 68 | CI/CD con gates de seguridad | Parcial. 4 checks requeridos en verde; `npm audit` y Lighthouse en rojo | A+B | Conflicto: desplegar a `main` sin esperar checks anula el gate |
| 69 | Observabilidad del cliente sin romper privacidad | Hecho, por diseño: sin telemetría de cliente | E | — |
| 70 | Versionado y actualizaciones forzadas | **Hecho hoy para el camino del valor** (abajo) | A | — |

## 7. Privacidad avanzada

| # | Punto | Estado real | Clase | Siguiente paso |
|---|---|---|---|---|
| 71 | Análisis de tráfico | Aceptado y declarado (RISK-03) | D | — |
| 72 | Privacidad granular | Parcial | A | — |
| 73 | Post-cuántico | Parcial. Híbrido en TLS y en el Welcome de XMTP; ML-KEM-768 propio sin uso hasta revisión; Aztec y ZKPassport en BN254 | D+C | Nada que integrar sin revisión externa |
| 74 | Keyloggers y malware | Fuera del alcance de una app web | E | — |
| 75 | Metadatos que se filtran | Parcial. FEE-PAYER público hasta private fees | B | Ver 15 |
| 76 | Nodos o relays propios | Parcial. Ledger Relay; backend XMTP en M1 | B+D | — |
| 77 | Aislamiento de claves de firma | Parcial. Claves derivadas en el navegador; cuentas firmadas por passkey aplazadas | D | — |

## 8. Legal y negocio

| # | Punto | Estado real | Clase |
|---|---|---|---|
| 78 | Revisión legal profesional | Falta (OD-8, `docs/LEGAL_REVIEW_25NOV.md`) | C |
| 79 | Privacidad y términos sólidos | Falta firma | C |
| 80 | Cumplimiento por jurisdicción | Parcial. Reglas por país en la beta | C |
| 81 | Comisión: sí o no | Decidido: sin comisión (OD-7) | E |
| 82 | Modelo de negocio | Falta | C |
| 83 | Seguro o compensación | Falta (H5) | C |
| 84 | Custodia bien comunicada | Hecho en producto; falta en textos legales | C |
| 85 | Empresa y estructura legal | Falta (H1, S.L.) | C |
| 86 | Sanciones y screening | Parcial | C |

## 9. Soporte y comunidad

| # | Punto | Estado real | Clase |
|---|---|---|---|
| 87 | Soporte real | Falta | C |
| 88 | Base de conocimiento y FAQ | Parcial. `/docs` en cinco idiomas | A |
| 89 | Documentación de usuario final | Parcial | A |
| 90 | Reporte de bugs respondido | Parcial. `SECURITY.md`, advisories de GitHub | B |
| 91 | Comunidad o foro | Falta | B |
| 92 | Status page pública | Hecho. `/status` | E |
| 93 | Comunicación de cambios y riesgos | Hecho. Changelog, `/docs/bn254`, borradores en `docs/outreach/` | E |

## 10. Ecosistema

| # | Punto | Estado real | Clase |
|---|---|---|---|
| 94 | Aztec más maduro | Fuera de nuestro control | D |
| 95 | Estabilidad de Aztec SDK y XMTP | SDK 8 de XMTP en RC; Aztec 6.0.0 | D |
| 96 | Contingencia si Aztec o XMTP fallan | Parcial. XMTP: plan M0–M7; Aztec: `AZTEC_VALUE_MODE`, salidas siempre abiertas | B |
| 97 | Más wallets y bridges | Parcial. Oxide en piloto | D |
| 98 | Interoperabilidad con otros clientes XMTP | **Se pierde** con el backend propio; los adjuntos ya no son compatibles hoy | E |

## 11. Producto final

| # | Punto | Estado real | Clase |
|---|---|---|---|
| 99 | Salir de beta cerrada | Beta cUSDC hasta el 23 feb 2027, máx. 100 miembros | B+C |
| 100 | Confianza demostrable con meses de uso real | Solo el tiempo la da | E |

## Lo que falta en la lista

| Riesgo | Por qué importa | Dónde está |
|---|---|---|
| **Cierre de la red de XMTP Labs (principios de 2027)** | Sin migración, la mensajería deja de funcionar. Todavía no hay cliente SDK 8: `lib/xmtp/backend.ts` dice que nada del cliente lo lee aún. El plan situaba M3–M5 en diciembre | `docs/xmtp/SELF_HOSTED_MIGRATION.md` |
| Apertura del 1 ene 2027 sobre una red que cierra | Cada usuario nuevo de enero tendrá que reconectar a todos sus contactos en M6 | — |
| BN254 (aviso de la EF) | Las pruebas de Aztec y de ZKPassport son clásicas y debilitadas | `lib/security/bn254.ts`, `/docs/bn254` |
| Oxide ve remitente, destinatario e importe | Es un tercero con enclave dentro del camino del dinero | `docs/aztec/OXIDE_INTEGRATION.md` |
| Posts antiguos legibles por el servidor | Decisión irreversible pendiente | LEGACY-PLAINTEXT |
| Base de datos local de XMTP sin cifrar en el SDK 8 | El SDK 8 rechaza `storage.encryptionKey` | SELF_HOSTED_MIGRATION §6 R3 |
| Pestañas abiertas con código viejo moviendo valor | Cerrado hoy | Este PR |

## Upgrade aplicado hoy: suelo de versión en el camino del valor

**Problema.** Una pestaña puede quedarse días con el build que cargó. Cuando sale un arreglo del camino del dinero, `AZTEC_VALUE_MODE=exits-only` para a todo el mundo, también a quien ya tiene el código arreglado. No había forma de parar solo el código viejo.

**Cambio.**
- `next.config.js` fija una época por build (`NEXT_PUBLIC_BUILD_EPOCH`), compartida por los workers a través del entorno.
- `GET /api/aztec/value-mode` responde además `minBuild` y `build`.
- `AZTEC_MIN_CLIENT_BUILD` acepta tres valores: vacío (sin suelo), `current` (el build que sirve el servidor) o una hora UTC.
- Una pestaña por debajo del suelo queda en exits-only y pide recargar. Puede seguir reclamando, reembolsando, cancelando y retirando sin recargar.
- Un valor ilegible pausa los pagos nuevos. Nunca los abre.
- Respuesta sin el campo: sin suelo. Un número malformado: exits-only sin confirmar. Build desconocido: por debajo de cualquier suelo.
- El servidor sigue sin poder autorizar nada: solo restringe. No es un punto de confianza nuevo para los fondos.

**Archivos.**
- Lógica y ruta: `lib/aztec/value-mode.ts`, `app/api/aztec/value-mode/route.ts`.
- UI: `ZkMoneyModal`, `AgreementComposer`, `PrivateWalletStatus`, `SecurityCenter` y `humanError`.
- Traducciones: es, ru, de y zh, traducidas por máquina.
- Variables: `.env.example`, regenerado.
- Runbooks: `docs/INCIDENT_RESPONSE.md` paso 2b, `docs/alpha/INCIDENT.md`.
- Tests: `test/unit/aztec/value-mode.test.ts` (19) y `value-mode-route.test.ts` (5).

**Uso en un incidente.** Despliega el arreglo y pon `AZTEC_MIN_CLIENT_BUILD=current`. Cuando ya no haga falta, vacía la variable.

## Segunda pasada (9 dic, noche): lo que no se puede integrar «perfectamente» aquí

| Punto | Por qué no en esta sesión |
|---|---|
| 24, 32, 53. Recepción de cUSDC | El token de aztec-standards no emite evento privado de transferencia. Hay que leer las notas del PXE por transacción, y la API de Aztec 6.0.0 no está instalada en este entorno, así que no se puede comprobar. Marcar una solicitud como pagada sin verificarlo sería peor que dejarla en «announced» |
| XMTP M3 (cliente SDK 8) | El paquete `@xmtp/browser-sdk` 8 no está instalado y aquí no hay red. Además es release candidate y necesita el staging de M1 en marcha |
| 10, 68. `npm audit` | Necesita red para regenerar `package-lock.json` (`docs/ops/alerts.md`) |
| 9. Digest de la imagen Docker | Necesita acceso al registro |
| 37. Archivos grandes por trozos | Cambia el formato cifrado de los adjuntos (registro de formatos y revisión criptográfica), no solo la subida |
| 57. Lighthouse | Necesita un build y un navegador |
| Comprobación del nombre del propietario (CI-RED) | Salta en archivos donde el nombre está a propósito (LICENSE-MIT, TRADEMARKS, CLAUDE.md, los contratos compilados). Ampliar la lista de excepciones de un control de privacidad es decisión del operador |
| 59, 60, 88, 89. Tutoriales y documentación de usuario | Trabajo de producto y redacción, no un hueco técnico. Mejor después de la prueba de onboarding (23) |

## Orden coherente a partir de aquí

1. **Esta semana (el operador, sin código):** sesión R8 con una segunda persona (16, 17), passkeys en iPhone y Android (11, 19, 22), `DATABASE_URL_UNPOOLED` y réplicas (61), claves de XMTP M1–M2 (DNS y JWKS).
2. **Código, en este orden:**
   1. M3 de XMTP: cliente SDK 8 detrás del flag, contra staging.
   2. Recepción de cUSDC listada (24, 32, 53).
   3. `npm audit` y digest de Docker (10, 9), en una sesión con red.
   4. Web Share Target y Lighthouse (46, 57).
3. **Decisión antes del 1 de enero:** o se abre sobre la red de Labs avisando de que habrá una reconexión, o se retrasa la apertura hasta M6. Abrir sin decirlo crea usuarios que perderán sus conversaciones activas.
4. **Con dinero y terceros:** auditoría externa (1–3), y después escrow y streams en Alpha (26, 27), el portal (28), private fees (15), la S.L. y la revisión legal (78–86) y las apps nativas (41–45).
