import { useState } from "react";
import { G, GO, R, M, CREAM, GOLD, FD, FB } from "../constants/theme";
import { nextMatch, standingOf, lastResult, countdown, shortDate, ordinal, latestChampion, daysUntil } from "../lib/myWeek";
import { Partners } from "./ui";

// What a player opens the app for: their match, one tap to score it, and how
// their team is doing. In the off-season it counts down to opening day.
export default function HomeScreen({
  tid, firstName, teams, schedule, getTeeTimes, cancelledWeeks, teamStandings, weeklyTeamPts,
  hcpFor, champions, seasonYear, opener, today = new Date(),
  onScore, onPickTeam, onOpen,
}) {
  if (!tid || !teams[tid]) return <TeamPicker teams={teams} onPick={onPickTeam} />;

  const team = teams[tid];
  const match = nextMatch(tid, { schedule, getTeeTimes, today, cancelled: cancelledWeeks });
  const standing = standingOf(tid, teamStandings);
  const last = lastResult(tid, { weeklyTeamPts, schedule, beforeWeek: match ? match.week : 99 });
  const opp = match ? teams[match.opponent] : null;
  const myHcps = match ? [0, 1].map((pi) => ({ name: pi === 0 ? team.p1 : team.p2, hcp: hcpFor(tid, pi, match.week) })) : [];

  return (
    <div style={{ maxWidth: "560px", margin: "0 auto", padding: "18px 16px 24px" }}>
      <InstallTip />
      <h1 style={{ fontFamily: FD, fontSize: "30px", fontWeight: 700, color: CREAM, margin: 0 }}>
        {firstName ? `Hi, ${firstName}` : team.name}
      </h1>
      <div style={{ display: "flex", gap: "10px", alignItems: "baseline", margin: "2px 0 16px" }}>
        <span style={{ fontSize: "15px", color: M }}>{firstName ? team.name : `${team.p1} & ${team.p2}`}</span>
        {onPickTeam && (
          <button onClick={() => onPickTeam(null)} style={linkBtn}>Not your team?</button>
        )}
      </div>

      {match ? (
        <section style={card}>
          {/* Two short lines rather than one long one, so nothing breaks
              mid-phrase on a narrow phone or with Display Zoom on. */}
          <div style={eyebrow}>{match.daysAway <= 6 ? "This week" : "Next match"} · Week {match.week}</div>
          <div style={{ fontSize: "14px", color: M, fontWeight: 600, marginTop: "2px" }}>
            {shortDate(match.date)}{match.daysAway > 0 ? ` · ${countdown(match.daysAway).toLowerCase()}` : " · today"}
          </div>
          {/* Shrinks a little on narrow screens so a long pairing stays on one line. */}
          <div style={{ fontSize: "clamp(17px, 5.6vw, 22px)", fontWeight: 700, color: CREAM, lineHeight: 1.2, margin: "8px 0 2px" }}>vs {opp?.name}</div>
          <div style={{ fontSize: "15px", color: M }}><Partners p1={opp?.p1} p2={opp?.p2} sep="&" /></div>
          <div style={{ display: "flex", gap: "22px", margin: "14px 0", flexWrap: "wrap" }}>
            {match.teeTime && <Stat label="Tee time" value={match.teeTime.replace(/\s?[AP]M$/i, "")} />}
            {myHcps.map((p) => <Stat key={p.name} label={p.name.split(" ")[0]} value={Number.isFinite(p.hcp) ? p.hcp : "–"} />)}
          </div>
          <button onClick={() => onScore(match.week)} style={cta}>Score my match</button>
        </section>
      ) : (
        <OffSeason opener={opener} today={today} champions={champions} seasonYear={seasonYear} standing={standing} />
      )}

      {/* Full-width rows rather than two half-width boxes: a half-width box
          is too narrow for "vs Carickhoff - Schantz" on a small phone. */}
      {match && (standing || last) && (
        <div style={{ display: "grid", gap: "8px" }}>
          {standing && (
            <button onClick={() => onOpen("standings")} style={row}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={miniLabel}>Standing</span>
                <span style={rowSub}>of {standing.of} · {standing.points} pts</span>
              </span>
              <span style={miniValue}>{ordinal(standing.position)}</span>
            </button>
          )}
          {last && (
            <button onClick={() => onOpen("weekly")} style={row}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={miniLabel}>Week {last.week} · {last.matchPts}–{last.oppMatchPts}</span>
                <span style={rowSub}>vs {teams[last.opponent]?.name}</span>
              </span>
              <span style={{ ...miniValue, color: last.outcome === "Won" ? G : last.outcome === "Lost" ? R : CREAM }}>{last.outcome}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function OffSeason({ opener, today, champions, seasonYear, standing }) {
  const champ = latestChampion(champions);
  const days = opener ? daysUntil(opener.date, today) : null;
  return (
    <>
      {opener && days != null && days >= 0 && (
        <section style={card}>
          <div style={eyebrow}>Opening day · {opener.year} season</div>
          <div style={{ fontSize: "24px", fontWeight: 700, color: CREAM, margin: "6px 0 2px" }}>{shortDate(opener.date)}</div>
          <div style={{ fontSize: "15px", color: M }}>
            {countdown(days)}{opener.draft ? " · the schedule is still being set" : ""}
          </div>
        </section>
      )}
      <section style={card}>
        <div style={eyebrow}>{seasonYear} season</div>
        {champ && champ.year === seasonYear && (
          <div style={{ margin: "6px 0 2px" }}>
            <div style={{ fontSize: "13px", color: M }}>🏆 Champions</div>
            <div style={{ fontSize: "19px", fontWeight: 700, color: CREAM }}>{champ.names.join(" & ")}</div>
          </div>
        )}
        {standing && (
          <div style={{ fontSize: "15px", color: M, marginTop: "4px" }}>
            Your team finished {ordinal(standing.position)} of {standing.of} with {standing.points} points.
          </div>
        )}
      </section>
    </>
  );
}

// Asked once when the app can't tell a player's team from their sign-in.
function TeamPicker({ teams, onPick }) {
  const ids = Object.keys(teams).map(Number).sort((a, b) => a - b);
  return (
    <div style={{ maxWidth: "560px", margin: "0 auto", padding: "18px 16px 24px" }}>
      <h1 style={{ fontFamily: FD, fontSize: "28px", fontWeight: 700, color: CREAM, margin: "0 0 4px" }}>Which team are you on?</h1>
      <p style={{ fontSize: "15px", color: M, margin: "0 0 14px", lineHeight: 1.45 }}>
        Pick yours and the home screen will show your matches. This phone remembers it, and you can change it any time.
      </p>
      <div style={{ display: "grid", gap: "8px" }}>
        {ids.map((id) => (
          <button key={id} onClick={() => onPick(id)}
            style={{ ...mini, display: "flex", alignItems: "center", gap: "12px", textAlign: "left", minHeight: "56px" }}>
            <span style={{ fontSize: "13px", fontWeight: 700, color: GOLD, width: "24px" }}>{id}</span>
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: "16px", fontWeight: 700, color: CREAM }}>{teams[id].name}</span>
              <span style={{ display: "block", fontSize: "13px", color: M }}><Partners p1={teams[id].p1} p2={teams[id].p2} sep="&" /></span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// Safari on an iPhone keeps its address bar along the bottom, on top of the
// app's own bar. Added to the Home Screen, PVGC opens full screen without it.
// Shown once to iPhone Safari users until they add it or dismiss the tip.
export function shouldShowInstallTip(nav = globalThis.navigator, store = globalThis.localStorage) {
  try {
    if (!nav || nav.standalone === true) return false;
    if (!/iPhone|iPod|iPad/.test(nav.userAgent || "")) return false;
    return store?.getItem("pvgc_hide_install_tip") !== "1";
  } catch { return false; }
}

function InstallTip() {
  const [show, setShow] = useState(() => shouldShowInstallTip());
  if (!show) return null;
  const hide = () => { try { localStorage.setItem("pvgc_hide_install_tip", "1"); } catch { /* ignore */ } setShow(false); };
  return (
    <div role="note" style={{ display: "flex", gap: "12px", alignItems: "flex-start", background: "#fff", border: `1px solid ${G}44`, borderRadius: "14px", padding: "12px 14px", marginBottom: "16px" }}>
      <span aria-hidden style={{ fontSize: "22px", lineHeight: 1 }}>📲</span>
      <div style={{ flex: 1, fontSize: "14px", color: CREAM, lineHeight: 1.45 }}>
        <strong>Get rid of Safari's bar.</strong> Tap the Share button, then <strong>Add to Home Screen</strong>. PVGC then opens full screen like an app.
        <div style={{ fontSize: "12.5px", color: M, marginTop: "4px" }}>You'll sign in once more inside it.</div>
      </div>
      <button onClick={hide} aria-label="Dismiss" style={{ border: "none", background: "transparent", color: M, fontSize: "20px", lineHeight: 1, cursor: "pointer", padding: "0 2px" }}>×</button>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div>
      <div style={{ fontSize: "11px", fontWeight: 600, letterSpacing: ".07em", textTransform: "uppercase", color: M }}>{label}</div>
      <div style={{ fontSize: "22px", fontWeight: 700, color: CREAM, fontVariantNumeric: "tabular-nums" }}>{value}</div>
    </div>
  );
}

const card = { background: "#fff", border: `1px solid ${GOLD}2e`, borderRadius: "16px", padding: "16px", marginBottom: "12px" };
const eyebrow = { fontSize: "12px", fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: GOLD };
const cta = { display: "block", width: "100%", padding: "15px", border: "none", borderRadius: "12px", background: G, color: "#fff", fontFamily: FB, fontSize: "17px", fontWeight: 700, cursor: "pointer" };
const mini = { background: "#fff", border: `1px solid ${GOLD}2e`, borderRadius: "14px", padding: "12px 14px", textAlign: "left", cursor: "pointer", fontFamily: FB, display: "flex", flexDirection: "column", gap: "2px" };
const miniLabel = { display: "block", fontSize: "12px", color: M };
const miniValue = { fontSize: "22px", fontWeight: 700, color: CREAM };
const miniSub = { fontSize: "13px", color: M };
const row = { ...mini, flexDirection: "row", alignItems: "center", gap: "12px", width: "100%" };
const rowSub = { display: "block", fontSize: "15px", fontWeight: 600, color: CREAM, overflowWrap: "anywhere" };
const linkBtn = { border: "none", background: "transparent", padding: 0, color: GO, fontFamily: FB, fontSize: "13px", fontWeight: 600, cursor: "pointer", textDecoration: "underline" };
