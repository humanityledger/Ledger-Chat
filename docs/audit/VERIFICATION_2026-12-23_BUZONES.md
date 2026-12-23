# Verificación: laboratorio de buzones ciegos (23 dic 2026)

Revisión interna. **No es una auditoría externa.** Clase (d), propuesta nuestra. Diseño, límites y números completos: `docs/research/BLIND_MAILBOXES.md`.

## Qué queda demostrado y con qué

| Afirmación | Evidencia |
|---|---|
| Se lee el buzón pedido, y las dos listas se diferencian solo en él | `test/unit/blind/blind.test.ts`: salas de 128 a 8.192 buzones; 1.024 de 1.024 en C (`scripts/blind/bench.c`, 16.384 buzones) |
| Con un solo servidor, nuestro atacante no supera el azar | `npm run blind:attack`: 49,3 a 50,8 % en cuatro ejecuciones, con 3.000 a 40.000 casos cada línea, dentro de la banda del 99 % |
| El atacante está despierto | El mismo acierta el 71,1 % con un teléfono que se desvía un 5 %, y el 100 % con una clave que filtra un bit o con los dos servidores |
| Lo que recibe cada servidor es igual hablando o callando | Prueba «letter for letter»: los registros de los dos servidores, idénticos en los dos casos |
| Todo sale antes de mirar lo que llega | Prueba «before it has seen an answer» |
| Dos teléfonos se hablan por dos servidores de verdad | Dos procesos `npm run blind:server` y dos navegadores Chromium sin sesión: invitación por enlace, número, un texto en cada sentido con acentos, chino y un emoji. Cada teléfono envió siempre peticiones de 340, 340 y 1.068 bytes |
| La parte secreta del enlace no se queda en la barra de direcciones | En el mismo recorrido, `location.hash` vacío tras abrirlo |
| Sin servidores configurados no se ofrece nada que no funcione | `test/unit/blind/lab.dom.test.ts` |

## Un fallo encontrado y corregido al repasar

La primera versión leía, miraba lo que había llegado y después escribía. Ese orden podía retrasar la escritura unos milisegundos cuando había mensaje, y con ello delatarlo. Ahora todo lo de una ronda sale junto y antes de mirar nada, y los sitios sin conversación hacen el mismo trabajo que los ocupados.

## Lo que NO queda demostrado

- Que no exista un atacante mejor. Esto busca fallos en nuestro código; no es una demostración ni una revisión externa.
- Que oculte los horarios. No los oculta: en nuestro modelo, las coincidencias delatan al 81,9 % de las parejas en un día.
- Teléfonos reales, batería, redes móviles, y los microsegundos de JavaScript: sin medir.
- Privacidad de verdad: hace falta que otra organización lleve el segundo servidor.

## Comprobaciones

Vitest completo: 6.358 pasan; el único fallo era el aviso de que las tres variables nuevas no estaban en el `Dockerfile`, ya añadidas (esa prueba pasa). `tsc` y eslint sin errores, `next build` correcto, `npm audit` 0, `check:copy`, `check:patterns`, `check:brand`, documentos y `.env.example` en verde. Pantalla vista a 390 y 1280 puntos en español, y a 360 en alemán, ruso, chino e inglés, sin desbordes ni errores en la consola.

## Qué no cambia

Los chats, la wallet, las claves, los contratos y los servidores de producción. `/lab` es pública, sin cuenta, no se indexa y no está enlazada desde la aplicación. `@noble/ciphers` 1.3.0 pasa a dependencia directa; ya estaba instalada por otras.
