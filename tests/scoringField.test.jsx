import { describe, it, expect, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import ScoringScreen from "../src/components/ScoringScreen.jsx";
import { SCHEDULE, PLAYOFF_START_WEEK } from "../src/constants/league.js";
import { calcWeeklyTeamPts, getOpponent } from "../src/lib/leagueLogic.js";
import { normalizeMatch } from "../src/lib/persistence.js";

// Week 17 of 2026, stopped after five holes: the moment you'd want the field.
const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/league-2026.json"), "utf8"));
const results = {};
for (const [id, doc] of Object.entries(archive.weekScores)) {
  const [w, mk] = id.split("_");
  const rec = normalizeMatch(JSON.parse(JSON.stringify(doc)));
  if (Number(w) === 17) for (const side of ["t1scores", "t2scores"]) {
    const sc = rec[side]; if (!sc) continue;
    const trim = (a) => (a || []).map((s, h) => (h < 5 ? s : 0));
    rec[side] = Array.isArray(sc) ? sc.map(trim) : { p0: trim(sc.p0), p1: trim(sc.p1) };
  }
  (results[w] ||= {})[mk] = rec;
}
const cancelled = new Set((archive.league.cancelledWeeks || []).map(Number));
const league = { ...archive.league, results, cancelledWeeks: cancelled };
const weeklyTeamPts = calcWeeklyTeamPts(results, league.handicaps, cancelled, PLAYOFF_START_WEEK, SCHEDULE, league.loHiOverrides);

let store;
beforeEach(() => {
  store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
});

const opp = getOpponent(1, 17);
const mk = `17-${Math.min(1, opp)}-${Math.max(1, opp)}`;
const noop = () => {};
const render = (playMode = true) => renderToStaticMarkup(
  <ScoringScreen playMode={playMode} setPlayMode={noop} selWeek={17} setWeek={noop} selTeam={1} setTeam={noop}
    opp={opp} match={results[17][mk]} setMatch={noop} hole={5} setHole={noop} t1id={1} t2id={opp}
    league={league} saveLeague={noop} weekBonus={null} cancelledWeeks={cancelled} toggleCancelWeek={noop}
    confirmMatch={noop} unlockMatch={noop} currentUserTid={1} isAdmin={false} weeklyTeamPts={weeklyTeamPts} />,
);
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("the field strip in play mode", () => {
  it("renders play mode without crashing", () => {
    expect(() => render()).not.toThrow();
  });

  it("shows the field under the scores, your team first, by default", () => {
    const t = text(render());
    expect(t).toMatch(/The field · Week 17/);
    expect(t).toMatch(/(\d+(st|nd|rd|th)|T\d+) You \d+ · thru 5/);
  });

  it("has a Field switch in the play bar", () => {
    expect(render()).toMatch(/role="switch" aria-checked="true"[^>]*>Field/);
  });

  it("hides when the player turns it off", () => {
    store.pvgc_show_field = "0";
    const html = render();
    expect(text(html)).not.toMatch(/The field · Week 17/);
    expect(html).toMatch(/role="switch" aria-checked="false"/);
  });

  it("only appears in play mode", () => {
    expect(text(render(false))).not.toMatch(/The field · Week 17/);
  });

  it("puts the field below the score entry", () => {
    const t = text(render());
    expect(t.indexOf("The field · Week 17")).toBeGreaterThan(t.indexOf("vs"));
  });
});
