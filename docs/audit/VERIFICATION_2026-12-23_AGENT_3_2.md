# Verification: ledgerchat-agent 3.2.0 and its buttons in Ledger Chat (23 Dec 2026)

**Scope.** `packages/ledgerchat-agent` 3.1.0 → 3.2.0 (`run` only; the seven MCP tools, the profiles, the permission cards, linking and the message grammar for questions and approvals are unchanged), and two buttons on agent notices in Ledger Chat (`lib/agents/protocol.ts`, `components/agents/AgentMessageCard.tsx`). Asked by the operator on 23 Dec 2026: "upgrade Ledger agent so it works much better".

**What changed for the owner.**
- `/status` and the ten-minute notice say what the task is doing ("editing src/app.ts, 14 steps so far"), from Claude Code's `stream-json` output.
- Writing during a task is acknowledged once per task.
- `/stop` takes effect when it arrives (no 2 s polling), also when sent while "On it" is on its way.
- Long answers: four messages at a time, the rest with `/more`, kept across a restart.
- "Stop the task" and "Show more" buttons, each bound to its own task or answer by a 4-character id.
- A stopped task's conversation continues on the next message, which is told it was stopped; `/new` always wins.
- Catch-up after an outage reads up to 2,000 messages instead of 200, on both networks.
- While `run` listens, commands are never handed to the running task as the owner's messages.

## Classification (`CLAUDE.md` §5)

| Statement | Class |
|---|---|
| The runner reads real Claude Code 2.1.357 `stream-json`: the step (`run mkdir made.txt`), the step count and the session id arrive; approvals still decide what runs | (a) verified here: `LEDGERCHAT_TEST_CLAUDE=claude`, real binary against a local fake model server (`test/v3.test.js`) |
| Every other behaviour above | (a) verified here by tests (`test/v32.test.js`, 23 tests; app side in `test/unit/agents/`) |
| The package's real daemon output parses into cards with the right buttons, and the button's text is what the daemon acts on | (a) verified here (`test/unit/agents/protocol.test.ts` runs the real `Daemon`) |
| An agent reaches its owner through a live XMTP backend | **(c) unverified**, as in 3.1.0: needs `AGENT_KEY_PEPPER` and a live run |
| Claude Code keeps emitting the same `stream-json` shape in later versions | **(c) unverified**: if the last line is not a `result` event, the task is reported as failed in words, never as done |

## Evidence

| Check | Result |
|---|---|
| `cd packages/ledgerchat-agent && LEDGERCHAT_TEST_CLAUDE=claude node --test "test/**/*.test.js"` | 133/133 (3.1.0 on `main`: 110, 1 skipped without the variable; the real test passed on `main` too) |
| `vitest run test/unit/agents/` (standalone vitest 2) | 5 files, all pass (pairing needed `viem` installed in the test folder) |
| `vitest run test/unit/i18n/` | all pass but `fragments.test.ts › loadMessages …`, which fails identically on `main` 784dd78 in this environment |
| `tsc` on the 4 changed app TS/TSX files | the same 21 environment errors as `main`, none new |
| `check-forbidden-copy`, `forbidden-patterns`, `check:brand` | pass |

**Independent review.** A separate agent reviewed the diff without seeing this report and confirmed six claims (stream parsing, wake-ups, the busy reply, `/more`, the action line, paging). It found seven problems, each fixed with a test that failed before the fix:
1. A `/stop` or `/lock` sent while "On it" was being sent was lost, and the task ran to the end.
2. `/new` was undone by a stopped run that ended after it.
3. A resumed, stopped conversation did not tell the model it had been stopped.
4. The rest of an answer was lost at the next task and on restart.
5. Old buttons acted on the current task.
6. New texts were added to the base dictionaries instead of fragments.
7. Commands were handed to the running task, as before this change.

## Not done here

- `next build`, eslint, the full `tsc`, the PROTOCOLO §8.1 gates on D:\ and UI screenshots of the agent card (no harness renders agent cards).
- A live run through XMTP (unchanged blocker H: `AGENT_KEY_PEPPER`).
- Russian, German and Chinese button texts are machine translations (`lib/i18n/messages/*.d/claude-agent-3-2.json`).
