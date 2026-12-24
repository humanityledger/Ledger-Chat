# El idioma se descarga una vez: comprobaciones del 24-12-2026

Antes, cada página llevaba dentro el diccionario entero de su idioma: 720 KB en español, 960 KB en ruso, otra vez en cada carga. Ahora la app nombra un archivo, `/i18n/es.<hash>.js`, que el navegador descarga una vez y guarda hasta que cambie un texto. Las páginas ligeras (portada en el móvil, `/play`, `/agent/chat`) llevan solo los suyos. En inglés no cambia nada.

## Medido

Misma máquina, compilación de antes y de ahora. HTML comprimido, en español:

| Página | Antes | Ahora |
|---|---|---|
| Portada en el móvil | 310 KB | 95 KB |
| `/chat` | 257 KB | 19 KB |
| `/connect` | 258 KB | 20 KB |
| `/docs` | 251 KB | 13 KB |
| `/play` | 258 KB | 22 KB |

El archivo de idioma pesa 239 KB comprimido en español y 279 KB en ruso, una sola vez.

Móvil simulado en Chrome (1,6 Mbit/s, 150 ms, procesador cuatro veces más lento), mediana de tres. «Responde» es cuando React toma la página:

| Página | Primera visita | Segunda visita |
|---|---|---|
| Portada | 4,1 → 3,1 s | 2,0 → 1,0 s |
| `/connect` | 5,1 → 2,4 s | 2,7 → 0,6 s |
| `/docs` | 5,8 → 2,6 s | 3,1 → 1,3 s |

## Comprobado

- **Ningún texto perdido:** 78 páginas comparadas, antes y después, en español, alemán, ruso y chino, en móvil y ordenador. Cinco salieron distintas, y las cinco por contenido que cambia solo (nombres de ejemplo al azar y el aviso de mantenimiento).
- Repetida con `main` unido y compilada como en producción: 28 distintas, ninguna por falta de traducción. 11 son pantallas de prueba y 4 son `/agent/chat`, que en producción están apagadas; 10 son textos que cambió `main` (`/how-it-works`, `/security`, `/changelog`); 3 cambian solas (`/beta`, `/status`).
- La lista de textos de cada página ligera se genera siguiendo sus importaciones con el compilador (`scripts/page-strings.mjs`); un test falla si se queda atrás.
- Si el archivo falla, llega roto o tarda más de 8 segundos, la página arranca en inglés, lo pide otra vez y cambia sola.
- El service worker lo guarda para usar la app sin conexión, y conserva solo la versión actual.

## Encontrado por el camino

- Next.js 15.5 quita `Content-Encoding` de lo que envía una ruta y no comprime lo que responde (su compresor no reconoce el tipo de contenido). Para este archivo se resuelve en `next.config.js`. **El resto de las rutas `/api` sigue saliendo sin comprimir**, salvo que lo haga el servidor de delante: queda por mirar en producción.
- La primera versión de este cambio pasaba los tests y dejaba 40 de las 78 páginas en inglés o en blanco. Lo descubrió la comparación con el navegador, no los tests.

## No verificado

Safari en un iPhone real, y el efecto en producción.
