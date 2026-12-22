// Arena, replay, leaderboard, comparison and developer screens — all driven by the real
// duel engine. Also exportDuelLogJson / importDuelLogJson for the developer page.
import { BUILTIN_BOTS, BOT_INTERFACE, botById } from "./bot-interface-builtin-bots.js";
import { playDuelSeatSwapped, hashDuelLog, DUEL_RULES } from "./duel-engine-sealed-bid-rules.js";
import { roundRobinLeaderboard, compareBotVersions } from "./leaderboard-version-compare.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export function exportDuelLogJson(duel) { return JSON.stringify({ app: "BIDVAULT BotArena", ...duel }, null, 1); }
export function importDuelLogJson(text) {
  const duel = JSON.parse(text);
  if (!duel.playings || !duel.totals) throw new Error("not a duel log");
  const recomputed = hashDuelLog(duel);
  return { duel, hashOk: recomputed === duel.logHash, recomputed };
}

for (const id of ["selA", "selB", "repA", "repB", "cmpX", "cmpY"])
  $(id).innerHTML = BUILTIN_BOTS.map((b) => `<option value="${b.id}">${esc(b.name)} — ${esc(b.style)}</option>`).join("");
$("selA").value = "sparsam"; $("selB").value = "taktik2";
$("repA").value = "sparsam"; $("repB").value = "taktik2";
$("cmpX").value = "taktik"; $("cmpY").value = "taktik2";

let duel = null, step = 0, timer = null;
const flatRows = () => [...duel.playings[0], ...duel.playings[1]];
function startDuel() {
  duel = playDuelSeatSwapped(botById($("selA").value), botById($("selB").value), $("seed").value || "1");
  step = 0; renderArena();
}
function botPanel(el, bot, seatLabel, row, isWinner) {
  const cap = row ? row.capacityAfter[bot.id] : DUEL_RULES.startCapacity;
  const score = row ? row.scoreAfter[bot.id] : 0;
  const myBid = row ? (row.seat1.bot === bot.id ? row.seat1 : row.seat2) : null;
  el.className = "panel" + (isWinner ? " win" : "");
  el.innerHTML = `<h2>${esc(bot.name)} ${isWinner ? "🏆 wins order" : ""}</h2><div class="style">${seatLabel} · ${esc(bot.style)}</div>
    <div class="big">${score} <small>points</small></div>
    <div>Capacity left: <b>${cap} / 24 units</b></div><div class="bar"><i style="width:${cap / 24 * 100}%"></i></div>
    <div class="bid">${myBid ? (myBid.bid === null ? "PASS" : "bid " + myBid.bid) : "sealed bid…"}
    <small>${myBid ? (myBid.valid ? "valid" : esc(myBid.reason)) : ""}</small></div>`;
}
function renderArena() {
  const rows = flatRows(), row = step > 0 ? rows[step - 1] : null;
  const a = botById(duel.botA), b = botById(duel.botB);
  const seatOf = (bot) => !row || row.playing === 1 ? (bot === a ? "Seat 1 (tie priority)" : "Seat 2")
                                                   : (bot === b ? "Seat 1 (tie priority)" : "Seat 2");
  botPanel($("panelA"), a, seatOf(a), row, row?.winner === a.id);
  botPanel($("panelB"), b, seatOf(b), row, row?.winner === b.id);
  const next = rows[Math.min(step, 59)];
  $("orderCard").innerHTML = `<div class="style">${row ? `Playing ${row.playing} of 2 · order ${row.order} of 30` : "Ready — 30 orders, played twice"}</div>
    <div class="big">${row ? `📦 ${row.size} units` : "📦 ?"}</div>
    <div>Price ceiling <b>${row ? row.ceiling : "8–28"} pts</b> · cost <b>${row ? row.cost : "3/unit"} pts</b></div>
    <div class="note">${step >= 60 ? (duel.winner ? `Duel winner: ${esc(botById(duel.winner).name)} ${duel.totals[duel.botA]}–${duel.totals[duel.botB]}` : `Draw ${duel.totals[duel.botA]}–${duel.totals[duel.botB]}`)
      : `Next: playing ${next.playing}, order ${next.order} — bids are sealed until both are in`}</div>
    <div class="bar"><i style="width:${step / 60 * 100}%"></i></div><div>${step} / 60 orders revealed</div>`;
  $("whyBox").innerHTML = row ? `<b>Why:</b> ${esc(row.why)}${row.winner ? ` — ${esc(botById(row.winner).name)} earns <b>+${row.earned} pts</b> (bid − cost), spends ${row.size} capacity.` : ""}`
                              : "<b>Rules:</b> lowest valid bid wins · bid must beat cost 3/unit and not exceed the ceiling · tie → Seat 1 · no valid bid → nobody.";
  $("stepLabel").textContent = `Order ${Math.min(step, 60)} / 60`;
  $("arenaSeed").textContent = duel.seed; $("arenaHash").textContent = "#" + duel.logHash;
}
$("newDuel").onclick = startDuel;
$("fwdBtn").onclick = () => { step = Math.min(60, step + 1); renderArena(); };
$("backBtn").onclick = () => { step = Math.max(0, step - 1); renderArena(); };
$("playBtn").onclick = () => {
  if (timer) { clearInterval(timer); timer = null; $("playBtn").textContent = "▶ Play"; return; }
  $("playBtn").textContent = "⏸ Pause";
  timer = setInterval(() => { if (step >= 60) { $("playBtn").click(); return; } step++; renderArena(); }, 650);
};

