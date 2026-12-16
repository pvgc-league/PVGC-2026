import { describe, it, expect } from "vitest";
import { applySeasonSetup, TEAMS, ALL_PLAYERS, DEFAULT_HCP, SCHEDULE, SCHEDULE_RAW, getTeeTimes, isNewMember } from "../src/constants/league.js";
import { buildRosterWrite, encodeWeeks, hasScores } from "../src/lib/seasonSetup.js";
import { buildRandomSchedule } from "../src/lib/scheduleBuilder.js";

const draft = () => Object.fromEntries(Array.from({ length: 18 }, (_, i) => [i + 1, {
  name: `T${i + 1}`, players: [0, 1].map((pi) => ({ name: `P${i + 1}-${pi}`, hcp: i, isNew: false, from: `${i + 1}-${pi}` })),
}]));

describe("roster save", () => {
  it("moves contacts, dues and handicap with the person, and drops a departed player's", () => {
    const d = draft();
    [d[1].players[0], d[2].players[1]] = [d[2].players[1], d[1].players[0]];
    d[3].players[0] = { name: "New", hcp: 0, isNew: true, from: null, phone: "", email: "n@x.com" };
    const out = buildRosterWrite(d, { contacts: { "1-0": { phone: "1" }, "2-1": { phone: "2" }, "3-0": { phone: "3" } }, dues: { "1-0": true, "3-0": true } });
    expect(out.contacts).toEqual({ "1-0": { phone: "2" }, "2-1": { phone: "1" }, "3-0": { phone: "", email: "n@x.com" } });
    expect(out.dues).toEqual({ "2-1": true });
    expect(out.handicaps[1]).toEqual([1, 0]);
  });
});

describe("applying a saved setup", () => {
  it("ignores a malformed one and keeps the constants", () => {
    const before = JSON.stringify([TEAMS, SCHEDULE_RAW]);
    expect(applySeasonSetup(null)).toBe(false);
    expect(applySeasonSetup({ teams: { 1: {} }, schedule: { weeks: [] } })).toBe(false);
    expect(JSON.stringify([TEAMS, SCHEDULE_RAW])).toBe(before);
  });
  it("updates the shared constants in place, and survives Firestore's encoding", () => {
    const { weeks } = buildRandomSchedule({ start: "2027-04-14", rules: [{ type: "off", team: 1, dates: ["2027-04-21"] }], seed: 3 });
    const d = draft(); d[6].players[1].isNew = true;
    const raw = JSON.parse(JSON.stringify({ teams: buildRosterWrite(d, {}).teams, schedule: { weeks: encodeWeeks(weeks) } }));
    expect(applySeasonSetup(raw)).toBe(true);
    expect(applySeasonSetup(raw)).toBe(false);
    expect(TEAMS[6].p2).toBe("P6-1");
    expect(ALL_PLAYERS).toHaveLength(36);
    expect(DEFAULT_HCP[18]).toEqual([17, 17]);
    expect(isNewMember(6, 1)).toBe(true);
    expect(SCHEDULE[2].pairs).toEqual(weeks[1].pairs);
    const i = SCHEDULE[2].pairs.findIndex((p) => p.includes(1));
    expect(getTeeTimes(2)[i]).toBe("Make-up");
    expect(getTeeTimes(2).filter((t) => t === "Make-up")).toHaveLength(1);
  });
});

it("only counts real scores as a season under way", () => {
  expect(hasScores({ 1: { a: { t1scores: [[0], []], t2scores: [[], []] } } })).toBe(false);
  expect(hasScores({ 1: { a: { t1scores: [[4], []], t2scores: [[], []] } } })).toBe(true);
});
