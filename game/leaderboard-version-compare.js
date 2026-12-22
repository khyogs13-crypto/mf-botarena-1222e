// Round-robin leaderboard and version comparison, both driven by the real duel engine.
import { playDuelSeatSwapped } from "./duel-engine-sealed-bid-rules.js";

export const LEADERBOARD_SEEDS = [101, 202, 303, 404, 505, 606, 707, 808]; // 8 seeds
export const COMPARE_SEEDS = [11, 22, 33, 44, 55, 66, 77, 88, 99, 111];   // 10 seeds

// Every pair meets in both seat orders on every seed: 6 bots -> 15 pairs x 2 x 8 = 240 duels.
// League points: 3 per duel win, 1 per draw; average score is mean duel total.
export function roundRobinLeaderboard(bots, seeds = LEADERBOARD_SEEDS) {
  const table = new Map(bots.map((b) => [b.id, { bot: b, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0, duels: 0 }]));
  let duelCount = 0;
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++)
    for (const [a, b] of [[bots[i], bots[j]], [bots[j], bots[i]]])
      for (const seed of seeds) {
        const duel = playDuelSeatSwapped(a, b, seed); duelCount++;
        for (const bot of [a, b]) { const row = table.get(bot.id); row.duels++; row.scoreSum += duel.totals[bot.id]; }
        if (duel.winner === null) for (const bot of [a, b]) { const r = table.get(bot.id); r.draws++; r.points += 1; }
        else { const w = table.get(duel.winner), l = table.get(duel.winner === a.id ? b.id : a.id);
               w.wins++; w.points += 3; l.losses++; }
      }
  const rows = [...table.values()].map((r) => ({ ...r, avgScore: r.scoreSum / r.duels }))
    .sort((x, y) => y.points - x.points || y.avgScore - x.avgScore);
  return { rows, duelCount };
}

// Version X and version Y face the same three opponents on the same seeds; the result lists
// every order whose winner or earnings changed between the two versions' duels.
export function compareBotVersions(versionX, versionY, opponents, seeds = COMPARE_SEEDS) {
  const perOpponent = [], changedOrders = [];
  let xScore = 0, yScore = 0, xWins = 0, yWins = 0, draws = 0;
  for (const opp of opponents) {
    let ox = 0, oy = 0, oo = 0;
    for (const seed of seeds) {
      const dx = playDuelSeatSwapped(versionX, opp, seed);
      const dy = playDuelSeatSwapped(versionY, opp, seed);
      ox += dx.totals[versionX.id]; oy += dy.totals[versionY.id]; oo += dx.totals[opp.id];
      if (dx.winner === versionX.id) xWins++; else if (dx.winner === null) draws++;
      if (dy.winner === versionY.id) yWins++;
      for (let p = 0; p < 2; p++) for (let o = 0; o < 30; o++) {
        const rx = dx.playings[p][o], ry = dy.playings[p][o];
        const xWon = rx.winner === versionX.id, yWon = ry.winner === versionY.id;
        if (xWon !== yWon || (xWon && rx.earned !== ry.earned))
          changedOrders.push({ opponent: opp.name, seed, playing: p + 1, order: o + 1, size: rx.size, ceiling: rx.ceiling,
            x: xWon ? `won +${rx.earned}` : (rx.winner ? "lost" : "nobody"), y: yWon ? `won +${ry.earned}` : (ry.winner ? "lost" : "nobody") });
      }
    }
    xScore += ox; yScore += oy;
    perOpponent.push({ opponent: opp, xScore: ox, yScore: oy, oppScoreVsX: oo, diff: oy - ox });
  }
  return { perOpponent, changedOrders, xScore, yScore, diff: yScore - xScore, xWins, yWins,
           duelsEach: opponents.length * seeds.length };
}
