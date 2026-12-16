import { describe, it, expect } from "vitest";
import { buildRandomSchedule, checkSchedule, scheduleProblem, leagueDates } from "../src/lib/scheduleBuilder.js";

const START = "2027-04-14", SKIP = ["2027-07-07"];
const dates = leagueDates(START, SKIP);
const build = (rules = [], seed = 1) => buildRandomSchedule({ start: START, skip: SKIP, rules, seed });
const slotOf = (w, t) => w.pairs.findIndex((p) => p.includes(t));

describe("random schedule", () => {
  it("matches the dates already in the 2027 draft", () => {
    expect([dates[0], dates[11], dates[12], dates[16], dates[20]])
      .toEqual(["2027-04-14", "2027-06-30", "2027-07-14", "2027-08-11", "2027-09-08"]);
  });
  it("is a valid round-robin for any seed, and differs by seed", () => {
    const seen = new Set();
    for (let s = 0; s < 25; s++) {
      const { weeks, issues } = build([], s);
      expect(scheduleProblem(weeks)).toBeNull();
      expect(issues).toEqual([]);
      seen.add(JSON.stringify(weeks));
    }
    expect(seen.size).toBe(25);
  });
  it("spreads tee times evenly with no exceptions", () => {
    for (let s = 0; s < 10; s++) {
      const { weeks } = build([], s);
      for (let t = 1; t <= 18; t++) {
        const avg = weeks.slice(0, 17).reduce((n, w) => n + slotOf(w, t), 0) / 17;
        expect(avg).toBeGreaterThan(3.4); expect(avg).toBeLessThan(4.6);
      }
    }
  });
});

describe("exceptions", () => {
  it("keeps a team at or after 4:40 all season", () => {
    for (let s = 0; s < 10; s++) {
      const { weeks, issues } = build([{ type: "tee", team: 1, dir: "after", slot: 3, dates: [] }], s);
      expect(issues).toEqual([]);
      for (const w of weeks.slice(0, 17)) expect(slotOf(w, 1)).toBeGreaterThanOrEqual(3);
    }
  });
  it("limits a tee-time exception to the nights picked", () => {
    const { weeks, issues } = build([{ type: "tee", team: 4, dir: "before", slot: 0, dates: [dates[2]] }]);
    expect(issues).toEqual([]);
    expect(slotOf(weeks[2], 4)).toBe(0);
  });
  it("keeps the match as a make-up when a team can't play", () => {
    const { weeks } = build([{ type: "off", team: 1, dates: [dates[7]] }]);
    expect(weeks[7].makeup).toHaveLength(1);
    expect(weeks[7].makeup[0].split("-")).toContain("1");
    expect(weeks.flatMap((w) => w.makeup)).toHaveLength(1);
    expect(scheduleProblem(weeks)).toBeNull();
  });
  it("pairs two absent teams with each other so only one match moves", () => {
    for (let s = 0; s < 10; s++) {
      const { weeks } = build([{ type: "off", team: 1, dates: [dates[7]] }, { type: "off", team: 9, dates: [dates[7]] }], s);
      expect(weeks[7].makeup).toEqual(["1-9"]);
    }
  });
  it("keeps two teams apart on the nights picked", () => {
    const { weeks, issues } = build([{ type: "apart", team: 1, other: 2, dates: dates.slice(0, 16) }]);
    expect(issues).toEqual([]);
    expect(weeks[16].pairs.some(([a, b]) => a === 1 && b === 2)).toBe(true);
  });
  it("handles a realistic pile-up together", () => {
    const rules = [
      { type: "tee", team: 1, dir: "after", slot: 3, dates: [] },
      { type: "tee", team: 15, dir: "after", slot: 5, dates: [] },
      { type: "tee", team: 8, dir: "after", slot: 4, dates: [] },
      { type: "tee", team: 16, dir: "before", slot: 3, dates: [] },
      { type: "off", team: 3, dates: [dates[4], dates[9]] },
      { type: "off", team: 12, dates: [dates[4]] },
      { type: "apart", team: 1, other: 2, dates: dates.slice(0, 5) },
    ];
    // 15 (5:00+) and 16 (by 4:40) must still meet once, so exactly one miss is
    // unavoidable, unless that match lands on a make-up night.
    for (let s = 0; s < 8; s++) {
      const { weeks, issues } = build(rules, s);
      expect(scheduleProblem(weeks)).toBeNull();
      expect(new Set(issues.map((i) => i.week)).size).toBeLessThanOrEqual(2);
    }
  });
  it("reports what it can't meet instead of hiding it", () => {
    const rules = [1, 2, 3].map((team) => ({ type: "tee", team, dir: "after", slot: 8, dates: [dates[0]] }));
    const { issues } = build(rules);
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.every((i) => i.week === 1 && i.type === "tee")).toBe(true);
  });
  it("re-checks a hand edit", () => {
    const rules = [{ type: "tee", team: 1, dir: "after", slot: 3, dates: [] }];
    const { weeks } = build(rules);
    const pairs = [...weeks[0].pairs]; const at = slotOf(weeks[0], 1);
    [pairs[0], pairs[at]] = [pairs[at], pairs[0]];
    const { issues } = checkSchedule([{ ...weeks[0], pairs }, ...weeks.slice(1)], rules);
    expect(issues).toEqual([{ type: "tee", week: 1, team: 1, slot: 0 }]);
  });
});
