# Arranque local, sin Railway

Todo corre en tu máquina. Postgres y Redis salen de `docker-compose.yml`, que ya está en el repositorio. No hace falta ninguna cuenta de pago.

## 1. Base de datos y caché

```bash
POSTGRES_PASSWORD=postgres docker compose up -d postgres redis
```

`docker-compose.yml` exige `POSTGRES_PASSWORD` (no tiene valor por defecto); sin ella, `docker compose` se detiene antes de arrancar.

Solo esos dos servicios. El servicio `app` del compose construye el `Dockerfile` entero, que no necesitas para desarrollar, y `aztec-sandbox` descarga una imagen grande que solo hace falta si vas a tocar contratos.

Levanta Postgres en `localhost:5432` (usuario `postgres`, contraseña `postgres`, base `humanity_ledger`) y Redis en `localhost:6379`.

## 2. Variables de entorno

Crea `.env.local` en la raíz:

```bash
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/humanity_ledger"
REDIS_URL="redis://localhost:6379"

# Obligatoria: middleware.ts lanza al arrancar si falta.
# Genera una: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
JWT_SECRET="<pega aquí los 96 caracteres>"

NEXT_PUBLIC_APP_URL="http://localhost:3000"
NODE_ENV="development"

# Deja el guard de texto plano en modo informe mientras los clientes
# no sellen el cuerpo del mensaje. Ponlo a true solo cuando lo hagan.
CHAT_REQUIRE_SEALED_ENVELOPE="false"
```

Si usas un puerto distinto del 3000, añade `APP_ALLOWED_ORIGINS="http://localhost:PUERTO"` o las mutaciones responderán 403: el CSRF del middleware ahora falla cerrado.

Las claves de terceros (WalletConnect, Moralis, Stripe) no hacen falta para que arranque. `next.config.js` rellena `MORALIS_API_KEY` con un valor de relleno si no existe. Las pantallas que dependan de esos servicios fallarán por su cuenta, no al arrancar.

## 3. Esquema

```bash
npx prisma generate
npx prisma db push
```

`db push` sobre una base local vacía es lo correcto. En producción no: ahí va `prisma migrate deploy`.

## 4. Arrancar

```bash
npm install
npm run dev
```

Queda en **http://localhost:3000**. Ledger Chat está en **http://localhost:3000/chat**.

## 5. Comprobar lo que se cambió

```bash
npx vitest run test/unit/security      # perímetro y guard de texto plano
npx tsc --noEmit                       # tipos (no se ha ejecutado aún)
npx playwright test e2e/shielded-balance-privacy.spec.ts
```

Los tests e2e levantan el servidor solos: `playwright.config.ts` tiene `webServer` apuntando a `npm run dev`.

## Dos cosas que te van a morder

**El geobloqueo.** `middleware.ts` devuelve 451 a las rutas protegidas si la cabecera `x-vercel-ip-country` o `cf-ipcountry` trae US, CU, IR, KP, SY, RU o BY. En local no llega ninguna de las dos, así que no te afecta — pero si pruebas detrás de un proxy que las inyecte, lo vas a ver.

**La página `/chat` es pública.** Está en `PUBLIC_PATHS` con el comentario de que gestiona su propia autenticación. La página carga sin sesión; las rutas de API que usa, no.

## Lo que todavía no está comprobado

Esta guía se escribió leyendo `docker-compose.yml`, `package.json` y `middleware.ts`, no ejecutándolos. No se ha arrancado la aplicación ni una sola vez desde la sesión que la escribió.

## Ledger Studio (AI workspace)

Studio runs on Groq's free tier since November 2026 (it used Anthropic before). It needs one variable, on the server only:

```
GROQ_API_KEY=gsk_...             # required: free key from https://console.groq.com/keys
GROQ_MODEL=openai/gpt-oss-120b   # optional default: openai/gpt-oss-120b | openai/gpt-oss-20b | qwen/qwen3.8-27b
GROQ_TPM_LIMIT=8000              # optional: tokens per minute per model of your Groq plan (8000 on the free tier)
STUDIO_FREE_DAILY_GLOBAL_USD=0.5 # optional: daily ceiling for all Free wallets together, in units of 1M tokens
```

Optional, for independence from any one provider and for billing:

```
STUDIO_LLM_BASE_URL=http://vllm.railway.internal:8000/v1  # self-hosted OpenAI-compatible server (vLLM, SGLang, Ollama, llama.cpp) serving the same model ids; replaces Groq
STUDIO_LLM_API_KEY=...           # its key, if it needs one (none needed otherwise)
STUDIO_FOUNDER_WALLETS=0x...,0x...  # wallets with Studio Pro for life, no allowance limits
STRIPE_PRICE_STUDIO_PRO=price_... # the Stripe price for Pro: $20 USD, recurring monthly
```

Users can also bring their own key (Settings, Plan and usage): Groq, OpenRouter or Together AI. The key stays in their browser, is sent only with their Studio requests, is never stored on the server, and their Studio allowance is not charged.

`npm run studio:check` checks the key and the models without using any quota. The free tier allows about 8,000 tokens per minute per model, shared by everyone: each call is sized to fit (the oldest messages of a long chat are left out of that call, and the person is told), and when a model is busy Studio answers with another one. Web search, MCP connectors, the code sandbox and reading images or PDFs are not available on Groq, so Studio does not offer them.
