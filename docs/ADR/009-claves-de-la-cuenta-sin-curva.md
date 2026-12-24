# ADR 009: La raíz de la wallet privada y la entrada, sin depender solo de secp256k1

Estado: **propuesto.** Escrito, probado y apagado (24/12/2026). Toca zona protegida (`PROTOCOLO_MAESTRO.md` §1.4), así que no se activa sin la aprobación expresa del operador.

## Contexto

`lib/aztec/wallet/keys.ts` deriva las claves de la wallet privada de una firma ECDSA de la cuenta. En una cuenta de passkey esa clave sale del secreto PRF, así que quien obtuviera la clave secp256k1 abriría la wallet sin la passkey. La misma clave basta para entrar.

## Decisión propuesta

1. **Raíz v2.** `HKDF(secreto PRF, "hl/aztec/root/v2")`, sin pasar por ninguna firma. Solo para wallets nuevas, o para una mudanza que cada persona aprueba.
2. **Entrada híbrida.** La cuenta firma con secp256k1 y con ML-DSA-65, cuya clave sale del mismo secreto PRF con otra etiqueta. Cuando una cuenta registra su clave, entrar sin ella se rechaza.
3. **Ninguna derivación existente cambia.** Se añaden etiquetas.
4. **Claves del servidor.** Una raíz SLH-DSA-SHA2-256s, hecha fuera de línea, certifica por un máximo de 100 días la clave ML-DSA-87 con la que el servidor firma sus declaraciones.

## Cómo está hecho

| Pieza | Dónde | Estado |
|---|---|---|
| Raíz v2 | `lib/aztec/wallet/root-v2.ts` | Sin conectar. Un test falla si alguien la usa antes de aprobar este ADR |
| Entrada híbrida | `lib/g8/signInKey.ts`, `lib/auth/signInKeyServer.ts` | Conectada y apagada: `PQ_SIGNIN` vacío |
| Claves del servidor | `lib/crypto/server-keys.ts`, `scripts/security/server-root.mjs` | Sin conectar. La lista de raíces está vacía |

La biblioteca es `@noble/post-quantum` 0.7.1, de agosto de 2026. La 0.8 reescribió ML-DSA este mes con aritmética de coma flotante generada, y es demasiado reciente. No tiene auditoría externa: por eso ML-DSA nunca va sola, pasa los vectores del NIST en cada ejecución de tests y se compara con OpenSSL cada semana.

## Encender la entrada híbrida

1. `PQ_SIGNIN=register`: cada cuenta de passkey guarda su clave la próxima vez que entra. No rechaza a nadie.
2. Cuando casi todas la tengan, `PQ_SIGNIN=require`: una cuenta con clave no entra sin ella.
3. Marcha atrás: vacío. Todas vuelven a entrar con la firma clásica.

**El límite de este método.** La primera clave que llega es la que se guarda. Quien ya tuviera la clave secp256k1 de una cuenta podría poner la suya antes que el dueño, y al exigirla lo dejaría fuera. Por eso se avisa a los demás dispositivos, y por eso sirve antes de que esas claves se puedan calcular, no después. Si ocurriera, se borra la fila de esa cuenta en `AccountSignInKey` tras comprobar su documento.

## Lo que no arregla

- Las cuentas abiertas con una wallet de Ethereum no tienen secreto PRF: siguen dependiendo de secp256k1.
- Las claves de cuenta y las pruebas de Aztec siguen en curvas.
- Lo que se grabó cuando la raíz de la cuenta viajaba solo con P-256. Contra eso, lo único que sirve es una cuenta nueva.
- La identidad en XMTP, que se registra con secp256k1.

## Mudanza

Mover una wallet v1 a v2 mueve dinero. Cada persona la aprueba y la firma, con importe y destino a la vista, y la v1 no se olvida mientras tenga saldo o una reclamación pendiente. Con 100 personas y 100 cUSDC de tope, este es el momento más barato para hacerla.
