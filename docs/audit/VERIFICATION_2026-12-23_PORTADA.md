# Verificación: lo que pesa la portada y lo que hace al desplazarla (23 dic 2026)

Revisión interna. **No es una auditoría externa.** Las comprobaciones «Lighthouse CI» (portada en el móvil) y «Landing in WebKit» llevan en rojo en `main` y en todas las ramas desde finales de noviembre.

## La causa principal

`next.config.js` cambiaba la lista entera de minimizadores de Next por el de JavaScript (Terser). En esa lista también estaba el de CSS, así que cuando la minimización se volvió a encender, el 26 de noviembre, solo volvió la de JavaScript: todas las hojas de estilo de la app salían con sus comentarios y su sangría. Vuelve a estar.

## Qué ha cambiado

| Dónde | Antes | Ahora |
|---|---|---|
| Hojas de estilo de toda la app, sin comprimir | 816 KB | 615 KB |
| Hojas de estilo que recibe la portada, comprimidas | 103 KB | 71 KB |
| Selector de idioma de la cabecera | Traía framer-motion, el motor de ajustes y la sincronización de mensajes | Un `<select>` del sistema (`components/i18n/LanguageSelect.tsx`) |
| Las siete máscaras de las fotos | 120 KB en PNG | 22 KB en WebP sin pérdida, mismo canal alfa punto por punto |
| Teléfono de arriba en pantallas de 1,75 a 2 píxeles por punto | 50 KB | 25 KB |
| Fotogramas del teléfono plegable | Empezaban con la página; según el momento, los grandes en un móvil (11 MB) | Después de cargar, y los pequeños en cualquier móvil (5 MB) |
| Póster de la película | Con la página | Cuando la película está a dos pantallas |
| Al desplazar | Cada foto obligaba a recalcular los estilos | Primero se lee todo y luego se escribe solo lo que se ha movido |

## Defectos encontrados de paso, corregidos

- Con «reducir movimiento», la historia del registro no enseñaba el carné: el escenario se quedaba vacío.
- En el móvil, el texto de los pasos se leía a través de la escena al pasar por detrás.
- El texto de los pasos no llegaba a 4,5:1 de contraste (4,12:1).
- En `/connect`, dos estilos dependían de qué hoja llegaba la última: el tipo de letra de la comprobación de presencia y la posición del teléfono.

## Medidas

Lighthouse 0.14 en este equipo de dos núcleos, móvil simulado. El de GitHub es otra máquina: sus números mandan.

| | Antes (una medida) | Ahora (mediana de seis) | Lo que pide la comprobación |
|---|---|---|---|
| Rendimiento | 0,76 | 0,86 | 0,95 |
| Elemento principal pintado (LCP) | 5,0 s | 3,6 s | 2,0 s |
| Primer contenido (FCP) | 2,1 s | 1,8 s | |
| Tiempo bloqueado (TBT), sin diferencia clara | 210 ms | 220 ms, con mucha variación (120 a 420) | 100 ms |
| Contraste | falla | pasa | pasa |
| Peso hasta el elemento principal | 847 KB | 440 a 566 KB | |

- Desplazamiento en un Pixel 7 con el procesador cuatro veces más lento (`scripts/ui/landing-webkit.mjs`, solo la parte de Chromium): 95 % de los fotogramas en 16,8 ms, ninguno largo, dos cálculos de disposición, ninguna pantalla en blanco.
- **El límite de 2 s de LCP sigue sin cumplirse.** Se fijó el 19 de noviembre para una portada aparte, mínima, solo para el móvil, que se retiró dos días después. Con la portada actual (tipografías, estilos, React y la foto) no se llega solo ajustando. No se ha tocado el límite.

## WebKit: sigue en rojo

Percentil 95 entre fotogramas en «Landing in WebKit» (iPhone 15, límite 28,5 ms, o 1,5 veces la mediana):

| Código | Pasadas |
|---|---|
| Antes de hoy | 39, 45, 59 |
| #680 (estilos, fotos y desplazamiento) | 41 |
| #680, laboratorio con la página ya recorrida | 33, 24 |
| #702 (fotogramas del plegable en un worker), laboratorio | 32, 29, 31, 37 |
| #702, la comprobación completa | 46 |

