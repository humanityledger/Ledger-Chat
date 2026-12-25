# Closed cUSDC beta and the BN254 warning: decision for the operator (7 December 2026)

> **Status: waiting for the operator's decision.** Nothing here has been changed. No cap, gate, flag or
> variable that touches real value is changed by an agent (`deployments/aztec-mainnet.json`,
> `CLAUDE.md` §1). Each option below lists exactly what to change and where.

## The facts

- On 6 December 2026 the Ethereum Foundation advised that BN254 be treated as insecure, including
  against classical attackers ([post](https://blog.ethereum.org/2026/12/06/bn254-security-warning)).
  It names no attack and no security level. Ethereum L1 and ordinary wallets are not at risk.
- The closed cUSDC beta is on (`deployments/aztec-mainnet.json` → `cusdcBeta.enabled: true`, until
  2027-02-23, at most 100 members, `docs/beta/CUSDC_BETA.md`). It moves **real value**.
- cUSDC is issued by human.tech through its Shield bridge. It lives on Aztec, so its validity and any
  move back to Ethereum rely on Aztec's proofs over BN254. It does **not** go through Oxide, the
  second check by a hardware enclave that Aztec Labs open-sourced on 6 December 2026.
- Every payment is already limited: the cap per payment for the cUSDC address in
  `NEXT_PUBLIC_AZTEC_AGREEMENT_CAPS`, and a hard ceiling of 100 tokens per direct payment on Alpha
  (`lib/payments/direct-private.ts`).
- What we tell people is on `/docs/bn254` (generated from `lib/security/bn254.ts`): it states the
  facts above and asks no one to move funds.

## Options

| | What it does | How | Effect on members | Reversible |
|---|---|---|---|---|
| **A. Keep, and tell members** | Nothing changes in the product. | Send the member notice (below, variant A). | Payments as today. | — |
| **B. Lower the cap, and tell members** | Smaller payments while the risk is assessed. | Railway → `humanity-ledger` → `NEXT_PUBLIC_AZTEC_AGREEMENT_CAPS`: lower the value for the cUSDC address (base units, 6 decimals: `"1000000"` is 1 cUSDC). It is a build variable: redeploy after changing it. Send variant B. | Payments above the new cap are refused before anything is sent. Balances stay. | Yes: raise the cap and redeploy. |
| **C1. Pause new value for everyone, at once** | The incident lever: nothing new goes in; claims, refunds, withdrawals and moving your own balance still work. Applies to every token, not only cUSDC. | Railway → `AZTEC_VALUE_MODE=exits-only` (server variable, read on every new value action through `/api/aztec/value-mode`; no redeploy). Send variant C. | New payments refused with "New private payments and agreements are paused…". Funds stay movable by their owners. | Yes: unset the variable or set `open`. |
| **C2. Pause the cUSDC beta only** | The beta's own switch. | A pull request setting `cusdcBeta.enabled` to `false` in `deployments/aztec-mainnet.json` (state `exits` in `docs/beta/CUSDC_BETA.md`). Merge deploys it. Send variant C. | cUSDC stays visible and the person's own funds can still be moved; new cUSDC payments are refused. | Yes: a pull request back to `true`. |

None of the options asks anyone to move funds, and none of them can move anyone's funds.

### What I would weigh (not a recommendation)

- The warning gives no timeline and no attack. A forged Aztec proof would affect every Aztec
  application, not only ours; our caps already bound each payment.
- B and C1 are immediate and reversible; C2 needs a merge. C1 also stops the test token and every agreement.
- Whatever is chosen, members should hear it from us before they read about BN254 elsewhere.

## Questions to ask human.tech

1. Does the Shield bridge have a second, independent check of withdrawals (an enclave or another
   proof system), or does it rely on Aztec's proofs alone?
2. Is there guidance for cUSDC holders after the BN254 warning?
3. Do you plan to support Oxide, or an equivalent, for cUSDC?

## Member notice (draft, EN and ES; send only after the decision)

Sent from the Ledger Chat account in the beta's channel, and by email to members who gave one.

**Variant A (keep)**

> **EN.** On 6 December the Ethereum Foundation advised that the BN254 curve be treated as insecure.
> Your messages do not rely on it. Private payments on Aztec, including cUSDC in this beta, do. We are
> keeping the beta as it is, with its cap per payment, and we are not asking anyone to move funds.
> What it means, layer by layer: https://ledgerchat.org/docs/bn254
>
> **ES.** El 6 de diciembre la Ethereum Foundation recomendó tratar la curva BN254 como insegura. Tus
> mensajes no dependen de ella. Los pagos privados en Aztec, incluido cUSDC en esta beta, sí. Mantenemos
> la beta como está, con su límite por pago, y no pedimos a nadie que mueva fondos. Qué significa, capa
> por capa: https://ledgerchat.org/docs/bn254

**Variant B (lower cap)**

> **EN.** … (as A) … While the risk is assessed, the cap per cUSDC payment is now {cap} cUSDC. Your
> balance is unchanged and stays yours to move. https://ledgerchat.org/docs/bn254
>
> **ES.** … (como A) … Mientras se evalúa el riesgo, el límite por pago en cUSDC pasa a ser {cap} cUSDC.
> Tu saldo no cambia y sigues pudiendo moverlo. https://ledgerchat.org/docs/bn254

**Variant C (pause)**

> **EN.** … (as A) … As a precaution, new cUSDC payments are paused. Your balance stays visible and
> you can still move your own funds. We will tell you before payments reopen.
> https://ledgerchat.org/docs/bn254
>
> **ES.** … (como A) … Por precaución, los pagos nuevos en cUSDC están en pausa. Tu saldo sigue visible
> y puedes seguir moviendo tus propios fondos. Te avisaremos antes de reabrirlos.
> https://ledgerchat.org/docs/bn254

## Prepared changes

- **A, B, C1:** no pull request. A changes nothing; B and C1 are Railway variables
  (`NEXT_PUBLIC_AZTEC_AGREEMENT_CAPS` then redeploy; `AZTEC_VALUE_MODE=exits-only`, no redeploy).
- **C2:** branch `claude/bn254-cusdc-pause`, one commit on top of this work: `cusdcBeta.enabled`
  `false`, the tests that pin the recorded state, and the status line of `CUSDC_BETA.md`. Open it as
  a pull request only if C2 is the choice; merging it deploys the pause.

## After the decision

1. Record it here (date, option, who) and in `EXECUTION_LEDGER.md`.
2. Add a row to "Changes to this notice" on `/docs/bn254` (`lib/docs/pages/bn254.ts`) if members or the
   public should know, with its translations.
