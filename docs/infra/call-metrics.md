# WebRTC Call Reliability SLOs & Metrics

> **Esto no describe Ledger Chat (24 de diciembre de 2026).** Son objetivos que nadie ha medido. Los que sí se persiguen están en la Parte 6 del programa. Las llamadas de la app son de dos personas, con PeerJS sobre WebRTC, y pasan por un relé TURN (`/api/calls/ice`); no hay LiveKit en el código y `/api/call/token` está retirada (`lib/security/retiredRoutes.ts`). Cómo funcionan hoy: `docs/CALLS.md`. Qué falta: `docs/plan/PROMPT_LLAMADAS_2026-12-24.md`. Se conserva como historia; no lo uses para decidir ni para atender una incidencia.

- Connection success rate target: >= 98.5%
- Time to first frame: < 2.5 seconds
- TURN relay fallback latency overhead: < 45ms
