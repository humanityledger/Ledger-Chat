# Deploying Ledger Chat

Rewritten on 24 December 2026 against the code. The earlier text described LiveKit, a testnet and Base Sepolia: none of
that is what runs. What each piece is and what happens when it fails: `docs/DEPLOYMENT_TOPOLOGY.md`. Going back to an
earlier version: `docs/runbooks/rollback.md`.

## How a version reaches people

1. A pull request is merged into `main`. Railway starts at once: it does **not** wait for the GitHub checks.
2. It builds the image with `Dockerfile` and runs `start.sh`: migrations first, then the server through `scripts/serve.js`.
3. When `/api/health` answers 200 the traffic moves. The old version has the margins of `railway.toml` to finish its requests.
4. `.github/workflows/post-deploy.yml` asks the new version fourteen questions with `scripts/ops/smoke.mjs`, and the server tells the operator if an
   answer is wrong (`lib/ops/github.ts`). By hand: `node scripts/ops/smoke.mjs https://ledgerchat.org`.

Before merging, the required checks have to be green: "Enable auto-merge" in GitHub waits for them for you.

## Variables

Every variable the code reads is in `.env.example`, taken from the code and checked in each pull request.

A missing secret does **not** stop the start by default: it gets a random value for that boot, with a warning in the log, so
everybody is signed out at each deploy and two servers at once do not accept each other's sessions. With `STRICT_START=1`
the version does not start, names what is missing and Railway keeps the previous one. Before turning it on, these names have
to exist in Railway: `ENCLAVE_PIN_PEPPER`, `ENCLAVE_PIN_SECRET`, `NEXTAUTH_SECRET`, `JWT_SECRET`, `ENCRYPTION_KEY`,
`DATABASE_URL`, `REDIS_URL`, `PERSONHOOD_ID_SECRET`.

Names that start with `NEXT_PUBLIC_` are fixed when the image is built and anyone can read them: never a secret there, and
changing one needs a new build, not a restart.

## Database

Migrations live in `prisma/migrations` and `start.sh` applies them, one server at a time. Never `prisma db push` against
production. A change that removes or renames something goes in two deploys (`docs/runbooks/MIGRATIONS.md`): during a deploy
the old version and the new one use the same database.

## In another place

```bash
docker build -t ledger-chat .
docker run -d -p 3000:3000 --env-file .env.production ledger-chat
curl -s "http://localhost:3000/api/health?strict=1"
```

It needs Postgres and Redis. Without Redis it starts and keeps the state in memory, which is only right for one instance.
