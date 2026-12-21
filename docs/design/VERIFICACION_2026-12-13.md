# Verificación de los 300 diseños

13 de diciembre de 2026. Lienzo «Ledger Chat: 300 diseños» (Claude Design). Fuente y herramientas en `docs/design/canvas/`.

## Resultado

| | Primera pasada | Final |
|---|---|---|
| Pantallas con algún hallazgo | 134 de 302 | 13 |
| Hallazgos | 519 | 58, todos revisados a mano e intencionados |
| Hallazgos sin explicar | — | **0** |

Los 58 que quedan están en `docs/design/canvas/verify/allow.json`, cada uno con su motivo. Son vistas previas de una línea en listas, hojas y menús que se ponen encima del chat a propósito, la fila deslizada para enseñar sus acciones y las marcas de los pasos del control de tamaño de texto.

## Qué se comprueba

Cada pantalla se abre en Chromium a su tamaño real (móvil 390 × 844, escritorio 1440 × 900) y otra vez más pequeña (360 × 740 y 1280 × 800), con la fuente Inter instalada y con «reducir movimiento» activado. Las pantallas interactivas se ejecutan con su lógica. Después se pulsan todos sus controles, uno a uno, y se repiten todas las comprobaciones tras cada pulsación.

- **Estructura:** etiquetas bien cerradas, un solo `h1`, títulos sin saltos de nivel, ids sin repetir y datos del lienzo válidos.
- **Accesibilidad:**
  - todo control tiene nombre;
  - los interruptores, radios y casillas tienen `aria-checked`;
  - los radios están dentro de su `radiogroup`;
  - todo campo tiene etiqueta y toda imagen, `alt`.
- **Tamaño táctil:** ningún control mide menos de 32 px en ningún lado. Los interruptores tienen un área ampliada a 44 px de alto y los enlaces sueltos miden 44 px.
- **Texto:**
  - nada por debajo de 12 px;
  - contraste WCAG AA (4,5:1, o 3:1 en texto grande), calculado con lo que se pinta realmente detrás, velos incluidos;
  - ningún botón parte su texto en dos líneas.
- **Composición:** nada se sale de la pantalla, nada queda recortado, ningún texto se solapa con otro ni queda tapado, y no hay puntos suspensivos fuera de los casos permitidos.
- **Norma:** ninguna animación en bucle, ningún punto de color como estado y el dorado solo para la verificación humana y el logo.
- **Contenido:**
  - sin afirmaciones de auditoría, garantías ni promesas absolutas;
  - sin texto de relleno ni huecos sin resolver;
  - puntuación y signos emparejados;
  - ninguna pantalla duplicada.
- **Lienzo:** los 300 números del catálogo aparecen una sola vez, sin pantallas solapadas y con todos los enlaces entre pantallas apuntando a archivos que existen.
- **Revisión a ojo:** hojas de contacto de las 301 pantallas y capturas a tamaño real de cada una que tuvo un hallazgo.

## Qué se corrigió

1. Textos de 9 a 11,5 px (horas de los mensajes, etiquetas de la barra inferior, tipos de archivo): ahora 12 px. La miniatura de historia ya no lleva texto, solo líneas decorativas.
2. Interruptores de 28 px de alto: área táctil ampliada a 44 px sin cambiar su aspecto.
3. Enlaces sueltos de 17 px de alto (Estado, Ayuda, «Ver todo»…): ahora miden 44 px.
4. Ancho de pantalla fijo en 390 px: ahora es fluido y se comprueba también a 360 px.
5. Filtro «No leídos · 2» partido en tres líneas en la lista de escritorio: ahora va en una línea y los filtros se desplazan si no caben.
6. Fila de historias cortada en el borde a 360 px: ahora se desplaza en horizontal.
7. Enlace del perfil cortado (`ledgerchat.org/@lucia.rome…`): ahora pasa de línea después de la barra.
8. Filas de actividad de la wallet cortadas con «…» a 360 px: ahora pasan de línea.
9. Menú de un mensaje: el mensaje se veía dos veces bajo el velo, y el aviso blanco sobre el velo tenía un contraste de unos 3:1. Ahora el original se oculta y el aviso va dentro del menú.
10. Aviso en la pantalla de bloqueo con contraste 4,28:1: ahora tiene un fondo más claro.
11. Historial de llamadas: las filas habían perdido el tipo, la hora y el botón de llamar. Ahora están completas.
12. Dorado usado en el candado del pago privado, en el del acuerdo y en un sello sin nombre en la tarjeta de la wallet. Ahora esos candados son neutros, y el sello es una marca con nombre («Persona verificada») junto al titular.
13. Indicador de «escribiendo» hecho con puntos: ahora es texto.
14. Botón «Continuar» con aspecto desactivado pero activo: ahora lleva `aria-disabled`.
15. Radios del tema fuera de su `radiogroup`.
16. Botones de llamada en un grupo del que te han quitado y en temas de comunidad: quitados, y en los temas hay un botón de buscar.
17. «Reclamar» un acuerdo con la propia usuaria: ahora la contraparte es otra persona.
18. Datos inventados: que las solicitudes filtradas se borran a los 30 días y que las denuncias se responden en menos de 24 h. Ahora son `[PLAZO]` y `[PLAZO DE RESPUESTA]`.
19. Botones con el texto partido en dos líneas: etiquetas más cortas o botones apilados.
20. Iniciales distintas para la misma persona («SA» frente a «SR»): ahora salen siempre del nombre.

## Lo que falta para integrar

**Datos de producto que hay que decidir o leer del código (no se inventan):** `[VERSIÓN]`, `[VERSIÓN MÍNIMA]` de navegadores, `[VERSIÓN DE LOS TÉRMINOS]`, `[LÍMITE POR PAGO]`, `[LÍMITE MENSUAL]`, `[LÍMITE DE PRUEBA]`, `[MÁXIMO DE MIEMBROS]`, `[MÁXIMO DE MIEMBROS DE GRUPO]`, `[TAMAÑO MÁXIMO]`, `[PLAZO]`, `[PLAZO DE RESPUESTA]`, `[PLAZO PARA VOLVER A PEDIR]`, `[PLAZO DE SESIÓN]`, `[PLAZO DE EDICIÓN]`, `[TIEMPO ESTIMADO]`, `[TIEMPO TÍPICO]`, `[FECHA DE FIN DE LA BETA]`, `[FECHA DE CIERRE]`, `[QUÉ MÁS SE BORRA EN EL SERVIDOR]`, `[NOMBRE DEL SERVICIO Y SU POLÍTICA]` y `[COMISIÓN MÁXIMA LEÍDA DE LA RED]`. En total, 34 marcadores distintos en 46 pantallas, contando también los de contenido de ejemplo (`[LUGAR]`, `[PROVEEDOR]`, `[CÓDIGO]`…).

**Funciones que la app aún no tiene:** los emoji propios, los subtítulos en notas de voz, el comprobante de un pago y pagar a alguien sin wallet (necesita un contrato de reclamación). Están marcadas en sus pantallas.

**Acuerdos y pago por tiempo:** sus pantallas dicen que hoy funcionan en la red de pruebas y que en Aztec Alpha se activarán cuando haya una auditoría externa (`audit: null`).

## Límites de esta verificación

- La lógica de las pantallas interactivas se ejecutó con un sustituto mínimo del motor del lienzo (`verify/dcshim.js`), no con el motor real. El lienzo publicado no se ha revisado con el visor de Claude Design.
- Solo Chromium. No se ha probado con un lector de pantalla real ni en Safari o Firefox.
- El modo oscuro tiene sus propias pantallas (230 y 231); el resto se verificó solo en claro.
