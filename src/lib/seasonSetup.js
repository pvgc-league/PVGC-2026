/**
 * Season setup: the roster and schedule an admin edits in the app, stored in
 * pvgc/league-<year>-setup. constants/league_<year>.js stays the fallback for
 * whatever hasn't been saved there.
 *
 * It's a separate doc on purpose. saveLeague and restoreSnapshot both rewrite the
 * league doc wholesale, and a stale phone or an old snapshot must not be able to
 * wipe the season's schedule.
 */
import { N_TEAMS, scheduleProblem } from "./scheduleBuilder.js";

const slotKey = (tid, pi) => `${tid}-${pi}`;
const lastName = (n) => (n || "").trim().split(/\s+/).pop() || "";
const teamName = (p1, p2) => `${lastName(p1)} - ${lastName(p2)}`;

// Firestore can't hold arrays inside arrays, so pairs travel as "3-11" strings.
const encodeWeeks = (weeks) =>
  weeks.map((w) => ({ week: w.week, date: w.date, pairs: w.pairs.map((p) => p.join("-")), makeup: w.makeup || [] }));
const decodeWeeks = (weeks) =>
  (weeks || []).map((w) => ({ ...w, pairs: (w.pairs || []).map((p) => p.split("-").map(Number)), makeup: w.makeup || [] }));

function teamsProblem(teams) {
  const names = new Map();
  for (let t = 1; t <= N_TEAMS; t++) {
    for (const p of [0, 1]) {
      const name = teams?.[t]?.players?.[p]?.name?.trim();
      if (!name) return `Team ${t} is missing a player`;
      const k = name.toLowerCase();
      if (names.has(k)) return `${name} is on the roster twice`;
      names.set(k, t);
      if (!Number.isFinite(teams[t].players[p].hcp)) return `${name} needs a starting handicap`;
    }
  }
  return null;
}

// Anything malformed is dropped, so a bad doc falls back to the season's constants
// rather than taking every screen down with it.
function readSetup(raw) {
  const out = { teams: null, schedule: null };
  if (raw?.teams && !teamsProblem(raw.teams)) out.teams = raw.teams;
  if (raw?.schedule?.weeks) {
    const weeks = decodeWeeks(raw.schedule.weeks);
    if (!scheduleProblem(weeks)) out.schedule = { ...raw.schedule, weeks };
  }
  return out;
}

const hasScores = (results) => scoredWeeks(results).size > 0;
function scoredWeeks(results) {
  const flat = (s) => (Array.isArray(s) ? s : [s?.p0 || [], s?.p1 || []]).flat();
  const out = new Set();
  for (const [w, matches] of Object.entries(results || {})) {
    if (Object.values(matches || {}).some((m) => [...flat(m?.t1scores), ...flat(m?.t2scores)].some((v) => v > 0))) out.add(Number(w));
  }
  return out;
}

/**
 * Turn the edited roster into what gets written.
 *
 * Contacts and dues are keyed by slot ("3-1"), not by person, so each player
 * carries `from`, the slot they held when editing began (null = new to the
 * league). Without that, moving someone would hand their phone number and paid
 * dues to whoever takes the old slot.
 */
function buildRosterWrite(draft, leagueDoc) {
  const oldContacts = leagueDoc?.contacts || {}, oldDues = leagueDoc?.dues || {};
  const teams = {}, contacts = {}, dues = {}, handicaps = {};
  for (let t = 1; t <= N_TEAMS; t++) {
    teams[t] = {
      name: draft[t].name,
      players: draft[t].players.map((p) => ({ name: p.name.trim(), hcp: p.hcp, isNew: !!p.isNew })),
    };
    handicaps[t] = draft[t].players.map((p) => p.hcp);
    draft[t].players.forEach((p, pi) => {
      const key = slotKey(t, pi);
      const prior = (p.from && oldContacts[p.from]) || {};
      const c = { ...prior };
      // Only overwrite what was edited here; someone may have changed the rest since.
      if (p.phone !== undefined) c.phone = p.phone.trim();
      if (p.email !== undefined) c.email = p.email.trim();
      if (c.phone || c.email) contacts[key] = c;
      if (p.from && oldDues[p.from] !== undefined) dues[key] = oldDues[p.from];
    });
  }
  return { teams, contacts, dues, handicaps };
}

export {
  slotKey, teamName, encodeWeeks, decodeWeeks, teamsProblem, readSetup, hasScores, scoredWeeks, buildRosterWrite,
};
