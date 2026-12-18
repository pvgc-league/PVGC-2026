import React, { useState, useEffect, useRef, useMemo } from "react";
import { LEAGUE_DOC, LEAGUE_DOC_ID, SETUP_DOC, WEEK_SCORES_COL, db, auth } from "./firebase/client";
import {
  ALL_PLAYERS,
  DEFAULT_HCP,
  applySeasonSetup,
  availableSeasons,
  SEASON_YEAR,
  isDraftSeason,
  PLAYOFF_START_WEEK,
  SCHEDULE,
  setSeasonYear,
  TEAMS,
  getTeeTimes,
  seasonOpener,
} from "./constants/league";

function Banner({ banner }) {
  const [dismissed, setDismissed] = useState(false);

  if (!banner?.message || dismissed) return null;
  const today = new Date().toISOString().slice(0, 10);
  if (banner.expiresAt && banner.expiresAt < today) return null;

  return (
    <div style={{position:"fixed", inset:0, zIndex:1000, display:"flex", alignItems:"center", justifyContent:"center",
      background:"rgba(0,0,0,0.55)", padding:"20px"}}>
      <div style={{background:"#fffbe6", border:"2px solid #e6a800", borderRadius:"16px",
        padding:"28px 24px", maxWidth:"420px", width:"100%", boxShadow:"0 8px 32px rgba(0,0,0,0.25)",
        display:"flex", flexDirection:"column", alignItems:"center", gap:"16px", textAlign:"center"}}>
        <span style={{fontSize:"36px"}}>📢</span>
        <div style={{fontSize:"17px", fontWeight:700, color:"#5a3e00", lineHeight:1.4}}>
          {banner.message}
        </div>
        <button onClick={() => setDismissed(true)}
          style={{marginTop:"4px", padding:"10px 32px", borderRadius:"10px", border:"none",
            background:"#e6a800", color:"#fff", fontSize:"15px", fontWeight:700, cursor:"pointer"}}>
          Got it
        </button>
      </div>
    </div>
  );
}

function calcCurrentWeek() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let w = 1; w <= 21; w++) { // include the Knockdown (18) + playoffs (19-21)
    const d = SCHEDULE[w]?.date;
    if (!d) continue;
    const matchDate = new Date(d + "T12:00:00");
    if (today <= matchDate) return w;
  }
  return 21;
}
import { G, R, M, BG, CREAM, GOLD, FD, FB } from "./constants/theme";
import HomeScreen from "./components/HomeScreen";
import { BottomNav, SectionTabs, MoreMenu, BackToMore } from "./components/AppNav";
import { sectionOf, isFullScreen } from "./lib/navigation";
import { CHAMPIONS } from "./constants/champions";
import EntryTab from "./components/EntryTab";
import ScheduleScreen from "./components/ScheduleScreen";
import ScoringScreen from "./components/ScoringScreen";
import StandingsScreen from "./components/StandingsScreen";
import WeeklyScreen from "./components/WeeklyScreen";
import PotyScreen from "./components/PotyScreen";
import HandicapScreen from "./components/HandicapScreen";
import RulesScreen from "./components/RulesScreen";
import AdminScreen from "./components/AdminScreen";
import PlayoffScreen from "./components/PlayoffScreen";
import LiveScreen from "./components/LiveScreen";
import RecapScreen from "./components/RecapScreen";
import PlayerScreen from "./components/PlayerScreen";
import StatsScreen from "./components/StatsScreen";
import ContactsScreen from "./components/ContactsScreen";
import ChampionsScreen from "./components/ChampionsScreen";
import ConfirmedScoresScreen from "./components/ConfirmedScoresScreen";
import ManagePlayersScreen from "./components/ManagePlayersScreen";
import BuildScheduleScreen from "./components/BuildScheduleScreen";
import AuthGate from "./components/AuthGate";
import {
  getPlayoffSeeds,
  getQFSeeds,
  getKnockdownPairs,
  getQFPairs,
  getSFPairs,
  getFinalPairs,
  getOpponent,
  matchKey,
  calcWeekBonus,
  calcLeagueStats,
  calcWeeklyTeamPts,
  initLeague,
  initMatch,
  getEffectiveHcp,
  getEffectiveHcpRaw,
  isMatchComplete,
  rankStandings,
} from "./lib/leagueLogic";
import { applySnapshotToLeague, applyWeekScoreDoc, removeWeekScoreDoc, normalizeMatch, toSet, isLeagueWriteBlocked, changedLeagueFields, restorePayload } from "./lib/persistence";
import { mergeMatch, same } from "./lib/matchMerge";
import { buildRosterWrite, encodeWeeks } from "./lib/seasonSetup";

// True if saving `next` would erase real scores a player had in `existing`
// (a scored player turned into a sub/phantom, or their holes cleared).
function editLosesScores(existing, next) {
  if (!existing || !next) return false;
  const flat = (s) => Array.isArray(s) ? s : (s ? [s.p0 || [], s.p1 || []] : [[], []]);
  const scored = (rec, tIdx, pi) => {
    const type = (tIdx === 0 ? rec.t1types : rec.t2types)?.[pi] || "normal";
    if (type === "sub" || type === "phantom") return false;
    return (flat(tIdx === 0 ? rec.t1scores : rec.t2scores)[pi] || []).some(v => (v || 0) > 0);
  };
  for (let t = 0; t < 2; t++)
    for (let pi = 0; pi < 2; pi++)
      if (scored(existing, t, pi) && !scored(next, t, pi)) return true;
  return false;
}

