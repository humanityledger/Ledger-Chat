# Lo que escriben otros se lee con un tiempo y un tamaño máximos · 26-dic-2026

Revisión interna (cuenta 2). En laboratorio, contra servidores locales. Nada tocó producción. Cierra C2-015 y C2-016; el detalle se da en privado hasta que se publique.

## Qué cambia
| Dónde | Ahora |
|---|---|
| Vista previa de un enlace | La cabecera de la página se lee de una pasada (`lib/security/htmlHead.ts`), sin expresiones regulares sobre el texto |
| Buscar el final de la cabecera | Solo en lo que acaba de llegar (`lib/security/publicFetch.ts`) |
| Avisos a los dispositivos | Del servicio de avisos se toma el código de respuesta y nada más: 10 s en total y 16 KB (`lib/push/devices.ts`) |
| Primeras palabras de un mensaje en un aviso | Se miran 1.000 caracteres (`lib/push/previewText.ts`) |
| Informe de un problema de entrega | 2.000 caracteres, sin partir una palabra |

## Evidencia
- Doce formas de página de 300 KB escritas para tardar: la peor, 8 ms (`html-head`).
- Un servicio de avisos que no termina de contestar, que calla, que contesta letra a letra o que cambia de protocolo: siempre se acaba, y nunca se guarda lo que manda (`push/deliver`, con un servidor real).
- 412 expresiones regulares de la zona del servidor y de los mensajes, pasadas por `recheck`: 14 avisos. Doce reciben textos ya cortos; las otras dos están arregladas aquí.
- Cada condición nueva, quitada una a una: siempre cae una prueba.
- Batería entera sobre la rama: 7.579 pasan, ningún fallo.

## Lo que encontró una segunda lectura, y quedó arreglado
- Una comilla suelta en la página (27", Don't) escondía todo lo que venía después: la vista previa se quedaba en el dominio.
- La búsqueda del final de la cabecera volvía a leer la página entera con cada trozo.
- Un servicio de avisos que contestaba 101 dejaba la petición esperando para siempre. Ya pasaba antes.
- Descripciones de más de 4 KB y páginas con cientos de enlaces perdían su vista previa.

## No verificado
- Páginas reales: desde el laboratorio no se llega a internet.
- Los servicios de avisos de Google, Apple y Mozilla. Las cabeceras y el cuerpo salen de la misma biblioteca que antes.
