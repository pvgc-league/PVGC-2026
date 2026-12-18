import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { SCHEDULE, TEAMS, PLAYOFF_START_WEEK } from "../src/constants/league.js";
import { calcWeeklyTeamPts } from "../src/lib/leagueLogic.js";
import { thruHole, fieldForWeek, placeLabel, thruLabel } from "../src/lib/fieldTicker.js";
import { normalizeMatch } from "../src/lib/persistence.js";

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/league-2026.json"), "utf8"));
const results = {};
for (const [id, doc] of Object.entries(archive.weekScores)) { const [w, mk] = id.split("_"); (results[w] ||= {})[mk] = normalizeMatch(doc); }
const cw = new Set((archive.league.cancelledWeeks || []).map(Number));
const weeklyTeamPts = calcWeeklyTeamPts(results, archive.league.handicaps, cw, PLAYOFF_START_WEEK, SCHEDULE, archive.league.loHiOverrides);
const opts = { weeklyTeamPts, results, schedule: SCHEDULE, teams: TEAMS };

// A week mid-round: keep only the first n holes of every card.
function midRound(week, n) {
  const copy = JSON.parse(JSON.stringify(results));
  for (const rec of Object.values(copy[week] || {})) {
    for (const side of ["t1scores", "t2scores"]) {
      const sc = rec[side];
      if (!sc) continue;
      const trim = (arr) => (arr || []).map((s, h) => (h < n ? s : 0));
      rec[side] = Array.isArray(sc) ? sc.map(trim) : { p0: trim(sc.p0), p1: trim(sc.p1) };
    }
  }
  return copy;
}

describe("thruHole", () => {
  it("reads a finished match as through 9", () => {
    expect(thruHole(results, 17, 1, SCHEDULE)).toBe(9);
  });

  it("reads a match in progress as the last hole scored", () => {
    expect(thruHole(midRound(17, 5), 17, 1, SCHEDULE)).toBe(5);
  });

  it("is null before a team tees off, or for a week it doesn't play", () => {
    expect(thruHole({}, 17, 1, SCHEDULE)).toBeNull();
    expect(thruHole(results, 99, 1, SCHEDULE)).toBeNull();
  });
});

describe("fieldForWeek — real week 17", () => {
  const field = fieldForWeek(17, opts);

  it("lists all 18 teams playing that week", () => {
    expect(field).toHaveLength(18);
    expect(new Set(field.map((r) => r.tid)).size).toBe(18);
  });

  it("orders by points, best first, matching the This week tab", () => {
    const pts = field.filter((r) => r.started).map((r) => r.pts);
    expect(pts).toEqual([...pts].sort((a, b) => b - a));
    expect(field[0].pts).toBe(weeklyTeamPts[field[0].tid][17].stab);
  });

  it("shares a place on equal points", () => {
    const tiedPair = field.filter((r) => r.started).find((r, i, arr) => arr[i + 1] && arr[i + 1].pts === r.pts);
    if (tiedPair) {
      const twin = field.find((r) => r !== tiedPair && r.pts === tiedPair.pts);
      expect(twin.place).toBe(tiedPair.place);
      expect(placeLabel(twin)).toBe(`T${twin.place}`);
    }
  });

  it("puts teams that haven't started at the end", () => {
    const f = fieldForWeek(17, { ...opts, results: {} });
    expect(f.every((r) => !r.started && r.place === null)).toBe(true);
    expect(thruLabel(f[0])).toBe("not started");
  });
});

describe("labels", () => {
  it("reads places the way people say them", () => {
    expect(placeLabel({ place: 1 })).toBe("1st");
    expect(placeLabel({ place: 4 })).toBe("4th");
    expect(placeLabel({ place: 2, tied: true })).toBe("T2");
    expect(placeLabel({ place: null })).toBe("—");
  });

  it("reads holes played", () => {
    expect(thruLabel({ started: true, thru: 6 })).toBe("thru 6");
    expect(thruLabel({ started: true, thru: 9 })).toBe("F");
  });
});
