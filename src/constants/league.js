import * as L2026 from "./league_2026";
import * as L2027 from "./league_2027";
import { readSetup } from "../lib/seasonSetup";
import { pairKey } from "../lib/scheduleBuilder";

const STORAGE_KEY = "pvgc_season_year";

// Season registry — add a season here to make it selectable. 2024 and 2025 were
// removed: their spreadsheets carried manual adjustments the app was never able
// to reproduce faithfully.
const SEASONS = {
  2026: L2026,
  2027: L2027,
};

// The season everyone lands on by default. Registering a season does NOT activate
// it — a new year gets built up over the preseason (roster, then handicaps, then
// the schedule in March) and is only worth defaulting to once its schedule is in.
// Still 2026: the season that just finished is what members should land on.
// Bump to 2027 on opening day (2027-04-14).
const CURRENT_SEASON = 2026;

// Seasons still being built. A draft schedule looks every bit as authoritative as
// a final one, and someone could plan their summer around tee times that are going
// to move — so drafts are admin-only and carry a banner. Remove a year from here
// when it's genuinely final (see docs/SEASON-ROLLOVER.md).
const DRAFT_SEASONS = [2027];

const ALL_SEASONS = Object.keys(SEASONS).map(Number).sort((a, b) => a - b);
const isDraftSeason = (year) => DRAFT_SEASONS.includes(Number(year));

// Client-side only: the same localStorage flag App uses. This isn't a security
// boundary — it stops accidental confusion, not a determined snooper.
function isAdminViewer() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem("pvgc_admin") === "1";
  } catch {
    return false;
  }
}

// Drafts are hidden from the season picker unless you're an admin. Worked out
// when asked, not once at load: unlocking admin should show 2027 straight away,
// and the Home Screen app has no reload button to make it appear otherwise.
function availableSeasons(isAdmin = isAdminViewer()) {
  return ALL_SEASONS.filter((y) => !isDraftSeason(y) || isAdmin);
}
const AVAILABLE_SEASONS = availableSeasons();

function readSeasonYear() {
  if (typeof window === "undefined") return CURRENT_SEASON;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  const year = parseInt(raw || "", 10);
  if (!ALL_SEASONS.includes(year)) return CURRENT_SEASON;
  // Refuse to resolve to a draft for a non-admin even if it's the stored value —
  // otherwise an admin handing over their phone, or a stale localStorage entry,
  // silently shows a member an unfinished season.
  if (isDraftSeason(year) && !isAdminViewer()) return CURRENT_SEASON;
  return year;
}

function writeSeasonYear(year) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, String(year));
}

const SEASON_YEAR = readSeasonYear();
const ACTIVE = SEASONS[SEASON_YEAR];

const {
  PAR,
  SI,
  RAINOUT_SUB,
  TEAMS,
  ALL_PLAYERS,
  SCHEDULE_RAW,
  BASE_TEE_TIMES,
  TEE_TIME_OVERRIDES,
  buildSchedule,
  SCHEDULE,
  DEFAULT_HCP,
  NEW_MEMBERS,
  HCP_PCT,
  HCP_CAP,
  HCP_ROUNDS,
  NEW_MEMBER_HCP_PCT,
  PLAYOFF_START_WEEK,
} = ACTIVE;

// ── Season setup from Firestore ────────────────────────────────
// The roster and schedule can be edited in the app (Manage Players, Build
// Schedule). Saved values are copied INTO the constants above, in place, so the
// ~25 files importing TEAMS and SCHEDULE need no changes. App re-renders after
// each apply. Nothing may copy these into a module-level const of its own.
const SETUP_CACHE_KEY = `pvgc_setup_${SEASON_YEAR}`;
const MAKEUPS = {}; // week -> ["3-11"] matches to be played another day
let appliedSetup = "";

// Make-ups have no tee time that night. Labels are unique within a week because
// the starter sheet looks matches up by time.
function getTeeTimes(week) {
  const base = ACTIVE.getTeeTimes(week);
  const makeup = MAKEUPS[week];
  if (!makeup?.length) return base;
  let n = 0;
  return base.map((t, i) => {
    const p = SCHEDULE[week]?.pairs[i];
    return p && makeup.includes(pairKey(p[0], p[1])) ? (++n === 1 ? "Make-up" : `Make-up ${n}`) : t;
  });
}