function App() {
  const [screen,  setScreen]  = useState("home");
  const prevScreenRef = React.useRef("schedule"); // last non-live screen, for the Live "Menu" exit
  React.useEffect(() => { if (screen !== "live") prevScreenRef.current = screen; }, [screen]);
  const [selPlayer, setSelPlayer] = useState(null); // {tid, pi} — set when navigating from POTY
  const [league,  setLeague]  = useState(initLeague);
  const [selWeek, setWeek]    = useState(calcCurrentWeek);
  const [selTeam, setTeam]    = useState(1);
  const [match,   setMatch]   = useState(initMatch());
  const matchDirty = useRef(false); // unsaved edits on screen
  const matchBase = useRef(null);   // the match as last synced, before those edits
  const matchEdits = useRef(0);     // counts edits, to spot typing during a save
  const [hole,    setHole]    = useState(0);
  const [potyTab, setPotyTab] = useState("season");
  const playoffSeeds = React.useMemo(()=>getPlayoffSeeds(league.results,league.handicaps,league.cancelledWeeks,league.loHiOverrides,league.seedOverrides),[league]);
  const qfSeeds = React.useMemo(()=>getQFSeeds(league.results,league.handicaps,league.cancelledWeeks,league.loHiOverrides,league.seedOverrides),[league]);
  const knockdownPairs = React.useMemo(()=>getKnockdownPairs(league.results,league.handicaps,league.cancelledWeeks,league.loHiOverrides,league.seedOverrides),[league]);
  const qfPairs = React.useMemo(()=>getQFPairs(qfSeeds),[qfSeeds]);
  const sfPairs = React.useMemo(()=>getSFPairs(qfSeeds,league.results,league.handicaps),[qfSeeds,league.results,league.handicaps]);
  const finalPairs = React.useMemo(()=>getFinalPairs(qfSeeds,league.results,league.handicaps),[qfSeeds,league.results,league.handicaps]);
  const [entryTeam, setEntryTeam] = useState(1);
  const [entryScores, setEntryScores] = useState({});
  const [entrySaved, setEntrySaved] = useState(false);
const [seasonYear] = useState(SEASON_YEAR);
  const [rules, setRules] = useState([]);
  const [scanMsg, setScanMsg] = useState("");
  const [userName] = useState(() => localStorage.getItem("pvgc_user") || "");
  const [isAdmin, setIsAdmin] = useState(() => localStorage.getItem("pvgc_admin") === "1");
  const [adminPin, setAdminPin] = useState(""); // loaded from Firebase
  // Play mode: the stripped-down Scoring layout used on the course. Opt-in per
  // visit, and it hides the sticky header the same way Live does.
  const [playMode, setPlayMode] = useState(false);
  useEffect(() => { if (screen !== "scoring") setPlayMode(false); }, [screen]);

  function changeSeason(year) {
    if (!setSeasonYear(year)) return;
    window.location.reload();
  }

  // ── Firebase sync ────────────────────────────────────────────
  // Listeners stand down only while a snapshot is being restored. They used to skip
  // everything for 8s after any save, but Firestore delivers each change once, so
  // other groups' scores in that window were lost until a reload. Our own writes
  // come back through the listeners already applied, so there's nothing to skip.
  const restoring = useRef(false);
  const leagueReady = useRef(false);
  const [fbStatus, setFbStatus] = useState("connecting");
  // True once the real league doc is in memory. The setup screens refuse to save
  // before that: they write contacts whole, and an unloaded client would blank them.
  const [leagueLoaded, setLeagueLoaded] = useState(false);
  const [setup, setSetup] = useState(null);             // raw setup doc
  const [setupVersion, setSetupVersion] = useState(0);  // bumps when TEAMS/SCHEDULE change

  function receiveSetup(raw) {
    setSetup(raw);
    const weekBefore = calcCurrentWeek();
    if (!applySeasonSetup(raw)) return;
    setSetupVersion(v => v + 1);
    setLeague(prev => ({ ...prev })); // recompute everything derived from the schedule
    const weekNow = calcCurrentWeek();
    if (weekNow !== weekBefore) setWeek(w => (w === weekBefore ? weekNow : w));
  }

  // Initial load: main doc (legacy results) + subcollection (current results)
  const loadFromFirebase = async () => {
    setFbStatus("connecting");
    try {
      const [snap, scoresSnap, setupSnap] = await Promise.all([
        LEAGUE_DOC.get({ source: "server" }),
        WEEK_SCORES_COL.get({ source: "server" }),
        // Never let this stop scores loading; it only blocks the setup screens.
        SETUP_DOC.get({ source: "server" }).catch(e => { console.warn("Setup load error:", e); return null; }),
      ]);
      // Before the league state: it seeds DEFAULT_HCP, which that state builds on.
      if (setupSnap?.exists) receiveSetup(setupSnap.data());
      setLeague(prev => {
        if (!snap.exists) return prev;
        const p = snap.data();
        // Start with legacy results from main doc
        let next = applySnapshotToLeague(prev, p, DEFAULT_HCP);
        // Apply subcollection docs on top (they override legacy)
        scoresSnap.docs.forEach(d => {
          next = applyWeekScoreDoc(next, d.data(), d.id);
        });
        return next;
      });
      if (snap.exists && snap.data().rules) setRules(snap.data().rules);
      if (snap.exists && snap.data().adminPin) setAdminPin(snap.data().adminPin);
      leagueReady.current = true;
      setLeagueLoaded(!!setupSnap);
      setFbStatus("loaded");
    } catch(err) {
      console.warn("Firebase load error:", err);
      setFbStatus("error:"+(err.code||err.message||String(err)));
    }
  };

  useEffect(() => { window.scrollTo(0, 0); }, [screen]);

  useEffect(()=>{
    loadFromFirebase();
    // Main doc listener — only updates non-results fields
    const unsub = LEAGUE_DOC.onSnapshot((snap)=>{
      if(restoring.current) return;
      if(!snap.exists){ setFbStatus("loaded"); return; }
      const p = snap.data();
      setLeague(prev => ({
        ...prev,
        handicaps: { ...(DEFAULT_HCP || {}), ...(p.handicaps || {}) },
        hcpOverrides: p.hcpOverrides || {},
        loHiOverrides: p.loHiOverrides || {},
        seedOverrides: p.seedOverrides || [],
        budget: p.budget || {},
        dues: p.dues || {},
        // Keyed by slot, so a phone holding the old map would show (and later
        // save back) the wrong person's number after a roster move.
        contacts: p.contacts || prev.contacts || {},
        subs: p.subs || prev.subs || [],
        allowedEmails: p.allowedEmails || prev.allowedEmails || [],
        cancelledWeeks: toSet(p.cancelledWeeks),
        readOnlyWeeks: p.readOnlyWeeks || [],
        banner: p.banner !== undefined ? p.banner : prev.banner,
        adminEmails: p.adminEmails || prev.adminEmails || [],
        recaps: p.recaps || prev.recaps || {},
        recapEnabled: p.recapEnabled !== undefined ? !!p.recapEnabled : prev.recapEnabled,
        locked: p.locked !== undefined ? !!p.locked : prev.locked,
      }));
      if (p.rules) setRules(p.rules);
      if (p.adminPin) setAdminPin(p.adminPin);
      setFbStatus("loaded");
    }, (err)=>console.warn("Snapshot error:", err));
    return ()=>unsub();
  },[]);

  // Roster and schedule edits reach everyone's open app straight away.
  useEffect(()=>SETUP_DOC.onSnapshot(
    // Skip our own unconfirmed writes: if one is refused, nothing should have changed.
    snap => { if (snap.exists && !snap.metadata.hasPendingWrites) receiveSetup(snap.data()); },
    err => console.warn("Setup snapshot error:", err)
  ),[]);

  // Subcollection listener — receives live per-match updates from other users
  useEffect(()=>{
    const unsub = WEEK_SCORES_COL.onSnapshot(snap => {
      if(restoring.current) return;
      snap.docChanges().forEach(change => {
        if(change.type === "removed"){
          const [weekStr, ...rest] = change.doc.id.split("_");
          const mk = rest.join("_");
          setLeague(prev => removeWeekScoreDoc(prev, parseInt(weekStr), mk));
        } else {
          setLeague(prev => applyWeekScoreDoc(prev, change.doc.data(), change.doc.id));
        }
      });
    }, err => console.warn("WeekScores snapshot error:", err));
    return ()=>unsub();
  },[]);

  // ── Season lock ──────────────────────────────────────────────
  // An archived season is read-only. Every score-mutating path goes through this
  // one guard rather than being checked per-screen: the older readOnlyWeeks flag
  // is only honored in EntryTab, so other write paths silently ignore it.
  function assertWritable(action = "edit") {
    if (!league.locked) return true;
    setFbStatus(`save-error:locked:Season ${seasonYear} is archived — cannot ${action}`);
    console.warn(`[season locked] blocked: ${action}`);
    return false;
  }

  async function saveLeague(next){
    // The lock toggle itself must always get through, or the season could never be
    // unlocked. See isLeagueWriteBlocked for the exact rule (and its tests).
    if (isLeagueWriteBlocked(league, next)) {
      setFbStatus(`save-error:locked:Season ${seasonYear} is archived — cannot edit`);
      console.warn("[season locked] blocked: saveLeague");
      return;
    }
    // Until the league has loaded, `next` is built on blanks.
    if (!leagueReady.current) {
      setFbStatus("save-error:not-loaded:Still loading the league. Reload and try again");
      return;
    }
    // Apply just the edited fields, so scores arriving meanwhile aren't rolled back.
    const edited = Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== league[k]));
    setLeague(prev => ({ ...prev, ...edited }));
    const payload = changedLeagueFields(league, next);
    if (!Object.keys(payload).length) return;
    try{
      await LEAGUE_DOC.set(payload, { mergeFields: Object.keys(payload) });
      setFbStatus("loaded");
    }catch(e){
      console.warn("Save error:",e);
      setFbStatus("save-error:"+e.code+":"+e.message);
    }
  }

  // ── Season setup (Manage Players, Build Schedule) ────────────
  // Both throw on failure so the screen can keep the edits and say so.
  function assertSetupWritable() {
    if (!isAdmin) throw new Error("Unlock admin first");
    if (!leagueLoaded) throw new Error("Still loading. Try again in a moment");
    if (!assertWritable("change the setup")) throw new Error(`Season ${seasonYear} is archived`);
  }
  const setupStamp = () => ({ updatedAt: new Date().toISOString(), updatedBy: auth.currentUser?.email || "unknown" });

  async function saveRoster(draft, addEmails = []) {
    assertSetupWritable();
    // Read fresh: members edit their own contact details from other phones.
    const fresh = (await LEAGUE_DOC.get({ source: "server" })).data() || {};
    const { teams, contacts, dues, handicaps } = buildRosterWrite(draft, fresh);
    const patch = { contacts, dues, handicaps };
    // An empty list means sign-in is open to all. Adding one address would turn it
    // into a list of one and lock the league out, so leave an empty list alone.
    const allowed = fresh.allowedEmails || [];
    if (allowed.length && addEmails.length) {
      const have = new Set(allowed.map(e => e.toLowerCase()));
      patch.allowedEmails = [...allowed, ...addEmails.filter(e => !have.has(e.toLowerCase()))];
    }
    const stamped = { teams, ...setupStamp() };
    const batch = db.batch();
    // mergeFields replaces these fields whole. Plain merge would keep the old
    // slots' contacts alongside the new ones.
    batch.set(SETUP_DOC, stamped, { mergeFields: Object.keys(stamped) });
    batch.set(LEAGUE_DOC, patch, { mergeFields: Object.keys(patch) });
    await batch.commit();
    receiveSetup({ ...(setup || {}), ...stamped });
    setLeague(prev => ({ ...prev, ...patch }));
  }

  async function saveSchedule({ weeks, rules, start, skip }) {
    assertSetupWritable();
    await SETUP_DOC.get({ source: "server" }); // offline, a write would hang; this fails fast
    const stamped = { schedule: { weeks: encodeWeeks(weeks), rules, start, skip }, ...setupStamp() };
    await SETUP_DOC.set(stamped, { mergeFields: Object.keys(stamped) });
    receiveSetup({ ...(setup || {}), ...stamped });
  }

  async function saveMatchDoc(toSave, week, tlow, thigh){
    if (!assertWritable("save scores")) return false;
    const key = matchKey(week, tlow, thigh);
    const docId = `${week}_${key}`;
    // Safety net: back up before an edit that would erase a player's scores
    // (e.g. accidentally subbing a player who already has scores entered).
    if (editLosesScores(league.results[week]?.[key], toSave)) {
      await createSnapshot(`Auto-backup — before edit, Week ${week}`, true);
    }
    // Firestore doesn't support nested arrays — flatten [[p0],[p1]] → {p0:[],p1:[]}
    const flatScores = (arr) => Array.isArray(arr) ? { p0: arr[0]||[], p1: arr[1]||[] } : arr;
    try{
      await WEEK_SCORES_COL.doc(docId).set({
        ...toSave,
        t1scores: flatScores(toSave.t1scores),
        t2scores: flatScores(toSave.t2scores),
        week,
        matchKey: key,
        updatedAt: new Date().toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit"}),
        ...(userName ? {updatedBy: userName} : {}),
      }, {merge:true});
      return true; // the weekScores listener has already put it in league.results
    }catch(e){
      console.warn("saveMatchDoc error:",e);
      setFbStatus("save-error:"+e.code+":"+e.message);
      return false;
    }
  }

  async function saveAdminPin(pin) {
    setAdminPin(pin);
    try {
      await LEAGUE_DOC.set({ adminPin: pin }, { merge: true });
    } catch(e) {
      console.warn("saveAdminPin error:", e);
    }
  }

  function adminUnlock(pin) {
    // If no PIN set yet, any non-empty entry unlocks so you can set one
    if (!adminPin || pin === adminPin) {
      localStorage.setItem("pvgc_admin", "1");
      setIsAdmin(true);
      return true;
    }
    return false;
  }

  function adminLock() {
    localStorage.removeItem("pvgc_admin");
    setIsAdmin(false);
  }

  // Auto-revoke admin if signed-in email is not in the admin list
  useEffect(() => {
    const adminEmails = (league.adminEmails || []).map(e => e.toLowerCase());
    if (!isAdmin || adminEmails.length === 0) return;
    const email = auth.currentUser?.email?.toLowerCase() || "";
    if (email && !adminEmails.includes(email)) {
      localStorage.removeItem("pvgc_admin");
      setIsAdmin(false);
    }
  }, [league.adminEmails, isAdmin]);

  async function saveRules(next) {
    setRules(next);
    try {
      await LEAGUE_DOC.set({ rules: next }, { merge: true });
    } catch(e) {
      console.warn("Rules save error:", e);
    }
  }

  async function clearMatch(week, mk){
    if (!assertWritable("clear a match")) return;
    const docId = `${week}_${mk}`;
    if (league.results[week]?.[mk]) {
      await createSnapshot(`Auto-backup — before clearing match, Week ${week}`, true);
    }
    try {
      // Delete from subcollection
      await WEEK_SCORES_COL.doc(docId).delete();
      // Also remove from main doc legacy results
      const snap = await LEAGUE_DOC.get();
      if (snap.exists) {
        const legacyResults = snap.data().results || {};
        const weekResults = { ...(legacyResults[week] || {}) };
        delete weekResults[mk];
        await LEAGUE_DOC.set({ results: { ...legacyResults, [week]: weekResults } }, { merge: true });
      }
      setLeague(prev => {
        const weekResults = { ...(prev.results[week] || {}) };
        delete weekResults[mk];
        return { ...prev, results: { ...prev.results, [week]: weekResults } };
      });
    } catch(e) {
      console.warn("clearMatch error:", e);
    }
  }

  async function clearSeason(){
    await createSnapshot("Auto-backup — before Clear Season", true);
    const fresh = { ...initLeague(), handicaps: league.handicaps };
    setMatch(initMatch());
    try {
      // Delete all subcollection docs
      const scoresSnap = await WEEK_SCORES_COL.get();
      if(scoresSnap.docs.length > 0){
        const batch = db.batch();
        scoresSnap.docs.forEach(d => batch.delete(d.ref));
        await batch.commit();
      }
      // Also wipe results from main doc
      await LEAGUE_DOC.set({ results: {} }, { merge: true });
    } catch(e) {
      console.warn("clearSeason error:", e);
    }
    await saveLeague(fresh);
  }

  // ── Snapshots ────────────────────────────────────────────────
  const SNAPSHOTS_COL = LEAGUE_DOC.collection("snapshots");
  // Permanent, immutable record written when each team confirms their match.
  const CONFIRMED_COL = LEAGUE_DOC.collection("confirmedScores");

  const rosterNames = () => ALL_PLAYERS.map(p => p.name);

  async function createSnapshot(label, auto = false) {
    const id = new Date().toISOString().replace(/[:.]/g, "-") + (auto ? "-" + Math.random().toString(36).slice(2, 6) : "");
    const weeksCovered = Object.keys(league.results || {}).filter(w => Object.keys(league.results[w] || {}).length > 0).length;
    // Convert Set → Array so JSON.stringify preserves it
    const serializable = { ...league, cancelledWeeks: [...(league.cancelledWeeks || [])], _roster: rosterNames() };
    const data = JSON.stringify(serializable);
    const createdAt = new Date().toLocaleString("en-US");
    // Firestore hard-caps documents at 1 MiB; warn well before we'd hit it.
    if (data.length > 900000) {
      console.warn(`Snapshot is ${(data.length / 1048576).toFixed(2)} MiB — approaching Firestore's 1 MiB per-document limit; snapshots may soon fail to save.`);
    }
    try {
      await SNAPSHOTS_COL.doc(id).set({
        createdAt, label: label || "", weeksCovered, data,
        ...(auto ? { auto: true } : {}),
      });
      // Lightweight index (id → metadata only) so list/prune never download blobs.
      await SNAPSHOTS_COL.doc("_index").set(
        { [id]: { auto: !!auto, createdAt, label: label || "", weeksCovered } },
        { merge: true }
      );
      if (auto) pruneAutoSnapshots();
      return true;
    } catch(e) {
      console.warn("snapshot error:", e);
      return false;
    }
  }

  // Keep only the most recent N auto-backups. Reads the small index doc
  // (one lightweight read) instead of downloading every snapshot blob.
  async function pruneAutoSnapshots(keep = 30) {
    try {
      const idxRef = SNAPSHOTS_COL.doc("_index");
      const idxSnap = await idxRef.get();
      const idx = idxSnap.exists ? (idxSnap.data() || {}) : {};
      const autoIds = Object.keys(idx).filter(id => idx[id]?.auto).sort((a, b) => b.localeCompare(a));
      const excess = autoIds.slice(keep);
      if (!excess.length) return;
      const batch = db.batch();
      excess.forEach(id => batch.delete(SNAPSHOTS_COL.doc(id)));
      const nextIdx = { ...idx };
      excess.forEach(id => { delete nextIdx[id]; });
      batch.set(idxRef, nextIdx); // rewrite trimmed index (tiny doc)
      await batch.commit();
    } catch(e) { console.warn("pruneAutoSnapshots error:", e); }
  }

  async function listSnapshots() {
    try {
      // From the index: an unordered limit() returns the OLDEST, so once there were
      // more than 20 the recent backups never showed up here.
      const idx = (await SNAPSHOTS_COL.doc("_index").get()).data() || {};
      const recent = Object.keys(idx).sort((a, b) => b.localeCompare(a)).slice(0, 10);
      if (recent.length) return recent.map(id => ({ id, ...idx[id] }));
      const snap = await SNAPSHOTS_COL.limit(20).get();
      return snap.docs
        .filter(d => d.id !== "_index")
        .map(d => ({ id: d.id, ...d.data(), data: undefined }))
        .sort((a, b) => b.id.localeCompare(a.id))
        .slice(0, 10);
    } catch(e) {
      console.warn("listSnapshots error:", e);
      return [];
    }
  }

  async function restoreSnapshot(id) {
    if (!assertWritable("restore a snapshot")) return;
    try {
      const doc = await SNAPSHOTS_COL.doc(id).get();
      if (!doc.exists) return false;
      const restored = JSON.parse(doc.data().data);
      // So a restore can itself be undone.
      if (!await createSnapshot("Auto-backup — before restoring a snapshot", true)) return false;

      restoring.current = true;
      const flatScores = (arr) => Array.isArray(arr) ? { p0: arr[0]||[], p1: arr[1]||[] } : arr;
      const keep = new Map();
      for (const [week, matches] of Object.entries(restored.results || {})) {
        for (const [mk, rec] of Object.entries(matches || {})) {
          if (!rec) continue;
          keep.set(`${week}_${mk}`, {
            ...rec,
            t1scores: flatScores(rec.t1scores),
            t2scores: flatScores(rec.t2scores),
            week: parseInt(week),
            matchKey: mk,
          });
        }
      }

      // One batch, so it all lands or none of it does. Losing signal halfway used to
      // leave the season's scores deleted and only partly put back.
      const batch = db.batch();
      const existing = await WEEK_SCORES_COL.get({ source: "server" });
      existing.docs.forEach(d => { if (!keep.has(d.id)) batch.delete(WEEK_SCORES_COL.doc(d.id)); });
      keep.forEach((rec, docId) => batch.set(WEEK_SCORES_COL.doc(docId), rec));
      const payload = restorePayload(restored, rosterNames());
      batch.set(LEAGUE_DOC, payload, { mergeFields: Object.keys(payload) });
      await batch.commit();

      // All writes done — reload the page for a clean state
      window.location.reload();
      return true;
    } catch(e) {
      console.warn("restoreSnapshot error:", e);
      restoring.current = false;
      loadFromFirebase(); // catch up on anything skipped
      return false;
    }
  }

  // Live subscription — reads once, then pushes only incremental changes as new
  // confirmed records arrive. Keeps the Verify tab current without re-reading the
  // whole (season-long, growing) collection each time.
  function subscribeConfirmedScores(cb) {
    return CONFIRMED_COL.onSnapshot(
      snap => cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
      err => { console.warn("confirmedScores subscribe error:", err); cb([]); }
    );
  }

  // Restore a match's live scores from an immutable confirmed record.
  async function restoreConfirmedRecord(rec) {
    if (!assertWritable("restore a score")) return;
    if (!rec) return false;
    const unflat = (s) => Array.isArray(s) ? s : (s ? [s.p0 || [], s.p1 || []] : [[], []]);
    const toSave = {
      t1scores: unflat(rec.t1scores),
      t2scores: unflat(rec.t2scores),
      t1types: rec.t1types || ["normal", "normal"],
      t2types: rec.t2types || ["normal", "normal"],
      ...(rec.hcpSnapshot ? { hcpSnapshot: rec.hcpSnapshot } : {}),
    };
    await saveMatchDoc(toSave, rec.week, rec.tlow, rec.thigh);
    return true;
  }

  async function confirmMatch(week, mk, tid){
    if (!assertWritable("confirm a match")) return;
    // Confirm what's on screen, not the copy from before the last few taps.
    let existing = league.results[week]?.[mk] || {};
    if (matchDirty.current && mk === currentMk) {
      const saved = await saveMatch(match);
      if (!saved) return; // the error is already showing
      existing = { ...existing, ...saved };
    }
    const confirmations = {
      ...(existing.confirmations || {}),
      [tid]: {
        confirmedBy: userName || `T${tid}`,
        confirmedAt: new Date().toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit"}),
      },
    };
    const parts = mk.split("-");
    const tlow = parseInt(parts[1]), thigh = parseInt(parts[2]);
    const bothConfirmed = !!(confirmations[tlow] && confirmations[thigh]);
    const docId = `${week}_${mk}`;
    const flatScores = (arr) => Array.isArray(arr) ? { p0: arr[0]||[], p1: arr[1]||[] } : arr;
    try {
      await WEEK_SCORES_COL.doc(docId).set(
        { ...existing, t1scores: flatScores(existing.t1scores), t2scores: flatScores(existing.t2scores), week, matchKey: mk, confirmations, locked: bothConfirmed },
        { merge: false }
      );
      // Failsafe: permanent immutable copy of the scores as this team confirmed
      // them. Isolated so a failure here can never block the confirmation itself.
      try {
        const recId = `${week}_${mk}_${tid}_${Date.now().toString(36)}`;
        await CONFIRMED_COL.doc(recId).set({
          week, matchKey: mk, tid, tlow, thigh,
          confirmedBy: userName || `T${tid}`,
          confirmedAt: new Date().toISOString(),
          t1scores: flatScores(existing.t1scores),
          t2scores: flatScores(existing.t2scores),
          t1types: existing.t1types || null,
          t2types: existing.t2types || null,
          hcpSnapshot: existing.hcpSnapshot || null,
        });
      } catch(e) { console.warn("confirmedScores write error:", e); }
      setLeague(prev => ({
        ...prev,
        results: {
          ...prev.results,
          [week]: {
            ...(prev.results[week]||{}),
            [mk]: normalizeMatch({ ...existing, confirmations, locked: bothConfirmed }),
          },
        },
      }));
    } catch(e) {
      console.warn("confirmMatch error:", e);
    }
  }

  async function unlockMatch(week, mk){
    if (!assertWritable("unlock a match")) return;
    const docId = `${week}_${mk}`;
    try {
      await WEEK_SCORES_COL.doc(docId).set({ locked: false, confirmations: {} }, { merge: true });
      const existing = league.results[week]?.[mk] || {};
      setLeague(prev => ({
        ...prev,
        results: {
          ...prev.results,
          [week]: {
            ...(prev.results[week]||{}),
            [mk]: normalizeMatch({ ...existing, locked: false, confirmations: {} }),
          },
        },
      }));
    } catch(e) {
      console.warn("unlockMatch error:", e);
    }
  }

  // Reload match when week/team/league changes
  const prevWeekTeam = useRef({week:null,team:null,opp:null});
  useEffect(()=>{
    const selDynPairs = selWeek===PLAYOFF_START_WEEK ? knockdownPairs
                    : selWeek===PLAYOFF_START_WEEK+1 ? qfPairs
                    : selWeek===PLAYOFF_START_WEEK+2 ? (sfPairs||null)
                    : selWeek===PLAYOFF_START_WEEK+3 ? (finalPairs?[finalPairs.championship,finalPairs.thirdPlace]:null)
                    : null;
    const opp=getOpponent(selTeam,selWeek,selDynPairs);
    const prev = prevWeekTeam.current;
    const switched = prev.week !== selWeek || prev.team !== selTeam || prev.opp !== opp;
    if (switched) {
      // Moving on inside the 5s autosave delay must not drop the last few scores.
      if (matchDirty.current && prev.opp && matchHasScores(match)) saveMatch(match, prev.week, prev.team, prev.opp);
      matchDirty.current = false;
      prevWeekTeam.current = {week:selWeek, team:selTeam, opp};
      if (prev.week !== selWeek || prev.team !== selTeam) setHole(0);
    }
    const [tlow,thigh]=selTeam<opp?[selTeam,opp]:[opp,selTeam];
    const saved=opp ? league.results[selWeek]?.[matchKey(selWeek,tlow,thigh)] : null;
    const display = !saved ? initMatch() : selTeam===tlow ? {...initMatch(),...saved} : {
      ...initMatch(),...saved,
      t1scores: saved.t2scores || initMatch().t1scores,
      t1types:  saved.t2types  || ["normal","normal"],
      t2scores: saved.t1scores || initMatch().t2scores,
      t2types:  saved.t1types  || ["normal","normal"],
    };
    // Other matches' scores land here too; nothing to do unless this one moved.
    if (!switched && same(display, matchBase.current)) return;
    const base = matchBase.current;
    matchBase.current = display;
    if (matchDirty.current) setMatch(mine => mergeMatch(base, mine, display));
    else setMatch(display);
  },[selWeek,selTeam,league.results,setupVersion]);

  const selDynPairs = selWeek===PLAYOFF_START_WEEK ? knockdownPairs
                    : selWeek===PLAYOFF_START_WEEK+1 ? qfPairs
                    : selWeek===PLAYOFF_START_WEEK+2 ? (sfPairs||null)
                    : selWeek===PLAYOFF_START_WEEK+3 ? (finalPairs?[finalPairs.championship,finalPairs.thirdPlace]:null)
                    : null;
  const opp=getOpponent(selTeam,selWeek,selDynPairs);
  const t1id=selTeam, t2id=opp||0;


  async function saveMatch(m, week = selWeek, team = t1id, other = t2id){
    if(!team||!other) return null;
    const edits = matchEdits.current;
    const[tlow,thigh]=team<other?[team,other]:[other,team];
    const hcpSnapshot = {
      [tlow]: [0,1].map(pi => getEffectiveHcp(tlow, pi, week, league.results, league.handicaps, league.hcpOverrides||{}, league.cancelledWeeks)),
      [thigh]: [0,1].map(pi => getEffectiveHcp(thigh, pi, week, league.results, league.handicaps, league.hcpOverrides||{}, league.cancelledWeeks)),
    };
    // Unrounded alongside the rounded snapshot, so low/high pairings compare
    // precisely instead of letting 6.4 and 6.6 both round to 6 and fall back to
    // roster order. Only new records carry it; older ones keep the rounded path.
    const hcpSnapshotRaw = {
      [tlow]: [0,1].map(pi => getEffectiveHcpRaw(tlow, pi, week, league.results, league.handicaps, league.hcpOverrides||{}, league.cancelledWeeks)),
      [thigh]: [0,1].map(pi => getEffectiveHcpRaw(thigh, pi, week, league.results, league.handicaps, league.hcpOverrides||{}, league.cancelledWeeks)),
    };
    const toSave = team===tlow
      ? {...m, hcpSnapshot, hcpSnapshotRaw}
      : {...m, hcpSnapshot, hcpSnapshotRaw, t1scores:m.t2scores, t1types:m.t2types, t2scores:m.t1scores, t2types:m.t1types};
    if (!await saveMatchDoc(toSave, week, tlow, thigh)) return null; // stays dirty, so the edits aren't lost
    // Typing during the save stays dirty and goes out with the next one.
    if (edits === matchEdits.current) matchDirty.current = false;
    setScanMsg("✓ Saved");
    setTimeout(()=>setScanMsg(""),2000);
    return toSave;
  }

  // Autosave 5s after the last edit made on this phone. Scores merged in from other
  // phones change `match` too, but must not restart the clock or a busy match
  // would never save. The ref makes the timer save the match as it is by then.
  const autoSaveTimer = useRef(null);
  const autoSaveFor = useRef(0); // the edit count the current timer is for
  const saveLatest = useRef(null);
  saveLatest.current = () => saveMatch(match);
  const matchHasScores = (m) => m && (
    (m.t1scores||[]).some(arr=>(arr||[]).some(v=>v>0)) ||
    (m.t2scores||[]).some(arr=>(arr||[]).some(v=>v>0))
  );
  useEffect(()=>{
    if(!t1id||!t2id) return;
    if(!matchHasScores(match)) return;
    if(!matchDirty.current || autoSaveFor.current === matchEdits.current) return;
    autoSaveFor.current = matchEdits.current;
    clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(()=>{ if(matchDirty.current) saveLatest.current(); }, 5000);
  },[match]);
  useEffect(()=>()=>clearTimeout(autoSaveTimer.current),[]);

  // Week 18 (Knockdown) has no static pairs in SCHEDULE — they're computed
  // dynamically from seeds. Splice them in so the stats engine (which reads
  // schedule[w].pairs) treats W18 as a normal scored week: standings, POY, POW,
  // and the weekly breakdown all count through the knockdown.
  const scheduleWithKnockdown = React.useMemo(() => ({
    ...SCHEDULE,
    [PLAYOFF_START_WEEK]: { ...SCHEDULE[PLAYOFF_START_WEEK], pairs: knockdownPairs },
  }), [knockdownPairs]);
  // Full schedule incl. the dynamic playoff pairings — used by the Handicap screen
  // so the QF/SF/Final rounds resolve opponents and show each round's handicap.
  const handicapSchedule = React.useMemo(() => ({
    ...scheduleWithKnockdown,
    19: { ...(SCHEDULE[19] || {}), pairs: qfPairs || [] },
    20: { ...(SCHEDULE[20] || {}), pairs: sfPairs || [] },
    21: { ...(SCHEDULE[21] || {}), pairs: finalPairs ? [finalPairs.championship, finalPairs.thirdPlace] : [] },
  }), [scheduleWithKnockdown, qfPairs, sfPairs, finalPairs]);
  const {teamStats,potyList,weeklyPoty,cancelledWeeks}=calcLeagueStats(league.results,league.handicaps,league.cancelledWeeks,PLAYOFF_START_WEEK,scheduleWithKnockdown,undefined,undefined,league.loHiOverrides);
  const teamStandings=rankStandings(teamStats,{results:league.results,handicaps:league.handicaps,seedOverrides:league.seedOverrides});
  const weeklyTeamPts=calcWeeklyTeamPts(league.results,league.handicaps,league.cancelledWeeks,PLAYOFF_START_WEEK,scheduleWithKnockdown,league.loHiOverrides);

  // Standings movement (settled): places gained/lost between the two most
  // recent fully-scored regular-season weeks. + = up, - = down, 0 = no change.
  const standingsMovement = useMemo(() => {
    const rankAt = (maxW) => {
      const { teamStats } = calcLeagueStats(league.results, league.handicaps, league.cancelledWeeks, maxW, scheduleWithKnockdown, undefined, undefined, league.loHiOverrides);
      const rank = {};
      rankStandings(teamStats, { results: league.results, handicaps: league.handicaps, seedOverrides: league.seedOverrides })
        .forEach((s, i) => { rank[s.id] = i + 1; });
      return rank;
    };
    const completed = [];
    for (let w = 1; w <= PLAYOFF_START_WEEK; w++) {
      const pairs = scheduleWithKnockdown[w]?.pairs || [];
      if (pairs.length === 0 || league.cancelledWeeks?.has(w)) continue;
      const allDone = pairs.every(([a, b]) => isMatchComplete(league.results[w]?.[matchKey(w, Math.min(a, b), Math.max(a, b))]));
      if (allDone) completed.push(w);
    }
    if (completed.length < 2) return { movement: {}, throughWeek: null };
    const cur = rankAt(completed[completed.length - 1]);
    const prev = rankAt(completed[completed.length - 2]);
    const movement = {};
    for (const id of Object.keys(cur)) movement[id] = prev[id] - cur[id];
    return { movement, throughWeek: completed[completed.length - 1] };
  }, [league.results, league.handicaps, league.cancelledWeeks, league.loHiOverrides, league.seedOverrides, scheduleWithKnockdown]);

  const weekBonus=calcWeekBonus(selWeek,league.results,league.handicaps);

  // Determine which team the signed-in user belongs to via their contact email
  const currentUserEmail = auth.currentUser?.email?.toLowerCase() || "";
  const currentUserTid = useMemo(() => {
    if (!currentUserEmail) return null;
    for (const [key, c] of Object.entries(league.contacts || {})) {
      if (c?.email?.toLowerCase() === currentUserEmail) return parseInt(key.split("-")[0]);
    }
    return null;
  }, [currentUserEmail, league.contacts]);

  // Default the Scoring/Entry team to the signed-in member once known.
  // Email match is authoritative and locks the default; the Schedule's saved
  // team is a non-locking fallback for members whose email isn't set. Runs
  // once — after that the user can switch teams freely with no interference.
  const didDefaultTeam = useRef(false);
  useEffect(() => {
    if (didDefaultTeam.current) return;
    if (currentUserTid) {
      didDefaultTeam.current = true;
      setTeam(currentUserTid);
      setEntryTeam(currentUserTid);
    } else {
      const saved = parseInt(localStorage.getItem("pvgc_my_team") || "", 10);
      if (saved >= 1 && saved <= 18) { setTeam(saved); setEntryTeam(saved); }
    }
  }, [currentUserTid]);

  const canEditCurrentMatch = isAdmin || (currentUserTid != null && (currentUserTid === t1id || currentUserTid === t2id));
  const setMatchUser = (fn) => {
    if (!canEditCurrentMatch) return;
    matchDirty.current = true;
    matchEdits.current++;
    setMatch(fn);
  };

  // ── Getting around ──────────────────────────────────────────────────────
  const [liveTv, setLiveTv] = useState(false);
  const fullScreen = isFullScreen(screen, { playMode, liveTv });
  function go(next) {
    if (next === "players") setSelPlayer(null);
    setScreen(next);
    window.scrollTo(0, 0);
  }

  // Your team: from your sign-in email when it's on the roster, otherwise the
  // team you picked on this phone (asked once on the home screen).
  const [pickedTeam, setPickedTeam] = useState(() => {
    const t = parseInt(localStorage.getItem("pvgc_my_team") || "", 10);
    return t >= 1 && t <= 18 ? t : null;
  });
  const [askTeam, setAskTeam] = useState(false);
  const myTid = askTeam ? null : (currentUserTid || pickedTeam);
  function pickMyTeam(t) {
    if (t == null) { setAskTeam(true); return; }
    localStorage.setItem("pvgc_my_team", String(t));
    setPickedTeam(t); setAskTeam(false); setTeam(t); setEntryTeam(t);
  }
  const myFirstName = useMemo(() => {
    for (const [key, c] of Object.entries(league.contacts || {})) {
      if (!currentUserEmail || c?.email?.toLowerCase() !== currentUserEmail) continue;
      const [t, pi] = key.split("-").map(Number);
      if (t !== myTid) continue;
      const full = pi === 0 ? TEAMS[t]?.p1 : TEAMS[t]?.p2;
      return (full || "").split(" ")[0] || null;
    }
    return null;
  }, [league.contacts, currentUserEmail, myTid]);

  // Current match doc (for confirm/lock)
  const [cTlow,cThigh] = t1id && t2id ? (t1id<t2id?[t1id,t2id]:[t2id,t1id]) : [0,0];
  const currentMk = cTlow && cThigh ? matchKey(selWeek,cTlow,cThigh) : null;

  return(
    <div style={{minHeight:"100vh",background:BG,fontFamily:FB,color:CREAM,paddingBottom:fullScreen?"20px":"calc(84px + env(safe-area-inset-bottom))",
      backgroundImage:"radial-gradient(ellipse at 30% 0%,#dfe8d4 0%,transparent 50%),radial-gradient(ellipse at 70% 100%,#e8e0cc 0%,transparent 50%)"}}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=DM+Mono:wght@300;400;500&display=swap');
        *{box-sizing:border-box;}
        input[type=number]::-webkit-inner-spin-button,input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;}
        input[type=number]{-moz-appearance:textfield;}
        select{-webkit-appearance:none;-moz-appearance:none;}
        ::-webkit-scrollbar{width:4px;height:4px;}
        ::-webkit-scrollbar-thumb{background:#2a3a1a;border-radius:2px;}
        button:hover{opacity:0.85;}
      `}</style>

      {fbStatus==="connecting"&&(
        <div style={{background:"#fffbe6",borderBottom:"2px solid #f0c040",padding:"10px 18px",
          fontSize:"13px",color:"#7a5a00",display:"flex",alignItems:"center",gap:"8px"}}>
          <span>⏳</span> Connecting to database…
        </div>
      )}
      {(fbStatus.startsWith("error")||fbStatus.startsWith("save-error"))&&(
        <div style={{background:"#fff0f0",borderBottom:"2px solid #e04040",padding:"10px 18px",
          fontSize:"13px",color:"#900",display:"flex",alignItems:"center",gap:"8px",flexWrap:"wrap"}}>
          <span>⚠️</span>
          <span><strong>Database error:</strong></span>
          <span style={{fontSize:"11px"}}>{fbStatus}</span>
        </div>
      )}
      <Banner banner={league?.banner} />

      {isDraftSeason(seasonYear) && (
        <div style={{
          position:"sticky", top:0, zIndex:40, background:"#8a2f0a", color:"#fff",
          padding:"7px 14px", fontSize:"12.5px", fontWeight:700, textAlign:"center",
          letterSpacing:"0.04em", borderBottom:"2px solid #5e1f06",
        }}>
          ⚠ {seasonYear} DRAFT — schedule not final, tee times not set. Admin preview only.
        </div>
      )}

      {!fullScreen && (
      <div style={{position:"sticky",top:0,zIndex:20,background:"#ffffff",borderBottom:`1px solid ${GOLD}33`,
        boxShadow:"0 2px 8px rgba(26,61,36,0.08)"}}>
        {/* One slim row: the league and the season. The seventeen tabs that used
            to wrap onto three rows here now live in the bar along the bottom. */}
        <div style={{maxWidth:"900px",margin:"0 auto",padding:"10px 16px",display:"flex",alignItems:"center",justifyContent:"space-between",gap:"10px"}}>
          <div style={{minWidth:0}}>
            <div style={{fontFamily:FD,fontSize:"21px",color:"#0f2a14",fontWeight:700,lineHeight:1.1}}>PVGC {seasonYear}</div>
            {isAdmin && <div style={{fontSize:"11px",color:"#3a5a3a",letterSpacing:"0.06em"}}>{LEAGUE_DOC_ID}</div>}
          </div>
          <select
            value={seasonYear}
            aria-label="Season"
            onChange={(e)=>changeSeason(parseInt(e.target.value, 10))}
            style={{
              background:"rgba(255,255,255,0.95)", border:`1px solid ${GOLD}44`,
              borderRadius:"8px", color:"#0f2a14", fontFamily:FB, fontSize:"14px",
              padding:"6px 8px", cursor:"pointer", outline:"none"
            }}>
            {availableSeasons(isAdmin).map((y)=><option key={y} value={y}>{y}{isDraftSeason(y)?" (draft)":""}</option>)}
          </select>
        </div>
        {sectionOf(screen)==="more" && screen!=="more"
          ? <BackToMore onGo={go} />
          : <SectionTabs screen={screen} onGo={go} isAdmin={isAdmin} recapEnabled={!!league.recapEnabled} />}
      </div>
      )}

      {screen==="home"&&(
        <HomeScreen
          tid={myTid}
          firstName={myFirstName}
          teams={TEAMS}
          schedule={SCHEDULE}
          getTeeTimes={getTeeTimes}
          cancelledWeeks={toSet(league.cancelledWeeks)}
          teamStandings={teamStandings}
          weeklyTeamPts={weeklyTeamPts}
          hcpFor={(tid, pi, week) => getEffectiveHcp(tid, pi, week, league.results, league.handicaps, league.hcpOverrides || {}, league.cancelledWeeks)}
          champions={CHAMPIONS}
          seasonYear={seasonYear}
          opener={seasonOpener(seasonYear + 1)}
          onScore={(week) => { setTeam(myTid); setEntryTeam(myTid); setWeek(week); go("scoring"); }}
          onPickTeam={currentUserTid ? null : pickMyTeam}
          onOpen={go}
        />
      )}

      {screen==="more"&&(
        <MoreMenu onGo={go} isAdmin={isAdmin} recapEnabled={!!league.recapEnabled}
          footer={<div style={{fontSize:"12px",color:"#3a5a3a",textAlign:"center",marginTop:"8px"}}>Pickering Valley · 18 teams · Stableford</div>} />
      )}

      {screen==="roster"&&isAdmin&&(
        <ManagePlayersScreen
          setupVersion={setupVersion}
          league={league}
          ready={leagueLoaded}
          saveRoster={saveRoster}
          changeSeason={changeSeason}
        />
      )}

      {screen==="builder"&&isAdmin&&(
        <BuildScheduleScreen
          league={league}
          setup={setup}
          setupVersion={setupVersion}
          ready={leagueLoaded}
          saveSchedule={saveSchedule}
          changeSeason={changeSeason}
          openSchedule={()=>setScreen("schedule")}
        />
      )}

      {/* Remounted when the roster or schedule changes: these screens memoize
          values read from TEAMS and SCHEDULE. */}
      <React.Fragment key={setupVersion}>
      {screen==="schedule"&&(
        <ScheduleScreen
          league={league}
          selWeek={selWeek}
          setWeek={setWeek}
          setTeam={setTeam}
          setScreen={setScreen}
          knockdownPairs={knockdownPairs}
          qfPairs={qfPairs}
          sfPairs={sfPairs}
          finalPairs={finalPairs}
          cancelledWeeks={cancelledWeeks}
          currentUserTid={currentUserTid}
          ready={fbStatus === "loaded"}
          onPlayerClick={(tid, pi) => { setSelPlayer({ tid, pi }); setScreen("players"); }}
          toggleCancelWeek={(w) => {
            const next = { ...league, cancelledWeeks: toSet(league.cancelledWeeks) };
            if (next.cancelledWeeks.has(w)) {
              next.cancelledWeeks.delete(w);
            } else {
              next.cancelledWeeks.add(w);
            }
            saveLeague(next);
          }}
        />
      )}

      {screen==="scoring"&&(()=>{
        return <>
          <ScoringScreen
            playMode={playMode}
            setPlayMode={setPlayMode}
            selWeek={selWeek}
            setWeek={setWeek}
            selTeam={selTeam}
            setTeam={setTeam}
            opp={opp}
            match={match}
            setMatch={setMatchUser}
            hole={hole}
            setHole={setHole}
            t1id={t1id}
            t2id={t2id}
            league={league}
            saveLeague={saveLeague}
            weekBonus={weekBonus}
            cancelledWeeks={cancelledWeeks}
            toggleCancelWeek={(w) => {
              const next = { ...league, cancelledWeeks: toSet(league.cancelledWeeks) };
              if (next.cancelledWeeks.has(w)) next.cancelledWeeks.delete(w);
              else next.cancelledWeeks.add(w);
              saveLeague(next);
            }}
            currentUserTid={currentUserTid}
            isAdmin={isAdmin}
            weeklyTeamPts={weeklyTeamPts}
            confirmMatch={confirmMatch}
            unlockMatch={unlockMatch}
          />
        </>;
      })()}

      {screen==="standings"&&(
        <StandingsScreen
          teamStandings={teamStandings}
          weeklyTeamPts={weeklyTeamPts}
          movement={standingsMovement.movement}
          movementThroughWeek={standingsMovement.throughWeek}
        />
      )}

      {screen==="weekly"&&(
        <WeeklyScreen weeklyTeamPts={weeklyTeamPts} results={league.results} cancelledWeeks={cancelledWeeks} schedule={scheduleWithKnockdown} />
      )}

      {screen==="recap"&&league.recapEnabled&&(
        <RecapScreen league={league} saveLeague={saveLeague} isAdmin={isAdmin} schedule={handicapSchedule} weeklyPoty={weeklyPoty} />
      )}

      {screen==="poty"&&(
        <PotyScreen
          potyTab={potyTab}
          setPotyTab={setPotyTab}
          potyList={potyList}
          weeklyPoty={weeklyPoty}
          cancelledWeeks={cancelledWeeks}
          onPlayerClick={(tid, pi) => { setSelPlayer({ tid, pi }); setScreen("players"); }}
        />
      )}

      {screen==="entry"&&(
        <EntryTab
          league={league} saveLeague={saveLeague} saveMatchDoc={saveMatchDoc}
          entryWeek={selWeek} setEntryWeek={setWeek}
          entryTeam={entryTeam} setEntryTeam={setEntryTeam}
          entryScores={entryScores} setEntryScores={setEntryScores}
          entrySaved={entrySaved} setEntrySaved={setEntrySaved}
          knockdownPairs={knockdownPairs} qfPairs={qfPairs}
          sfPairs={sfPairs} finalPairs={finalPairs}
          cancelledWeeks={cancelledWeeks}
          toggleCancelWeek={(w) => {
            const next = { ...league, cancelledWeeks: toSet(league.cancelledWeeks) };
            if (next.cancelledWeeks.has(w)) {
              next.cancelledWeeks.delete(w);
            } else {
              next.cancelledWeeks.add(w);
            }
            saveLeague(next);
          }}
        />
      )}

      {screen==="hcp"&&(
        <HandicapScreen
          league={league}
          saveLeague={saveLeague}
          isAdmin={isAdmin}
          schedule={handicapSchedule}
        />
      )}

      {screen==="live"&&(
        <LiveScreen
          league={league}
          schedule={handicapSchedule}
          qfSeeds={qfSeeds}
          playoffSeeds={playoffSeeds}
          onExit={()=>setScreen(prevScreenRef.current||"schedule")}
          embedded
          onTvChange={setLiveTv}
        />
      )}

      {screen==="playoffs"&&(
        <PlayoffScreen
          league={league}
          playoffSeeds={playoffSeeds}
          qfSeeds={qfSeeds}
          knockdownPairs={knockdownPairs}
          qfPairs={qfPairs}
          sfPairs={sfPairs}
          finalPairs={finalPairs}
          teamStandings={teamStandings}
        />
      )}

      {screen==="players"&&(
        <PlayerScreen league={league} initialPlayer={selPlayer} isAdmin={isAdmin} saveLeague={saveLeague} schedule={handicapSchedule} />
      )}

      {screen==="contacts"&&(
        <ContactsScreen league={league} saveLeague={saveLeague} isAdmin={isAdmin} />
      )}

      {screen==="champions"&&(
        <ChampionsScreen />
      )}

      {screen==="stats"&&(
        <StatsScreen league={league} />
      )}

      {screen==="rules"&&(
        <RulesScreen rules={rules} saveRules={saveRules} />
      )}

      {screen==="howto"&&(
        <iframe
          src="how-to.html"
          style={{ width:"100%", height:"calc(100vh - 48px)", border:"none" }}
          title="How To"
        />
      )}

      {screen==="verify"&&isAdmin&&(
        <ConfirmedScoresScreen
          league={league}
          subscribeConfirmedScores={subscribeConfirmedScores}
          restoreConfirmedRecord={restoreConfirmedRecord}
        />
      )}

      {screen==="admin"&&(
        <AdminScreen
          league={league}
          knockdownPairs={knockdownPairs}
          qfPairs={qfPairs}
          sfPairs={sfPairs}
          finalPairs={finalPairs}
          saveLeague={saveLeague}
          unlockMatch={unlockMatch}
          clearMatch={clearMatch}
          clearSeason={clearSeason}
          isAdmin={isAdmin}
          adminPin={adminPin}
          adminUnlock={adminUnlock}
          adminLock={adminLock}
          saveAdminPin={saveAdminPin}
          teamStandings={teamStandings}
          potyList={potyList}
          createSnapshot={createSnapshot}
          listSnapshots={listSnapshots}
          restoreSnapshot={restoreSnapshot}
          match={match}
          setMatch={setMatchUser}
          activeWeek={selWeek}
          activeTeam={selTeam}
          cancelledWeeks={cancelledWeeks}
          toggleCancelWeek={(w) => {
            const next = { ...league, cancelledWeeks: toSet(league.cancelledWeeks) };
            if (next.cancelledWeeks.has(w)) {
              next.cancelledWeeks.delete(w);
            } else {
              next.cancelledWeeks.add(w);
            }
            saveLeague(next);
          }}
        />
      )}
      </React.Fragment>
      {!fullScreen && <BottomNav screen={screen} onGo={go} />}
    </div>
  );
}


function AppWithAuth() {
  return <AuthGate><App /></AuthGate>;
}

export default AppWithAuth;
