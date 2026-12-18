// ── Getting around the app ───────────────────────────────────────────────────
// Seventeen tabs used to wrap onto three rows across the top of a phone, with
// shorthand names (POTY, HCP, Subs) and admin tools mixed in with everything
// else. Now there are five sections along the bottom; screens that belong
// together sit in one section, switched with a row of tabs at the top of it.
//
// Every screen the app can show must be in exactly one section, or it can be
// routed but never reached. tests/navigation.test.js checks it.

export const SECTIONS = [
  { id: "home",      label: "Home",      screens: ["home", "schedule"] },
  { id: "scores",    label: "Scores",    screens: ["live", "scoring", "entry"] },
  { id: "standings", label: "Standings", screens: ["standings", "weekly", "poty", "playoffs"] },
  { id: "players",   label: "Players",   screens: ["players", "hcp", "contacts", "stats", "champions"] },
  // More is a menu rather than a row of tabs: it collects everything else.
  { id: "more",      label: "More",      screens: ["more", "rules", "howto", "recap", "admin", "roster", "builder", "verify"] },
];

// Plain names (POTY excepted: the league knows it by that). The short ones are for the tab row inside a section, where four
// or five have to fit across a phone.
export const LABELS = {
  home: "My week", schedule: "Schedule",
  live: "Live", scoring: "Scoring", entry: "Entry",
  standings: "Season", weekly: "This week", poty: "POTY", playoffs: "Playoffs",
  players: "Players", hcp: "Handicaps", contacts: "Subs & Contacts", stats: "Stats", champions: "Champions",
  more: "More", rules: "Rules", howto: "How to", recap: "Weekly recap",
  admin: "Admin", roster: "Manage Players", builder: "Build Schedule", verify: "Verify scores",
};
// POTY stays POTY — it's what the league calls it.
export const SHORT_LABELS = { ...LABELS, contacts: "Subs" };

// Organizer tools: only shown with admin unlocked. Admin itself is NOT in this
// list — it's where admin gets unlocked, so hiding it until you're unlocked
// left a new phone (or the Home Screen app) with no way in.
export const ADMIN_ONLY = ["roster", "builder", "verify"];
export const ORGANIZER_SCREENS = ["admin", ...ADMIN_ONLY];

/** Screens this viewer can open. */
export function visible(screen, { isAdmin = false, recapEnabled = false } = {}) {
  if (ADMIN_ONLY.includes(screen) && !isAdmin) return false;
  if (screen === "recap" && !recapEnabled) return false;
  return true;
}

/** The section a screen belongs to. Unknown screens land on Home. */
export function sectionOf(screen) {
  return (SECTIONS.find((s) => s.screens.includes(screen)) || SECTIONS[0]).id;
}

/** The tabs across the top of a section, for this viewer. */
export function sectionTabs(sectionId, opts = {}) {
  const s = SECTIONS.find((x) => x.id === sectionId);
  if (!s || s.id === "more") return [];
  return s.screens.filter((sc) => visible(sc, opts));
}

/** What tapping a section in the bottom bar opens. */
export function sectionHome(sectionId) {
  return (SECTIONS.find((x) => x.id === sectionId) || SECTIONS[0]).screens[0];
}

/** The More menu, grouped: things for everyone, then organizer tools. */
export function moreMenu(opts = {}) {
  const items = SECTIONS.find((x) => x.id === "more").screens.filter((sc) => sc !== "more" && visible(sc, opts));
  return {
    everyone: items.filter((sc) => !ORGANIZER_SCREENS.includes(sc)),
    organizers: items.filter((sc) => ORGANIZER_SCREENS.includes(sc)),
  };
}

/**
 * Screens that fill the whole phone: no top bar, no bottom bar. Only play mode
 * on the course and the Live board's TV mode — the Live board itself keeps the
 * bars, because without them it was awkward to get back out of.
 */
export function isFullScreen(screen, { playMode = false, liveTv = false } = {}) {
  return (screen === "live" && liveTv) || (screen === "scoring" && playMode);
}
