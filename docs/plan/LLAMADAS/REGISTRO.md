# Llamadas: registro del programa

Programa: `docs/plan/PROMPT_LLAMADAS_2026-12-24.md`. Una línea por hallazgo cerrado o sesión. «Cerrado» exige una prueba que fallaba antes y un PR fusionado; un PR abierto es «en revisión». El estado de cada PR se mira en GitHub, no aquí.

| Fecha | Qué | Rama | Prueba | Falta |
|---|---|---|---|---|
| 24-dic-2026 | L-22: los documentos de LiveKit dicen que no describen esta app | `claude/prompt-llamadas` | Lectura del código: ni `package.json` ni `app/` usan LiveKit; `/api/call/token` está en `lib/security/retiredRoutes.ts` | Decidir si se borran |
| 24-dic-2026 | L-01, L-02, L-03, L-04, L-23, L-24: las dos pantallas dicen lo mismo | `claude/llamadas-dos-pantallas` | `docs/audit/VERIFICATION_2026-12-24_CALLS_TWO_SCREENS.md` y `scripts/ui/calls-two-person.mjs` (L-21) | iPhone y Android reales, red real |
| 24-dic-2026 | L-13, L-16, L-25: cambiar o perder el micrófono o la cámara no acaba la conversación | `claude/llamadas-dispositivos` | `docs/audit/VERIFICATION_2026-12-24_CALL_DEVICES.md` | Móvil con dos cámaras, Safari |
| 24-dic-2026 | L-05, L-06, L-08, L-09 y la voz de L-14: pantalla al tocar y vuelta rápida al cambiar de red. Hallazgo nuevo, L-29: la conexión nueva se tomaba antes de tener camino | `claude/llamadas-arranque-y-red` | `docs/audit/VERIFICATION_2026-12-24_CALL_START_AND_NETWORK.md` | Cambio real de Wi-Fi a datos, Safari |
| 24-dic-2026 | L-10, L-12 y parte de L-11: en una red que no da para todo, la voz va primero | `claude/llamadas-calidad-adaptativa` | `docs/audit/VERIFICATION_2026-12-24_CALL_WEAK_NETWORKS.md` | Redes reales; el tamaño de paquete de Opus (L-11): `adaptivePtime` no cambia nada en Chromium 159 |

## Lo que nadie ha comprobado todavía

- Un teléfono de verdad, en ningún sentido. Safari solo se prueba donde lo hace el CI, y no con llamadas.
- Una red 3G, 4G o 5G de verdad.
- Qué servidor de señalización usa producción (F0).
- El retardo de boca a oído (15.3).
