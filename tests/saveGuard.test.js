import { describe, it, expect } from "vitest";

import { leaguePayload as buildPayload } from "../src/lib/persistence.js";

// saveLeague must never write an empty club field over a stored one. That once wiped
// the carried 2027 config, access control included.
const PROTECTED = ["contacts", "subs", "allowedEmails", "adminEmails", "budget"];

describe("saveLeague never writes empty club config", () => {
  it("omits every protected field when the client has nothing loaded", () => {
    const p = buildPayload({ handicaps: { 1: [5, 4] } });
    for (const k of PROTECTED) expect(p, `${k} would wipe stored data`).not.toHaveProperty(k);
  });

  it("writes them when they actually hold data", () => {
    const p = buildPayload({
      handicaps: {},
      contacts: { "1-0": { phone: "215-555-0100" } },
      subs: [{ name: "Grant" }],
      allowedEmails: ["a@b.com"],
      adminEmails: ["admin@b.com"],
      budget: { duesPerPlayer: 60 },
    });
    for (const k of PROTECTED) expect(p).toHaveProperty(k);
    expect(p.allowedEmails).toEqual(["a@b.com"]);
  });

  it("still writes per-season fields even when empty — those legitimately reset", () => {
    const p = buildPayload({ handicaps: {}, dues: {} });
    expect(p).toHaveProperty("dues");
    expect(p).toHaveProperty("recapEnabled");
  });

  it("treats an access list of one as data, not emptiness", () => {
    const p = buildPayload({ handicaps: {}, allowedEmails: ["only@one.com"] });
    expect(p.allowedEmails).toHaveLength(1);
  });
});