// ---- Replay ----
let replay = null, repStep = 1;
function replayTable(rows, current) {
  return `<table><tr><th>#</th><th>Size</th><th>Ceil</th><th>Seat 1 bid</th><th>Seat 2 bid</th><th>Winner</th><th>+pts</th></tr>` +
    rows.map((r) => `<tr class="${current === r ? "cur" : ""}"><td>${r.order}</td><td>${r.size}</td><td>${r.ceiling}</td>
      <td>${r.seat1.bid ?? "pass"}</td><td>${r.seat2.bid ?? "pass"}</td>
      <td>${r.winner ? esc(botById(r.winner).name) : "nobody"}</td><td>${r.earned || ""}</td></tr>`).join("") + "</table>";
}
function renderReplay() {
  const rows = [...replay.playings[0], ...replay.playings[1]], row = rows[repStep - 1];
  $("repSeedBig").textContent = replay.seed; $("repHashBig").textContent = "#" + replay.logHash;
  $("repLabel").textContent = `Playing ${row.playing}, order ${row.order} / 30`;
  $("repRange").value = repStep;
  $("repWhy").innerHTML = `<b>Order ${row.order} (playing ${row.playing}):</b> size ${row.size}, ceiling ${row.ceiling}, cost ${row.cost} — ${esc(row.why)}.
    Capacity after: ${esc(botById(replay.botA).name)} ${row.capacityAfter[replay.botA]}, ${esc(botById(replay.botB).name)} ${row.capacityAfter[replay.botB]} ·
    score ${row.scoreAfter[replay.botA]}–${row.scoreAfter[replay.botB]}. Final totals ${replay.totals[replay.botA]}–${replay.totals[replay.botB]}${replay.winner ? ", winner " + esc(botById(replay.winner).name) : ", draw"}.`;
  $("repTable1").innerHTML = replayTable(replay.playings[0], row);
  $("repTable2").innerHTML = replayTable(replay.playings[1], row);
  for (const id of ["repTable1", "repTable2"]) { const box = $(id), cur = box.querySelector("tr.cur");
    if (cur) box.scrollTop = Math.max(0, cur.offsetTop - 110); }
}
function loadReplay() {
  replay = playDuelSeatSwapped(botById($("repA").value), botById($("repB").value), $("repSeed").value || "1");
  repStep = 1; renderReplay();
}
$("loadReplay").onclick = loadReplay;
$("repFwd").onclick = () => { repStep = Math.min(60, repStep + 1); renderReplay(); };
$("repBack").onclick = () => { repStep = Math.max(1, repStep - 1); renderReplay(); };
$("repRange").oninput = (e) => { repStep = Number(e.target.value); renderReplay(); };

// ---- Leaderboard + developer strip ----
function renderBoard() {
  const { rows, duelCount } = roundRobinLeaderboard(BUILTIN_BOTS);
  $("boardBox").innerHTML = `<h2 style="margin:4px 0">🏆 Round-robin leaderboard — ${duelCount} duels</h2>
   <p class="note">Every pair, both seat orders, 8 seeds (15 pairs × 2 × 8 = ${duelCount} duels, each 30 orders played twice). League points: 3 per win, 1 per draw.</p>
   <table><tr><th>#</th><th>Bot</th><th>Style</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score / duel</th></tr>` +
   rows.map((r, i) => `<tr><td>${i + 1}</td><td><b>${esc(r.bot.name)}</b></td><td>${esc(r.bot.style)}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td><b>${r.points}</b></td><td>${r.avgScore.toFixed(1)}</td></tr>`).join("") + "</table>";
  $("devStrip").textContent = `bot interface: ${BOT_INTERFACE}\nadd a bot: push {id, name, style, bid(state)} into BUILTIN_BOTS in bot-interface-builtin-bots.js\nexport/import: full duel log as JSON, hash-verified on import (Developer tab)`;
}

