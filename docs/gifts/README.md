# Regalos

**Encendida desde el 23 de diciembre de 2026: la primera edición, gratis y guardada por Ledger Chat.** Lo que sigue a este apartado describe la versión de pago en Base, que está escrita y **apagada**.

## Primera edición

Se manda desde el chat (adjuntar, **Gift**) o desde el perfil de la otra persona (**Give a gift**). Tres al día por cuenta. No cuesta nada, no vale dinero y **no está en una blockchain**: la app lo dice donde se regala, en los detalles y en la wallet.

| Regla | Qué la hace cumplir |
|---|---|
| No hay dos iguales | La clave primaria de `FreeGift` es la combinación |
| Cada acabado tiene su tope, y los números van seguidos | Claves únicas y un turno por serie (`pg_advisory_xact_lock`) |
| Repetir la petición no regala dos veces | `giveFree` contesta lo mismo si ya es de esa persona |
| Solo su dueño lo abre, lo enseña, lo quita o lo pasa | La cuenta sale de la sesión (`requireWallet`), nunca de la petición |
| Con un bloqueo entre los dos no se regala | `isMutuallyBlocked` |
| Lo que otros ven | Sin abrir o quitado del perfil: solo que esa combinación está cogida. Enseñado: qué es, su número, quién lo dio, quién lo tiene y su historia |

Hasta que su dueño lo abre sigue envuelto en todas partes, también en su propio perfil. La nota solo va en el mensaje cifrado: el servidor no la recibe. Al borrar una cuenta se borran sus regalos y su dirección desaparece de los que dio o tuvo (`lib/account/deletion.ts`).

Parar: `GIFTS_FREE_OFF=1` en el servidor deja de regalar y pasar al momento, y lo que cada uno tiene se sigue viendo. Quitar `free` de `deployments/gifts.json` y volver a desplegar lo apaga del todo.

Código: `lib/gifts/free.ts` (reglas), `app/api/gifts/free/route.ts`, `lib/gifts/free-client.ts`. Pruebas: `test/unit/gifts/free.test.ts`, `scripts/gifts/free-db.ts` (PostgreSQL, mucha gente a la vez), `scripts/ui/gifts-free-e2e.ts` (de principio a fin, dos personas y un desconocido).

**Sin decidir:** qué pasa con estos regalos el día que se abra el contrato. Hoy no se mudan solos, y la app no promete que lo hagan.

# La versión en Base

Regalos coleccionables que se mandan dentro de un chat, se pagan en USDC y viven en la blockchain Base. Propuesta y código del 22 de diciembre de 2026. **Apagados**: no hay nada desplegado y nada se puede regalar mientras `deployments/gifts.json` diga `enabled: false`. Con `preview: true`, la entrada **Gift** del menú de adjuntar deja verlos, tocarlos y abrirlos, sin precios y diciendo que aún no se pueden regalar (`components/gifts/GiftLook.tsx`).

## Qué es un regalo

Cinco objetos en 3D: Sealed letter, First snow, Secret heart, Night owl y The crossing. Cada uno tiene 6 acabados, 24 fondos y 24 símbolos. Su número en la cadena **es** esa combinación, así que no puede haber dos iguales. Cada acabado tiene un tope (la suma de los cinco es de 5.730 regalos).

Tocados, hacen algo suyo: la carta suelta la cinta, se abre y enseña la nota de quien la manda; la bola se agita y salen las auroras; la llave del corazón gira y se abre como un relicario; el búho despliega las alas y despega; las dos burbujas de la joya giran alrededor de la piedra y vuelven a encajar. Los tres acabados más escasos llevan además piedras, detalles propios y luz detrás; la app dice cuáles (`extras` en `lib/gifts/catalogue.ts`).

Quien regala elige y ve exactamente lo que paga. No hay sorteo: pagar por una sorpresa con rarezas es lo que varios países tratan como juego de azar.

## El recorrido

1. En el chat, adjuntar, **Gift**. Eliges el regalo, el acabado, el fondo y el símbolo, y escribes una nota.
2. Firmas **una vez** (con tu passkey o tu cartera). La firma vale solo para ese regalo, esa persona y ese precio.
3. Nuestro servicio la envía y paga el gas. El USDC va de tu cuenta a la tesorería, y el regalo a la otra persona, en la misma transacción.
4. La otra persona ve una caja cerrada en el chat, la abre y aparece en su perfil.
5. Después puede pasarlo a otra persona gratis o venderlo. En una venta, quien vende recibe el 98 % y la tesorería el 2 % (fijo en el contrato).

**Si algo se corta a mitad.** La app apunta el regalo en el dispositivo antes de enviarlo y lo borra cuando su mensaje ha salido (`lib/gifts/outbox.ts`). Si se pierde la respuesta de la red, pregunta a la cadena: si el regalo ya es de la otra persona, manda el mensaje y no vuelve a cobrar. Si se cerró la página, el chat ofrece enviarlo la próxima vez.

**En la wallet.** Al pie de la wallet privada hay una fila con los regalos de la cuenta y su USDC en Base (`components/gifts/GiftWallet.tsx`). Dice que son públicos y que no forman parte del saldo privado: están en Base, no en Aztec.

