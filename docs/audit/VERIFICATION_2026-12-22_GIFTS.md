# Verificación: regalos en Base (22 dic 2026)

Revisión interna. **No es una auditoría externa.** Nada desplegado: `deployments/gifts.json` con `enabled: false`, `audit: null`.

| Qué | Cómo | Resultado |
|---|---|---|
| Contrato: regalar, pasar, poner precio, comprar, agotarse, cerrar | `test/unit/gifts/contract.test.ts`, contrato real en la red en memoria de Hardhat | 26 pruebas pasan |
| Quien envía no puede cambiar regalo, persona, pagador, precio ni fecha; una firma sirve una vez | Mismo archivo | Pasa |
| 400 acciones al azar: saldos, dueños, turnos y ventas cuadran; el contrato queda a 0 | Mismo archivo | Pasa |
| Relé: solo cuatro funciones, topes, fallos sin gasto, varias órdenes a la vez | `gifts.test.ts`, `routes.test.ts` | 23 pruebas pasan |
| Un regalo enviado no se pierde ni se cobra dos veces si se corta la red o se cierra la página | `outbox.dom.test.ts` y `scripts/ui/gifts-e2e.ts` (la respuesta del relé se pierde a propósito) | 5 pruebas pasan |
| De principio a fin con dos personas en Chromium a 390 px | `scripts/ui/gifts-e2e.ts` | 22 comprobaciones pasan |
| Animaciones: los cinco gestos y la caja, por fotogramas; igual a 30 y a 120 Hz; sin deriva tras 15 minutos | Capturas en Chromium (WebGL por software) a 300, 400 y 520 px | Revisadas a ojo. Corregidos: la llave entraba al revés, la carta iba por fotograma y no por tiempo, la intensidad de los reflejos no se aplicaba |
| Peso del 3D | `renderer.info` | Entre 88 y 223 llamadas de dibujo y hasta 398.000 triángulos con sombras, en 400 px |
| Fila de regalos al pie de la wallet privada | `scripts/ui/gifts-e2e.ts` y captura | Cuenta los de la cadena y dice que son públicos |
| Análisis estático (Slither 0.10.4, CI del PR 642) | `.github/workflows/security-review.yml` | Ningún aviso alto. Tres medios (`unused-return`), corregidos en el código |
| Tamaño del contrato | solc 0.8.26, 200 pasadas | 18.028 de 24.576 bytes |
| Gas de regalar | Red en memoria | 329.729 el primero, 301.153 los siguientes |
| Conjunto | Vitest, tsc, ESLint, copy, patrones, build | 5.617 pruebas pasan |

## No verificado

- Auditoría externa; red pública; el USDC real de Circle (se usó `MockUSDC3009`).
- `scripts/gifts/deploy.cjs` no se ha ejecutado.
- iPhone y Android de verdad, Safari, y el rendimiento del 3D en móviles modestos.
- La firma con passkey en un dispositivo real para este contrato.

## Riesgos conocidos

- Quien venda un regalo cobrará USDC en su dirección de Base y desde la app no puede moverlo a otro sitio. Las ventas están cerradas en el contrato: hay que resolverlo antes de abrirlas.
- Regalar une en público dos direcciones en Base. La app lo dice antes de pagar.
- USDC puede congelar direcciones: un pago desde o hacia una congelada falla entero, sin dejar nada a medias.
- El relé es una sola cuenta y envía en fila: es un límite de volumen, no de seguridad.
- La serie grande (5.730 regalos) puede contar como fungible en MiCA aunque cada uno sea único: consulta legal antes de Base.
