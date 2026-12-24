# Llamadas: registro del programa

Programa: `docs/plan/PROMPT_LLAMADAS_2026-12-24.md`. Una línea por hallazgo cerrado o sesión. «Cerrado» exige una prueba que fallaba antes y un PR fusionado; un PR abierto es «en revisión». El estado de cada PR se mira en GitHub, no aquí.

| Fecha | Qué | Rama | Prueba | Falta |
|---|---|---|---|---|
| 24-dic-2026 | L-22: los documentos de LiveKit dicen que no describen esta app | `claude/prompt-llamadas` | Lectura del código: ni `package.json` ni `app/` usan LiveKit; `/api/call/token` está en `lib/security/retiredRoutes.ts` | Decidir si se borran |
| 24-dic-2026 | L-01, L-02, L-03, L-04, L-23, L-24: las dos pantallas dicen lo mismo | `claude/llamadas-dos-pantallas` | `docs/audit/VERIFICATION_2026-12-24_CALLS_TWO_SCREENS.md` y `scripts/ui/calls-two-person.mjs` (L-21) | iPhone y Android reales, red real |

## Lo que nadie ha comprobado todavía

- Un teléfono de verdad, en ningún sentido. Safari solo se prueba donde lo hace el CI, y no con llamadas.
- Una red 3G, 4G o 5G de verdad.
- Qué servidor de señalización usa producción (F0).
- El retardo de boca a oído (15.3).
