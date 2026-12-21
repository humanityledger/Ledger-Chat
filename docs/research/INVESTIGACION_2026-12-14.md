# Investigación: qué mejora de verdad Ledger Chat (14 de diciembre de 2026)

Pregunta: qué función de diseño o de backend aporta más a las personas que usan Ledger Chat, con evidencia, y si se puede integrar ya.

Respuesta corta: **protegerlas de las estafas sin leer sus mensajes**. Es donde más dinero pierde la gente hoy al comunicarse. Además, Ledger Chat lleva pagos dentro del chat, así que el riesgo aquí es mayor que en una app solo de mensajes. Se ha integrado hoy como **Escudo antiestafas** y **Guardián de secretos** (ver al final).

## 1. Lo que dicen los datos

| Hecho | Fuente |
|---|---|
| En 2025 se denunciaron 2.100 millones de dólares perdidos en estafas que empezaron en redes sociales, cerca del 30 % de las pérdidas denunciadas. Es la vía de contacto más cara, unas 8 veces más que en 2020. Las estafas de inversión suponen 1.100 millones. WhatsApp e Instagram son la segunda y la tercera plataforma, tras Facebook. | FTC, Data Spotlight, abril de 2026 |
| El fraude de inversión en cripto fue la mayor fuente de pérdidas denunciadas al FBI en 2025: 7.200 millones de dólares. | FBI IC3, informe anual 2025 |
| Las estafas con cripto rondaron los 17.000 millones en 2025. El pago medio a un estafador subió a 2.764 dólares (+253 %) y las suplantaciones crecieron más de un 1.400 %. | Chainalysis, informe 2026 |
| WhatsApp añadió un resumen de seguridad al entrar en grupos de desconocidos (agosto de 2025) y un aviso opcional, «Scam Alert», para mensajes de remitentes desconocidos (diciembre de 2026). | Meta, notas de prensa |
| Google Messages analiza en el teléfono los chats con no contactos y avisa de estafas probables. Viene activado y está en más de 20 países. | Google, marzo de 2025 y febrero de 2026 |
| Signal añadió un trinquete poscuántico (SPQR, «Triple Ratchet») a su protocolo en octubre de 2025. | Signal, blog |
| XMTP, la red de mensajes de Ledger Chat, protege los mensajes de bienvenida con un KEM híbrido poscuántico (X-Wing) frente a «guardar ahora, descifrar después». No hay firmas poscuánticas. La red guarda los mensajes 60 días. | Documentación de XMTP |

**Conclusiones:**
- El problema más caro no es romper el cifrado, sino que alguien convenza a la persona de entregar su dinero o sus secretos.
- Los grandes ya lo atacan, pero con modelos de IA y, en parte, en la nube.
- Ledger Chat no puede leer los mensajes y no debe hacerlo: la protección tiene que ejecutarse en el dispositivo.

## 2. Por qué Ledger Chat puede hacerlo mejor

- **Cifrado de extremo a extremo y nada en la nube.** El análisis se hace donde el mensaje ya está descifrado, en tu dispositivo, y no se envía nada a ningún sitio.
- **Pagos dentro del chat.** La estafa típica (prometer rentabilidad, pedir la frase de recuperación, sacar la conversación a otra app) termina en un pago. Avisar dentro del chat llega antes que cualquier banco.
- **Un guardián de salida, no solo de entrada.** Ninguna de las apps anteriores avisa cuando eres tú quien va a enviar su frase de recuperación o su clave privada. En una app con wallet es el último momento en que se puede evitar perderlo todo.
- **Cinco idiomas desde el primer día:** español, inglés, ruso, alemán y chino, los mismos de la app.

## 3. Lo integrado hoy

| Pieza | Archivo | Qué hace |
|---|---|---|
| Detector | `lib/safety/scam-signals.ts` | Nueve señales en cinco idiomas: pedir la frase, la clave o un código; «conecta tu wallet para reclamar»; rentabilidad garantizada o diaria; irse a otra app; tarjetas regalo; suplantar al soporte; prisa con dinero; plataformas de inversión; enlaces acortados o con IP. Ignora los consejos del tipo «nunca compartas tu frase». |
| Veredicto | mismo archivo | «Posible estafa» con una señal crítica o dos señales distintas. «Ten cuidado» con una señal en un chat todavía nuevo para ti (menos de 5 mensajes tuyos). |
| Aviso en el chat | `components/chat/safety/ScamShieldBanner.tsx` | Encima de los mensajes, con los motivos en lenguaje llano, Bloquear y «Este chat es de confianza» (se guarda en este dispositivo). Las señales críticas no se pueden silenciar para siempre. |
| Guardián de secretos | `lib/safety/secret-guard.ts` + `handleSend` | Antes de enviar, si el mensaje parece una frase de recuperación (12 o más palabras seguidas de la lista BIP-39) o una clave privada (64 hexadecimales sin «0x»), pregunta una vez. No marca los hash de transacción, que la app comparte a propósito. |
| Ajuste | `lib/settings/schema.ts` (`scam_shield`, activado), Ajustes › Privacidad › Escudo antiestafas | Se puede desactivar. |
| Textos | `lib/i18n/messages/*.json` | 20 textos en los cuatro idiomas. |
| Tests | `test/unit/safety/scam-shield.test.ts` | 18 casos: aciertos en cinco idiomas, falsos positivos habituales, niveles, guardar la confianza, frase y clave, que no haya lookbehind (Safari antiguo) y el cableado. |

