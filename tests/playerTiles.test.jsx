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

  it("never clips the name — no hidden overflow, no forced single line", () => {
    for (const [, style] of names) {
      expect(style).not.toMatch(/overflow:\s*hidden/);
      expect(style).not.toMatch(/white-space:\s*nowrap/);
    }
  });

  it("gives the name room to breathe and lets a long one wrap", () => {
    const [, style] = names[0];
    expect(style).toMatch(/font-size:16px/);
    expect(style).toMatch(/line-height:1.3/);
    expect(style).toMatch(/overflow-wrap:anywhere/);
  });

  it("keeps the trophies on the name line", () => {
    const brian = names.find(([, , inner]) => inner.includes("Brian Charles"));
    expect(brian[2]).toMatch(/🏆/);
    expect(brian[2]).toMatch(/×4/);
  });
});
