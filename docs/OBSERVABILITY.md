# What is measured

Rewritten on 24 December 2026. The earlier text listed about thirty `hl_*` metrics, a Prometheus endpoint, Grafana and
PagerDuty. None of it was ever built (IA-10, `docs/audit/INTERNAL_AUDIT_2026-11-18.md`). This is what exists:

| What | Where |
|---|---|
| State of each part, with 90 days of history | `/status`, `lib/status/summary.ts` |
| Payments and messages that fail, the Aztec node, the jobs | `GET /api/status/alpha`, `lib/ops/counters.ts` |
| Every uncaught error of the server, with a code to find it | `lib/ops/errors.ts`, `docs/ops/error-tracking.md` |
| What wakes the operator up | `lib/ops/watch.ts`, `docs/ops/alerts.md` |
| Load and capacity, measured in local | `docs/ops/metrics.md`, `docs/infra/capacity.md` |
| Time per query | `pg_stat_statements` in Postgres |
| Requests, 5xx, latency, memory and processor | Railway |

**Privacy.** Counters hold codes and hours, never an account, an address or a text. What the server writes goes through
`lib/ops/scrub.ts`. There is no telemetry from people's devices beyond the two anonymous reports of a message or a payment
that failed.
