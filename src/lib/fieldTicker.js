// ── The field, while you play ────────────────────────────────────────────────
// Where every team stands this week, worked out from the same scores the
// This week tab uses, so the strip under your scores in play mode and that tab
// can never disagree. Updates as other groups post holes.
import { SCHEDULE } from "../constants/league.js";

/** The last hole (1–9) with any score for a team this week, or null if none yet. */
export function thruHole(results, week, tid, schedule = SCHEDULE) {
  const weekInfo = (schedule || SCHEDULE)[week];
  if (!weekInfo) return null;
  const pair = (weekInfo.pairs || []).find((p) => Array.isArray(p) && p.includes(tid));
  if (!pair) return null;
  const [ta, tb] = pair;
  const [tlow, thigh] = ta < tb ? [ta, tb] : [tb, ta];
  const rec = results?.[week]?.[`${week}-${tlow}-${thigh}`];
  if (!rec) return null;
  const scores = tid === tlow ? rec.t1scores : rec.t2scores;
  if (!scores) return null;
  // Stored as an array of two arrays, or as { p0, p1 }.
  const arr = Array.isArray(scores) ? scores : [scores.p0 || [], scores.p1 || []];
  let maxHole = -1;
  for (const playerScores of arr) {
    if (!Array.isArray(playerScores)) continue;
    for (let h = 8; h >= 0; h--) {
      if ((playerScores[h] || 0) > 0) { maxHole = Math.max(maxHole, h); break; }
    }
  }
  return maxHole >= 0 ? maxHole + 1 : null;
}

/**
 * Every team playing this week, best first: teams that have started by points
 * (ties share a place), then teams yet to tee off.
 * → [{ tid, name, pts, thru, place, started }]
 */
export function fieldForWeek(week, { weeklyTeamPts = {}, results = {}, schedule = SCHEDULE, teams = {} } = {}) {
  const playing = [...new Set((schedule?.[week]?.pairs || []).filter(Array.isArray).flat())];
  const rows = playing.map((tid) => {
    const thru = thruHole(results, week, tid, schedule);
    const pts = weeklyTeamPts?.[tid]?.[week]?.stab;
    return { tid, name: teams[tid]?.name || `Team ${tid}`, thru, pts: thru ? (pts ?? 0) : null, started: !!thru };
  });
  const started = rows.filter((r) => r.started).sort((a, b) => b.pts - a.pts || (b.thru || 0) - (a.thru || 0) || a.tid - b.tid);
  let place = 0;
  started.forEach((r, i) => {
    if (i === 0 || r.pts !== started[i - 1].pts) place = i + 1;
    r.place = place;
    r.tied = started.some((o) => o !== r && o.pts === r.pts);
  });
  const waiting = rows.filter((r) => !r.started).sort((a, b) => a.tid - b.tid).map((r) => ({ ...r, place: null, tied: false }));
  return [...started, ...waiting];
}

/** "4th", "T2" — how a place reads on a chip. */
export function placeLabel(row) {
  if (!row?.place) return "—";
  if (row.tied) return `T${row.place}`;
  const n = row.place, s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** "thru 6", "F" (finished), or "not started". */
export function thruLabel(row) {
  if (!row?.started) return "not started";
  return row.thru >= 9 ? "F" : `thru ${row.thru}`;
}