## Qué queda en la cadena y qué no

| En la cadena, público | Solo en el chat cifrado |
|---|---|
| Quién lo regaló primero, quién lo ha tenido y cuándo | La nota |
| Cuánto se pagó cada vez, y si está en venta | Que lo mandaste en una conversación |
| Cuántos hay de cada acabado y el total pagado | Todo lo demás del chat |

**Esto une en público dos direcciones.** Quien mire la cadena verá que una dirección regaló algo a otra. La app lo dice antes de pagar. Lo privado sigue en Aztec: los regalos son para enseñarlos.

## Por qué Base: las ocho opciones

Datos consultados el 22 de diciembre de 2026. La comisión es la de una transferencia sencilla (mediana de 24 h, openchainbench.com), salvo donde se indica.

| Blockchain | Comisión | A favor | En contra para Ledger Chat |
|---|---|---|---|
| **1. Base** (elegida) | 0,0002 $ | Todas las cuentas de Ledger Chat, también las de passkey, ya tienen dirección ahí. USDC nativo y pago con una firma | Un solo secuenciador (Coinbase) |
| 2. Solana | 0,0003 $ | La que más transacciones procesa | Otra clave por persona: habría que tocar la derivación de cuentas |
| 3. TON | unos 0,0005 $ (CoinShares) | Es la de los regalos de Telegram | Otra clave, y su público ya está dentro de Telegram |
| 4. Arbitrum | 0,0006 $ | Mismas cuentas que Base; permite cadena propia | Menos carteras de consumo |
| 5. BNB Chain | 0,0005 $ | Barata y con mucho uso | Circle no emite USDC ahí: el que circula es de Binance |
| 6. Polygon | alrededor de 0,01 $ (varias fuentes) | USDC nativo y mismas cuentas | Más cara que Base |
| 7. Arc (Circle) | menos de 0,01 $ | El gas se paga en USDC | Pública desde el 16 de septiembre de 2026; validadores con permiso |
| 8. Aztec | menos de 0,05 $ (Aztec) | Privada, y ya la usamos para pagos | Beta cerrada, tope de red bajo y sin auditoría: no es para regalos públicos en masa |

Una cadena propia no está en la lista a propósito: cuesta dinero cada mes y no aporta nada hasta tener mucho volumen. El contrato funciona igual en cualquier cadena compatible con Ethereum si un día conviene moverse.

## Qué coste tiene crecer

Regalar gasta unos 301.000 de gas (medido en la cadena local; 330.000 el primero), unas 14 veces una transferencia. A la comisión de hoy son unos **0,003 $ por regalo**, que paga Ledger Chat. Un millón de regalos al día serían unos 3.000 $ diarios de gas, frente a un precio mínimo de 2,99 $. El relé actual envía las órdenes de una en una: basta para empezar, y para millones al día haría falta repartirlo entre varias cuentas.

## Seguridad

Hecho y comprobado (`test/unit/gifts`, `scripts/ui/gifts-e2e.ts`):

- El contrato **nunca guarda dinero**: cada pago entra y sale en la misma transacción.
- Quien envía la transacción no puede cambiar el regalo, la persona, el precio ni el pagador, ni usar la firma dos veces.
- El dueño del contrato puede parar los regalos nuevos y las ventas. No puede mover, bloquear ni destruir el regalo de nadie, ni cambiar precios o cantidades de una serie abierta.
- La clave del relé solo paga gas. Tiene topes por persona, por día y por transacción.
- 400 acciones al azar (regalar, pasar, poner precio, comprar) cuadran al céntimo.

**No verificado:** no hay auditoría externa. No se ha probado en una red pública ni con el USDC real de Circle, solo con uno de pruebas que copia su firma EIP-3009. Falta probarlo en iPhone y Android de verdad.

## Antes de encenderlo

| Paso | Quién |
|---|---|
| 1. Desplegar en Base Sepolia y probar con USDC de pruebas | Operador (clave y ETH de pruebas) |
| 2. Consulta legal: MiCA excluye lo único y no fungible, pero una serie grande apunta a fungible; ventas entre personas, IVA, sanciones y menores | Abogado |
| 3. Auditoría externa del contrato; su informe en `audit` | Firma externa |
| 4. Tesorería y dueño del contrato en una multifirma | Operador |
| 5. Desplegar en Base y encender | Operador |

Con dinero de verdad (cadena 8453) la app **se niega** a dejar regalar mientras `audit` sea `null`, diga lo que diga `enabled`. Las ventas entre personas empiezan cerradas en el contrato. **Antes de abrirlas falta una pieza:** quien vende cobra USDC en su dirección de Base y la app se lo enseña, pero todavía no puede mandarlo a otro sitio desde ella.

Para el paso 1: `npx hardhat run scripts/gifts/deploy.cjs --network baseSepolia`, y copiar en `deployments/gifts.json` la dirección que imprime. En el servidor, `GIFTS_RELAYER_KEY` (una clave nueva, solo con ETH para gas) y, si se quiere, `GIFTS_RPC_URL` y `GIFTS_RELAY_DAILY_MAX`.

Después de tocar algo en `components/gifts/three`, se vuelven a dibujar las imágenes fijas con `node scripts/gifts/stills.mjs`.
