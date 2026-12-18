// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import fs from "fs";
import path from "path";

// 2026 as Firestore would hand it back, through the app's own reader.
const archive = JSON.parse(fs.readFileSync(path.join(process.cwd(), "archives/league-2026.json"), "utf8"));
const fetchSeasonScores = vi.fn(async (year, normalize) => {
  if (year !== 2026) throw new Error("no such season");
  const results = {};
  for (const [id, doc] of Object.entries(archive.weekScores)) { const [w, mk] = id.split("_"); (results[w] ||= {})[mk] = normalize(JSON.parse(JSON.stringify(doc))); }
  return { results, cancelledWeeks: archive.league.cancelledWeeks || [], handicaps: archive.league.handicaps };
});
vi.mock("../src/firebase/client", () => ({ fetchSeasonScores: (...a) => fetchSeasonScores(...a) }));

const { default: StatsScreen, clearPastSeasons } = await import("../src/components/StatsScreen.jsx");
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const empty2027 = { results: {}, handicaps: {}, cancelledWeeks: new Set() };

async function mount() {
  const el = document.createElement("div");
  const root = createRoot(el);
  await act(async () => { root.render(<StatsScreen league={empty2027} seasonYear={2027} />); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return { el, root };
}

beforeEach(() => { localStorage.clear(); clearPastSeasons(); fetchSeasonScores.mockClear(); });

describe("Stats loads 2026 by itself when 2027 is open", () => {
  it("finishes loading and shows 2026's holes", async () => {
    const { el, root } = await mount();
    const t = el.textContent;
    expect(t).not.toMatch(/Loading 2026/);
    expect(t).toMatch(/2026–2027 · same nine holes/);
    expect(t).toMatch(/Hole 1|#1|Par 4 · SI 1/);
    expect(fetchSeasonScores).toHaveBeenCalledTimes(1);
    root.unmount();
  });

  it("reads 2026 once, not on every visit", async () => {
    (await mount()).root.unmount();
    (await mount()).root.unmount();
    expect(fetchSeasonScores).toHaveBeenCalledTimes(1);
  });

  it("says so if 2026 can't be read, and tries again next time", async () => {
    fetchSeasonScores.mockRejectedValueOnce(new Error("offline"));
    const a = await mount();
    expect(a.el.textContent).toMatch(/Couldn't load 2026 — showing 2027 only/);
    a.root.unmount();
    const b = await mount();
    expect(b.el.textContent).toMatch(/2026–2027 · same nine holes/);
    b.root.unmount();
  });
});