// ---- Version comparison ----
function renderCompare() {
  const x = botById($("cmpX").value), y = botById($("cmpY").value);
  const opponents = ["sprint", "marge", "zufall"].map(botById).filter((o) => o.id !== x.id && o.id !== y.id);
  const r = compareBotVersions(x, y, opponents);
  $("compareBox").innerHTML = `<div class="kpis">
    <div class="kpi"><div class="style">Version X — ${esc(x.name)} (${r.duelsEach} duels, ${r.xWins} won)</div><div class="big">${r.xScore} pts</div></div>
    <div class="kpi"><div class="style">Version Y — ${esc(y.name)} (${r.duelsEach} duels, ${r.yWins} won)</div><div class="big">${r.yScore} pts</div></div>
    <div class="kpi"><div class="style">Difference Y − X on identical orders</div><div class="big ${r.diff >= 0 ? "pos" : "neg"}">${r.diff >= 0 ? "+" : ""}${r.diff} pts</div></div></div>
   <div class="cols"><div class="panel"><h2>Per opponent (10 seeds each)</h2>
   <table><tr><th>Opponent</th><th>${esc(x.name)}</th><th>${esc(y.name)}</th><th>Diff</th></tr>` +
   r.perOpponent.map((p) => `<tr><td>${esc(p.opponent.name)}</td><td>${p.xScore}</td><td>${p.yScore}</td><td class="${p.diff >= 0 ? "pos" : "neg"}">${p.diff >= 0 ? "+" : ""}${p.diff}</td></tr>`).join("") +
   `</table><p class="note">Same opponents, same seeds, same 30 orders per duel — only the bot version changed.</p></div>
   <div class="panel"><h2>Orders where the result changed (${r.changedOrders.length})</h2>
   <table><tr><th>Vs</th><th>Seed</th><th>Play/Order</th><th>Size/Ceil</th><th>${esc(x.name)}</th><th>${esc(y.name)}</th></tr>` +
   r.changedOrders.slice(0, 11).map((c) => `<tr><td>${esc(c.opponent)}</td><td>${c.seed}</td><td>${c.playing}/${c.order}</td><td>${c.size}/${c.ceiling}</td><td>${c.x}</td><td>${c.y}</td></tr>`).join("") +
   `</table><p class="note">Showing 11 of ${r.changedOrders.length} changed orders.</p></div></div>`;
}
$("runCompare").onclick = renderCompare;

// ---- Developer export/import ----
const devSnippet = `// ${BOT_INTERFACE}
export const myBot = {
  id: "my-bot", name: "MyBot", style: "what it does",
  bid(state) {           // state: size, ceiling, cost, capacityLeft,
    if (state.capacityLeft < state.size) return null;  // ordersLeft, seat, random()
    return Math.min(state.ceiling, state.cost + 2);    // integer bid, or null = pass
  },
};`;
$("devCode").textContent = devSnippet;
function doExport(msgId) { $("logText").value = exportDuelLogJson(duel); $(msgId).textContent = `exported seed ${duel.seed}, hash #${duel.logHash}`; }
function doImport(msgId) {
  try { const { duel: d, hashOk, recomputed } = importDuelLogJson($("logText").value);
    $(msgId).textContent = hashOk ? `import OK — hash #${d.logHash} verified, ${d.totals[d.botA]}–${d.totals[d.botB]}` : `HASH MISMATCH: log says #${d.logHash}, recomputed #${recomputed}`;
  } catch (e) { $(msgId).textContent = "import failed: " + e.message; }
}
$("exportBtn").onclick = () => { doExport("ioMsg"); showTab("dev"); };
$("importBtn").onclick = () => showTab("dev");
$("exportBtn2").onclick = () => doExport("ioMsg2");
$("importBtn2").onclick = () => doImport("ioMsg2");

// ---- Tabs + screenshot states (?shot=arena|replay|board|compare) ----
function showTab(name) {
  document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("on", b.dataset.tab === name));
  document.querySelectorAll("main section").forEach((s) => s.classList.toggle("on", s.id === "tab-" + name));
}
document.querySelectorAll("nav button").forEach((b) => b.onclick = () => showTab(b.dataset.tab));
startDuel(); loadReplay(); renderBoard(); renderCompare();
const shot = new URLSearchParams(location.search).get("shot");
if (shot === "arena") { step = 12; renderArena(); }
if (shot === "replay") { showTab("replay"); repStep = 43; renderReplay(); }
if (shot === "board") showTab("board");
if (shot === "compare") showTab("compare");
