import { describe, it, expect } from "vitest";
import { mergeMatch } from "../src/lib/matchMerge.js";
import { changedLeagueFields, restorePayload } from "../src/lib/persistence.js";
import { initMatch } from "../src/lib/leagueLogic.js";

const edit = (m, t, p, h, v) => { const c = JSON.parse(JSON.stringify(m)); c[t][p][h] = v; return c; };

describe("two people scoring one match", () => {
  const base = edit(initMatch(), "t1scores", 0, 0, 4);
  it("keeps both people's holes", () => {
    const out = mergeMatch(base, edit(base, "t1scores", 0, 1, 5), edit(base, "t2scores", 1, 1, 6));
    expect(out.t1scores[0].slice(0, 2)).toEqual([4, 5]);
    expect(out.t2scores[1][1]).toBe(6);
  });
  it("takes a correction or confirmation made elsewhere", () => {
    const out = mergeMatch(base, edit(base, "t1scores", 0, 1, 5), { ...edit(base, "t1scores", 0, 0, 3), locked: true, confirmations: { 1: {} } });
    expect(out.t1scores[0].slice(0, 2)).toEqual([3, 5]);
    expect(out.locked).toBe(true);
    expect(out.confirmations).toEqual({ 1: {} });
  });
  it("my edit wins on the same hole, clearing included", () => {
    expect(mergeMatch(base, edit(base, "t1scores", 0, 0, 0), edit(base, "t1scores", 0, 0, 7)).t1scores[0][0]).toBe(0);
  });
  it("returns the same object when nothing changes, so autosave isn't put off", () => {
    const mine = edit(base, "t1scores", 0, 1, 5);
    expect(mergeMatch(base, mine, base)).toBe(mine);
  });
});

describe("league saves", () => {
  const league = { handicaps: { 1: [5, 5] }, hcpOverrides: { a: 1, b: 2 }, dues: { "1-0": true }, cancelledWeeks: new Set([3]), contacts: { "1-0": { phone: "1" } } };
  it("write only what changed", () => {
    expect(changedLeagueFields(league, { ...league, hcpOverrides: { a: 1 } })).toEqual({ hcpOverrides: { a: 1 } });
    expect(changedLeagueFields(league, { ...league, cancelledWeeks: new Set([3, 4]) })).toEqual({ cancelledWeeks: [3, 4] });
    expect(changedLeagueFields(league, { ...league })).toEqual({});
  });
});

describe("snapshot restore", () => {
  const snap = { handicaps: { 1: [5, 5] }, dues: { "1-0": true }, contacts: { "1-0": { phone: "1" } }, allowedEmails: [], cancelledWeeks: [2], _roster: ["A", "B"] };
  it("never touches the PIN or rules, or opens sign-in to everyone", () => {
    const p = restorePayload(snap, ["A", "B"]);
    for (const k of ["adminPin", "rules", "allowedEmails", "_roster"]) expect(p).not.toHaveProperty(k);
    expect(p).toMatchObject({ dues: { "1-0": true }, cancelledWeeks: [2], results: {} });
  });
  it("leaves slot-keyed details alone if players have moved since", () => {
    const p = restorePayload(snap, ["B", "A"]);
    for (const k of ["contacts", "dues", "handicaps"]) expect(p).not.toHaveProperty(k);
  });
});
