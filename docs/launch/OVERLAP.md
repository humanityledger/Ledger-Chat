# Overlap (`/play`)

Juego gratuito de Ledger Chat en `ledgerchat.org/play`. Sustituye a Night Shift (22 dic 2026), que era un cuestionario y no daba motivos para volver.

## La idea

Sale del logo: dos burbujas que se cruzan en oro. Caen burbujas de chat con cara y física real. Dos iguales que se tocan se convierten en la siguiente: escribiendo, enviado, reacción, nota de voz, foto, sticker, llamada, videollamada, grupo, comunidad y, al final, el logo.

## Qué invita a seguir

- **Partidas cortas.** Entre 3 y 8 minutos, con «jugar otra vez» a un toque.
- **Cadenas.** Cada fusión seguida multiplica los puntos hasta ×6 y la nota sube.
- **Presión.** Llega spam que no se funde; se bloquea fusionando a su lado. Cada 24 burbujas sale un tick dorado que sube de nivel lo que toca.
- **Decisiones.** Cambiar la burbuja actual por la siguiente y tres poderes (Vanish, Shake y Upgrade) que se ganan fusionando.
- **Metas.** Ocho escenarios, niveles sin límite, 30 misiones, la partida del día (igual para todos) y retos por enlace con las mismas burbujas.
- **Se puede dejar en cualquier momento.** La partida se guarda sola y se continúa después.

## Lo que se gana es de verdad

| Se consigue | Se usa en Ledger Chat |
|---|---|
| Llegar a cada uno de los 8 escenarios | Ese cielo, como fondo de los chats (`PLAY_WALLPAPERS`) |
| Niveles 3, 6, 10, 15 y 22 | Cinco temas de color (`PLAY_THEMES`), con el mismo contraste mínimo que los demás |
| Niveles 2, 5, 8, 12 y 18 | Estilos de burbuja del juego |
| Niveles 4, 9 y 14 | Un poder más al empezar |

En el chat aparecen en Ajustes, Apariencia del chat: lo ganado se elige como cualquier otro y lo que falta sale con candado y lo que cuesta. No hay dinero, fichas ni plazas de la beta como premio, y nada se compra. Los fondos y temas del juego no se suman a los que anuncia la web.

## Cómo está hecho

- `lib/play/engine.ts`: física y reglas, sin página. Es determinista: la misma semilla y los mismos movimientos dan la misma partida.
- `lib/play/progress.ts`: niveles, misiones, partida del día, retos, premios y guardado.
- `components/play/`: `art.ts` dibuja (canvas, sin imágenes), `sound.ts` hace el sonido en el dispositivo, `game.ts` lleva el reloj y el dedo, `Overlap.tsx` las pantallas.
- Todo queda en el dispositivo (`localStorage`, claves `hl.play.*`). Cerrar sesión en el chat no lo borra. No se sincroniza entre dispositivos.
- Quien edite su almacenamiento solo se regala un fondo. Una clasificación pública exigiría un servidor que repita las partidas; el motor ya lo permite.

La equilibraron partidas simuladas. Puntos por partida (mediana) al dejar caer una burbuja cada 1,25 s: al azar, unos 25.000; pensando cada jugada, unos 67.000.
