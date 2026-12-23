# Mensajes hostiles: un mensaje podía bloquear el chat · 23-dic-2026

- **Hallazgo:** AT-011 (alto). Quien pueda escribirte podía mandar un mensaje que bloquea la pestaña cada vez que se dibuja la lista de chats.
- **Causa:** la vista previa (`formatMessagePreview`) partía y volvía a unir el texto entero por cada envoltorio (respuesta, temporal, hilo, reenvío). El tiempo crecía con el cuadrado del tamaño.
- **Arreglo:** `lib/chat/unwrap-message.ts` recorre el texto una sola vez.

| Tamaño del mensaje | Antes | Después |
|---|---|---|
| 16 KB | 44 ms | menos de 5 ms |
| 64 KB | 769 ms | menos de 5 ms |
| 256 KB | 12.359 ms | menos de 25 ms |

## Evidencia
- Mismo resultado que el código anterior en 200.000 mensajes aleatorios hechos con los mismos marcadores.
- `test/unit/security/hostile-messages.test.ts` (nuevo): 23 funciones que leen lo que escribe otra persona, cada una con 4.000 mensajes falsos o rotos y unos 50 pensados para ser lentos. Ninguna lanza ni pasa de 250 ms.
- `test/unit/{chat,xmtp,sync}`: sin fallos nuevos respecto a `main`.

## Revisado sin hallazgos
Pagos, regalos, adjuntos, reuniones, artículos, acuerdos, encuestas, claves post-cuánticas, sincronización y relevo de historial. Los enlaces de un artículo solo abren `http`, `https` y `mailto`.

## No verificado
- Con dos cuentas reales, y si la red de XMTP recorta antes estos tamaños.
- El dibujo de la burbuja en el navegador con un texto normal de 1 MB.
