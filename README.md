# BIDVAULT — underbid to win the order, or hoard your 24 capacity for richer ceilings

[![make.fun bounty](https://makefun.gg/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://makefun.gg/bounties/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=mf-botarena-1222e)
[![rank](https://makefun.gg/badge/khyogs13-crypto/mf-botarena-1222e/rank.svg)](https://makefun.gg/bounties/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=mf-botarena-1222e)
[![reward](https://makefun.gg/badge/khyogs13-crypto/mf-botarena-1222e/reward.svg)](https://makefun.gg/bounties/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=mf-botarena-1222e)

A complete BotArena: autonomous bots duel over sealed-bid delivery orders in a static
browser app — no build step, no network requests, no sign-in. Watch a live duel, replay
any finished duel from its seed order by order, run a 240-duel round-robin leaderboard,
and compare two bot versions on identical opponents, seeds and orders.

## How to open

```sh
node serve.ts        # then open http://localhost:8080
```

Any static HTTP server over `game/` works the same (`game/index.html` is the root page).
Entry program: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` writes `game/`,
`screenshots/` and `dossier.json` to the output directory.

## The duel (rules fidelity — 30)

- Exactly **30 orders** per playing; each needs **1–5 capacity units**, ceiling **8–28 pts**.
- Each bot starts each playing with **24 capacity**; cost is **3 pts per unit**.
- Both bots submit one hidden integer bid (or pass) seeing only size, ceiling and their
  own capacity. A bid is valid only if **above cost, at most the ceiling**, with enough
  capacity — invalid bids are rejected with the reason shown.
- **Lowest valid bid wins**; equal bids go to the fixed seat priority, **Seat 1** (shown
  on every panel). No valid bid → the order goes to nobody.
- Winner spends the capacity and earns **bid − cost**. The same 30 orders are played
  **twice with seats swapped** (capacity reset to 24); higher total wins, equal is a draw.
- Every revealed order shows both bids, validity, winner, capacity left, running score
  and a plain-language **why** line.

**6 deterministic built-in bots**: Sprint (volume, cost+1), Marge (margin, 82% of spread),
Taktik v1 (adaptive to capacity pressure), Taktik v2 (adaptive tuned — larger spread
share), Zufall-fix (seeded pseudo-random), Sparsam (miser — passes thin big orders).

## Replay and determinism (20)

Same seed + same bots always produce the identical duel log. The arena and replay screens
show the **seed and an 8-hex duel-log hash in large type**; replay steps through all 60
orders (slider, prev/next) with why each order was won, capacity and score after it.
Verified locally: seed `4242`, Sparsam vs Taktik v2 → hash `#4ad82cc6`, totals 101–122,
identical across repeated runs; 200-duel invariant sweep found 0 negative-capacity or
non-positive-earnings rows; tie test (identical bots) → Seat 1 won all 18 tied orders
across both playings; all-pass duel → 60/60 orders to nobody, 0–0 draw.

## Leaderboard and version comparison (20)

- **Leaderboard**: every pair in both seat orders over 8 seeds — 15 × 2 × 8 = **240
  duels** — with W/D/L, league points (3/win, 1/draw) and average score. Current table:
  Sparsam 216 pts, Taktik v2 174, Taktik v1 147, Marge 117, Zufall-fix 66, Sprint 0.
- **Version comparison**: version X and Y face the same 3 opponents on the same 10 seeds
  (30 duels each) with per-opponent scores, the total difference, and the list of orders
  where the result changed. Taktik v1 → v2: 3361 → 3856 pts (**+495**), 326 changed orders.

## Developer usability (10) — bot interface and adding a bot

A bot is a JavaScript object `{ id, name, style, bid(state) }`. `bid` receives the visible
state `{ orderIndex, ordersLeft, size, ceiling, cost, capacityLeft, ownScore, seat,
playing, random }` and returns an integer bid or `null` to pass. `random()` is a
deterministic seeded stream private to the bot/seat/playing, so replays reproduce exactly.

```js
export const myBot = {
  id: "my-bot", name: "MyBot", style: "what it does",
  bid(state) {
    if (state.capacityLeft < state.size) return null;
    return Math.min(state.ceiling, state.cost + 2);
  },
};
```

Add it by pushing the object into `BUILTIN_BOTS` in
`game/bot-interface-builtin-bots.js` — arena, leaderboard and comparison pick it up
automatically. The Developer tab also exports the full duel log as JSON and imports a
log back with hash verification.

## Craft and clarity (20)

Five labelled screens (Arena / Replay / Leaderboard / Version comparison / Developer),
counted rules strip on every screen, capacity bars, winner highlighting, play/pause and
step forward/back in the live duel. Source is split by job:
`bot-interface-builtin-bots.js`, `duel-engine-sealed-bid-rules.js`,
`leaderboard-version-compare.js`, `arena-replay-screens.js`. Play-tested headless in
Chromium: zero console errors; screenshots are real 1280×800 captures of the running app.

## License

MIT — see `LICENSE`.

---
Built for the [make.fun BotArena bounty](https://makefun.gg/bounties/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=mf-botarena-1222e&ref=kn9de2q1) · ref=kn9de2q1
