# Llamadas: qué se rompía cuando dos personas van más rápido que la red (26-dic-2026)

Revisión interna, en el laboratorio. No sustituye a una auditoría externa ni a dos teléfonos reales.

Dos personas en la app compilada, en dos navegadores Chrome 159, con PeerJS, WebRTC y nuestro servidor de señal de verdad. La novedad del banco (`scripts/ui/calls-two-person.mjs`) es que los mensajes del chat **llegan**, y con retraso, como en la calle. Antes no llegaban nunca, y por eso estos fallos no se veían.

## Fallos de la app publicada, reproducidos y corregidos

| Situación | Antes | Ahora |
|---|---|---|
| Las dos personas se llaman a la vez | Las dos se quedan en «Conectando» hasta que se rinden | Una sola llamada. También entre la app nueva y la publicada hoy |
| Rechazas antes de que llegue el mensaje de la llamada | El teléfono vuelve a sonar | No vuelve a sonar |
| Cuelgan y llamas de vuelta enseguida | El mensaje de la primera despedida corta la segunda llamada | La segunda sigue |
| Cuelgas y vuelves a llamar | Se queda en «Conectando» | Conecta |
| Contestas antes de que llegue el mensaje | La pantalla se queda en «Conectando», con los botones apagados, y nadie habla | Vale el primer toque, y si algo impide contestar los botones vuelven |
| Llamas cuando se ha perdido el servidor de señal | «Vuelve a intentarlo en un momento» | Conecta al momento: suena en 1,3 s |
| Contestas sin conexión con ese servidor | Se corta en tu lado sin avisar a quien llama, que sigue oyendo tono 45 s | Conecta y contesta; si no puede, se lo dice. Este fallo se vio leyendo el código |
| Las dos personas cuelgan a la vez | El segundo dedo llega cuando la llamada ya no está en la pantalla. Si cae en «Devolver la llamada», que queda debajo en el chat, vuelve a llamar | Ese toque no cuenta durante 0,7 s |
| Las dos se llaman con unas décimas de diferencia | A quien tocó después le suena la llamada de la otra persona, y tiene que contestar | Hablan. Si la otra llama con vídeo y la suya era de voz, suena, para no encender una cámara que nadie pidió |
| Alguien te llama mientras tu llamada a otra persona se prepara | La pantalla pone el nombre de la persona a la que ibas a llamar | El de quien llama. Este fallo se vio leyendo el código |

La causa común: una llamada se anuncia y se despide dos veces, directamente entre los aparatos y con un mensaje que llega después, y nada decía de qué llamada era cada uno. Ahora cada llamada tiene nombre (`lib/calls/call-ids.ts`). Los clientes instalados lo entienden desde el 18 de diciembre.

## Gente

| | Antes | Ahora |
|---|---|---|
| Personas en un servidor de señal | 5.000; la 5.001 se quedaba fuera | 50.000 por defecto (`RELAY_PEER_MAX_CLIENTS`) |
| Entradas por minuto desde una misma operadora móvil | 120 | 6.000, y una dirección ocupa como mucho uno de cada veinte sitios |
| Volver tras un reinicio del servidor | Todas a la vez, a los 1,5 s, con dos peticiones más a la web cada una | Repartidas entre 1 y 15 s, y sin pedir otra vez las credenciales que aún valen |
| Con el servidor caído, o el teléfono sin red | Un intento cada 2 s, sin fin | Cada vez más espaciados, hasta uno por minuto; sin red, ninguno |
| Mensajes de «sigo aquí» | Uno cada 5 s por persona | Uno cada 25 s |
| App en segundo plano | El aviso llega justo cuando el servidor da por perdida a la persona | El servidor pregunta al navegador, que contesta solo |

Medido con 18.000 personas a la vez (`scripts/load/signalling.mjs`): 4,7 % de un procesador, 6,6 KB por persona, una oferta llega en 0,3 ms. Es el máximo de esta máquina, no el del servidor.

## Repetido

- Las siete situaciones de la primera tabla, tres veces seguidas cada una, sin un fallo. Con la app publicada fallan seis.
- Todas las situaciones del banco, en vídeo y en voz: 42 de 43. La que falló fue la máquina quedándose sin memoria: cada llamada dejaba unos 90 MB en la página, también en la app publicada. Se arregla en otra propuesta, y con ella 31 llamadas seguidas acaban todas bien.
- La app nueva con la publicada, en los dos sentidos.

## Segunda lectura

Alguien que no había visto el razonamiento recibió el cambio con el encargo de demostrar que estaba mal. Encontró, y está corregido:

- Si quien llama recargaba la página y volvía a llamar mientras sonaba, la llamada quedaba con dos nombres y no se recuperaba de un cambio de red. Lo había introducido este mismo cambio.
- Un segundo aparato de la misma persona podía no poder contestar.
- Tras hablar con alguien que usa la app anterior, su siguiente llamada podía no sonar si entraba solo por el mensaje. También lo había introducido este cambio.
- Si volvían a llamar con vídeo mientras sonaba la primera, se contestaba como llamada de voz, y dejaba de sonar antes de tiempo.
- Las reglas para apps sin nombre de llamada dependían de los relojes. Ahora cuentan mensajes.
- En el servidor, quien se despedía sin cerrar la conexión la seguía ocupando.

## Sin verificar

- Teléfonos reales, iPhone y Safari, redes móviles reales.
- **Las llamadas de hoy pasan por el servidor público de PeerJS**: en Railway no están puestos ni `NEXT_PUBLIC_PEERJS_HOST` ni nuestro relé. Es gratuito, de terceros y sin garantías. Nada de la tabla «Gente» que depende del servidor vale hasta que se use el nuestro.
- Más de 18.000 personas en un servidor. Dos servidores no se ven entre sí.
