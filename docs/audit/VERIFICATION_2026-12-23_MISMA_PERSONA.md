# Verificación: «¿sigue siendo la misma persona?» (23 dic 2026)

Revisión interna. **No es una auditoría externa.** Clase (d), propuesta nuestra. Diseño, atacantes y límites: `docs/design/SAME_PERSON.md`.

## Qué queda demostrado y con qué

| Afirmación | Evidencia |
|---|---|
| Un dispositivo nuevo no está confirmado hasta que alguien habla por él | `test/unit/same-person/core.test.ts` y `service.test.ts`: 35 pruebas con Ana, Bruno, Carla y Darío, cada uno con su teléfono y su disco |
| La firma es la de XMTP y la comprueba el teléfono del contacto | Motor real de XMTP (`@xmtp/wasm-bindings` de `browser-sdk` 5.2.0) en Chromium, sin red: el identificador del dispositivo es su clave pública; otro cliente acepta la firma; con el texto cambiado o con otra clave, la rechaza |
| El texto que firma el teléfono al enlazar un ordenador nombra ese ordenador | El mismo motor: «Grant messaging access to app (ID: …)» lleva el identificador exacto |
| Los ladrones de la sección 4 del diseño no pasan | Pruebas «a thief»: clave robada, dispositivos expulsados, frases repetidas o cambiadas, teléfono robado, cuentas falsas, dos amigos engañados, otro buzón detrás de la misma dirección |
| Las pruebas detectan un fallo | 12 fallos metidos a propósito: 9 saltaron. De los otros 3, dos tienen ahora su prueba, y el tercero no cambia ningún resultado (un filtro de más) |
| El documento habla de una cuenta, un dispositivo y durante un tiempo | Pruebas de otra cuenta, otro dispositivo, caducado, otra clave y la credencial del servidor de mensajes firmada con la misma clave |
| Pagar, regalar, la transferencia pública y los acuerdos pasan por la pregunta | `components/terminal/LedgerChatV2.tsx`: todos abren con `openPay`, `openTransfer`, `openGifts` u `openAgreement` (`test/unit/same-person/wiring.test.ts`) |

## Comprobaciones

Vitest completo sobre `main` del 23-dic por la noche: 6.426 pasan, 0 fallan. `tsc` y eslint sin errores, `next build` correcto, `npm audit` 0, y en verde textos, patrones, marca, documentos y `.env.example`. Pantallas vistas a 390 y 1280 puntos en español, y a 360 en alemán y ruso, sin desbordes ni errores.

## Lo que NO queda demostrado

- Dos teléfonos reales por la red real de XMTP: desde aquí no hay salida a ella. La red de las pruebas es simulada.
- Face ID en un iPhone para confirmar, y quitar un dispositivo de verdad con `revokeInstallations`.
- Que `/api/personhood/same-person` esté disponible en producción: necesita la clave `XMTP_BACKEND_JWT_PRIVATE_JWK`. Sin ella responde 503 y las otras tres formas funcionan igual.
- Que la gente lo entienda. No se ha probado con nadie.
- Que no haya otro ataque: esto busca fallos nuestros, no los demuestra ausentes.

## Qué no cambia

`lib/aztec/wallet/keys.ts`, `passkey.ts`, los contratos, la derivación de cuentas y los textos legales. Ninguna tabla, migración ni cookie nueva. Se guarda en el navegador `hl.same-person.v1`, y en la pestaña, media hora como mucho, el resguardo del documento.
