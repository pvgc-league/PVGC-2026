import { describe, it, expect, beforeEach } from "vitest";
import { availableSeasons, setSeasonYear, isDraftSeason } from "../src/constants/league.js";

// The Home Screen app starts locked and has no reload button, so unlocking
// admin has to make the draft season available without restarting the app.
let store;
beforeEach(() => {
  store = {};
  globalThis.window = globalThis.window || {};
  window.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
});

describe("the season picker", () => {
  it("hides the draft season from a player", () => {
    expect(availableSeasons(false)).toEqual([2026]);
  });

  it("shows it to an admin", () => {
    expect(availableSeasons(true)).toEqual([2026, 2027]);
    expect(isDraftSeason(2027)).toBe(true);
  });

  it("lets you switch to the draft as soon as admin is unlocked — no restart", () => {
    expect(setSeasonYear(2027)).toBe(false);          // locked: refused
    store.pvgc_admin = "1";                            // unlock, after the app loaded
    expect(setSeasonYear(2027)).toBe(true);
    expect(store.pvgc_season_year).toBe("2027");
  });

  it("always allows the current season", () => {
    expect(setSeasonYear(2026)).toBe(true);
  });
});
