import React, { useEffect, useMemo, useState } from "react";
import { PAR, SI, TEAMS, ALL_PLAYERS, SEASON_YEAR, pastSeasonsSameCourse, seasonTeams } from "../constants/league";
import { computeHoleStats, combineHoleStats, slotsForName, weeksPlayed as countWeeks } from "../lib/holeStats";
import { normalizeMatch } from "../lib/persistence";
import { fetchSeasonScores } from "../firebase/client";
import { G, GO, R, M, CREAM, GOLD, CARD2, FB, FD } from "../constants/theme";

const DIST = [
  { key: "eagle",  color: "#8a5a1a", label: "Eagle"   },
  { key: "birdie", color: "#1a6b3a", label: "Birdie"  },
  { key: "par",    color: "#7a9a7a", label: "Par"     },
  { key: "bogey",  color: "#c07020", label: "Bogey"   },
  { key: "double", color: "#b03010", label: "Double"  },
  { key: "triple", color: "#8a1010", label: "Triple+" },
];

const pastCache = new Map();   // year → Promise of that season's scores
export function loadPastSeasons(years, fetch = (y) => fetchSeasonScores(y, normalizeMatch)) {
  return Promise.all(years.map((y) => {
    if (!pastCache.has(y)) {
      pastCache.set(y, fetch(y).then((d) => ({ year: y, ...d })).catch((e) => { pastCache.delete(y); throw e; }));
    }
    return pastCache.get(y);
  }));
}
export function clearPastSeasons() { pastCache.clear(); }

