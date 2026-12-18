import { useEffect, useRef, useState } from "react";
import { G, M, CREAM, GOLD, FB, FD } from "../constants/theme";
import { SECTIONS, LABELS, SHORT_LABELS, sectionOf, sectionTabs, sectionHome, moreMenu } from "../lib/navigation";

const ICONS = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  scores: <><path d="M6 21V4m0 0l11 4-11 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /><circle cx="16" cy="19" r="2" fill="currentColor" /></>,
  standings: <path d="M5 20V12M12 20V6M19 20v-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />,
  players: <><circle cx="9" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M3 20c.8-3.5 3.2-5 6-5s5.2 1.5 6 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><circle cx="17" cy="9" r="2.4" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M16 14.2c2.6.2 4.3 1.8 5 4.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></>,
  more: <><circle cx="5" cy="12" r="1.8" fill="currentColor" /><circle cx="12" cy="12" r="1.8" fill="currentColor" /><circle cx="19" cy="12" r="1.8" fill="currentColor" /></>,
};

// Five sections along the bottom, where a thumb already is. It slides away
// while you scroll down a long page and comes back when you scroll up.
export function BottomNav({ screen, onGo }) {
  const current = sectionOf(screen);
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      if (y > lastY.current + 8 && y > 80) setHidden(true);
      else if (y < lastY.current - 8 || y < 80) setHidden(false);
      lastY.current = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => { setHidden(false); }, [screen]);

  return (
    <nav aria-label="Sections" style={{
      position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 30,
      transform: hidden ? "translateY(110%)" : "none", transition: "transform .2s ease",
      background: "#fff", borderTop: `1px solid ${GOLD}2e`, boxShadow: "0 -2px 10px rgba(26,61,36,.08)",
      paddingBottom: "env(safe-area-inset-bottom)",
    }}>
      <div style={{ maxWidth: "640px", margin: "0 auto", display: "grid", gridTemplateColumns: `repeat(${SECTIONS.length}, 1fr)` }}>
        {SECTIONS.map((s) => {
          const on = s.id === current;
          return (
            <button key={s.id} onClick={() => onGo(sectionHome(s.id))} aria-current={on ? "page" : undefined}
              style={{
                display: "flex", flexDirection: "column", alignItems: "center", gap: "3px", padding: "8px 2px 7px",
                border: "none", background: "transparent", cursor: "pointer", fontFamily: FB, fontSize: "11.5px",
                fontWeight: on ? 700 : 600, color: on ? G : "#5f7464", minHeight: "56px",
                whiteSpace: "nowrap", overflow: "visible", letterSpacing: "-0.01em",
              }}>
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">{ICONS[s.id]}</svg>
              {s.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

// The tabs inside a section, across the top. Scrolls sideways if they don't
// all fit, rather than wrapping onto more rows.
export function SectionTabs({ screen, onGo, isAdmin, recapEnabled }) {
  const tabs = sectionTabs(sectionOf(screen), { isAdmin, recapEnabled });
  if (tabs.length < 2) return null;
  return (
    <div role="tablist" style={{ display: "flex", gap: "4px", overflowX: "auto", scrollbarWidth: "none", padding: "10px 14px 4px", maxWidth: "900px", margin: "0 auto" }}>
      {tabs.map((t) => {
        const on = t === screen;
        return (
          <button key={t} role="tab" aria-selected={on} onClick={() => onGo(t)}
            style={{
              flexShrink: 0, padding: "8px 14px", borderRadius: "999px", cursor: "pointer", fontFamily: FB,
              fontSize: "14px", fontWeight: on ? 700 : 600, whiteSpace: "nowrap",
              border: `1px solid ${on ? G : GOLD + "33"}`, background: on ? G : "#fff", color: on ? "#fff" : CREAM,
            }}>
            {SHORT_LABELS[t]}
          </button>
        );
      })}
    </div>
  );
}

// More: a plain list, with organizer tools in their own group for admins.
export function MoreMenu({ onGo, isAdmin, recapEnabled, footer = null }) {
  const { everyone, organizers } = moreMenu({ isAdmin, recapEnabled });
  // Locked, the Admin row says what it does: it's where admin gets unlocked.
  const label = (t) => (t === "admin" && !isAdmin ? "Unlock admin" : LABELS[t]);
  const row = (t) => (
    <button key={t} onClick={() => onGo(t)}
      style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", padding: "15px 16px", minHeight: "52px", border: "none", borderTop: `1px solid ${GOLD}1f`, background: "#fff", fontFamily: FB, fontSize: "16px", color: CREAM, cursor: "pointer", textAlign: "left" }}>
      {label(t)}<span aria-hidden="true" style={{ color: M }}>›</span>
    </button>
  );
  const group = (title, items) => items.length > 0 && (
    <section style={{ marginBottom: "18px" }}>
      <div style={{ fontSize: "12px", fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: GOLD, margin: "0 4px 6px" }}>{title}</div>
      <div style={{ borderRadius: "14px", overflow: "hidden", border: `1px solid ${GOLD}2e`, marginTop: "-1px" }}>{items.map(row)}</div>
    </section>
  );
  return (
    <div style={{ maxWidth: "560px", margin: "0 auto", padding: "18px 16px 24px" }}>
      <h1 style={{ fontFamily: FD, fontSize: "28px", fontWeight: 700, color: CREAM, margin: "0 0 14px" }}>More</h1>
      {group("League", everyone)}
      {group("Organizers", organizers)}
      {footer}
    </div>
  );
}

// "‹ More" above a screen that lives in the More menu.
export function BackToMore({ onGo }) {
  return (
    <div style={{ maxWidth: "900px", margin: "0 auto", padding: "10px 14px 0" }}>
      <button onClick={() => onGo("more")} style={{ border: "none", background: "transparent", padding: "6px 0", color: G, fontFamily: FB, fontSize: "15px", fontWeight: 600, cursor: "pointer" }}>‹ More</button>
    </div>
  );
}
