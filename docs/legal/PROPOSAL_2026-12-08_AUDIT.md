# Proposal: two sentences on the external audit (8 December 2026)

**Status:** proposal for Stefan Antonio Cirisanu and counsel (OD-8). Not applied: agents do not edit binding legal text.

**Why.** `lib/docs/pages/legal.ts` says in two places that a review by an independent auditor began on 25 November 2026. No external audit has started and no auditor is engaged (`deployments/aztec-mainnet.json` has `"audit": null`). The same claim was removed from every other public text on 8 December 2026. The change below only deletes it; it adds nothing.

| Place in `lib/docs/pages/legal.ts` | Today | Proposed |
|---|---|---|
| Line 127 | "Our contracts have not yet been reviewed by an independent auditor; a review began on 25 November 2026 and its report is not yet published." | "Our contracts have not yet been reviewed by an independent auditor." |
| Line 463 | "Our contracts have not yet been reviewed by an independent auditor; a review began on 25 November 2026." | "Our contracts have not yet been reviewed by an independent auditor." |

**When it is applied:** change the date of the affected pages if counsel asks for it, and remove `AUDIT_START_PENDING_COUNSEL` from `scripts/check-forbidden-copy.mjs`.
