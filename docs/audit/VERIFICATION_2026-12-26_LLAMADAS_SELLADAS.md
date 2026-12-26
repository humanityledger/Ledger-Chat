# Llamadas selladas: quién está al otro lado, y un segundo cifrado poscuántico (26-dic-2026)

Revisión interna, en el laboratorio. No sustituye a una auditoría externa ni a dos teléfonos reales. Cómo funciona y qué no hace: `docs/CALLS.md`.

## Qué había

La voz y el vídeo van cifrados entre los dos navegadores (DTLS-SRTP), con los dos límites de cualquier llamada WebRTC:

- Hay que fiarse del servidor que pone en contacto a los dos aparatos, porque es él quien entrega los certificados.
- Quien grabe hoy una llamada podría abrirla el día que exista un ordenador cuántico grande: el acuerdo de claves del navegador es de curva elíptica en casi todos.

## Qué hay ahora, entre dos apps nuevas

| Prueba | Resultado |
|---|---|
| El de en medio pasa la llamada con sus certificados | El teléfono de quien contesta corta en 0,2 s. A esa persona no la oye; de quien llama le llegan 6 paquetes (0,1 s) |
| El de en medio contesta él y se hace pasar por una app antigua | Se corta a los 4,6 s, cuando llega la respuesta firmada de la persona. Hasta entonces oye a quien llama |
| El de en medio, además, cambia el nombre de la llamada | No le sirve. Se corta entre 0,3 y 7 s después de contestar, según lo que tarde el mensaje firmado |
| Alguien entra con otro certificado en una llamada ya confirmada | No se le contesta, y la llamada sigue |
| Certificado escrito de forma rara (SHA-384, dos a la vez, ninguno) | Se corta |
| Quitar la clave a quien recibe, en Chrome | De 14 imágenes en 1,5 s a ninguna. En la pantalla compartida, de 30 en 2 s a ninguna |
| Otras claves, con sonido e imagen reales (`scripts/calls/seal-engines.mjs`) | Ni una imagen ni un sonido, en VP8 y en H.264 |

El ataque se probó solo en el laboratorio, y su código no está en el repositorio.

## Que no rompe nada

- Las 54 situaciones del banco con llamadas selladas, 27 de voz y 27 de vídeo: bien. Incluyen perder la red, pasar de voz a vídeo, compartir pantalla, colgar, volver a llamar y llamarse los dos a la vez.
- App nueva con la publicada, en los dos sentidos: se llaman como hasta ahora, sin sellar. 33 de 34 situaciones bien. La que falló descubrió que colgar los dos a la vez podía volver a llamar, y está corregido en la #876.
- Con 60 kbps de subida, la voz pierde lo mismo que sin sellar (4 %).
- 31 llamadas seguidas sin atascos. La memoria no crece si va también la propuesta #877: sin ella crece igual que en la app publicada.

## Lo que falló al publicarlo

La primera versión se publicó con dos comprobaciones de GitHub en rojo, y tenían razón. En Chrome 143 a 158, la llamada se quedaba sin sonido a los pocos segundos si se contestaba antes de que llegara el mensaje, o si las dos personas se llamaban a la vez. El banco de aquí usaba Chrome 159, donde no pasa.

La causa: esas versiones aceptan que se ponga el cifrado en una llamada en marcha, y luego no lo usan. Ahora se pone siempre desde el principio. Y si algún navegador hiciera algo parecido, los dos lados lo notan y siguen sin el segundo cifrado, pero con sonido.

El banco entero, con la corrección: 54 de 54 situaciones en Chrome 143, 54 de 54 en el 158 y 54 de 54 en el 159.

## Cuánto cuesta

| | Este ordenador | Seis veces más lento, como un móvil modesto |
|---|---|---|
| Preparar las claves antes de llamar | 2 ms | 11 ms |
| Contestar | 3 ms | 14 ms |
| Comprobar a quien contesta | 6 ms | 17 ms |
| Sellar y abrir un trozo de voz (50 por segundo) | 0,03 ms | 0,16 ms |
| Sellar y abrir una imagen (30 por segundo) | 0,06 ms | 0,3 ms |

- Unos 8 kbps más de voz en cada sentido, por los 19 bytes que lleva cada trozo.
- La voz sale cuando los dos tienen las claves: una ida y vuelta más, y 1,5 s como mucho si algo falla.
- El mensaje que hace sonar el teléfono pasa a pesar 1,9 KB.

## La segunda lectura

Alguien que no había visto el razonamiento recibió el cambio con el encargo de demostrar que estaba mal. Encontró tres fallos bloqueantes, ya corregidos y con su prueba:

1. La respuesta firmada no llegaba nunca a quien tenía que compararla. Quien contestara haciéndose pasar por una app antigua no se descubría.
2. Un certificado escrito con otro algoritmo pasaba por bueno.
3. La pantalla podía decir «confirmado» por una conexión mientras la llamada iba por otra.

Volvió a leerlo ya corregido, y encontró otro bloqueante y cuatro menores. También están corregidos y con su prueba:

4. El nombre de la llamada viaja sin firmar, y con un nombre cambiado se dejaba de comparar el certificado. Ahora ese nombre no decide nada.

La tercera versión la ha leído solo quien la escribió.

## Sin verificar

- Dos teléfonos reales. **Es lo primero que hay que hacer cuando esté publicado.**
- Safari y Firefox: en ellos se comprueba quién está al otro lado, y el segundo cifrado queda apagado hasta probarlo en aparatos reales.
- Ninguna revisión externa. Las firmas no son poscuánticas: esto protege lo que se grabe hoy, no una llamada atacada por quien ya tenga un ordenador cuántico.

## Si algo va mal

`NEXT_PUBLIC_CALL_SEAL=0` en Railway y publicar de nuevo: las llamadas vuelven a ser como antes, y las apps que ya lo tengan se entienden con las demás.
