import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import HomeScreen from "../src/components/HomeScreen.jsx";
import { BottomNav, SectionTabs, MoreMenu } from "../src/components/AppNav.jsx";
import { SCHEDULE, TEAMS, getTeeTimes, PLAYOFF_START_WEEK, seasonOpener } from "../src/constants/league.js";
import { calcLeagueStats, rankStandings, calcWeeklyTeamPts, getEffectiveHcp } from "../src/lib/leagueLogic.js";
import { CHAMPIONS } from "../src/constants/champions.js";

const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/league-2026.json"), "utf8"));
const results = {};
for (const [id, doc] of Object.entries(archive.weekScores)) { const [w, mk] = id.split("_"); (results[w] ||= {})[mk] = normalizeMatch(doc); }
const league = { ...archive.league, results, cancelledWeeks: new Set((archive.league.cancelledWeeks || []).map(Number)) };
const { teamStats } = calcLeagueStats(results, league.handicaps, league.cancelledWeeks, PLAYOFF_START_WEEK, SCHEDULE, undefined, undefined, league.loHiOverrides);
const teamStandings = rankStandings(teamStats, { results, handicaps: league.handicaps, seedOverrides: league.seedOverrides });
const weeklyTeamPts = calcWeeklyTeamPts(results, league.handicaps, league.cancelledWeeks, PLAYOFF_START_WEEK, SCHEDULE, league.loHiOverrides);

const noop = () => {};
const home = (props = {}) => renderToStaticMarkup(
  <HomeScreen tid={1} firstName="Karl" teams={TEAMS} schedule={SCHEDULE} getTeeTimes={getTeeTimes}
    cancelledWeeks={league.cancelledWeeks} teamStandings={teamStandings} weeklyTeamPts={weeklyTeamPts}
    hcpFor={(t, pi, w) => getEffectiveHcp(t, pi, w, results, league.handicaps, league.hcpOverrides || {}, league.cancelledWeeks)}
    champions={CHAMPIONS} seasonYear={2026} opener={seasonOpener(2027)}
    onScore={noop} onPickTeam={noop} onOpen={noop} {...props} />,
).replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("Home during the season", () => {
  // Five days before week 10 (week 9 was rained out in 2026).
  const t = home({ today: new Date("2026-06-12T09:00:00") });

  it("greets you and shows this week's match", () => {
    expect(t).toMatch(/Hi, Karl/);
    expect(t).toMatch(/This week · Week 10 Wed, Jun 17 · in 5 days/);
    expect(t).toMatch(/vs West - Herman Jack West & Ron Herman/);
  });

  it("shows the tee time and both handicaps", () => {
    expect(t).toMatch(/Tee time 5:00/);
    expect(t).toMatch(/Brian \d+ Karl \d+/);
  });

  it("offers one button to score it", () => {
    expect(t).toMatch(/Score my match/);
  });

  it("shows last week's result", () => {
    expect(t).toMatch(/Week \d · \d–\d vs [A-Za-z -]+ (Won|Lost|Halved)/);
  });

  it("leaves standings to the Standings tab", () => {
    expect(t).not.toMatch(/Standing/);
    expect(t).not.toMatch(/ of 18 /);
  });
});

describe("Home around a cancelled week", () => {
  it("skips a rained-out week to the next real match", () => {
    expect(league.cancelledWeeks.has(9)).toBe(true);
    expect(home({ today: new Date("2026-06-05T09:00:00") })).toMatch(/Next match · Week 10 Wed, Jun 17 · in 12 days/);
  });
});

describe("Home in the off-season", () => {
  const t = home({ today: new Date("2026-12-18T09:00:00") });

  it("counts down to opening day, saying the schedule isn't final", () => {
    expect(t).toMatch(/Opening day · 2027 season/);
    expect(t).toMatch(/Wed, Apr 14 In 17 weeks · the schedule is still being set/);
  });

  it("shows last season's champions, without the standings", () => {
    expect(t).toMatch(/2026 season 🏆 Champions Carickhoff & Schantz/);
    expect(t).not.toMatch(/finished/);
    expect(t).not.toMatch(/Score my match/);
  });
});

