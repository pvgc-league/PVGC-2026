import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import fs from "fs";
import path from "path";
import PlayerScreen from "../src/components/PlayerScreen.jsx";

// The player tiles' names were cut off at the top on iPhones: the name sat on a
// one-line strip with overflow hidden, which clipped the letters and the trophy.
const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/league-2026.json"), "utf8"));
const league = { ...archive.league, cancelledWeeks: new Set((archive.league.cancelledWeeks || []).map(Number)) };
const html = renderToStaticMarkup(<PlayerScreen league={league} isAdmin={false} saveLeague={() => {}} />);
const names = [...html.matchAll(/<div class="player-card-name" style="([^"]*)">([\s\S]*?)<\/div>/g)];

describe("player tiles", () => {
  it("draws a tile for every player", () => {
    expect(names.length).toBeGreaterThanOrEqual(30);
  });

  it("keeps every name on one line — no wrapping, nothing clipped", () => {
    for (const [, style] of names) {
      expect(style).toMatch(/white-space:nowrap/);
      expect(style).not.toMatch(/overflow:\s*hidden/);
      expect(style).toMatch(/line-height:1.3/);
    }
  });

  it("leads the card with the name — no initial circle beside it", () => {
    const card = html.slice(html.indexOf("Karl Dagg") - 600, html.indexOf("Karl Dagg"));
    expect(card).not.toMatch(/border-radius:50%/);
    expect(names[0][1]).toMatch(/font-size:17px/);
  });

  it("keeps the trophies on the name line", () => {
    const brian = names.find(([, , inner]) => inner.includes("Brian Charles"));
    expect(brian[2]).toMatch(/🏆/);
    expect(brian[2]).toMatch(/×4/);
  });
});
