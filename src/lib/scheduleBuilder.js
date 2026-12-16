/**
 * Season schedule builder: a random single round-robin that honours the
 * commissioner's exceptions.
 *
 * Every pairing happens exactly once (18 teams, 17 weeks, 9 matches a week), so
 * exceptions are met by changing WHEN two teams meet and WHERE their match sits on
 * the tee sheet, never by dropping a match. The order of a week's pairs IS the tee
 * sheet: pairs[i] goes off at getTeeTimes(week)[i].
 *
 * Exceptions ("rules"). `dates` are ISO league nights, not week numbers, so they
 * still mean the same night if opening day moves.
 *   { type:"tee",   team, dir:"after"|"before", slot, dates }  [] = all season
 *   { type:"off",   team, dates }          team can't play those nights
 *   { type:"apart", team, other, dates }   teams don't meet on those nights
 *
 * A team that can't play leaves its opponent without a match. That match stays in
 * its week, flagged as a make-up, so the round-robin and weekly bonus stay whole.
 * When several teams miss the same night the search pairs them with each other.
 */
const N_TEAMS = 18;
const N_MATCHES = N_TEAMS / 2;
const REGULAR_WEEKS = N_TEAMS - 1;
const TOTAL_WEEKS = REGULAR_WEEKS + 4; // Knockdown, QF, SF, Final
const ALL_SLOTS = (1 << N_MATCHES) - 1;

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const pairKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

// ── Dates ──────────────────────────────────────────────────────
const isWednesday = (iso) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso || "") && new Date(iso + "T12:00:00Z").getUTCDay() === 3;

// 21 consecutive Wednesdays from opening day, stepping over the nights off.
function leagueDates(start, skip = []) {
  if (!isWednesday(start)) return [];
  const off = new Set(skip);
  const out = [];
  const d = new Date(start + "T12:00:00Z");
  while (out.length < TOTAL_WEEKS) {
    const iso = d.toISOString().slice(0, 10);
    if (!off.has(iso)) out.push(iso);
    d.setUTCDate(d.getUTCDate() + 7);
  }
  return out;
}

// Circle method: rounds[week] = 9 pairs, every pairing exactly once.
function roundRobin() {
  const rot = Array.from({ length: N_TEAMS - 1 }, (_, i) => i + 2);
  const rounds = [];
  for (let r = 0; r < REGULAR_WEEKS; r++) {
    const pairs = [[1, rot[0]]];
    for (let i = 1; i < N_MATCHES; i++) pairs.push([rot[i], rot[rot.length - i]]);
    rounds.push(pairs);
    rot.push(rot.shift());
  }
  return rounds;
}

// ── Rules, indexed by week ─────────────────────────────────────
function indexRules(rules, dates) {
  const weeks = dates.slice(0, REGULAR_WEEKS).map(() => ({
    off: new Set(), apart: new Set(), allowed: new Array(N_TEAMS + 1).fill(ALL_SLOTS), hasTee: false,
  }));
  for (const r of rules || []) {
    weeks.forEach((w, i) => {
      const applies = r.dates?.length ? r.dates.includes(dates[i]) : r.type === "tee";
      if (!applies) return;
      if (r.type === "off") w.off.add(r.team);
      if (r.type === "apart") w.apart.add(pairKey(r.team, r.other));
      if (r.type === "tee") {
        let mask = 0;
        for (let s = 0; s < N_MATCHES; s++) if (r.dir === "before" ? s <= r.slot : s >= r.slot) mask |= 1 << s;
        w.allowed[r.team] &= mask;
        w.hasTee = true;
      }
    });
  }
  return weeks;
}

const isMakeup = (w, [a, b]) => w.off.has(a) || w.off.has(b);
const slotsFor = (w, p) => (isMakeup(w, p) ? ALL_SLOTS : w.allowed[p[0]] & w.allowed[p[1]]);

// How many of the week's matches cannot be given a tee time they're allowed.
function teeMisses(w, pairs) {
  if (!w.hasTee) return 0;
  const masks = pairs.map((p) => slotsFor(w, p));
  const owner = new Array(N_MATCHES).fill(-1);
  const place = (m, seen) => {
    for (let s = 0; s < N_MATCHES; s++) {
      if (!(masks[m] & (1 << s)) || seen[s]) continue;
      seen[s] = true;
      if (owner[s] === -1 || place(owner[s], seen)) { owner[s] = m; return true; }
    }
    return false;
  };
  let placed = 0;
  for (let m = 0; m < N_MATCHES; m++) if (place(m, [])) placed++;
  return N_MATCHES - placed;
}

