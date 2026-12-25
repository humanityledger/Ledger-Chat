# Verification, 25 December 2026: the web can be built again and compared

Branch `claude/web-verificable`. Page: `docs/ops/reproducible-builds.md`.

## Evidence

| Check | Result |
|---|---|
| `test/unit/repro/release.test.ts`: a local site that changes a script, takes one away, adds one of its own or of another site, changes its list, or has none | Each one is found, except the site that changes its files and its list together, which needs the root of an independent build; that is a test too |
| A value set by mistake (`NEXT_PUBLIC_…=sk_live_…`) | Its name is listed, never its value |
| The address of the list, without a session and from a country where the app is closed | Open |
| The built server against its list | Passes in CI (run 51695742759) |
| Two builds in two computers **and two folders** | **They differ**: 44 of the 908 files, nearly all of them pages of `app/` (same run). #784 and #790 were merged before this finished |
| Why | Next.js numbers the modules of a page by their full path. A small app with the same Next.js (15.5.29) gives equal files twice in one folder, and others in another folder |
| Two builds in two computers and the same folder | Workflow «Same build again» of `claude/misma-carpeta` |

## Not verified

- On ledgerchat.org: the list exists from the first deploy with this change. This environment cannot reach the site.
- That Railway gives `RAILWAY_GIT_COMMIT_SHA` to the build. Without it the list says that the commit is unknown and the nightly run fails, which is right.
- The time and the memory that the step adds to a deploy: it reads and hashes the files of `.next/static` once.
