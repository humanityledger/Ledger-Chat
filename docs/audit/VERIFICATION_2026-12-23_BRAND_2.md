# Verificación: la marca en cada rincón (23 dic 2026, segunda vuelta)

Revisión interna. **No es una auditoría externa.** La primera vuelta está en `VERIFICATION_2026-12-23_BRAND.md`.

## Cómo se ha mirado

La primera vuelta leía el código. Esta abre las páginas y lee lo que pinta el navegador: `scripts/ui/brand-audit.mjs` recorre más de 120 páginas y pantallas, a 390 y a 1440 píxeles, y apunta cada color, cada tipografía y el contraste de cada texto con su fondo. Las pantallas a las que nadie llega sin una cuenta (llamadas, isla, wallet, pago, PIN, errores) se abren con `/chat?e2e=brand&scene=<nombre>`, que solo existe en compilaciones de prueba.

## Qué faltaba y se ha corregido

| Dónde | Qué pasaba |
|---|---|
| Portada, último bloque («Take privacy with you.») | Letras claras sobre fondo claro: no se leía. Le faltaba el fondo de tinta desde #663. Ya estaba en producción |
| Isla de actividades | «Answer», «Undo» y «Call back» en tinta sobre tinta: no se leían. Ahora son lima. Ya estaba en producción |
| Teléfono plegable de la portada (181 imágenes) y su película | Enseñaban la app de noviembre. Llevan las pantallas de hoy (`scripts/landing/duo_redress.py`); la película nueva dura 30 s |
| Fotos de las manos de la portada | Pared azul grisácea; ahora lima |
| Galería de `/docs/brand` y `/docs/guide` | Dibujos de noviembre, con azul, otra letra y un token que no existe («HLC»). Son capturas de la app con datos de ejemplo (`scripts/ui/press-shots.mjs`) |
| Portada del repositorio (`assets/launch`) | La tarjeta de pago, el diagrama y la tarjeta social, redibujados |
| Llamadas, avisos, correos, ventana de conectar wallet, página de país bloqueado, sin conexión y errores | Colores, letras o textos de antes |
| Animaciones Lottie que se usan (5) | Grises, azul marino y otra lima (`scripts/brand/lottie.mjs`) |
| Personas sin foto | Cualquier color de la rueda; ahora, nueve parejas de la marca (`lib/brand/person.ts`) |
| Carné del perfil (tarjeta del QR) | Grises y un azul de antes. El código sigue oscuro sobre blanco |
| Pantallas de error del chat y de la app | Decían «System Error. Module decoupling error»; ahora dicen qué ha pasado y qué hacer |
| `/verify` | El botón «Start verification» medía 25 px de alto |
| Avisos y errores | Había unos treinta naranjas y rojos; queda un aviso y un peligro, con su fondo y su línea |
| Dorado | Solo para personas verificadas. Sale de botones, pasos hechos, menciones, códigos QR y partículas de la wallet |
| `/beta`, `/alpha`, `/fees`, `/protocol`, `/u` | Sin sesión mandaban a `/connect` aunque el servidor las da por públicas. Se abren |

## Qué no se ha tocado

- **El logo de Ledger Chat**, por decisión del operador. `test/unit/brand/ledger-chat-logo.test.ts` guarda la huella de cada archivo y falla si alguno cambia.
- **El logo de Aztec** sigue apagado.
- La lógica de la wallet, la identidad, los pagos, los topes y el acceso. En los archivos protegidos cambian colores y letras; sus huellas se han vuelto a grabar por eso.
- Los textos legales vinculantes, y la frase que dice que Ledger Chat no está afiliado a Aztec Labs ni a la Aztec Foundation.

## Comprobaciones

| Qué | Cómo | Resultado |
|---|---|---|
| Colores, letras y contraste pintados | `scripts/ui/brand-audit.mjs`, 246 pantallas, y 18 más con sesión | Ningún texto por debajo de 4,5:1 sobre fondo liso. Quedan siete avisos, y son los logos, el QR (oscuro sobre blanco para que se lea), los emojis del sistema y el borde de su selector |
| Pruebas | `npx vitest run` | 6017 pasan, 0 fallan, 67 se saltan. Una fallaba ya en `main` por el cambio de la campana (088613d3): a la fila de prueba le faltaba la fecha. Corregida |
| Tipos y lint | `tsc --noEmit`, `next lint` | Sin errores |
| La marca en las fuentes | `npm run check:brand` (ahora también falla con una tipografía del dispositivo o un rosa) | Pasa |
| Textos y patrones prohibidos, documentos | `check-forbidden-copy.mjs`, `forbidden-patterns.mjs`, `docs/check-consistency.mjs` | Pasa |
| Compilación de producción | `next build` | Pasa |
| Regalos de punta a punta, a 390 px | `scripts/ui/gifts-free-e2e.ts`, `scripts/ui/gifts-e2e.ts` | Pasan las dos |
| Teléfono plegable: cuánto de cada pantalla sigue pareciendo la vieja | `duo_redress.py`, 181 ángulos, dos tamaños | De 47° a 180°, como mucho un 5 % en el filo donde el cuerpo oscuro tapa la pantalla; miradas a ojo unas 40 imágenes |
| Superficies protegidas | Comparación sin colores ni letras con `main` | Solo cambian colores, letras, sombras y un tamaño de título |

## No verificado

- Un iPhone y un Android de verdad, y producción.
- Las traducciones nuevas (es, de, ru, zh) no las ha leído una persona nativa.
- Las páginas que piden sesión se han mirado con una sesión de prueba y sin base de datos: sus listas salen vacías.