function weekCost(w, pairs) {
  let cost = 100 * teeMisses(w, pairs);
  for (const p of pairs) {
    if (w.off.size && isMakeup(w, p)) cost += 10;
    if (w.apart.size && w.apart.has(pairKey(p[0], p[1]))) cost += 100;
  }
  return cost;
}

// ── Who plays whom, when ───────────────────────────────────────
function searchPairings(weeks, rng, iterations) {
  const best = { cost: Infinity, rounds: null };
  // Can't do better than pairing a night's absentees with each other.
  const floor = weeks.reduce((n, w) => n + 10 * Math.ceil(w.off.size / 2), 0);

  for (let attempt = 0; attempt < 4 && best.cost > floor; attempt++) {
    const ids = shuffle(Array.from({ length: N_TEAMS }, (_, i) => i + 1), rng);
    let rounds = shuffle(roundRobin(), rng).map((r) => r.map(([a, b]) => [ids[a - 1], ids[b - 1]]));
    let costs = rounds.map((r, i) => weekCost(weeks[i], r));
    let cost = costs.reduce((a, b) => a + b, 0);
    if (cost < best.cost) Object.assign(best, { cost, rounds });

    for (let i = 0; i < iterations && best.cost > floor; i++) {
      const temp = 25 * (1 - i / iterations) + 0.1;
      let next = rounds, nextCosts = costs;
      if (rng() < 0.5) {
        // Swap two whole weeks.
        const a = Math.floor(rng() * REGULAR_WEEKS), b = Math.floor(rng() * REGULAR_WEEKS);
        if (a === b) continue;
        next = rounds.slice(); [next[a], next[b]] = [next[b], next[a]];
        nextCosts = costs.slice();
        nextCosts[a] = weekCost(weeks[a], next[a]);
        nextCosts[b] = weekCost(weeks[b], next[b]);
      } else {
        // Two teams trade their entire season.
        const x = 1 + Math.floor(rng() * N_TEAMS), y = 1 + Math.floor(rng() * N_TEAMS);
        if (x === y) continue;
        const sw = (t) => (t === x ? y : t === y ? x : t);
        next = rounds.map((r) => r.map(([a, b]) => [sw(a), sw(b)]));
        nextCosts = next.map((r, k) => weekCost(weeks[k], r));
      }
      const nextCost = nextCosts.reduce((a, b) => a + b, 0);
      if (nextCost <= cost || rng() < Math.exp((cost - nextCost) / temp)) {
        rounds = next; costs = nextCosts; cost = nextCost;
        if (cost < best.cost) Object.assign(best, { cost, rounds });
      }
    }
  }
  return best.rounds;
}

// ── Who tees off when ──────────────────────────────────────────
// Cheapest way to put 9 matches in 9 slots (exact, over slot subsets).
function assignSlots(cost) {
  const size = 1 << N_MATCHES;
  const dp = new Float64Array(size).fill(Infinity);
  const from = new Int8Array(size);
  dp[0] = 0;
  for (let mask = 0; mask < size - 1; mask++) {
    let m = 0;
    for (let x = mask; x; x &= x - 1) m++;
    for (let s = 0; s < N_MATCHES; s++) {
      if (mask & (1 << s)) continue;
      const v = dp[mask] + cost[m][s], nm = mask | (1 << s);
      if (v < dp[nm]) { dp[nm] = v; from[nm] = s; }
    }
  }
  const slotOf = new Array(N_MATCHES);
  for (let mask = size - 1, m = N_MATCHES - 1; m >= 0; m--) { slotOf[m] = from[mask]; mask ^= 1 << from[mask]; }
  return slotOf;
}