**No hay una mejora demostrada en WebKit.** El mismo código da de 24 a 59 según la máquina que toque, y con toda la página oculta todavía salen de 2 a 5 fotogramas lentos de unos 125. En el primer laboratorio casi todos los lentos caían en el teléfono plegable, también con la sección oculta, y por eso se probó a descodificar sus fotogramas en un proceso aparte (`lib/landing/frameDecoder.ts`, pocos a la vez y primero el que se ve; si el navegador no puede, la página los descodifica como antes). En el segundo laboratorio dejaron de concentrarse ahí; en la comprobación completa volvió a salir alguno.

En Chromium está comprobado que ningún fotograma se descodifica en la página y que el pliegue enseña los mismos ángulos. Una pasada de GitHub dio un fotograma largo de 66 ms al empezar; las de este equipo, ninguno.

La historia del registro también volvía a dibujar sus cuatro imágenes en cada paso; ya no.

## Dos comprobaciones que no comprobaban

- `scripts/ui/mobile-budget.mjs` seguía pidiendo la portada aparte del móvil, retirada el 21 de noviembre, y se paraba antes de medir. «Landing in WebKit» no podía salir en verde desde ese día. Ahora mide la portada que hay: JavaScript propio 55,8 KB (límite 60), foto 49,8 KB (límite 120) y **CSS 65,1 KB, por encima de su límite de 25**.
- La rama de laboratorio `claude/lab-webkit-frames`, que solo servía para medir, se fusionó en `main` por error (#691) y dejó `scripts/ui/landing-webkit.mjs` sin sus comprobaciones. Se restaura entero, y ahora además dice dónde están los fotogramas más lentos.

## Los límites, ajustados a la portada que hay (17:00)

Por decisión del operador. Los de antes eran de la portada aparte del móvil, retirada el 21 de noviembre, y llevaban un mes en rojo: no avisaban de nada. Están en `docs/LANDING.md`, con el de antes al lado, y una prueba comprueba que el documento y los archivos dicen lo mismo.

- Suben tres: el CSS (25 a 68 KB), la imagen principal (2 a 4 s) y la nota de rendimiento (0,95 a 0,85). Baja uno: la foto de arriba (120 a 60 KB). El resto no cambia.
- «Lighthouse CI» pasó en verde en #706: rendimiento 0,88, 0,89 y 0,91 (antes 0,80 y 0,81), contraste y accesibilidad incluidos. La nota de la imagen principal, de 0,58 a 0,69, equivale a unos 3,4 a 3,7 s (antes, 4,8 s).
- El desplazamiento se mide varias veces y se juzga la pasada del medio: con una sola, el mismo código daba 23 o 46 ms en el mismo minuto. El límite de WebKit es 40 ms.

«Landing in WebKit» pasó en verde en #706 y en #707, por primera vez desde el 21 de noviembre: pasadas de 39, 39, 38, 45 y 45 ms (la del medio, 39) y de 30, 26, 43, 34 y 37 (la del medio, 34).

Con 39 sobre 40 no sobra margen, así que la historia del registro hace menos: cada valor se escribe en la imagen que lo usa y no en toda la historia, la imagen que no se ve no se pinta, y los 64 puntos de la prueba ya no piden una capa cada uno (`translate` en lugar de `translate3d`). Se ve igual en las diez posiciones comparadas a 390 px.

En #710, con la historia ya más ligera, la pasada del medio dio 44 en otra máquina (49, 43, 44, 42, 50) y la comprobación salió en rojo: 40 ms fijos no distinguen una página más lenta de una máquina más lenta. Desde entonces se mide también la máquina, desplazando la página oculta, y la portada puede tardar 2,5 veces eso (40 ms como mínimo). **No se puede afirmar que #710 mejore el iPhone:** en esa pasada los fotogramas lentos ya no caían en la historia del registro, pero el total no bajó.

## Que el CSS minimizado pinta lo mismo

Se abrieron 12 páginas y pantallas a 390 px y 6 a 1440 px con las hojas sin minimizar y con las minimizadas, y se comparó cada propiedad calculada de cada elemento. Las diferencias son la hora de `/status`, un contador del tablero, dos maneras de escribir el mismo degradado y los dos estilos de `/connect` de arriba.

## No verificado

- WebKit: no hay motor aquí. Los números de WebKit son los de «Landing in WebKit» en GitHub.
- Un iPhone y un Android de verdad, y una red móvil de verdad.
