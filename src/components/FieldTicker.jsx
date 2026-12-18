import { G, M, CREAM, GOLD, FB } from "../constants/theme";
import { fieldForWeek, placeLabel, thruLabel } from "../lib/fieldTicker";

// Where every team stands this week, under your scores in play mode. Your team
// first, then the field best-first; swipe sideways for the rest. Updates as
// other groups post holes.
export default function FieldTicker({ week, myTid, weeklyTeamPts, results, schedule, teams }) {
  const field = fieldForWeek(week, { weeklyTeamPts, results, schedule, teams });
  if (!field.length) return null;
  const mine = field.find((r) => r.tid === myTid);
  const others = field.filter((r) => r.tid !== myTid);

  const chip = (r, you) => (
    <span key={r.tid} style={{
      flexShrink: 0, display: "inline-flex", alignItems: "baseline", gap: "5px",
      padding: "7px 11px", borderRadius: "999px", whiteSpace: "nowrap", fontFamily: FB, fontSize: "13px",
      border: `1px solid ${you ? G : GOLD + "33"}`, background: you ? G : "#fff", color: you ? "#fff" : CREAM,
      opacity: r.started ? 1 : 0.55,
    }}>
      <b style={{ color: you ? "#d9f0e0" : GOLD }}>{placeLabel(r)}</b>
      <span style={{ fontWeight: 600 }}>{you ? "You" : r.name}</span>
      {r.started && <b>{r.pts}</b>}
      <span style={{ fontSize: "12px", color: you ? "#d9f0e0" : M }}>· {thruLabel(r)}</span>
    </span>
  );

  return (
    <section aria-label="The field this week" style={{ margin: "0 -10px 13px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", padding: "0 12px 6px", fontSize: "11px", fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: GOLD }}>
        <span>The field · Week {week}</span>
        <span style={{ color: M, letterSpacing: 0, textTransform: "none", fontWeight: 600 }}>swipe for more →</span>
      </div>
      <div style={{ display: "flex", gap: "6px", overflowX: "auto", scrollbarWidth: "none", padding: "0 10px 2px", WebkitOverflowScrolling: "touch" }}>
        {mine && chip(mine, true)}
        {others.map((r) => chip(r, false))}
      </div>
    </section>
  );
}
