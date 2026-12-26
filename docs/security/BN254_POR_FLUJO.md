# BN254, flujo por flujo

26 de diciembre de 2026, sobre `main` en `2caf05f`. Cierra R2 de `docs/plan/PROTOCOLO_MAESTRO.md` §10. Análisis interno: no es una auditoría externa.

## En tres líneas

- Los mensajes no usan BN254. Las llamadas, los adjuntos y la entrada, tampoco.
- La usan los pagos privados en Aztec y las pruebas de ZKPassport. En los dos casos falsificar una prueba no deja rastro.
- Hoy está detrás una beta de 100 personas como mucho, con 100 cUSDC como mucho por pago, hasta el 23 de febrero de 2027. **Propuesta: no ampliarla con BN254 sola, y tener acordado de antemano cuándo se pasa a «solo salidas».**

## Qué se dice hoy de la curva

Revisado el 26 de diciembre. (a) hecho publicado por quien puede decirlo · (b) estimación de alguien con nombre · (c) sin verificar.

| Fecha | Quién | Qué | Clase |
|---|---|---|---|
| 6-dic | [Ethereum Foundation](https://blog.ethereum.org/2026/12/06/bn254-security-warning) | Hay que tratarla como insegura, también sin ordenador cuántico. No da ataque, coste ni plazo. Ethereum L1 no está en riesgo. A puentes y aplicaciones les pide revisar su segunda defensa | a |
| 6-dic | [Vitalik Buterin](https://forklog.com/en/ethereum-foundation-says-bn254-curve-behind-tornado-cash-is-insecure/) | Unos 78 bits de seguridad, y podrían quedar en 60 | b |
| 7-dic | [Aztec](https://aztec.network/blog/post-quantum-aztec-running-internally) | Sus pruebas de hoy dependen de BN254. Oxide añade una segunda comprobación. La red post-cuántica, en 2027; hoy hay una de pruebas, interna | a |
| 16-dic | [Zac Williamson, Aztec](https://unchainedcrypto.com/aztec-will-rebuild-on-hash-based-cryptography-calls-bn254s-trajectory-concerning/) | Más débil de lo que se creía, hoy no se puede romper, y la tendencia le preocupa. La sustituirán pruebas basadas en hashes. ML-KEM-768 para compartir claves, «muy pronto» | b |
| 17-dic | [Joe Andrews, Aztec Labs](https://www.chaincatcher.com/en/article/2313631) | Romperla costaría unos 40.000 millones de dólares y un año | b |
| 17-dic | [TokenPost](https://www.tokenpost.com/news/technology/77555) | Unos 68 bits, sin decir de quién es la cuenta | c |
| 22-dic | [ZKsync](https://www.tokenpost.com/news/technology/80683) | Aprueba una actualización urgente para dejar de depender de BN254, prevista para el 22 o el 23. No hemos comprobado que se haya hecho | a / c |

Nadie ha enseñado un ataque. Lo que ha cambiado este mes es la dirección, y que otras redes no esperan.

## Por qué no avisaría nadie

Análisis nuestro (d). Las pruebas de Aztec y las de ZKPassport comparten un número secreto que se destruyó en una ceremonia pública, y lo que se publicó de él está a la vista. Quien resuelva **un solo** logaritmo discreto sobre eso puede falsificar **cualquier** prueba, de cualquier persona y para siempre. Tres consecuencias:

1. El precio se paga una vez. No protege que cada pago sea pequeño: protege que haya poco dinero en total detrás de la misma red, y eso no depende de nosotros.
2. Una prueba falsa pasa igual que una buena. No se detecta mirándola, sino contando: más salidas que entradas, o más personas nuevas de lo normal.
3. No descubre pagos antiguos. Eso depende de otra curva, Grumpkin, de la que el aviso no habla.

## Los flujos

| Flujo | Quién comprueba la prueba | Si se falsifica | Qué hay detrás hoy | Frenos que ya existen |
|---|---|---|---|---|
| Pagos privados en cUSDC | La red de Aztec | cUSDC de la nada, dentro de Aztec | Beta: hasta 100 personas, 100 cUSDC por pago. El total no lo sabemos: los saldos son privados | Tope por pago, `AZTEC_VALUE_MODE=exits-only` (al momento), `cusdcBeta.enabled` (con un PR) |
| Volver de Aztec a Ethereum | El contrato de Aztec en Ethereum, y después el puente Shield, de human.tech | Se vacía el puente: quien tenga cUSDC se queda sin respaldo | Todo lo que haya en el puente, de toda su gente. No lo hemos mirado | Ninguno nuestro. Shield pide identidad; no sabemos si comprueba las salidas por otro camino |
| Piloto de Oxide, en DAI | La prueba **y** un enclave de Aztec Labs | No basta con la prueba | Dos cuentas nuestras: entraron 0,5821 DAI y salieron 0,2 | Apagado para los demás (`oxide.enabled: false`) |
| Verificar a una persona con ZKPassport | Nuestro servidor (`lib/personhood`) | Una cuenta verificada de más. No abre la de nadie | El sello, la entrada en la beta y enviar cUSDC | `PERSONHOOD_DAILY_NEW_MAX=0` para las altas; el aviso si suben de golpe |
| Admisión G8 | Quien recibe, en su teléfono | Alguien se salta un filtro de solicitudes | Nada: no hay quien emita las credenciales | No está encendida |
| `HLPortal`, el puente propio | El contrato de Aztec en Ethereum | Se vacía | Nada: no está desplegado | `portalProofGuard` lo impide en Ethereum sin una segunda comprobación |
| Escrow, streams, identidad, bóveda de solvencia | Red de pruebas | Nada con valor | Nada | Rechazados en la red real |
| Regalos | Nuestro servidor; no hay pruebas | No aplica | Sin valor | |
| Mensajes, llamadas, adjuntos, entrada | No hay pruebas de este tipo | No aplica | | |

## Qué se rompe y cuándo

| Situación | Qué pasa | Qué se hace |
|---|---|---|
| Hoy | Nadie ha enseñado que pueda hacerlo | Lo de abajo, sin prisa y por orden |
| Alguien demuestra que cuesta mucho menos: un trabajo con código, o la Ethereum Foundation da una cifra por debajo de 70 bits | Rentable para quien tenga medios | Ese día: `AZTEC_VALUE_MODE=exits-only` y aviso a la beta. Las salidas siguen abiertas |
| Aparece una prueba falsa en cualquier red, o el puente tiene menos de lo que debe | Se puede dar por perdida la solidez de todas | Lo mismo, y `PERSONHOOD_DAILY_NEW_MAX=0` en el mismo momento |
| Aztec publica la red post-cuántica | Las pruebas nuevas ya no dependen de ella | Mudanza. Los saldos de hoy no pasan solos |

El 70 es una propuesta nuestra para no decidirlo con prisas. Lo fija el operador.

## Qué propongo

Por orden. Las tres primeras son decisiones del operador; nada de esto lo activa un agente.

1. **No ampliar.** `cusdcPublic` sigue apagado, y la beta no pasa del 23 de febrero mientras cUSDC dependa solo de BN254.
2. **Preguntar a human.tech** las tres cosas de `docs/beta/BN254_DECISION_2026-12.md`. La primera pesa más: ¿Shield comprueba las salidas por un segundo camino? Sin eso, el riesgo mayor está fuera de nuestro código.
3. **Decidir ya el día malo:** quién cambia `AZTEC_VALUE_MODE`, y que lo ensaye una vez. Es una variable y tarda un minuto.
4. **Oxide antes que más topes.** Es lo único que hoy quita BN254 como punto único. Que cUSDC pase por ahí depende de human.tech y de Aztec Labs.
5. **No construir nada nuevo sobre BN254:** ni desplegar el puente propio, ni encender G8.

## Lo que no se ha podido comprobar

- Cuánto dinero hay en el puente de Shield. Se puede leer en Ethereum; no se ha hecho.
- Si ZKsync terminó su actualización.
- Si ZKPassport tiene fecha para cambiar de sistema de pruebas. No la hemos encontrado.
- Lo que dice en `aztec.network` después del 7 de diciembre: los titulares posteriores vienen de la prensa.

## Aparte: la otra curva

El 3 de diciembre Justin Drake, de la Ethereum Foundation, avisó de un ataque mejorado a secp256k1, la curva de las cuentas de Ethereum, y dijo que sus cifras eran [especulativas](https://unchainedcrypto.com/justin-drake-says-ai-found-an-attack-on-bitcoins-curve-tells-binance-to-migrate-asap/). Nadie lo ha confirmado. Nos toca porque la clave de cada cuenta firma con ella. La segunda firma, con ML-DSA-65, está escrita y apagada (`PQ_SIGNIN`, ADR 009), y tiene una particularidad: **solo protege si se registra antes** de que alguien pueda calcular una clave. `PQ_SIGNIN=register` no rechaza a nadie. Cuanto antes se decida, más vale.
