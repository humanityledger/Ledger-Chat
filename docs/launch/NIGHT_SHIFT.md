# Night Shift: how people find Ledger Chat without an app store

Written on 22 December 2026, when the operator asked for a way to grow overnight without a store. Status: built, at `/play`. Nothing here is a forecast.

## Why a game and not another video

A video reaches people once. What spreads by itself is something people try in seconds and then show to others.

| Example | What it had | What it did not need |
|---|---|---|
| Wordle, 2021 | One puzzle a day, the same for everybody, and a result to paste that gives nothing away. 90 players in November, over 2 million in January. | An app, an account, notifications |
| MiroFish, March 2026 | Open source, a short demo video and a page to try it. First on GitHub Trending. | A store |

Ledger Chat Agent has a problem that Night Shift avoids. Approving an agent from a phone is no longer new: Claude Code does it with Remote Control and with Telegram, and others do it too. And most people who see a post are on a phone, where an npm package cannot be tried.

## The game

Your agent works while you are at dinner. Ten requests a night, the same for everyone, easy ones first. Approve or decline, in 20 seconds or without a limit. Silence never approves, as in the real agent. The result is ten squares, the damage and the link.

- Requests: `lib/play/requests.ts`, 70 of them, seven nights without repeating. Check the manual of a command before adding it: the people who play type these for a living.
- Rules: `lib/play/night.ts`. Page: `components/play/NightShift.tsx`, without the app's shell, so it opens at once.
- No account, no request to a server and no tracker. The cost of a million players is serving files.
- English only for now: the commands are the same in every language, and the first public is on X, Hacker News and GitHub.

## What it does not do on purpose

No notifications, no countdown to make people afraid of losing a streak, no hidden sharing. It should be worth opening, not hard to leave.

## Before posting it

1. Merge, deploy, and play one night on a real iPhone and a real Android.
2. `ledgerchat-agent` published on npm, and one question and one approval tried end to end. The page sends people there.
3. The repository says what it is: its description on GitHub is only "Ledger Chat".

## Order

1. Post your own result first, with a bad one: "My AI agent took out a database. Your turn." and the link.
2. The film of the agent as a reply, not as the first post.
3. Show HN, on a weekday morning in New York: "Show HN: Would you approve what your AI agent wants to run?" Answer every comment for the first hours. People there will find mistakes in the explanations: thank them and fix them the same day.
4. Reddit and Discord groups about Claude Code, only where the rules allow showing your own work.
5. Every night, post the request most people fail. Never invent that number: the game does not collect it, so ask.

## How to know if it works

The game counts nobody. What can be seen without tracking: posts with "Night Shift #", stars, npm downloads, and requests for `/play` in the server's own log, without addresses.

If after three nights nobody posts squares without being asked, the game is not spreading by itself. Then change the game, not the advertising.
