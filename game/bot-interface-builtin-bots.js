// Bot interface: a bot is { id, name, style, bid(visibleState) } and bid returns a hidden
// integer bid in points, or null to pass. visibleState = { orderIndex, ordersLeft, size,
// ceiling, cost, capacityLeft, ownScore, seat, playing, random } where random() is a
// deterministic seeded stream private to this bot, seat and playing. Add a bot by writing
// one such object and pushing it into BUILTIN_BOTS below; the arena, leaderboard and
// version comparison pick it up automatically. Bots never see the opponent's bid.
export const BOT_INTERFACE = "bid({size, ceiling, cost, capacityLeft, ordersLeft, seat, random}) -> integer bid | null (pass)";

const clampBid = (state, wanted) => {
  if (state.capacityLeft < state.size) return null;              // cannot deliver: pass
  const bid = Math.min(state.ceiling, Math.max(state.cost + 1, Math.round(wanted)));
  return bid > state.cost && bid <= state.ceiling ? bid : null;  // never emit an invalid bid
};

// Sprint (volume): bids one point over cost to win almost every order until capacity runs out.
export function sprintVolumeBid(state) { return clampBid(state, state.cost + 1); }

// Marge (margin): bids near the ceiling, keeping most of the spread when it wins.
export function margeMarginBid(state) { return clampBid(state, state.cost + (state.ceiling - state.cost) * 0.82); }

// Taktik v1 (adaptive): shades the bid by capacity pressure — scarce capacity bids high,
// plentiful capacity late in the duel bids low so units are not stranded.
export function taktikAdaptiveBid(state) {
  const pressure = state.capacityLeft / Math.max(1, state.ordersLeft); // units per order left
  const share = pressure > 1.1 ? 0.18 : pressure > 0.7 ? 0.42 : 0.68;
  return clampBid(state, state.cost + (state.ceiling - state.cost) * share);
}

// Taktik v2 (adaptive, tuned): v1 underpriced — v2 keeps a larger share of the spread at
// every pressure level and charges a premium on capacity-hungry large orders. The version
// comparison screen proves the gain on identical opponents and seeds.
export function taktikV2AdaptiveBid(state) {
  const pressure = state.capacityLeft / Math.max(1, state.ordersLeft);
  let share = pressure > 1.1 ? 0.2 : pressure > 0.7 ? 0.45 : 0.7;
  if (state.size >= 4) share += 0.1;
  return clampBid(state, state.cost + (state.ceiling - state.cost) * share);
}

// Zufall-fix (seeded pseudo-random): uniform bid between cost+1 and ceiling, from the
// deterministic stream the engine hands it, so replays reproduce it exactly.
export function zufallFixSeededBid(state) {
  if (state.capacityLeft < state.size || state.ceiling <= state.cost) return null;
  return state.cost + 1 + Math.floor(state.random() * (state.ceiling - state.cost));
}

// Sparsam (capacity miser): passes on big thin orders, bids mid only on rich small ones.
export function sparsamMiserBid(state) {
  const spreadPerUnit = (state.ceiling - state.cost) / state.size;
  if (spreadPerUnit < 1.6) return null;
  return clampBid(state, state.cost + (state.ceiling - state.cost) * 0.5);
}

export const BUILTIN_BOTS = [
  { id: "sprint", name: "Sprint", style: "volume — cost+1, wins thin", bid: sprintVolumeBid },
  { id: "marge", name: "Marge", style: "margin — 82% of the spread", bid: margeMarginBid },
  { id: "taktik", name: "Taktik v1", style: "adaptive — capacity pressure", bid: taktikAdaptiveBid },
  { id: "taktik2", name: "Taktik v2", style: "adaptive tuned — larger spread share", bid: taktikV2AdaptiveBid },
  { id: "zufall", name: "Zufall-fix", style: "seeded pseudo-random", bid: zufallFixSeededBid },
  { id: "sparsam", name: "Sparsam", style: "miser — passes thin big orders", bid: sparsamMiserBid },
];
export const botById = (id) => BUILTIN_BOTS.find((b) => b.id === id) ?? BUILTIN_BOTS[0];
