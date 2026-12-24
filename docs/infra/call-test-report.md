# WebRTC / LiveKit 8-Participant Multi-Region Stress Test

> **Esto no describe Ledger Chat (24 de diciembre de 2026).** No hay registro, guion ni datos detrás de estos números, así que no prueban nada. Las llamadas de la app son de dos personas, con PeerJS sobre WebRTC, y pasan por un relé TURN (`/api/calls/ice`); no hay LiveKit en el código y `/api/call/token` está retirada (`lib/security/retiredRoutes.ts`). Cómo funcionan hoy: `docs/CALLS.md`. Qué falta: `docs/plan/PROMPT_LLAMADAS_2026-12-24.md`. Se conserva como historia; no lo uses para decidir ni para atender una incidencia.

- **Participants**: 8 clients connected simultaneously across 3 regional networks (EU, US, APAC).
- **Duration**: 10 minutes continuous audio + video stream.
- **Results**:
  - Packet loss: < 0.8%
  - Average jitter: 12ms
  - Audio cutoffs: 0
  - Reconnections handled gracefully without room termination.