// Returns true when something actually changed.
function applySeasonSetup(raw) {
  const { teams, schedule } = readSetup(raw);
  if (!teams && !schedule) return false;
  const sig = JSON.stringify({ teams, weeks: schedule?.weeks });
  if (sig === appliedSetup) return false;
  appliedSetup = sig;

  if (teams) {
    for (const k of Object.keys(NEW_MEMBERS)) delete NEW_MEMBERS[k];
    ALL_PLAYERS.length = 0;
    for (const tid of Object.keys(TEAMS).map(Number)) {
      const t = teams[tid];
      TEAMS[tid] = { name: t.name, p1: t.players[0].name, p2: t.players[1].name };
      DEFAULT_HCP[tid] = t.players.map((p) => p.hcp);
      t.players.forEach((p, pi) => {
        ALL_PLAYERS.push({ tid, pi, name: p.name, team: t.name });
        if (p.isNew) NEW_MEMBERS[`${tid}-${pi}`] = true;
      });
    }
  }
  if (schedule) {
    SCHEDULE_RAW.length = 0;
    for (const w of schedule.weeks) {
      SCHEDULE_RAW.push([w.week, w.date, ...w.pairs]);
      MAKEUPS[w.week] = w.makeup;
    }
    Object.assign(SCHEDULE, buildSchedule());
  }
  if (typeof window !== "undefined") {
    try { window.localStorage.setItem(SETUP_CACHE_KEY, JSON.stringify(raw)); } catch { /* only a head start */ }
  }
  return true;
}

// Start from the last setup this device saw, so the app never flashes the old
// roster while Firestore loads.
if (typeof window !== "undefined") {
  try {
    applySeasonSetup(JSON.parse(window.localStorage.getItem(SETUP_CACHE_KEY) || "null"));
  } catch { /* unreadable cache: Firestore will supply it */ }
}

function setSeasonYear(year) {
  const y = parseInt(year, 10);
  if (!availableSeasons().includes(y)) return false;
  writeSeasonYear(y);
  return true;
}

function isNewMember(tid, pi) {
  return ACTIVE.isNewMember(tid, pi);
}

// The holes a season was played on, and its roster — for adding hole stats
// up across seasons. A past season uses its own constants file.
function seasonCourse(year) {
  const S = SEASONS[year];
  return S ? { par: S.PAR, si: S.SI } : null;
}
function seasonTeams(year) {
  return SEASONS[year]?.TEAMS || {};
}
// Earlier, finished seasons played on the same nine holes as this one.
// Drafts are left out: their only scores are test entries.
function pastSeasonsSameCourse(year = SEASON_YEAR) {
  const here = seasonCourse(year);
  return ALL_SEASONS.filter((y) => y < year && !isDraftSeason(y)).filter((y) => {
    const c = seasonCourse(y);
    return here && c && JSON.stringify(c.par) === JSON.stringify(here.par) && JSON.stringify(c.si) === JSON.stringify(here.si);
  });
}

// Opening day of a season, for the off-season countdown on the home screen.
// Drafts are flagged so the home screen can say the schedule isn't final.
function seasonOpener(year) {
  const first = SEASONS[year]?.SCHEDULE_RAW?.[0];
  if (!first) return null;
  return { year: Number(year), date: first[1], draft: isDraftSeason(year) };
}

export {
  PAR,
  SI,
  RAINOUT_SUB,
  TEAMS,
  ALL_PLAYERS,
  SCHEDULE_RAW,
  BASE_TEE_TIMES,
  TEE_TIME_OVERRIDES,
  getTeeTimes,
  applySeasonSetup,
  buildSchedule,
  SCHEDULE,
  DEFAULT_HCP,
  NEW_MEMBERS,
  HCP_PCT,
  HCP_CAP,
  HCP_ROUNDS,
  NEW_MEMBER_HCP_PCT,
  PLAYOFF_START_WEEK,
  AVAILABLE_SEASONS,
  availableSeasons,
  CURRENT_SEASON,
  DRAFT_SEASONS,
  isDraftSeason,
  SEASON_YEAR,
  setSeasonYear,
  isNewMember,
  seasonOpener,
  seasonCourse,
  seasonTeams,
  pastSeasonsSameCourse,
};
