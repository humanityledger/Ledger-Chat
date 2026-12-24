# LiveKit Cloud Budget & Quota Alerts

> **Esto no describe Ledger Chat (24 de diciembre de 2026).** Es el presupuesto de un servicio que la app no usa. Las llamadas de la app son de dos personas, con PeerJS sobre WebRTC, y pasan por un relé TURN (`/api/calls/ice`); no hay LiveKit en el código y `/api/call/token` está retirada (`lib/security/retiredRoutes.ts`). Cómo funcionan hoy: `docs/CALLS.md`. Qué falta: `docs/plan/PROMPT_LLAMADAS_2026-12-24.md`. Se conserva como historia; no lo uses para decidir ni para atender una incidencia.

- Allocated Monthly Budget: $250
- Warning Alert: 70% ($175)
- Hard Throttle / Viewer-Only Fallback: 90% ($225)
