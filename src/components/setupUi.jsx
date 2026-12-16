import { SEASON_YEAR, DRAFT_SEASONS, isDraftSeason } from "../constants/league";
import { G, R, M, CREAM, GOLD, CARD2, FB, FD } from "../constants/theme";

// Shared pieces for Manage Players and Build Schedule.
// 16px inputs: anything smaller makes iPhones zoom in on focus.
const field = {
  width: "100%", minHeight: "44px", padding: "9px 11px", borderRadius: "8px", border: "1px solid #b9c4b4",
  background: "#fff", color: CREAM, fontFamily: FB, fontSize: "16px", boxSizing: "border-box",
};
const card = { background: CARD2, border: `1px solid ${GOLD}33`, borderRadius: "12px", padding: "14px", marginBottom: "12px" };
const label = { display: "block", fontSize: "13px", fontWeight: 600, color: M, marginBottom: "4px" };

function Btn({ kind = "outline", style, ...props }) {
  const look = {
    solid: { background: G, color: "#fff", border: `1px solid ${G}` },
    outline: { background: "transparent", color: G, border: `1px solid ${G}88` },
    quiet: { background: "transparent", color: M, border: "1px solid transparent" },
    danger: { background: "transparent", color: R, border: `1px solid ${R}66` },
  }[kind];
  return (
    <button type="button" {...props} style={{
      ...look, minHeight: "44px", padding: "8px 16px", borderRadius: "8px", fontFamily: FB, fontSize: "14px",
      fontWeight: 600, cursor: props.disabled ? "not-allowed" : "pointer", opacity: props.disabled ? 0.45 : 1, ...style,
    }} />
  );
}

function Note({ tone = "info", children }) {
  const c = { info: GOLD, warn: "#9a4a00", error: R, ok: G }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} style={{
      background: c + "12", border: `1px solid ${c}55`, borderRadius: "10px", padding: "11px 13px",
      fontSize: "14px", lineHeight: 1.5, color: CREAM, marginBottom: "12px",
    }}>{children}</div>
  );
}

function SetupHeader({ title, children }) {
  return (
    <div style={{ marginBottom: "16px" }}>
      <h1 style={{ fontFamily: FD, fontSize: "28px", fontWeight: 600, color: CREAM, margin: 0 }}>{title} · {SEASON_YEAR}</h1>
      <div style={{ fontSize: "14px", color: M, marginTop: "3px", lineHeight: 1.5 }}>{children}</div>
    </div>
  );
}

// Easy to open these on last season by accident; offer the one being built.
function SeasonHint({ changeSeason }) {
  const next = DRAFT_SEASONS.find((y) => y > SEASON_YEAR);
  if (!next || isDraftSeason(SEASON_YEAR)) return null;
  return (
    <Note>
      You're looking at {SEASON_YEAR}.{" "}
      <Btn style={{ marginTop: "8px", display: "block" }} onClick={() => changeSeason(next)}>Switch to {next}</Btn>
    </Note>
  );
}

// Sticks to the bottom so Save stays reachable on a long phone page.
function SaveBar({ children }) {
  return (
    <div style={{
      position: "sticky", bottom: 0, zIndex: 15, background: "#fffdf6", borderTop: `2px solid ${G}`,
      borderRadius: "12px 12px 0 0", padding: "10px 12px calc(10px + env(safe-area-inset-bottom))",
      display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", boxShadow: "0 -4px 14px rgba(26,61,36,0.14)",
    }}>{children}</div>
  );
}

export { field, card, label, Btn, Note, SetupHeader, SeasonHint, SaveBar };
