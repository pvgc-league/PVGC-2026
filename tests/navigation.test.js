import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  SECTIONS, LABELS, SHORT_LABELS, ADMIN_ONLY, visible, sectionOf, sectionTabs, sectionHome, moreMenu, isFullScreen,
} from "../src/lib/navigation.js";

const APP = fs.readFileSync(path.join(process.cwd(), "src/App.jsx"), "utf8");
const routed = [...new Set([...APP.matchAll(/screen==="([a-z]+)"&&/g)].map((m) => m[1]))];
const all = SECTIONS.flatMap((s) => s.screens);

describe("every screen can be reached", () => {
  it("finds the routed screens in App.jsx", () => {
    expect(routed.length).toBeGreaterThanOrEqual(20);
    expect(routed).toContain("home");
  });

  it("puts every routed screen in a section", () => {
    expect(routed.filter((s) => !all.includes(s))).toEqual([]);
  });

  it("puts each screen in exactly one section", () => {
    expect(all).toHaveLength(new Set(all).size);
  });

  it("only lists screens the app can show", () => {
    expect(all.filter((s) => s !== "more" && !routed.includes(s))).toEqual([]);
  });

  it("names every screen", () => {
    for (const s of all) expect(LABELS[s], s).toBeTruthy();
  });
});

describe("what a player sees", () => {
  const player = { isAdmin: false, recapEnabled: false };

  it("has five sections along the bottom", () => {
    expect(SECTIONS.map((s) => s.label)).toEqual(["Home", "Scores", "Standings", "Players", "More"]);
  });

  it("keeps organizer tools out of sight", () => {
    for (const s of ADMIN_ONLY) expect(visible(s, player)).toBe(false);
  });

  it("always shows Admin, because that's where admin gets unlocked", () => {
    // A new phone or the Home Screen app starts locked; hiding Admin until
    // unlocked left no way in.
    expect(visible("admin", player)).toBe(true);
    expect(moreMenu(player).organizers).toEqual(["admin"]);
  });

  it("still lets everyone enter scores — Entry isn't an admin tool", () => {
    expect(sectionTabs("scores", player)).toEqual(["live", "scoring", "entry"]);
  });

  it("groups the standings together", () => {
    expect(sectionTabs("standings", player)).toEqual(["standings", "weekly", "poty", "playoffs"]);
  });

  it("groups everything about players together", () => {
    expect(sectionTabs("players", player)).toEqual(["players", "hcp", "contacts", "stats", "champions"]);
  });

  it("keeps the full schedule next to My week", () => {
    expect(sectionTabs("home", player)).toEqual(["home", "schedule"]);
  });

  it("shows the weekly recap in More only when recaps are on", () => {
    expect(moreMenu(player).everyone).toEqual(["rules", "howto"]);
    expect(moreMenu({ recapEnabled: true }).everyone).toEqual(["rules", "howto", "recap"]);
  });

  it("uses plain names, keeping POTY as the league calls it", () => {
    expect(LABELS.poty).toBe("POTY");
    expect(SHORT_LABELS.poty).toBe("POTY");
    expect(LABELS.hcp).toBe("Handicaps");
    expect(LABELS.contacts).toBe("Subs & Contacts");
  });
});

describe("what an admin sees", () => {
  it("adds the organizer tools to More", () => {
    expect(moreMenu({ isAdmin: true }).organizers).toEqual(["admin", "roster", "builder", "verify"]);
  });
});

describe("moving around", () => {
  it("knows which section a screen is in", () => {
    expect(sectionOf("poty")).toBe("standings");
    expect(sectionOf("contacts")).toBe("players");
    expect(sectionOf("builder")).toBe("more");
    expect(sectionOf("nonsense")).toBe("home");
  });

  it("opens each section on its first screen", () => {
    expect(SECTIONS.map((s) => sectionHome(s.id))).toEqual(["home", "live", "standings", "players", "more"]);
  });

  it("has no tab row in More — it's a menu", () => {
    expect(sectionTabs("more", { isAdmin: true })).toEqual([]);
  });

  it("fills the screen only in play mode and Live's TV mode", () => {
    expect(isFullScreen("scoring", { playMode: true })).toBe(true);
    expect(isFullScreen("live", { liveTv: true })).toBe(true);
    expect(isFullScreen("scoring")).toBe(false);
    expect(isFullScreen("home")).toBe(false);
  });

  it("keeps the bars on the Live board, so it's easy to leave", () => {
    expect(isFullScreen("live")).toBe(false);
  });
});