**Límites, dichos en la propia app:** son patrones, no un modelo de IA. Puede fallar en ambos sentidos, por eso avisa y nunca bloquea. No ve imágenes ni notas de voz.

## 4. Lo siguiente con más impacto (backend y diseño)

| Prioridad | Mejora | Por qué | Pantallas |
|---|---|---|---|
| 1 | Paginar los mensajes antiguos | La red guarda 60 días y la lista no carga mensajes anteriores (`onLoadMore` vacío). Hoy no puedes subir más allá de lo que tiene el dispositivo. | 092 |
| 2 | Resumen de seguridad al entrar en grupos y comunidades de desconocidos | Lo que hizo WhatsApp en 2025; aquí se puede combinar con el Escudo. | 112, 126, 142 |
| 3 | Denunciar una cuenta desde el aviso | La ruta antigua está retirada; con el Escudo, denunciar debe estar a un toque. | 195 |
| 4 | Borrar la cuenta en el servidor | Derecho de supresión (RGPD, art. 17); hoy solo se borra el dispositivo. | 020 |
| 5 | Aviso «X borró este mensaje» | Hoy el mensaje revocado desaparece sin rastro y eso confunde. | 077 |
| 6 | Responder a una historia | Las historias existen; falta el puente al chat. | 151, 158 |
| 7 | Seguir el plan poscuántico de XMTP | La protección de las bienvenidas ya viene de XMTP; firmas poscuánticas, cuando exista un estándar. No es trabajo de la app. | — |

## 5. Lo que no se ha hecho y por qué

- **Integrar las 140 pantallas de «solo diseño».** Cada una necesita su harness, su captura y su test, como las 40 ya integradas (`docs/design/PENDIENTE_2026-12-14.md`). Es trabajo de varias tandas, no de un cambio.
- **Un modelo de IA en el dispositivo.** Pesa decenas o cientos de MB y no hay uno abierto, pequeño y multilingüe probado aquí. Los patrones cubren los guiones más caros y se pueden revisar.
- **Bloquear automáticamente.** Un falso positivo que bloquea a alguien real hace más daño que un aviso. La decisión es siempre de la persona.

## Fuentes

- FTC, «Reported losses to scams on social media eight times higher than in 2020», abril de 2026: https://www.ftc.gov/news-events/data-visualizations/data-spotlight/2026/04/reported-losses-scams-social-media-eight-times-higher-2020
- FTC, nota de prensa, abril de 2026: https://www.ftc.gov/news-events/news/press-releases/2026/04/new-ftc-data-show-people-have-lost-billions-social-media-scams
- FBI IC3 2025, vía Gizmodo: https://gizmodo.com/crypto-investment-scams-were-the-most-costly-type-of-fraud-in-the-u-s-in-2025-2000743099
- Chainalysis 2026, vía Decrypt: https://decrypt.co/354624
- Meta, «Introducing Scam Alert on WhatsApp», diciembre de 2026: https://about.fb.com/news/2026/12/introducing-scam-alert-on-whatsapp/
- Meta, «New WhatsApp tools and tips to beat messaging scams», agosto de 2025: https://about.fb.com/news/2025/08/new-whatsapp-tools-tips-beat-messaging-scams/
- Google, «New AI-powered scam detection features», marzo de 2025: https://blog.google/security/new-ai-powered-scam-detection-features/
- Google, «Staying one step ahead», febrero de 2026: https://blog.google/security/staying-one-step-ahead-strengthening-androids-lead-in-scam-protection/
- Signal, «Signal Protocol and Post-Quantum Ratchets», octubre de 2025: https://signal.org/blog/spqr/
- XMTP, seguridad: https://docs.xmtp.org/protocol/security y https://xmtp.org/security
- XMTP, qué es: https://docs.xmtp.org/chat-apps/intro/what-is-xmtp
- scure-bip39 (lista de palabras): https://github.com/paulmillr/scure-bip39
