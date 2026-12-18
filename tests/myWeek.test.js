import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { SCHEDULE, getTeeTimes, TEAMS, PLAYOFF_START_WEEK } from "../src/constants/league.js";
import { calcLeagueStats, rankStandings, calcWeeklyTeamPts } from "../src/lib/leagueLogic.js";
import { CHAMPIONS } from "../src/constants/champions.js";
import { normalizeMatch } from "../src/lib/persistence.js";
import {
  isoDay, daysUntil, countdown, shortDate, nextMatch, standingOf, lastResult, ordinal, latestChampion,
} from "../src/lib/myWeek.js";

// The 2026 season as the app sees it: league doc plus the weekly score docs.
const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/league-2026.json"), "utf8"));
const results = {};
for (const [id, doc] of Object.entries(archive.weekScores)) {
  const [w, mk] = id.split("_");
  (results[w] ||= {})[mk] = normalizeMatch(doc);
}
const league = { ...archive.league, results, cancelledWeeks: new Set((archive.league.cancelledWeeks || []).map(Number)) };
const { teamStats } = calcLeagueStats(league.results, league.handicaps, league.cancelledWeeks, PLAYOFF_START_WEEK, SCHEDULE, undefined, undefined, league.loHiOverrides);
const standings = rankStandings(teamStats, { results: league.results, handicaps: league.handicaps, seedOverrides: league.seedOverrides });
const weeklyTeamPts = calcWeeklyTeamPts(league.results, league.handicaps, league.cancelledWeeks, PLAYOFF_START_WEEK, SCHEDULE, league.loHiOverrides);
const day = (s) => new Date(`${s}T09:00:00`);

describe("dates", () => {
  it("counts days from today", () => {
    expect(daysUntil("2026-06-10", day("2026-06-10"))).toBe(0);
    expect(daysUntil("2026-06-10", day("2026-06-05"))).toBe(5);
    expect(isoDay(day("2026-06-05"))).toBe("2026-06-05");
  });

  it("says it the way a person would", () => {
    expect(countdown(0)).toBe("Today");
    expect(countdown(1)).toBe("Tomorrow");
    expect(countdown(5)).toBe("In 5 days");
    expect(countdown(116)).toBe("In 17 weeks");
    expect(shortDate("2026-06-10")).toBe("Wed, Jun 10");
  });

  it("writes positions as people say them", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd"]);
  });
});

describe("nextMatch — the real 2026 schedule", () => {
  const opts = { schedule: SCHEDULE, getTeeTimes };

  it("finds Charles – Dagg's week 9 match against Lorenz – Huckestein at 5:20", () => {
    const m = nextMatch(1, { ...opts, today: day("2026-06-05") });
    expect(m).toMatchObject({ week: 9, date: "2026-06-10", opponent: 12, teeTime: "5:20 PM", daysAway: 5 });
    expect(TEAMS[m.opponent].name).toBe("Lorenz - Huckestein");
  });

  it("counts match day itself as this week's match", () => {
    expect(nextMatch(1, { ...opts, today: day("2026-06-10") }).week).toBe(9);
  });

  it("moves to the next week the day after", () => {
    expect(nextMatch(1, { ...opts, today: day("2026-06-11") }).week).toBe(10);
  });

  it("skips a cancelled week", () => {
    expect(nextMatch(1, { ...opts, today: day("2026-06-05"), cancelled: new Set([9]) }).week).toBe(10);
  });

  it("has nothing once the season is over — the off-season", () => {
    expect(nextMatch(1, { ...opts, today: day("2026-12-18") })).toBeNull();
  });
});

describe("standingOf and lastResult — the real 2026 results", () => {
  it("places a team in the standings", () => {
    const s = standingOf(1, standings);
    expect(s.of).toBe(18);
    expect(s.position).toBeGreaterThanOrEqual(1);
    expect(s.points).toBe(standings[s.position - 1].totalPts);
  });

  it("is null for a team that isn't ranked", () => {
    expect(standingOf(99, standings)).toBeNull();
  });

  it("finds last week's result before week 9, from the match points", () => {
    const r = lastResult(1, { weeklyTeamPts, schedule: SCHEDULE, beforeWeek: 9 });
    expect(r.week).toBeLessThan(9);
    expect(r.matchPts + r.oppMatchPts).toBe(8);   // 2 + 2 + 4 shared between the two teams
    expect(["Won", "Lost", "Halved"]).toContain(r.outcome);
    expect(r.outcome).toBe(r.matchPts > 4 ? "Won" : r.matchPts < 4 ? "Lost" : "Halved");
  });

  it("is null before a team has played", () => {
    expect(lastResult(1, { weeklyTeamPts, schedule: SCHEDULE, beforeWeek: 1 })).toBeNull();
  });
});

describe("latestChampion", () => {
  it("picks the most recent year", () => {
    const c = latestChampion(CHAMPIONS);
    expect(c.year).toBe(Math.max(...CHAMPIONS.map((x) => x.year)));
  });
});
