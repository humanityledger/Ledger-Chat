# Verificación: la marca, los documentos y el nombre (23 dic 2026)

Revisión interna. **No es una auditoría externa.**

## Qué cambia

- **Aspecto.** Papel, tinta y una lima en la app, la web, `/docs`, los correos y la imagen para redes, según el sistema de diseño publicado por Aztec Network (`docs/design/BRAND.md`). Tipografías propias: Martel, Geist y Geist Mono.
- **Documentos.** README, STATUS, START_HERE, TRUST, el paquete de Aztec Apps, `llms.txt`, PROTOCOLO_MAESTRO, NORMA, tokens y la página post-cuántica dicen lo que es verdad hoy. Los registros con fecha (auditorías, verificaciones, actas) se quedan como se escribieron.
- **Nombre.** El del operador sale de los documentos y del código (`docs/legal/PROPOSAL_2026-12-23_NOMBRE.md` dice dónde sigue y por qué).

## Qué no cambia

Ninguna lógica de la wallet, la identidad, los pagos, los topes o el acceso. En `components/zk`, `components/personhood`, `lib/aztec` y `app/api`, quitados los colores, la tipografía y los comentarios, el texto de cada archivo es el mismo que antes. Las huellas de las superficies protegidas se han vuelto a grabar por eso, a petición del operador, que pidió la marca en todo. No se han tocado `BrandedQr`, el dibujo del carné, `keys.ts`, `passkey.ts`, los contratos, `legal.ts` ni `legalEntity.ts`.

Dos cambios que no son de aspecto:
- La política de contenido (`middleware.ts`) deja de admitir Google Fonts, que nadie usaba. Es más estricta.
- La página post-cuántica recoge el objetivo de Aztec para 2027 y su testnet interno (https://aztec.network/blog/post-quantum-aztec-running-internally, leído el 23-dic-2026). Antes decía finales de 2030.

## Comprobaciones

| Qué | Cómo | Resultado |
|---|---|---|
| Todo el conjunto de pruebas | `npx vitest run` | 5958 pasan, 0 fallan, 67 se saltan |
| Tipos y lint | `tsc --noEmit`, `next lint` | Sin errores |
| La marca: valores, contraste, colores de fuera, tipografías, logo apagado | `npm run check:brand`, `test/unit/brand/brand.test.ts` | Pasa |
| Contraste: texto ≥ 4,5:1 sobre las tres superficies; tinta sobre lima 14,7:1; «Más contraste» ≥ 10:1 | `brand.test.ts`, `contrast-aa.test.ts`, `accessibility-contrast-boards-221-232.test.ts` | Pasa |
| Los 42 temas del chat | `theme-contrast.test.ts` | Pasa. Un tema (Obsidian) bajaba a 4,42 con el texto nuevo y se ha oscurecido un punto |
| Textos y patrones prohibidos | `check-forbidden-copy.mjs`, `forbidden-patterns.mjs`, `docs/check-consistency.mjs` | Pasa |
| Compilación de producción | `next build` | Pasa |
| Regalos de punta a punta, a 390 px, sobre esa compilación | `scripts/ui/gifts-free-e2e.ts`, `scripts/ui/gifts-e2e.ts` | Pasan las dos |
| `deployments/aztec-mainnet.json`: solo cambian comentarios | Comparación sin las claves que empiezan por `$` | Igual |
| Más de 40 pantallas miradas a ojo a 390 y 1440: portada, entrada, documentación, estado, registro, chats, conversación, grupos, comunidades, ajustes, panel, regalos, juego | Capturas de la compilación de producción | Hecho |

Fallos encontrados mirando, y corregidos: la `y` de «freely» tocaba la `l` de «privately» (el interlineado publicado, 0,95, es para otra tipografía; con Martel se usa 1,06); un anillo de foco lima rodeaba los títulos al abrir una pantalla de Ajustes; el dibujo de «New community» ocupaba toda la hoja; `/child-safety` y `/account/delete` mandaban a `/connect` a quien no ha entrado, y Google Play pide que se abran sin cuenta (`test/unit/routing/public-pages.test.ts`).

## No verificado

- Un iPhone y un Android de verdad: se ha mirado en Chromium a 390 y 1440.
- Producción: se ve al desplegar.
- El permiso de Aztec para usar su logo: no está pedido ni concedido. Sigue apagado (D-1).
- Las traducciones nuevas (es, de, ru, zh) no las ha leído una persona nativa.
