import { describe, it, expect, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import { PAR, SI, pastSeasonsSameCourse, seasonCourse, seasonTeams } from "../src/constants/league.js";
import { computeHoleStats, combineHoleStats, slotsForName, sameCourse, weeksPlayed } from "../src/lib/holeStats.js";
import { normalizeMatch } from "../src/lib/persistence.js";
import StatsScreen from "../src/components/StatsScreen.jsx";

// The real 2026 season, read the way the app reads it.
const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/league-2026.json"), "utf8"));
const results = {};
for (const [id, doc] of Object.entries(archive.weekScores)) { const [w, mk] = id.split("_"); (results[w] ||= {})[mk] = normalizeMatch(doc); }
const handicaps = archive.league.handicaps;
const cancelled = archive.league.cancelledWeeks || [];
const y2026 = { year: 2026, results, handicaps, cancelledWeeks: cancelled };

let store;
beforeEach(() => {
  store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
});

describe("which seasons can be added together", () => {
  it("2027 plays the same nine holes as 2026", () => {
    expect(sameCourse(seasonCourse(2026), seasonCourse(2027))).toBe(true);
    expect(pastSeasonsSameCourse(2027)).toEqual([2026]);
  });
  it("2026 has nothing earlier to add", () => {
    expect(pastSeasonsSameCourse(2026)).toEqual([]);
  });
  it("a changed hole means a different course", () => {
    const moved = { par: PAR, si: [...SI].reverse() };
    expect(sameCourse({ par: PAR, si: SI }, moved)).toBe(false);
    expect(sameCourse(null, moved)).toBe(false);
  });
});

describe("computeHoleStats — 2026", () => {
  const all = computeHoleStats(results, handicaps);
  it("counts every scored hole once, sorted into one bucket", () => {
    for (const h of all) {
      expect(h.n).toBeGreaterThan(0);
      expect(h.eagle + h.birdie + h.par + h.bogey + h.double + h.triple).toBe(h.n);
      expect(h.avgGross).toBeCloseTo(h.grossSum / h.n, 1);
    }
  });
  it("a par 3 averages lower than a par 5", () => {
    expect(all[1].avgGross).toBeLessThan(all[3].avgGross);
  });
  it("one player is a slice of the whole", () => {
    const name = seasonTeams(2026)[1].p1;
    const mine = computeHoleStats(results, handicaps, { slots: slotsForName(seasonTeams(2026), name) });
    expect(mine[0].n).toBeGreaterThan(0);
    expect(mine[0].n).toBeLessThan(all[0].n);
  });
  it("counts the weeks actually played", () => {
    const w = weeksPlayed(results, cancelled);
    expect(w).toBeGreaterThan(0);
    expect(w).toBeLessThanOrEqual(Object.keys(results).length);
  });
});

describe("combineHoleStats", () => {
  it("adds seasons together and re-averages", () => {
    const one = computeHoleStats(results, handicaps);
    const two = combineHoleStats([one, one]);
    expect(two[4].n).toBe(one[4].n * 2);
    expect(two[4].birdie).toBe(one[4].birdie * 2);
    expect(two[4].avgGross).toBe(one[4].avgGross);
  });
  it("an empty season changes nothing", () => {
    const one = computeHoleStats(results, handicaps);
    expect(combineHoleStats([one, computeHoleStats({}, handicaps)])).toEqual(one);
  });
});

describe("slotsForName", () => {
  it("finds a player by name, ignoring case and spaces", () => {
    const t = { 1: { p1: "Karl Dagg", p2: "A B" }, 7: { p1: "X", p2: " karl dagg " } };
    expect(slotsForName(t, "Karl Dagg")).toEqual([{ tid: 1, pi: 0 }, { tid: 7, pi: 1 }]);
    expect(slotsForName(t, "Nobody")).toEqual([]);
    expect(slotsForName(t, "")).toEqual([]);
  });
});

describe("Stats tab switch", () => {
  const empty = { results: {}, handicaps: {}, cancelledWeeks: new Set() };
  const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

  it("opens on All seasons in 2027, showing 2026's rounds", () => {
    const html = renderToStaticMarkup(<StatsScreen league={empty} seasonYear={2027} pastSeasons={[y2026]} />);
    expect(html).toMatch(/aria-selected="true"[^>]*>All seasons/);
    expect(text(html)).toMatch(/2026–2027 · same nine holes/);
    expect(text(html)).not.toMatch(/No scores yet|No rounds/);
  });

  it("This season shows 2027 only", () => {
    store.pvgc_stats_scope = "season";
    const html = renderToStaticMarkup(<StatsScreen league={empty} seasonYear={2027} pastSeasons={[y2026]} />);
    expect(html).toMatch(/aria-selected="true"[^>]*>This season/);
    expect(text(html)).toMatch(/2027 only/);
  });

  it("has no switch when there's no earlier season", () => {
    const league = { results, handicaps, cancelledWeeks: new Set(cancelled.map(Number)) };
    const html = renderToStaticMarkup(<StatsScreen league={league} seasonYear={2026} />);
    expect(html).not.toMatch(/All seasons/);
  });
});
