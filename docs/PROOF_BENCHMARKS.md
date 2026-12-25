# How long a proof takes

**25 December 2026: nobody has measured it on a phone yet.** This page used to give times for seven kinds of device and mark the targets as met. They were not measurements: they were estimates of 31 October 2026, taken from other people's figures, for circuits that were retired on 25 November (`archive/standalone-circuits`). They are gone. `docs/zk/benchmarks.md` gave three more times without a device log, a version or a command; they are gone too.

## What is measured

**The size of the circuits.** Counted with Barretenberg over the compiled contracts, in CI, on every change: [`docs/circuits/GATES.md`](circuits/GATES.md) and `deployments/aztec-gate-budget.json`. A circuit that grows more than 1 % fails the build. Size is the best guide to time, and it is not time: Aztec adds its own circuits to every transaction, and a phone may use one thread or several.

## What we want

| | Target | State |
|---|---|---|
| A private payment, middle-range phone, half of the times | under 5 s | Not measured |
| The same, 95 of every 100 times | under 8 s | Not measured |
| A private payment, laptop, half of the times | under 2 s | Not measured |

A target is met when a row of the next table says so.

## Measurements

| Date | Device and system | Browser | App commit | Transaction | Threads | Seconds, each one | Who |
|---|---|---|---|---|---|---|---|
| — | — | — | — | — | — | — | — |

## How to add a row

The app already measures every proof and keeps it on the device. No extra program is needed.

1. Charge the phone above half and close the other apps. Note whether power saving is on.
2. On the test network, make the same private payment five times, a minute apart. The first one also downloads the prover: write it down apart.
3. After each one: **Settings → Storage and data → Memory → Last proof**. It gives the seconds, the threads and the size of the reference string. That number is the proof alone. The payment card counts from the start to «sent», which is longer.
4. One row for each device, with the five numbers, not an average. Fewer threads than expected usually means that the page is not isolated (`crossOriginIsolated`), which matters more than the phone.

On Aztec Alpha a payment moves real money: measuring there needs the operator, with the amount and who receives it.

## The endurance run

`scripts/endurance-5h-marathon.ts` checks hashes over and over. It makes no proof, so its operations per second say nothing about this page.
