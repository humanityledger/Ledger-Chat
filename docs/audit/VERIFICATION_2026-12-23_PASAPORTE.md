# Verificación: «el mismo pasaporte», comprobado en el teléfono del contacto (23 dic 2026)

Revisión interna. **No es una auditoría externa.** Clase (d), propuesta nuestra. Diseño y límites: `docs/design/SAME_PERSON.md` §2.1 y §4.

## Qué hace

Una persona vincula su pasaporte a un dispositivo con ZKPassport. La prueba no revela datos: solo una cara en vivo que coincide con la foto del documento, y el buzón y el dispositivo, atados dentro de la prueba. Cuando esa persona estrena dispositivo y lo prueba otra vez, el teléfono de cada contacto comprueba las dos pruebas por sí mismo y compara el identificador del documento. Si coincide, la reconoce al momento. Nuestro servidor solo guarda el archivo cifrado.

## Qué queda demostrado y con qué

| Afirmación | Evidencia |
|---|---|
| La consulta que se comprueba la construye el teléfono del contacto, no la prueba | `test/unit/same-person/passport.test.ts`: el verificador recibe la consulta rehecha con el buzón y el dispositivo que dice la frase |
| Nunca se pide el verificador en línea de ZKPassport | La misma prueba: `verifierMode: 'local'` |
| Falla cerrado ante 11 casos: otro dominio, sin pruebas, otra versión, no verificada, con errores, pasaporte de prueba, identificador con sal, sin identificador, sin cara en vivo, atada a otro dispositivo, verificador que falla | `passport.test.ts`, un caso por fila |
| Con el SDK real de ZKPassport (0.22.0), una prueba falsa no pasa, y la consulta que construimos es la misma que construye el SDK | `passport.test.ts`, «with the real SDK» |
| Un archivo cambiado en un byte no se abre | `passport.test.ts`, «the file» |
| Un archivo bueno, citado en una frase sobre otro dispositivo, no vale | `passport.test.ts` y `service.test.ts` («a thief … with her old proof») |
| Ana pierde el móvil y lo prueba otra vez: Bruno, Carla y Darío la reconocen, también Darío, que tenía la aplicación cerrada | `service.test.ts`, «the same passport, checked on each contact’s phone» |
| Un ladrón con otro pasaporte no pasa; un «no es mío» de un dispositivo que sigue ahí gana | `core.test.ts` y `service.test.ts` |
| Solo cuentan pruebas de dispositivos conocidos, y las tres primeras se quedan | `core.test.ts`, «only proofs from devices known then» |
| Las pruebas detectan fallos | 14 fallos metidos a propósito. Los 14 los detecta alguna prueba; dos sobrevivían al principio, y sus pruebas se corrigieron |

## Lo que NO queda demostrado

- **Una prueba real de ZKPassport comprobada en un navegador, de principio a fin.** Desde aquí no hay salida a los servidores de circuitos de ZKPassport ni a un nodo de Ethereum. Hay que probarlo en `ledgerchat.org` con un pasaporte real y dos teléfonos.
- Cuánto tarda la comprobación en un teléfono y cuánto descarga. El verificador ya está en el paquete de la aplicación (`@aztec/bb.js` y `@aztec-foundation/bb.js`, cargados solo cuando hace falta).
- La vuelta desde la app de ZKPassport en un iPhone (`/chat?samepassport=1`), que sigue el mismo método que el registro.
- Que no exista un ataque mejor. Y la base criptográfica es la de ZKPassport (UltraHonk sobre BN254).

## Qué no cambia

El registro con ZKPassport, «una persona, una cuenta», `keys.ts`, `passkey.ts`, los contratos y los textos legales. Ninguna tabla nueva. La ruta `/api/personhood/same-person` gana un `GET` con sesión que solo dice el dominio y si se aceptan pasaportes de prueba (solo en desarrollo local).
