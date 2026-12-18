// ── Your week ────────────────────────────────────────────────────────────────
// What a player opens the app for: who they play next, when, and how their team
// is doing. Everything here is worked out from the schedule and the standings
// the rest of the app already computes; nothing is stored.

/** "YYYY-MM-DD" for a date, in local time. */
export function isoDay(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Whole days from today to a "YYYY-MM-DD" date (0 = today). */
export function daysUntil(dateStr, today = new Date()) {
  const a = new Date(`${isoDay(today)}T12:00:00`);
  const b = new Date(`${dateStr}T12:00:00`);
  return Math.round((b - a) / 86400000);
}

/** "Today", "Tomorrow", "In 5 days", "In 3 weeks". */
export function countdown(days) {
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 14) return `In ${days} days`;
  return `In ${Math.round(days / 7)} weeks`;
}

/** "Wed Jun 10". */
export function shortDate(dateStr) {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

/**
 * The team's next match on or after today, or null if none is left in the
 * schedule. The tee time comes from the order of the pairs, which is the tee
 * sheet: getTeeTimes(week)[i] belongs to pairs[i].
 */
export function nextMatch(tid, { schedule = {}, getTeeTimes = () => [], today = new Date(), cancelled = new Set(), maxWeek = 21 } = {}) {
  const todayIso = isoDay(today);
  for (let w = 1; w <= maxWeek; w++) {
    const wk = schedule[w];
    if (!wk?.date || wk.date < todayIso || cancelled.has?.(w)) continue;
    const i = (wk.pairs || []).findIndex((p) => Array.isArray(p) && p.includes(tid));
    if (i < 0) continue;
    const pair = wk.pairs[i];
    return {
      week: w,
      date: wk.date,
      opponent: pair[0] === tid ? pair[1] : pair[0],
      teeTime: (getTeeTimes(w) || [])[i] || null,
      daysAway: daysUntil(wk.date, today),
    };
  }
  return null;
}

/** Where the team stands: { position, of, points } or null if not ranked. */
export function standingOf(tid, teamStandings = []) {
  const i = teamStandings.findIndex((t) => Number(t.id) === Number(tid));
  if (i < 0) return null;
  return { position: i + 1, of: teamStandings.length, points: teamStandings[i].totalPts ?? 0 };
}

/**
 * The team's most recent scored match before a given week. Match points are
 * out of 8 (2 for each player's match, 4 for the team total), so more than 4
 * is a win, exactly 4 a half, less a loss.
 */
export function lastResult(tid, { weeklyTeamPts = {}, schedule = {}, beforeWeek = 99 } = {}) {
  const mine = weeklyTeamPts[tid] || {};
  const weeks = Object.keys(mine).map(Number).filter((w) => w < beforeWeek).sort((a, b) => b - a);
  for (const w of weeks) {
    const pair = (schedule[w]?.pairs || []).find((p) => Array.isArray(p) && p.includes(tid));
    if (!pair) continue;
    const opponent = pair[0] === tid ? pair[1] : pair[0];
    const me = mine[w], them = (weeklyTeamPts[opponent] || {})[w];
    if (!me || !them) continue;
    const outcome = me.matchPts > them.matchPts ? "Won" : me.matchPts < them.matchPts ? "Lost" : "Halved";
    return { week: w, opponent, outcome, matchPts: me.matchPts, oppMatchPts: them.matchPts, points: me.totalPts };
  }
  return null;
}

/** "1st", "2nd", "3rd", "4th", "11th", "22nd". */
export function ordinal(n) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** The latest champions on record, for the off-season. */
export function latestChampion(champions = []) {
  return [...champions].sort((a, b) => b.year - a.year)[0] || null;
}
