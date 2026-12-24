# ADR 009: La raíz de la wallet privada y la entrada, sin depender solo de secp256k1

Estado: **propuesto.** Escrito y probado, sin conectar a ninguna pantalla. Toca zona protegida (`PROTOCOLO_MAESTRO.md` §1.4), así que no se activa sin la aprobación expresa del operador.

## Contexto

`lib/aztec/wallet/keys.ts` deriva las claves de la wallet privada de una firma ECDSA de la cuenta. En una cuenta de passkey esa clave sale del secreto PRF, así que quien obtuviera la clave secp256k1 abriría la wallet sin la passkey. La misma clave basta para entrar.

## Decisión propuesta

1. **Raíz v2.** `HKDF(secreto PRF, "hl/aztec/root/v2")`, sin pasar por ninguna firma. Solo para wallets nuevas, o para una mudanza que cada persona aprueba.
2. **Entrada híbrida.** La cuenta firma con secp256k1 y con ML-DSA-65, cuya clave sale del mismo secreto PRF con otra etiqueta. Cuando una cuenta registra su clave, entrar sin ella se rechaza.
3. **Ninguna derivación existente cambia.** Se añaden etiquetas.

## Lo que no arregla

- Las cuentas abiertas con una wallet de Ethereum no tienen secreto PRF: siguen dependiendo de secp256k1.
- Las claves de cuenta y las pruebas de Aztec siguen en curvas.
- Lo que se grabó cuando la raíz de la cuenta viajaba solo con P-256. Contra eso, lo único que sirve es una cuenta nueva.
- La identidad en XMTP, que se registra con secp256k1.

## Mudanza

Mover una wallet v1 a v2 mueve dinero. Cada persona la aprueba y la firma, con importe y destino a la vista, y la v1 no se olvida mientras tenga saldo o una reclamación pendiente. Con 100 personas y 100 cUSDC de tope, este es el momento más barato para hacerla.