// `pastSeasons` can be handed in ([{ year, results, handicaps, cancelledWeeks }]);
// otherwise earlier seasons on the same course are read once, when needed.
export default function StatsScreen({ league, seasonYear = SEASON_YEAR, pastSeasons: pastProp = null }) {
  const [selKey, setSelKey] = useState("");   // "" = all, "tid-pi" = player
  const sel = selKey ? { tid: parseInt(selKey.split("-")[0]), pi: parseInt(selKey.split("-")[1]) } : null;
  const selName = sel ? (sel.pi === 0 ? TEAMS[sel.tid]?.p1 : TEAMS[sel.tid]?.p2) : null;

  // This season, or every season on the same nine holes. Opens on all seasons,
  // so the tab is full from week 1; each phone remembers the choice.
  const pastYears = useMemo(() => pastSeasonsSameCourse(seasonYear), [seasonYear]);
  const [scope, setScope] = useState(() => {
    try { return localStorage.getItem("pvgc_stats_scope") === "season" ? "season" : "all"; } catch { return "all"; }
  });
  const chooseScope = (v) => { setScope(v); try { localStorage.setItem("pvgc_stats_scope", v); } catch { /* ignore */ } };
  const allSeasons = scope === "all" && pastYears.length > 0;

  // Earlier seasons are read once per visit and kept. The request is never
  // cancelled by its own "loading" state — only by leaving the screen.
  const [loaded, setLoaded] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!allSeasons || pastProp) return;
    let live = true;
    setFailed(false);
    loadPastSeasons(pastYears)
      .then((list) => { if (live) setLoaded(list); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [allSeasons, pastProp, pastYears]);
  const past = pastProp || loaded;
  const pastState = past ? "ready" : failed ? "failed" : "loading";
  const usingPast = allSeasons && pastState === "ready" && past?.length > 0;

  const stats = useMemo(() => {
    const current = computeHoleStats(league.results, league.handicaps, { slots: sel ? [sel] : null });
    if (!usingPast) return current;
    // A player is matched by name in earlier seasons — team pairings change.
    const earlier = past.map((p) => {
      const slots = selName ? slotsForName(seasonTeams(p.year), selName) : null;
      if (selName && !slots.length) return null;
      return computeHoleStats(p.results, p.handicaps, { slots });
    }).filter(Boolean);
    return combineHoleStats([current, ...earlier]);
  }, [league.results, league.handicaps, selKey, usingPast, past, selName]);
  const yearsShown = usingPast ? [...past.map((p) => p.year), seasonYear].sort((a, b) => a - b) : [seasonYear];

  const hasData = stats.some(h => h.n > 0);
  const rounds  = stats[0]?.n ?? 0;

  const holesWithData = stats.filter(h => h.n > 0);
  const avg9Gross = holesWithData.length === 9 ? (stats.reduce((s, h) => s + (h.avgGross ?? 0), 0)).toFixed(1) : null;
  const avg9Pts   = holesWithData.length === 9 ? (stats.reduce((s, h) => s + (h.avgPts   ?? 0), 0)).toFixed(1) : null;

  // Weeks actually played: has scored records AND not a cancelled/rained-out week
  // (cancelled weeks can still carry a leftover record, which shouldn't count).
  const weeksPlayed = countWeeks(league.results, league.cancelledWeeks)
    + (usingPast ? past.reduce((t, p) => t + countWeeks(p.results, p.cancelledWeeks), 0) : 0);

  // Quick-fact summaries
  const facts = useMemo(() => {
    if (holesWithData.length < 2) return null;
    const byPts  = [...holesWithData].sort((a, b) => (b.avgPts ?? 0) - (a.avgPts ?? 0));
    const byDiff = [...holesWithData].sort((a, b) => ((a.avgGross ?? 99) - PAR[a.hi]) - ((b.avgGross ?? 99) - PAR[b.hi]));
    return {
      easiest:     byPts[0],
      hardest:     byPts[byPts.length - 1],
      subPar:      byDiff[0],
      mostBirdies: [...holesWithData].sort((a, b) => b.birdie - a.birdie)[0],
      mostBad:     [...holesWithData].sort((a, b) => (b.double + b.triple) - (a.double + a.triple))[0],
    };
  }, [stats]);

  return (
    <div style={{ maxWidth: "820px", margin: "0 auto", padding: "22px 14px" }}>
      <div style={{ fontFamily: FD, fontSize: "28px", fontWeight: 600, color: CREAM, marginBottom: "4px" }}>
        Hole Stats
      </div>
      <div style={{ color: M, fontSize: "14px", marginBottom: "14px" }}>
        Scoring distribution &amp; averages by hole · every scored round, incl. the Knockdown
      </div>

      {pastYears.length > 0 && (
        <div style={{ marginBottom: "16px" }}>
          <div role="tablist" aria-label="Which seasons" style={{ display: "inline-flex", background: "rgba(26,107,58,0.08)", borderRadius: "10px", padding: "3px" }}>
            {[["season", "This season"], ["all", "All seasons"]].map(([v, label]) => (
              <button key={v} role="tab" aria-selected={scope === v} onClick={() => chooseScope(v)}
                style={{
                  border: "none", borderRadius: "8px", padding: "8px 14px", cursor: "pointer", fontFamily: FB,
                  fontSize: "14px", fontWeight: scope === v ? 700 : 600,
                  background: scope === v ? "#fff" : "transparent", color: scope === v ? G : M,
                  boxShadow: scope === v ? "0 1px 3px rgba(0,0,0,.08)" : "none",
                }}>{label}</button>
            ))}
          </div>
          <div style={{ fontSize: "13px", color: M, marginTop: "6px" }}>
            {scope === "season" ? `${seasonYear} only`
              : pastState === "loading" ? `Loading ${pastYears.join(", ")}…`
              : pastState === "failed" ? `Couldn't load ${pastYears.join(", ")} — showing ${seasonYear} only`
              : `${yearsShown[0]}–${yearsShown[yearsShown.length - 1]} · same nine holes`}
          </div>
        </div>
      )}

      {/* Player filter */}
      <div style={{ marginBottom: "18px" }}>
        <select
          value={selKey}
          onChange={e => setSelKey(e.target.value)}
          style={{
            padding: "9px 12px", borderRadius: "9px",
            border: `1px solid ${GOLD}44`, background: CARD2,
            color: CREAM, fontFamily: FB, fontSize: "13px",
            cursor: "pointer", outline: "none", maxWidth: "280px",
          }}
        >
          <option value="">All Players</option>
          {ALL_PLAYERS.map(p => (
            <option key={`${p.tid}-${p.pi}`} value={`${p.tid}-${p.pi}`}>
              {p.name} · {p.team}
            </option>
          ))}
        </select>
      </div>

      {/* Summary pills */}
      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "20px" }}>
        {[
          { label: "Weeks",   val: weeksPlayed },
          { label: "Rounds",  val: rounds || "—" },
          { label: "Avg 9-hole gross", val: avg9Gross ?? "—" },
          { label: "Avg 9-hole pts",   val: avg9Pts   ?? "—" },
        ].map(({ label, val }) => (
          <div key={label} style={{
            background: CARD2, border: `1px solid ${GOLD}22`,
            borderRadius: "10px", padding: "8px 14px",
          }}>
            <div style={{ fontSize: "10px", color: M, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 600 }}>
              {label}
            </div>
            <div style={{ fontSize: "20px", fontWeight: 700, color: CREAM }}>{val}</div>
          </div>
        ))}
      </div>

      {!hasData ? (
        <div style={{ textAlign: "center", color: M, padding: "40px 0", fontSize: "14px" }}>
          No scoring data yet.
        </div>
      ) : (
        <>
          {/* Per-hole breakdown */}
          <div style={{ background: CARD2, border: `1px solid ${GOLD}22`, borderRadius: "12px", overflow: "hidden", marginBottom: "14px" }}>
            {/* Legend */}
            <div style={{
              padding: "9px 16px", borderBottom: `1px solid ${GOLD}22`,
              display: "flex", gap: "14px", flexWrap: "wrap", alignItems: "center",
            }}>
              {DIST.map(d => (
                <div key={d.key} style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                  <div style={{ width: "10px", height: "10px", borderRadius: "2px", background: d.color }} />
                  <span style={{ fontSize: "11px", color: M }}>{d.label}</span>
                </div>
              ))}
            </div>

            {stats.map((h, hi) => {
              if (h.n === 0) return (
                <div key={hi} style={{ padding: "12px 16px", borderBottom: hi < 8 ? `1px solid ${GOLD}11` : "none", display: "flex", alignItems: "center", gap: "14px", opacity: 0.4 }}>
                  <div style={{ flexShrink: 0, width: "68px" }}>
                    <div style={{ fontSize: "18px", fontWeight: 700, color: CREAM }}>H{hi + 1}</div>
                    <div style={{ fontSize: "11px", color: M }}>Par {PAR[hi]} · SI {SI[hi]}</div>
                  </div>
                  <div style={{ flex: 1, fontSize: "12px", color: M }}>No data</div>
                </div>
              );

              const total = DIST.reduce((s, d) => s + h[d.key], 0);
              const diff = h.avgGross != null ? h.avgGross - PAR[hi] : null;
              const diffStr = diff != null ? `${diff >= 0 ? "+" : ""}${diff.toFixed(1)}` : "—";
              const diffColor = diff == null ? M : diff <= -0.3 ? G : diff <= 0.3 ? GOLD : diff <= 0.8 ? GO : R;

              return (
                <div key={hi} style={{
                  padding: "12px 16px",
                  borderBottom: hi < 8 ? `1px solid ${GOLD}11` : "none",
                  display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap",
                }}>
                  {/* Hole label */}
                  <div style={{ flexShrink: 0, width: "68px" }}>
                    <div style={{ fontSize: "18px", fontWeight: 700, color: CREAM }}>H{hi + 1}</div>
                    <div style={{ fontSize: "11px", color: M }}>Par {PAR[hi]} · SI {SI[hi]}</div>
                  </div>

                  {/* Distribution bar + counts */}
                  <div style={{ flex: 1, minWidth: "160px" }}>
                    <div style={{ display: "flex", height: "22px", borderRadius: "5px", overflow: "hidden" }}>
                      {DIST.map(d => {
                        const w = total ? h[d.key] / total : 0;
                        if (w === 0) return null;
                        return (
                          <div key={d.key} style={{
                            width: `${w * 100}%`, background: d.color,
                            display: "flex", alignItems: "center", justifyContent: "center",
                          }}>
                            {w >= 0.11 && (
                              <span style={{ fontSize: "10px", color: "rgba(255,255,255,0.9)", fontWeight: 700 }}>
                                {Math.round(w * 100)}%
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {/* Count row */}
                    <div style={{ display: "flex", gap: "8px", marginTop: "4px", flexWrap: "wrap" }}>
                      {DIST.filter(d => h[d.key] > 0).map(d => (
                        <span key={d.key} style={{ fontSize: "10px", color: M }}>
                          <span style={{ color: d.color, fontWeight: 600 }}>{h[d.key]}</span> {d.label.toLowerCase()}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Avg stats */}
                  <div style={{ flexShrink: 0, textAlign: "right", minWidth: "80px" }}>
                    <div style={{ display: "flex", alignItems: "baseline", gap: "4px", justifyContent: "flex-end" }}>
                      <span style={{ fontSize: "18px", fontWeight: 700, color: CREAM }}>{h.avgGross ?? "—"}</span>
                      <span style={{ fontSize: "12px", fontWeight: 700, color: diffColor }}>({diffStr})</span>
                    </div>
                    <div style={{ fontSize: "12px", color: G, fontWeight: 600 }}>
                      {h.avgPts != null ? `${h.avgPts} pts` : "—"}
                    </div>
                    <div style={{ fontSize: "10px", color: M }}>{h.n} rounds</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quick facts */}
          {facts && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "10px" }}>
              {[
                { label: "Easiest Hole",   val: `H${facts.easiest.hi + 1}`,     sub: `${facts.easiest.avgPts} avg pts`,        color: G  },
                { label: "Hardest Hole",   val: `H${facts.hardest.hi + 1}`,     sub: `${facts.hardest.avgPts} avg pts`,        color: R  },
                { label: "Most Birdies",   val: `H${facts.mostBirdies.hi + 1}`, sub: `${facts.mostBirdies.birdie} birdies`,   color: G  },
                { label: "Most Doubles+",  val: `H${facts.mostBad.hi + 1}`,     sub: `${facts.mostBad.double + facts.mostBad.triple} doubles+`, color: R },
              ].map(({ label, val, sub, color }) => (
                <div key={label} style={{
                  background: CARD2, border: `1px solid ${GOLD}22`,
                  borderRadius: "10px", padding: "10px 14px",
                }}>
                  <div style={{ fontSize: "10px", color: M, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 600, marginBottom: "2px" }}>
                    {label}
                  </div>
                  <div style={{ fontSize: "24px", fontWeight: 700, color }}>{val}</div>
                  <div style={{ fontSize: "11px", color: M }}>{sub}</div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
