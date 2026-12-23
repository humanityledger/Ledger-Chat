# Pending: needs the operator, the Aztec toolchain or counsel

Agents cannot close these from the repository. Each line says who closes it and how. Updated 23 December 2026.

| # | Item | Why it matters | Owner | How it is closed |
| --- | --- | --- | --- | --- |
| P-01 | ~~XMTP local database key in plaintext `localStorage`~~ | Closed on `feat/security-phase2`: derived from a wallet signature; legacy keys wrapped, not replaced | — | Since 17 November 2026 signing in takes one signature: the database key is kept on the device under a non-extractable browser key (README §7). Smart-contract wallets that do not return a 65-byte signature are refused with an explanation |
| P-02 | Recompile and deploy PrivateEscrow, PaymentStream | Agreements stay refused on Alpha; no fee mechanism can exist without them | The operator | `docs/CONTRACT_DEPLOY_CHECKLIST.md` §1–3 |
| P-03 | ~~Deploy LedgerSponsor~~ | Closed 15 Nov 2026: no sponsorship, by product decision. Accounts pay their own fees | — | — |
| P-04 | Provider keys moved to server variables (F-07) | Code reads `ALCHEMY_API_KEY`, `PIMLICO_API_KEY`, `COINGECKO_KEY`, `ONEINCH_API_KEY`, `NEWS_API_KEY` at run time; the `NEXT_PUBLIC_*` names are no longer read | The operator | In Railway: add the five server variables, delete the `NEXT_PUBLIC_*` copies, rotate every key that was ever set under a public name, and restrict the PeerJS and MoonPay publishable keys to ledgerchat.org in their consoles |
| P-05 | ~~`@ts-nocheck` on value-moving code~~ | Closed on `feat/security-phase2` (F-08a–c) | — | `LedgerSettingsFull.tsx` keeps its suppression by project rule; `LedgerChatV2.tsx` still has one and moves value through its handlers: next candidate |
| P-06 | Phase 0 fee mechanism in the escrow contract | Only if a protocol fee is ever charged (off in the alpha, OD-7); no longer tied to an HLC launch (PA-1) | The operator with the Aztec toolchain; external audit | Add the fee note to `deposit` (ceiling division, minimum, private note to the treasury), test, recompile, testnet, audit |
| P-07 | ~~Fix HLC supply on-chain~~ | **Withdrawn 19/11/2026 (PA-1):** HLC is a test token and no launch is planned | — | Instead: redeploy HLC with a neutral on-chain name before the first invitation code (the current contract is named "Humanity Ledger Corp.") |
| P-08 | Legal note for the closed alpha (OD-8) and for cUSDC | Replaces the HLC white paper: no HLC offer is planned (PA-1). Who distributes HLC to testers, and whether Ledger Chat stays outside CASP for cUSDC | The operator with counsel | Counsel signs the note; gates `legal` and `entity` in `lib/payments/assets.ts` |
| P-09 | Company behind the token name | The on-chain name is "Humanity Ledger Corp." while `lib/constants/legalEntity.ts` records an individual | The operator with counsel | Incorporate before launch, then update `LEGAL_ENTITY` (kind `company`) |
| P-10 | Public and legal texts on Alpha (readiness R2) | `lib/docs/pages/legal.ts` still describes a test-network-only wallet | The operator with counsel | Agents do not edit legal text |
| P-11 | External audit | No claim of audited contracts may be made | The operator | Engage an auditor; report into `audits/` and `deployments/aztec-mainnet.json` → `audit` |
| P-12 | ~~Sponsor's Fee Juice balance on `/protocol`~~ | Closed 15 Nov 2026: no sponsorship; `/protocol` states that each account pays its own fees | — | — |
| P-13 | Dependency chain `pm2` → `basic-ftp` (5 moderate) | Not exploitable here (`audits/README.md`) | Agent with network access | Upgrade pm2 or add an override and regenerate `package-lock.json` |
| P-14 | Written word from Aztec about their wordmark | It is shown since 23 Dec 2026 by the operator's decision, with the rules they publish. Nothing in writing from Aztec is on file | The operator, in the Aztec Apps listing conversation | Record their answer in `public/brand/README.md`. If they say no: `null` in `lib/brand/aztec.ts` |
| P-15 | The provider's name in the binding legal texts | Removed everywhere else on 23 Dec 2026. The law asks for it while the provider is a person | The operator with counsel (OD-8) | `docs/legal/PROPOSAL_2026-12-23_NOMBRE.md` |
