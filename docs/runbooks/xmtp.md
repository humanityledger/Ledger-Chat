# Los mensajes no llegan

24-12-2026. Los mensajes viajan por la red de XMTP Labs. **No pasan por nuestro servidor**: si Ledger Chat se cae, quien tenga la app abierta sigue escribiéndose; si se cae XMTP, no escribe nadie.

1. **¿Es de una persona o de todas?** `/api/status/alpha` dice cuántos envíos fallan en 24 horas. Más del 5 % es general.
2. **¿Es suyo el fallo?** Mira la página de estado de XMTP y prueba tú: un mensaje entre dos cuentas tuyas.
3. **Si es de XMTP**, no hay nada que tocar. Lo escrito queda en el dispositivo y sale al volver la red. Dilo en público.
4. **Si es de una persona**: que mire el reloj del teléfono (más de 2 minutos de error rompe la entrega; la app lo avisa), el espacio libre y si tiene bloqueado al otro.
5. **Si empezó con un despliegue**: `rollback.md`.

**Nunca pidas a nadie que borre los datos del navegador o desinstale.** Los mensajes están en su dispositivo y se pierden.

El cierre de la red de XMTP Labs a principios de 2027 lo lleva otro programa: `docs/plan/PROMPT_XMTP_PROPIO_2026-12-24.md`.
