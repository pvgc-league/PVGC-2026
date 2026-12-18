// ── How each hole plays ──────────────────────────────────────────────────────
// Hole stats describe the course, not a race, so they can be added up across
// seasons as long as the holes are the same (par and stroke index). Points per
// hole use the handicap each match saved when it was played (hcpSnapshot), so
// an old season's points come out exactly as they were, whatever season is open.
import { PAR, SI, RAINOUT_SUB } from "../constants/league.js";
import { stabPts, hcpStr, slotHcp } from "./leagueLogic.js";

const blank = () => Array.from({ length: 9 }, () => ({
  eagle: 0, birdie: 0, par: 0, bogey: 0, double: 0, triple: 0, grossSum: 0, ptsSum: 0, n: 0,
}));

function normS(s) {
  if (!s) return [[], []];
  if (Array.isArray(s)) return s;
  return [s.p0 || [], s.p1 || []];
}

/** Add averages to raw per-hole counts. */
export function finish(holes) {
  return holes.map((h, hi) => ({
    ...h,
    hi,
    avgGross: h.n ? Math.round((h.grossSum / h.n) * 10) / 10 : null,
    avgPts: h.n ? Math.round((h.ptsSum / h.n) * 10) / 10 : null,
  }));
}

/**
 * Per-hole counts for one season's results. `slots` limits it to certain
 * players ([{tid, pi}]); null means everyone. A subbed slot is the sub's round,
 * not the roster player's, so it's skipped when filtering by player.
 */
export function computeHoleStats(results, handicaps, { slots = null, par = PAR, si = SI, rainoutSub = RAINOUT_SUB } = {}) {
  const holes = blank();
  const wanted = slots ? new Set(slots.map((s) => `${s.tid}-${s.pi}`)) : null;
  for (const weekRecs of Object.values(results || {})) {
    for (const [mk, rec] of Object.entries(weekRecs || {})) {
      if (!rec) continue;
      const parts = mk.split("-");
      const tlow = parseInt(parts[1], 10), thigh = parseInt(parts[2], 10);
      [[tlow, normS(rec.t1scores), rec.t1types], [thigh, normS(rec.t2scores), rec.t2types]].forEach(([tid, scores, types]) => {
        for (let pi = 0; pi < 2; pi++) {
          if (wanted && !wanted.has(`${tid}-${pi}`)) continue;
          if (((types || [])[pi] || "normal") !== "normal") continue;
          if (wanted && rec.subs && rec.subs[`${tid}-${pi}`]) continue;
          const hcp = slotHcp(rec, tid, pi, handicaps);
          const gr = scores[pi] || [];
          for (let hi = 0; hi < 9; hi++) {
            let g = gr[hi] || 0;
            if (!g && rec.rainout && rainoutSub?.[hi] != null) g = gr[rainoutSub[hi]] || 0;
            if (!g) continue;
            const pts = stabPts(g, par[hi], hcpStr(hcp, si[hi])) || 0;
            const diff = g - par[hi];
            const h = holes[hi];
            h.grossSum += g; h.ptsSum += pts; h.n++;
            if (diff <= -2) h.eagle++;
            else if (diff === -1) h.birdie++;
            else if (diff === 0) h.par++;
            else if (diff === 1) h.bogey++;
            else if (diff === 2) h.double++;
            else h.triple++;
          }
        }
      });
    }
  }
  return finish(holes);
}

/** Several seasons' per-hole stats added together. */
export function combineHoleStats(lists) {
  const out = blank();
  for (const list of lists) {
    (list || []).forEach((h, hi) => {
      for (const k of Object.keys(out[hi])) out[hi][k] += h[k] || 0;
    });
  }
  return finish(out);
}

/** Every roster slot a player held in a season, matched by name (pairings change year to year). */
export function slotsForName(teams, name) {
  const want = String(name || "").trim().toLowerCase();
  if (!want) return [];
  const out = [];
  for (const [tid, t] of Object.entries(teams || {})) {
    [t?.p1, t?.p2].forEach((n, pi) => {
      if (String(n || "").trim().toLowerCase() === want) out.push({ tid: Number(tid), pi });
    });
  }
  return out;
}

/** The same nine holes: identical par and stroke index. */
export function sameCourse(a, b) {
  return !!a && !!b && JSON.stringify(a.par) === JSON.stringify(b.par) && JSON.stringify(a.si) === JSON.stringify(b.si);
}

/** Weeks with scores that weren't cancelled or rained out. */
export function weeksPlayed(results, cancelledWeeks) {
  const cancelled = new Set([...(cancelledWeeks instanceof Set ? cancelledWeeks : (cancelledWeeks || []))].map(Number));
  return Object.keys(results || {}).filter((w) => !cancelled.has(Number(w)) && Object.keys(results[w] || {}).length > 0).length;
}
