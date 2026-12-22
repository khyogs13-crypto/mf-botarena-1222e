// Sealed-bid duel engine, exactly the brief's rules: 30 orders (size 1-5, ceiling 8-28),
// each bot starts each playing with 24 capacity, cost is 3 points per unit, a bid is valid
// only if integer, above cost, at most the ceiling, with enough capacity; lowest valid bid
// wins, equal bids go to the fixed seat priority (Seat 1), winner spends capacity and earns
// bid minus cost, no valid bid means nobody wins. The sequence is played twice, seats swapped.
export const DUEL_RULES = { orders: 30, startCapacity: 24, costPerUnit: 3, sizeMin: 1, sizeMax: 5, ceilingMin: 8, ceilingMax: 28, tiePrioritySeat: 1 };

export function seededRandom(seedText) { // mulberry32 over an FNV hash of the seed text
  let h = 2166136261;
  for (const ch of String(seedText)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function generateOrdersFromSeed(seed) {
  const rnd = seededRandom(`orders:${seed}`);
  return Array.from({ length: DUEL_RULES.orders }, (_, i) => ({
    index: i + 1,
    size: DUEL_RULES.sizeMin + Math.floor(rnd() * 5),
    ceiling: DUEL_RULES.ceilingMin + Math.floor(rnd() * 21),
  }));
}

export function validateBid(bid, order, capacityLeft) {
  const cost = order.size * DUEL_RULES.costPerUnit;
  if (bid === null || bid === undefined) return { valid: false, reason: "passed" };
  if (!Number.isInteger(bid)) return { valid: false, reason: "not an integer bid" };
  if (capacityLeft < order.size) return { valid: false, reason: `only ${capacityLeft} capacity left, needs ${order.size}` };
  if (bid <= cost) return { valid: false, reason: `bid ${bid} not above cost ${cost}` };
  if (bid > order.ceiling) return { valid: false, reason: `bid ${bid} above ceiling ${order.ceiling}` };
  return { valid: true, reason: "valid" };
}

function playOnePlaying(orders, seat1Bot, seat2Bot, seed, playing) {
  const state = new Map([[seat1Bot.id, { capacity: DUEL_RULES.startCapacity, score: 0 }],
                         [seat2Bot.id, { capacity: DUEL_RULES.startCapacity, score: 0 }]]);
  const streams = new Map([[seat1Bot.id, seededRandom(`${seed}:${playing}:seat1:${seat1Bot.id}`)],
                           [seat2Bot.id, seededRandom(`${seed}:${playing}:seat2:${seat2Bot.id}`)]]);
  const rows = [];
  for (const order of orders) {
    const cost = order.size * DUEL_RULES.costPerUnit;
    const ask = (bot, seat) => bot.bid({ orderIndex: order.index, ordersLeft: DUEL_RULES.orders - order.index + 1,
      size: order.size, ceiling: order.ceiling, cost, capacityLeft: state.get(bot.id).capacity,
      ownScore: state.get(bot.id).score, seat, playing, random: streams.get(bot.id) });
    const bid1 = ask(seat1Bot, 1), bid2 = ask(seat2Bot, 2); // sealed: both asked before either is revealed
    const v1 = validateBid(bid1, order, state.get(seat1Bot.id).capacity);
    const v2 = validateBid(bid2, order, state.get(seat2Bot.id).capacity);
    let winner = null, why;
    if (v1.valid && v2.valid) {
      if (bid1 === bid2) { winner = seat1Bot; why = `equal bids ${bid1} — fixed seat priority: Seat 1 (${seat1Bot.name}) wins ties`; }
      else { winner = bid1 < bid2 ? seat1Bot : seat2Bot; why = `lowest valid bid wins: ${Math.min(bid1, bid2)} beats ${Math.max(bid1, bid2)}`; }
    } else if (v1.valid || v2.valid) {
      winner = v1.valid ? seat1Bot : seat2Bot;
      why = `only ${winner.name} bid validly (${v1.valid ? seat2Bot.name + ": " + v2.reason : seat1Bot.name + ": " + v1.reason})`;
    } else why = `no valid bid (${seat1Bot.name}: ${v1.reason}; ${seat2Bot.name}: ${v2.reason}) — order goes to nobody`;
    let earned = 0;
    if (winner) { const s = state.get(winner.id); earned = (winner === seat1Bot ? bid1 : bid2) - cost; s.capacity -= order.size; s.score += earned; }
    rows.push({ playing, order: order.index, size: order.size, ceiling: order.ceiling, cost,
      seat1: { bot: seat1Bot.id, bid: bid1 ?? null, valid: v1.valid, reason: v1.reason },
      seat2: { bot: seat2Bot.id, bid: bid2 ?? null, valid: v2.valid, reason: v2.reason },
      winner: winner ? winner.id : null, earned, why,
      capacityAfter: { [seat1Bot.id]: state.get(seat1Bot.id).capacity, [seat2Bot.id]: state.get(seat2Bot.id).capacity },
      scoreAfter: { [seat1Bot.id]: state.get(seat1Bot.id).score, [seat2Bot.id]: state.get(seat2Bot.id).score } });
  }
  return { rows, scores: { [seat1Bot.id]: state.get(seat1Bot.id).score, [seat2Bot.id]: state.get(seat2Bot.id).score } };
}

export function playDuelSeatSwapped(botA, botB, seed) {
  const orders = generateOrdersFromSeed(seed);
  const first = playOnePlaying(orders, botA, botB, seed, 1);   // A in Seat 1
  const second = playOnePlaying(orders, botB, botA, seed, 2);  // seats swapped, capacity reset to 24
  const totals = { [botA.id]: first.scores[botA.id] + second.scores[botA.id],
                   [botB.id]: first.scores[botB.id] + second.scores[botB.id] };
  const duel = { seed: String(seed), botA: botA.id, botB: botB.id, orders,
    playings: [first.rows, second.rows], totals,
    winner: totals[botA.id] === totals[botB.id] ? null : (totals[botA.id] > totals[botB.id] ? botA.id : botB.id) };
  duel.logHash = hashDuelLog(duel);
  return duel;
}

export function hashDuelLog(duel) { // FNV-1a over the canonical log: same seed+bots, same hash, always
  const canonical = JSON.stringify([duel.seed, duel.botA, duel.botB, duel.playings, duel.totals]);
  let h = 2166136261;
  for (let i = 0; i < canonical.length; i++) { h ^= canonical.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, "0");
}
