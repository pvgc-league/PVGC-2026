// ── The field, while you play ────────────────────────────────────────────────
// Where every team stands this week, worked out from the same scores the
// This week tab uses, so the strip under your scores in play mode and that tab
// can never disagree. Updates as other groups post holes.
import { SCHEDULE } from "../constants/league.js";
import { awardBonusBuckets, isWeekFullyConfirmed } from "./leagueLogic.js";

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

// ── Bonus as it stands ───────────────────────────────────────────────────────
// The real bonus waits for every match. Mid-round this ranks the points entered
// so far with the same rule (+8 / +6 / +4 / +2 to pairs of scores, ties share),
// so a team can see where they'd land. Only teams that have teed off are ranked.

/** Every card this week is signed, so the bonus is final — the This week tab's rule. */
export function weekFinal(week, results, schedule = SCHEDULE) {
  return isWeekFullyConfirmed(week, results, schedule || SCHEDULE);
}

/** { tid: bonus } for the field as it stands. */
export function estimatedBonus(field) {
  const started = (field || []).filter((r) => r.started);
  if (!started.length) return {};
  return awardBonusBuckets(started.map((r) => ({ tid: r.tid, total: r.pts }))).bonus;
}

/**
 * What it takes to reach the next bonus group. Tying the lowest score in that
 * group is enough, since equal scores share a group.
 * → { row, bonus, nextBonus, gap } or null before the team tees off.
 */
export function bonusChase(field, bonus, myTid) {
  const me = (field || []).find((r) => r.tid === myTid);
  if (!me?.started) return null;
  const mine = bonus[myTid] || 0;
  const higher = field.filter((r) => r.started && (bonus[r.tid] || 0) > mine);
  if (!higher.length) return { row: me, bonus: mine, nextBonus: null, gap: 0 };
  const nextBonus = Math.min(...higher.map((r) => bonus[r.tid]));
  const target = Math.min(...higher.filter((r) => bonus[r.tid] === nextBonus).map((r) => r.pts));
  return { row: me, bonus: mine, nextBonus, gap: Math.max(1, target - me.pts) };
}

/** The line under the strip. */
export function chaseText(c) {
  if (!c) return null;
  const more = (n) => `${n} more point${n === 1 ? "" : "s"}`;
  if (c.nextBonus == null) return c.bonus ? `You're in the +${c.bonus} group, the top one.` : null;
  const where = c.bonus ? `You're in the +${c.bonus} group.` : `You're ${placeLabel(c.row)}, no bonus yet.`;
  return `${where} ${more(c.gap)} gets you into the +${c.nextBonus} group.`;
}