// Orders each week, spreading early and late times evenly across the league.
function orderWeeks(rounds, weeks, rng) {
  const count = Array.from({ length: N_TEAMS + 1 }, () => new Array(N_MATCHES).fill(0));
  const sum = new Array(N_TEAMS + 1).fill(0);
  const games = new Array(N_TEAMS + 1).fill(0);
  const placed = rounds.map(() => null);
  const tally = (w, pairs, slots, d) => pairs.forEach((p, m) => {
    if (isMakeup(weeks[w], p)) return;
    for (const t of p) { count[t][slots[m]] += d; sum[t] += d * slots[m]; games[t] += d; }
  });
  const mid = (N_MATCHES - 1) / 2;

  for (let pass = 0; pass < 5; pass++) {
    for (const w of shuffle(rounds.map((_, i) => i), rng)) {
      const pairs = rounds[w];
      if (placed[w]) tally(w, pairs, placed[w], -1);
      const cost = pairs.map((p) => {
        const ok = slotsFor(weeks[w], p), makeup = isMakeup(weeks[w], p);
        return Array.from({ length: N_MATCHES }, (_, s) => {
          if (makeup) return (N_MATCHES - 1 - s) * 2 + rng(); // free up the last slot
          let c = ok & (1 << s) ? 0 : 1e6;
          for (const t of p) c += 3 * count[t][s] ** 2 + 0.5 * (sum[t] + s - mid * (games[t] + 1)) ** 2;
          return c + rng();
        });
      });
      placed[w] = assignSlots(cost);
      tally(w, pairs, placed[w], 1);
    }
  }
  return rounds.map((pairs, w) => {
    const row = new Array(N_MATCHES);
    pairs.forEach((p, m) => { row[placed[w][m]] = p[0] < p[1] ? [...p] : [p[1], p[0]]; });
    return row;
  });
}

// ── Checking ───────────────────────────────────────────────────
// Re-checks any schedule against the rules, including one edited by hand.
// Returns the weeks with `makeup` filled in, plus every exception not met.
function checkSchedule(sched, rules) {
  const regular = sched.filter((w) => w.week <= REGULAR_WEEKS);
  const idx = indexRules(rules, regular.map((w) => w.date));
  const issues = [];
  const weeks = sched.map((w) => {
    const ix = idx[w.week - 1];
    if (!ix || !w.pairs.length) return { ...w, makeup: [] };
    const makeup = [];
    w.pairs.forEach((p, s) => {
      if (isMakeup(ix, p)) { makeup.push(pairKey(p[0], p[1])); return; }
      if (ix.apart.has(pairKey(p[0], p[1]))) issues.push({ type: "apart", week: w.week, team: p[0], other: p[1] });
      for (const t of p) if (!(ix.allowed[t] & (1 << s))) issues.push({ type: "tee", week: w.week, team: t, slot: s });
    });
    return { ...w, makeup };
  });
  return { weeks, issues };
}

// Same checks as tests/schedule.test.js. Returns a reason, or null when valid.
function scheduleProblem(weeks) {
  if (!Array.isArray(weeks) || weeks.length !== TOTAL_WEEKS) return `needs ${TOTAL_WEEKS} weeks`;
  const seen = new Set();
  for (let i = 0; i < weeks.length; i++) {
    const w = weeks[i];
    if (w.week !== i + 1) return "weeks are out of order";
    if (!isWednesday(w.date)) return `week ${w.week} isn't on a Wednesday`;
    if (i && w.date <= weeks[i - 1].date) return `week ${w.week} is out of date order`;
    if (w.week > REGULAR_WEEKS) { if (w.pairs.length) return `week ${w.week} should have no set matches`; continue; }
    if (w.pairs.length !== N_MATCHES) return `week ${w.week} needs ${N_MATCHES} matches`;
    const teams = new Set(w.pairs.flat());
    if (teams.size !== N_TEAMS || [...teams].some((t) => !(t >= 1 && t <= N_TEAMS))) return `week ${w.week} has a team twice or missing`;
    for (const [a, b] of w.pairs) {
      if (seen.has(pairKey(a, b))) return `teams ${a} and ${b} meet twice`;
      seen.add(pairKey(a, b));
    }
  }
  return null;
}

function buildRandomSchedule({ start, skip = [], rules = [], seed = Date.now(), iterations = 3000 }) {
  const dates = leagueDates(start, skip);
  if (!dates.length) throw new Error("Opening day must be a Wednesday");
  const rng = makeRng(seed);
  const weeks = indexRules(rules, dates);
  const ordered = orderWeeks(searchPairings(weeks, rng, iterations), weeks, rng);
  return checkSchedule(dates.map((date, i) => ({ week: i + 1, date, pairs: ordered[i] || [] })), rules);
}

export {
  N_TEAMS, N_MATCHES, REGULAR_WEEKS, TOTAL_WEEKS,
  isWednesday, leagueDates, pairKey, buildRandomSchedule, checkSchedule, scheduleProblem,
};
