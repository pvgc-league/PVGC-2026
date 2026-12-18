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
for (const [id, doc] of Object.entries(archive.weekScores)) { const [w, mk] = id.split("_"); (results[w] ||= {})[mk] = doc; }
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
    expect(t).toMatch(/This week · Wed, Jun 17 · Week 10 · in 5 days/);
    expect(t).toMatch(/vs West - Herman Jack West & Ron Herman/);
  });

  it("shows the tee time and both handicaps", () => {
    expect(t).toMatch(/Tee time 5:00/);
    expect(t).toMatch(/Brian \d+ Karl \d+/);
  });

  it("offers one button to score it", () => {
    expect(t).toMatch(/Score my match/);
  });

  it("shows your standing and last week's result", () => {
    expect(t).toMatch(/Standing (\d+)(st|nd|rd|th) of 18 · \d+ pts/);
    expect(t).toMatch(/Week \d (Won|Lost|Halved) \d–\d vs /);
  });
});

describe("Home around a cancelled week", () => {
  it("skips a rained-out week to the next real match", () => {
    expect(league.cancelledWeeks.has(9)).toBe(true);
    expect(home({ today: new Date("2026-06-05T09:00:00") })).toMatch(/Next match · Wed, Jun 17 · Week 10 · in 12 days/);
  });
});

describe("Home in the off-season", () => {
  const t = home({ today: new Date("2026-12-18T09:00:00") });

  it("counts down to opening day, saying the schedule isn't final", () => {
    expect(t).toMatch(/Opening day · 2027 season/);
    expect(t).toMatch(/Wed, Apr 14 In 17 weeks · the schedule is still being set/);
  });

  it("shows how last season ended", () => {
    expect(t).toMatch(/2026 season/);
    expect(t).toMatch(/Your team finished \d+(st|nd|rd|th) of 18 with \d+ points/);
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
    expect(t).toBe("Season This week Player of Yr Playoffs");
  });

  it("keeps organizer tools out of a player's More menu", () => {
    const player = renderToStaticMarkup(<MoreMenu onGo={noop} isAdmin={false} />);
    const admin = renderToStaticMarkup(<MoreMenu onGo={noop} isAdmin />);
    expect(player).not.toMatch(/Manage Players|Build Schedule|Organizers/);
    expect(admin).toMatch(/Organizers/);
    expect(admin).toMatch(/Manage Players/);
  });
});
