# 
# SOVEREIGN TERMINAL  INSTITUTIONAL MULTI-STAGE DOCKER PIPELINE
# Railway Hobby Plan: 8 vCPU / 8 GB RAM
# Architecture: 5-stage build  minimal production runner
# 

#  STAGE 1: RUNTIME BASE 
# Updated to ubuntu:24.04 to satisfy @aztec/bb.js requirements (GLIBCXX_3.4.32 / GCC 13).
FROM ubuntu:24.04 AS runtime
WORKDIR /app

ENV DEBIAN_FRONTEND=noninteractive

# Install runtime libraries + tools needed for Aztec PXE, and Node 22
RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl \
    libstdc++6 \
    procps \
    curl \
    bash \
    ca-certificates \
    && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
    && apt-get install -y nodejs \
    && rm -rf /var/lib/apt/lists/*

# Aztec Network Node & Sequencer Configuration (October 2026 Upgrade Suite)
# Testnet node moves to v6.0.0-rc.3 (azteclabs/aztec:6.0.0-rc.3)
# Mainnet sequencer on v5.2.0 (Rollup deploy block: 25428902 with Nethermind 2.0.0)
# V6 Governance Signalling proposer payload: 0x68396cde7891ADCC65F11e8A5Cec1898AF6AD970
ENV AZTEC_TESTNET_IMAGE="azteclabs/aztec:6.0.0-rc.3" \
    AZTEC_TESTNET_VERSION="v6.0.0-rc.3" \
    AZTEC_MAINNET_VERSION="v5.2.0" \
    GOVERNANCE_PROPOSER_PAYLOAD_ADDRESS="0x68396cde7891ADCC65F11e8A5Cec1898AF6AD970" \
    AZTEC_ROLLUP_DEPLOY_BLOCK="25428902" \
    AZTEC_NETHERMIND_VERSION="2.0.0"

#  STAGE 2: BUILD DEPENDENCIES 
FROM runtime AS build-base

# Consolidate all build-time tools into one layer.
# Retry loop: if the mirror has a transient 404 (e.g. linux-libc-dev removed mid-roll),
# re-run apt-get update to pick up the refreshed index and retry the install.
RUN apt-get update && apt-get install -y --no-install-recommends \
    libc6-dev \
    python3 \
    make \
    g++ \
    gcc \
    cmake \
    git \
    build-essential \
    wget \
    pkg-config \
    libssl-dev \
    || (echo "[build-base] apt-get install failed  refreshing package index and retrying..." \
        && sleep 15 \
        && apt-get update \
        && apt-get install -y --no-install-recommends \
            libc6-dev \
            python3 \
            make \
            g++ \
            gcc \
            cmake \
            git \
            build-essential \
            wget \
            pkg-config \
            libssl-dev) \
    && rm -rf /var/lib/apt/lists/*

#  STAGE 3: INSTALL DEPENDENCIES 
FROM build-base AS deps
WORKDIR /app

COPY package.json package-lock.json ./
# Copy scripts/ before npm ci — required because the postinstall hook runs
# `node scripts/cross-fetch-patch.js` and needs the file to be present.
COPY scripts/ ./scripts/
# Using --legacy-peer-deps for compatibility with older Web3 libraries
# Note: npm ci is preferred for speed and deterministic builds in CI
RUN npm ci --legacy-peer-deps || npm install --legacy-peer-deps

#  STAGE 4: BUILD 
FROM build-base AS builder
WORKDIR /app

# Carry over node_modules from deps stage
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Memory safety and worker controls for Next.js build:
# Restrict workers to 1 so memory is never duplicated across multiple builder cores.
# Set max-old-space-size to 6144MB to comfortably accommodate Next.js + Aztec + Webpack compilation without V8 heap exhaustion.
ENV NEXT_BUILD_WORKERS=1
ENV NODE_OPTIONS="--max-old-space-size=6144"
ENV NEXT_TELEMETRY_DISABLED=1
ENV SKIP_ENV_VALIDATION=true
ENV DATABASE_URL="postgresql://postgres:postgres@localhost:5432/dummy"
ENV DATABASE_URL_UNPOOLED="postgresql://postgres:postgres@localhost:5432/dummy"
ENV NEXTAUTH_SECRET="build_time_dummy_secret_ledgerchat_org_0123456789"
ENV NEXTAUTH_URL="https://ledgerchat.org"
ENV NEXT_PUBLIC_APP_URL="https://ledgerchat.org"

# Aztec wallet configuration, inlined into the client by `next build`.
# Railway passes service variables to a Dockerfile build only when they are
# declared with ARG (docs.railway.com/builds/dockerfiles#using-variables-at-build-time).
# Before 11 November 2026 none was declared, so every build used the defaults
# of lib/aztec/wallet/config.ts (test network, no tokens), whatever Railway held.
# All of them are public values (NEXT_PUBLIC_*), never secrets.
ARG NEXT_PUBLIC_AZTEC_NETWORK
ARG NEXT_PUBLIC_AZTEC_ALPHA_ENABLED
ARG NEXT_PUBLIC_AZTEC_NODE_URL
ARG NEXT_PUBLIC_AZTEC_L1_CHAIN_ID
ARG NEXT_PUBLIC_AZTEC_L1_FROM_BLOCK
ARG NEXT_PUBLIC_AZTEC_EXPLORER
ARG NEXT_PUBLIC_AZTEC_TOKENS
ARG NEXT_PUBLIC_AZTEC_AGREEMENT_CAPS
ARG NEXT_PUBLIC_AZTEC_VALUE_MODE
ARG NEXT_PUBLIC_AZTEC_RPC_MAX_BATCH
ARG NEXT_PUBLIC_AZTEC_SPONSORED_FPC
# Private fees through the shared PrivateFPC (lib/aztec/private-fees.ts): off unless "on".
ARG NEXT_PUBLIC_AZTEC_PRIVATE_FEES
# G7 v3 draft, viewing-key possession check (docs/aztec/G7_V3_IVSK_POSSESSION.md): off unless "on".
ARG NEXT_PUBLIC_G7_IVSK_POP
# Oxide (lib/aztec/oxide/flag.ts): off unless "on", and then only if deployments/aztec-mainnet.json allows it.
ARG NEXT_PUBLIC_OXIDE
# The notice on the landing page about the BN254 advisory: (lib/security/bn254-banner.ts): off unless "on".
ARG NEXT_PUBLIC_BN254_BANNER
ARG NEXT_PUBLIC_AZTEC_FAUCET
# Portal and receiver addresses (docs/PORTAL.md). Empty: the wallet says the portal is not deployed.
ARG NEXT_PUBLIC_HL_PORTAL
ARG NEXT_PUBLIC_HL_RECEIVER_FACTORY
ARG NEXT_PUBLIC_HL_RECEIVER_IMPLEMENTATION
ARG NEXT_PUBLIC_HL_PORTAL_L1_CHAIN_ID
ARG NEXT_PUBLIC_HL_PORTAL_ASSETS
ARG NEXT_PUBLIC_HL_PORTAL_TOKEN_ARTIFACT
ARG NEXT_PUBLIC_HL_PORTAL_DEPLOY_BLOCK
# WalletConnect (Reown) project for the sign-in on phones. Without this ARG the Railway variable never
# reached `next build` and the bundle used the fallback id in next.config.js. Its Reown project must list
# ledgerchat.org (and www.ledgerchat.org if served) in the domain allowlist, or the relay refuses every
# pairing and no wallet app opens.
ARG NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
ARG NEXT_PUBLIC_WC_PROJECT_ID
ARG NEXT_PUBLIC_ONE_CLICK_AUTH
# Calls: our own PeerJS signalling server (docs/CALLS.md). Without these ARGs the Railway variables never
# reach `next build`, and every call goes through the public PeerJS cloud, which is best effort.
ARG NEXT_PUBLIC_PEERJS_HOST
ARG NEXT_PUBLIC_PEERJS_PORT
ARG NEXT_PUBLIC_PEERJS_PATH
ARG NEXT_PUBLIC_PEERJS_KEY
# Ledger Relay (relay/README.md): switch, the organisation's relays, and the optional pin. Without these
# ARGs the Railway variables never reach `next build`: the relay is never used and, with no PeerJS host,
# calls go through the public PeerJS cloud.
ARG NEXT_PUBLIC_LEDGER_RELAY
ARG NEXT_PUBLIC_LEDGER_RELAYS
ARG NEXT_PUBLIC_LEDGER_RELAY_PIN
# Ledger Chat client settings. Without an ARG the Railway variable never reaches `next build` and the
# bundle silently uses the code default (web push, for one, needs NEXT_PUBLIC_VAPID_PUBLIC_KEY here).
# Names read by the code but deliberately not passed to the build are listed, with the reason, in
# test/unit/relay/dockerfile-args.test.ts (NOT_PASSED).
ARG NEXT_PUBLIC_AZTEC_NODE_RELAY
ARG NEXT_PUBLIC_AZTEC_PXE_URL
ARG NEXT_PUBLIC_AZTEC_RPC_URL
ARG NEXT_PUBLIC_DOMAIN
ARG NEXT_PUBLIC_ENCLAVE_PIN_LOCK
ARG NEXT_PUBLIC_LEDGER_RELAY_LIST_KEY
ARG NEXT_PUBLIC_R2_PUBLIC_URL
ARG NEXT_PUBLIC_RP_ID
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_SSE_GATEWAY_URL
ARG NEXT_PUBLIC_TURN_DOMAIN
ARG NEXT_PUBLIC_TURN_URLS
ARG NEXT_PUBLIC_VAPID_PUBLIC_KEY
ARG NEXT_PUBLIC_XMTP_ENV
ARG NEXT_PUBLIC_XMTP_BACKEND_URL
ARG NEXT_PUBLIC_XMTP_BACKEND_ID
ARG NEXT_PUBLIC_NAMES_LOG_KEY
ARG NEXT_PUBLIC_XMTP_SELF_HOSTED
ARG NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC
ARG NEXT_PUBLIC_EVENTS_SSE
ARG NEXT_PUBLIC_CALL_ADAPT
ARG NEXT_PUBLIC_CALL_SEAL
ARG NEXT_PUBLIC_PERF_PROBE
ARG NEXT_PUBLIC_ZK_MODE
# Post-quantum layer in private chats (lib/xmtp/pq-bridge.ts): off unless "1".
ARG NEXT_PUBLIC_PQ_DM
# G8 feature flags (default off). NEXT_PUBLIC_HUMAN_GATE must be built in for the server's
# HUMAN_GATE_REQUIRED to take effect: without it the page cannot show the check (lib/g8/humanGate.ts).
ARG NEXT_PUBLIC_HUMAN_GATE
# Chat first, document later (lib/access/chat-without-document.ts): off unless "on", and only with the human gate.
ARG NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT
ARG NEXT_PUBLIC_PASSKEY_ACCOUNTS
# Second domain for backup passkeys (lib/auth/site-domains.ts). Empty: the feature does not exist in the build.
ARG NEXT_PUBLIC_PASSKEY_BACKUP_DOMAIN
ARG NEXT_PUBLIC_L2_RAILS
# Nemi link and the ZKPassport verifier address (lib/aztec/zkpassport.ts), read by the client bundle.
ARG NEXT_PUBLIC_NEMI_URL
# "Is it still the same person?" (docs/design/SAME_PERSON.md): on unless it says off.
ARG NEXT_PUBLIC_SAME_PERSON
# Claude on the phone with each person's own Anthropic key (docs/design/AGENT_ON_PHONE.md): "1" for everyone, "pilot" for
# AGENT_PILOT_ACCOUNTS (a server variable, not a build one), off otherwise.
ARG NEXT_PUBLIC_AGENT_CHAT
ARG NEXT_PUBLIC_ZKPASSPORT_ADDRESS
# The laboratory of the blind mailboxes (/lab, docs/research/BLIND_MAILBOXES.md). Empty: it says that there are no servers.
ARG NEXT_PUBLIC_BLIND_MAILBOX_A
ARG NEXT_PUBLIC_BLIND_MAILBOX_B
ARG NEXT_PUBLIC_BLIND_MAILBOX_B_OPERATOR
# strict: a token or cap that does not match deployments/aztec-mainnet.json fails the build, so the
# previous deployment keeps running. Every recorded token has been confirmed by the mainnet preflight.
# Set AZTEC_ALPHA_CONFIG_CHECK=warn on the service only to diagnose, never as the normal state.
ARG AZTEC_ALPHA_CONFIG_CHECK=strict

# Step 0: check the Alpha configuration against deployments/aztec-mainnet.json (no-op off Alpha)
RUN node scripts/aztec/check-alpha-config.mjs

# Step 1: Generate Prisma client
RUN npx prisma generate

# Step 1b: the open source licences shown in Settings › About (design 224), from package-lock.json
RUN node scripts/oss-licenses.mjs

# Step 1c: the installer of Ledger Chat Agent for the computer (public/agent), from packages/ledgerchat-agent
RUN node scripts/agent-installer.mjs

# Step 2: Build Next.js application
RUN npx next build

# Step 2b: the list of what this build gives to a browser, so that anybody can build it again and compare
# (docs/ops/reproducible-builds.md). After the build: the commit must not make Docker build again.
ARG RAILWAY_GIT_COMMIT_SHA
RUN node scripts/repro/write-release.mjs

# Step 3: Remove build cache to keep final image compact
RUN rm -rf .next/cache

# STAGE 5: PRODUCTION RUNNER 
FROM runtime AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=8080
ENV HOSTNAME="0.0.0.0"

# Create nextjs system user/group first
RUN id -u nextjs >/dev/null 2>&1 || (groupadd --system --gid 1001 nodejs 2>/dev/null || true; useradd --system --uid 1001 -g nodejs nextjs 2>/dev/null || useradd --system --uid 1001 nextjs 2>/dev/null || true)

# Copy verified production build and necessary runtime assets
COPY --from=builder /app ./

# Fast permission setup: only .next cache and local attachment fallback need write access at runtime, NEVER chown 200,000+ files in node_modules
RUN mkdir -p /app/.next/cache /app/.data/chat-attachments && chown -R nextjs:nodejs /app/.next/cache /app/.data 2>/dev/null || true

# 29 Nov 2026: the ZKPassport verifier (Barretenberg, @aztec/bb.js) downloads its reference string to
# $HOME/.bb-crs. A --system user has no home folder, so every local check failed with "Permission denied
# [/home/nextjs]" and fell back to ZKPassport's own API. Give the user a home folder it can write to.
RUN mkdir -p /home/nextjs/.bb-crs && chown -R nextjs:nodejs /home/nextjs
ENV HOME=/home/nextjs

# Final integrity checks
RUN test -f /app/start.sh || (echo "FATAL: start.sh missing" && exit 1)
RUN chmod +x /app/start.sh

USER nextjs

EXPOSE 3000 8080

# Execute the System boot sequence
CMD ["sh", "/app/start.sh"]

