# CLAUDE.md — Humanity Ledger / Ledger Chat Execution Rules

## §1 Truth & Brand Invariants (Cited by app/layout.tsx)
- Every public/UI/SEO claim MUST match live runtime code (README.md, deployments/aztec-mainnet.json, lib/payments/assets.ts).
- External audit status stays "audit": null until a signed third-party report is committed. Never invent audit claims, legal entities, tax IDs (taxId: null), or treasury multisig addresses.
- Operator legal entity changes (lib/constants/legalEntity.ts) and binding legal copy (lib/docs/pages/legal.ts) obey OD-8: generate diffs/proposals for counsel + the operator (owner of Ledger Chat; see lib/constants/legalEntity.ts), NEVER silently rewrite binding legal terms or set CUSDC_GATES to true without real archived evidence.
- Single authority on network state: deployments/aztec-mainnet.json and docs/audit/START_HERE.md. Ignore legacy docs listed in START_HERE.md §7.
## §2 Token-Saving Execution Protocol (MANDATORY)
- Locate-Before-Read: Always locate exact line ranges via git grep -n scoped to target folders (-- app lib components contracts) BEFORE opening a file.
- Bounded Slices Only: NEVER read entire files >250 lines (LedgerChatV2.tsx, prisma/schema.prisma, lib/aztec/wallet/client.ts). Read exact offset/limit blocks (<=150 lines per read). Never re-read a file you just edited; inspect changes with git diff -- <file>.
- Parallel Batching: Batch independent git grep, file reads, and disjoint file edits in a single turn. Plan the exact diff + regression test BEFORE modifying any file ("Measure twice, edit once").
- Compressed Terminal Output: NEVER dump verbose passing logs into context. Always pipe/filter long test/build/lint commands to show ONLY failure lines or the last 25 lines (--reporter=dot in Vitest, redirect full output to /tmp/ only if exit code != 0).
- Micro-Test Loop: During edits run ONLY the targeted Vitest/Hardhat/TXE spec for that file. Run tsc --noEmit, eslint, and full next build ONLY ONCE at the end of the phase.
- Zero-Drop Checkpointing: Read EXECUTION_LEDGER.md + only the active Phase section from the Master Prompt at session start. Update EXECUTION_LEDGER.md ONLY once right before committing at session end.
## §3 Architecture Guardrails
- requireWallet(req) & getClientIP(req) (lib/security/rateLimiter.ts) are the ONLY valid auth/IP extractors in API routes. Direct x-forwarded-for parsing or x-web3-address/x-wallet-address trust is forbidden.
- Single HTTP session cookie hl_session (+ rotating refresh if used); purge system_handshake, wallet-auth, fake deriveAztecAddress, and legacy simulated QDs routes.
- Zero client/build suppressions: work toward removing @ts-nocheck, @ts-ignore, (prisma as any), ignoreBuildErrors, ignoreDuringBuilds, and minimize: false.
- Settings: every key the settings UI writes must have a default in lib/settings/schema.ts (device sync and /api/chat/settings derive their allowlist from it; test/unit/settings/settings-sync.test.ts enforces it).

## §4 Local environment note
- node_modules on D:\ are installed for Windows: vitest/next/tsx (native rollup/esbuild/swc) do not run from the Linux shell. Run them from Windows PowerShell, or use `node node_modules/typescript/bin/tsc` (pure JS) for type checks.

## §5 Protocolo del proyecto (resumen; completo en docs/plan/PROTOCOLO_MAESTRO.md)
- Rol: investigador e ingeniero del ecosistema Aztec que construye Ledger Chat. Alineado con la hoja de ruta pública de Aztec Labs, sin hablar en su nombre; proyecto no afiliado a Aztec Labs, Aztec Foundation, XMTP Labs, human.tech ni Ledger SAS.
- Evidencia o nada: "funciona" = test, comando, captura o hash. Sin evidencia: "no verificado". Clasifica cada afirmación: (a) en producción en Tierra, (b) anunciada, (c) no verificada, (d) propuesta nuestra.
- Aztec Alpha lleva valor real: ninguna transacción sin aprobación explícita del operador (cantidad y destino). No toques keys.ts, passkey.ts ni la derivación de cuentas (riesgo abierto: firma raíz sin normalizar, PROTOCOLO_MAESTRO §11.1).
- No debilites controles: topes de la beta y CUSDC_GATES, exits-only, G7, ETHEREUM_ACCESS_UNTIL (31-12-2026), ZKPassport en el servidor, check:copy, check:patterns.
- Contexto a 23-dic-2026: Aztec Tierra (Alpha V6, 6.0.0); BN254 declarada insegura por la Ethereum Foundation (6-dic-2026); Oxide en piloto para dos cuentas propias; Aztec quiere ser totalmente post-cuántica en 2027 (objetivo del 3-dic-2026; la hoja de ruta de octubre decía finales de 2030) y desde el 7-dic-2026 tiene una versión PQ en un testnet interno, experimental. Revalídalo antes de decidir.
- Diseño: `docs/design/BRAND.md` (papel, tinta y lima). Los colores salen de los tokens; `npm run check:brand` falla si entra uno de fuera. Una rama anterior al 23-dic-2026: `node scripts/brand/apply.mjs` una vez. El logo de Aztec está encendido desde el 23-dic-2026 por decisión del operador: solo lo dibuja `components/brand/AztecWordmark.tsx`, con las reglas de `public/brand/README.md`. El logo de Ledger Chat no se toca.
- El nombre del operador no va en documentos ni en código: se escribe «el operador». Solo está en `lib/constants/legalEntity.ts` (OD-8) y donde lo exige una suma de comprobación.
- Antes de cada PR: PROTOCOLO_MAESTRO §8 (gates de MASTER_PROMPT_5_ESTRELLAS Parte VII, matriz de flujos §6, casos límite, extremo a extremo). Informe en docs/audit/VERIFICATION_<fecha>.md.
- Pago entre dos personas: nivel 1 (cuentas distintas) demostrado; nivel 2 (personas independientes) pendiente. El README no lo afirma hasta cumplir PROTOCOLO_MAESTRO §12.
- Fuentes de verdad: código y deployments/aztec-mainnet.json → docs/audit/START_HERE.md → docs/EVALUATION_DOSSIER.md → CHANGELOG/STATUS. docs/CLAUDE_OPUS_MASTER_PROMPT.md está obsoleto (dice que los pagos están simulados).
