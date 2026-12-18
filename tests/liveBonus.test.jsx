import { describe, it, expect, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import { SCHEDULE, TEAMS, PLAYOFF_START_WEEK } from "../src/constants/league.js";
import { calcWeeklyTeamPts, calcWeekBonus } from "../src/lib/leagueLogic.js";
import { fieldForWeek, estimatedBonus, weekFinal, bonusChase, chaseText } from "../src/lib/fieldTicker.js";
import { normalizeMatch } from "../src/lib/persistence.js";
import FieldTicker from "../src/components/FieldTicker.jsx";
import WeeklyScreen from "../src/components/WeeklyScreen.jsx";

// Real 2026 scores. "Staggered" stops week 17 part-way: earlier tee times
// further along, the way it looks from the course (the mock-up's numbers).
const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/league-2026.json"), "utf8"));
const handicaps = archive.league.handicaps;
const cw = new Set((archive.league.cancelledWeeks || []).map(Number));
function load(stagger) {
  const results = {};
  for (const [id, doc] of Object.entries(archive.weekScores)) {
    const [w, mk] = id.split("_");
    const rec = normalizeMatch(JSON.parse(JSON.stringify(doc)));
    if (stagger && Number(w) === 17) {
      const lo = Number(mk.split("-")[1]);
      const n = Math.max(1, 7 - Math.floor(SCHEDULE[17].pairs.findIndex((p) => p.includes(lo)) / 2));
      for (const side of ["t1scores", "t2scores"]) rec[side] = rec[side].map((a) => (a || []).map((s, h) => (h < n ? s : 0)));
      delete rec.locked;   // nobody has signed a card mid-round
      if (stagger === "early" && n <= 3) for (const side of ["t1scores", "t2scores"]) rec[side] = rec[side].map((a) => (a || []).map(() => 0));
    }
    (results[w] ||= {})[mk] = rec;
  }
  return { results, weeklyTeamPts: calcWeeklyTeamPts(results, handicaps, cw, PLAYOFF_START_WEEK, SCHEDULE, archive.league.loHiOverrides) };
}
const full = load(false), mid = load(true), early = load("early");
const field = (d) => fieldForWeek(17, { ...d, schedule: SCHEDULE, teams: TEAMS });
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

beforeEach(() => { globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; });

describe("estimatedBonus", () => {
  it("matches the bonus actually awarded once the week is finished", () => {
    expect(weekFinal(17, full.results)).toBe(true);
    expect(estimatedBonus(field(full))).toEqual(calcWeekBonus(17, full.results, handicaps));
  });

  it("agrees with the app's own as-it-stands bonus once everyone has teed off", () => {
    expect(weekFinal(17, mid.results)).toBe(false);
    expect(estimatedBonus(field(mid))).toEqual(calcWeekBonus(17, mid.results, handicaps));
  });

  it("works before the last groups tee off, when there's no bonus at all today", () => {
    expect(calcWeekBonus(17, early.results, handicaps)).toBeNull();
    const b = estimatedBonus(field(early));
    expect(Object.values(b).filter((x) => x === 8).length).toBeGreaterThanOrEqual(2);
  });

  it("gives tied scores the same bonus", () => {
    const f = field(mid), b = estimatedBonus(f);
    for (const r of f.filter((x) => x.started)) for (const o of f.filter((x) => x.started && x.pts === r.pts)) expect(b[o.tid]).toBe(b[r.tid]);
  });

  it("leaves out teams that haven't teed off", () => {
    const f = field(mid).map((r, i) => (i === 0 ? { ...r, started: false, pts: null } : r));
    expect(estimatedBonus(f)[f[0].tid]).toBeUndefined();
    expect(estimatedBonus([])).toEqual({});
  });
});

describe("bonusChase — Charles – Dagg mid-round, week 17", () => {
  it("says how far off the next group you are", () => {
    const f = field(mid);
    expect(chaseText(bonusChase(f, estimatedBonus(f), 1))).toBe("You're 15th, no bonus yet. 2 more points gets you into the +2 group.");
  });

  it("reads right in every other spot", () => {
    const row = { place: 3, started: true };
    expect(chaseText({ row, bonus: 6, nextBonus: 8, gap: 1 })).toBe("You're in the +6 group. 1 more point gets you into the +8 group.");
    expect(chaseText({ row, bonus: 8, nextBonus: null, gap: 0 })).toBe("You're in the +8 group, the top one.");
    expect(chaseText(null)).toBeNull();
  });

  it("is quiet before you tee off", () => {
    const f = field(mid).map((r) => (r.tid === 1 ? { ...r, started: false } : r));
    expect(bonusChase(f, estimatedBonus(f), 1)).toBeNull();
  });
});

describe("on screen", () => {
  const strip = (d) => text(renderToStaticMarkup(<FieldTicker week={17} myTid={1} {...d} schedule={SCHEDULE} teams={TEAMS} />));

  it("the strip shows ~bonus and the chase line mid-round", () => {
    const t = strip(mid);
    expect(t).toMatch(/~\+8/);
    expect(t).toMatch(/2 more points gets you into the \+2 group/);
    expect(t).toMatch(/Bonus as it stands/);
  });

  it("drops the ~ once every card is signed", () => {
    const t = strip(full);
    expect(t).not.toMatch(/~\+/);
    expect(t).toMatch(/\+8/);
  });

  it("This week shows ~bonus before the last groups tee off, instead of a dash", () => {
    const t = text(renderToStaticMarkup(<WeeklyScreen weeklyTeamPts={early.weeklyTeamPts} results={early.results} cancelledWeeks={cw} schedule={SCHEDULE} />));
    expect(t).toMatch(/Week 17/);
    expect(t).toMatch(/~\+8/);
    expect(t).toMatch(/Bonus as it stands, from the holes entered so far/);
    expect(t).not.toMatch(/nothing to award until the field is in/);
  });

  it("This week reads ~+8 the same way once everyone has teed off", () => {
    const t = text(renderToStaticMarkup(<WeeklyScreen weeklyTeamPts={mid.weeklyTeamPts} results={mid.results} cancelledWeeks={cw} schedule={SCHEDULE} />));
    expect(t).toMatch(/~\+8/);
    expect(t).not.toMatch(/\+~/);
  });
});