describe("Home for a player the app can't place", () => {
  it("asks once which team they're on", () => {
    const t = home({ tid: null });
    expect(t).toMatch(/Which team are you on\?/);
    expect(t).toMatch(/Charles - Dagg Brian Charles & Karl Dagg/);
    expect(t.match(/ & /g).length).toBeGreaterThanOrEqual(18);
  });

  it("offers to change team only when the team was picked, not matched by email", () => {
    expect(home({})).toMatch(/Not your team\?/);
    expect(home({ onPickTeam: null })).not.toMatch(/Not your team\?/);
  });
});

describe("navigation pieces", () => {
  it("has five sections along the bottom", () => {
    const html = renderToStaticMarkup(<BottomNav screen="poty" onGo={noop} />);
    expect(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).toBe("Home Scores Standings Players More");
    expect(html).toMatch(/aria-current="page"[^>]*>(?:(?!<\/button>).)*Standings/);
  });

  it("shows the standings tabs with plain names", () => {
    const t = renderToStaticMarkup(<SectionTabs screen="poty" onGo={noop} isAdmin={false} />).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    expect(t).toBe("Season This week POTY Playoffs");
  });

  it("shows a locked phone the way to unlock admin, and nothing else for organizers", () => {
    const player = renderToStaticMarkup(<MoreMenu onGo={noop} isAdmin={false} />);
    const admin = renderToStaticMarkup(<MoreMenu onGo={noop} isAdmin />);
    expect(player).toMatch(/Unlock admin/);
    expect(player).not.toMatch(/Manage Players|Build Schedule|Verify/);
    expect(admin).toMatch(/>Admin</);
    expect(admin).toMatch(/Manage Players/);
  });
});

import { shouldShowInstallTip } from "../src/components/HomeScreen.jsx";
import { normalizeMatch } from "../src/lib/persistence.js";

describe("Add to Home Screen tip", () => {
  const store = (v = null) => ({ getItem: () => v });
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari";
  it("shows on iPhone Safari", () => {
    expect(shouldShowInstallTip({ userAgent: iphone, standalone: false }, store())).toBe(true);
  });
  it("doesn't show once it's on the Home Screen", () => {
    expect(shouldShowInstallTip({ userAgent: iphone, standalone: true }, store())).toBe(false);
  });
  it("doesn't show after it's dismissed", () => {
    expect(shouldShowInstallTip({ userAgent: iphone, standalone: false }, store("1"))).toBe(false);
  });
  it("doesn't show on Android or a computer", () => {
    expect(shouldShowInstallTip({ userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/120" }, store())).toBe(false);
    expect(shouldShowInstallTip({ userAgent: "Mozilla/5.0 (Macintosh) Safari" }, store())).toBe(false);
  });
});

describe("installing to the Home Screen", () => {
  const html = fs.readFileSync(path.join(process.cwd(), "index.html"), "utf8");
  const manifest = JSON.parse(fs.readFileSync(path.join(process.cwd(), "public/manifest.webmanifest"), "utf8"));
  it("opens full screen with its own name and icon", () => {
    expect(manifest.display).toBe("standalone");
    expect(manifest.short_name).toBe("PVGC");
    expect(html).toMatch(/apple-mobile-web-app-capable" content="yes"/);
    expect(html).toMatch(/rel="apple-touch-icon"/);
    for (const f of ["apple-touch-icon.png", "icon-192.png", "icon-512.png"]) expect(fs.existsSync(path.join(process.cwd(), "public", f))).toBe(true);
  });
  it("lets the bottom bar clear the iPhone home indicator", () => {
    expect(html).toMatch(/viewport-fit=cover/);
  });
});
