import { useEffect, useMemo, useState } from "react";
import { TEAMS, DEFAULT_HCP, isNewMember } from "../constants/league";
import { G, GO, M, CREAM, GOLD } from "../constants/theme";
import { hasScores, slotKey, teamName, teamsProblem } from "../lib/seasonSetup";
import { field, card, label, Btn, Note, SetupHeader, SeasonHint, SaveBar } from "./setupUi";

// phone/email stay undefined until edited; `from` is the slot the person holds now.
function draftFrom(league) {
  const out = {};
  for (const tid of Object.keys(TEAMS).map(Number)) {
    const t = TEAMS[tid];
    out[tid] = {
      name: t.name,
      players: [t.p1, t.p2].map((name, pi) => ({
        name, hcp: league.handicaps?.[tid]?.[pi] ?? DEFAULT_HCP[tid][pi], isNew: isNewMember(tid, pi), from: slotKey(tid, pi),
      })),
    };
  }
  return out;
}

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ManagePlayersScreen({ league, ready, setupVersion, saveRoster, changeSeason }) {
  const [draft, setDraft] = useState(() => draftFrom(league));
  const [open, setOpen] = useState(null); // "tid-pi"
  const [grantAccess, setGrantAccess] = useState(true);
  const [status, setStatus] = useState(null); // {tone, text}
  const [saving, setSaving] = useState(false);

  const base = useMemo(() => draftFrom(league), [league.handicaps, setupVersion]);
  // Contacts are looked up by `from`, so a roster saved elsewhere makes this draft stale.
  useEffect(() => { setDraft(draftFrom(league)); setOpen(null); }, [setupVersion, ready]);

  const inSeason = hasScores(league.results);
  const locked = !ready || league.locked;
  const contacts = league.contacts || {};
  const shown = (p, k) => (p[k] !== undefined ? p[k] : (p.from && contacts[p.from]?.[k]) || "");

  const changed = (tid, pi) => {
    const a = draft[tid].players[pi], b = base[tid].players[pi];
    return a.name !== b.name || a.hcp !== b.hcp || a.isNew !== b.isNew || a.from !== b.from
      || ["phone", "email"].some((k) => a[k] !== undefined && a[k] !== (contacts[a.from]?.[k] || ""));
  };
  const slots = Object.keys(draft).map(Number).flatMap((tid) => [0, 1].map((pi) => ({ tid, pi, p: draft[tid].players[pi] })));
  const changes = slots.filter(({ tid, pi }) => changed(tid, pi)).length;
  const badEmail = slots.find(({ p }) => p.email && !EMAIL_OK.test(p.email.trim()));
  const problem = teamsProblem(draft) || (badEmail && `${badEmail.p.name}'s email doesn't look right`);

  // Emails entered here that aren't on the sign-in list. An empty list means open to all.
  const allowed = (league.allowedEmails || []).map((e) => e.toLowerCase());
  const newEmails = allowed.length
    ? [...new Set(slots.map(({ p }) => p.email?.trim()).filter((e) => e && !allowed.includes(e.toLowerCase())))] : [];

  function update(fn) {
    setStatus(null);
    setDraft((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      fn(next);
      // Team names follow the players' last names.
      for (const tid of Object.keys(next)) {
        const now = next[tid].players.map((p) => p.name), was = prev[tid].players.map((p) => p.name);
        if (now[0] !== was[0] || now[1] !== was[1]) next[tid].name = teamName(...now);
      }
      return next;
    });
  }
  const edit = (tid, pi, patch) => update((d) => Object.assign(d[tid].players[pi], patch));
  const swap = (tid, pi, to) => {
    const [t2, p2] = to.split("-").map(Number);
    update((d) => { [d[tid].players[pi], d[t2].players[p2]] = [d[t2].players[p2], d[tid].players[pi]]; });
    setOpen(to);
  };

  async function save() {
    setSaving(true);
    try {
      await saveRoster(draft, grantAccess ? newEmails : []);
      setOpen(null);
      setDraft((d) => {
        const next = JSON.parse(JSON.stringify(d));
        for (const t of Object.keys(next)) next[t].players.forEach((p, pi) => { p.from = slotKey(t, pi); p.name = p.name.trim(); delete p.phone; delete p.email; });
        return next;
      });
      setStatus({ tone: "ok", text: "Saved. Everyone's app now shows the new roster." });
    } catch (e) {
      setStatus({ tone: "error", text: `Not saved: ${e.message || e.code}. Your changes are still here.` });
    }
    setSaving(false);
  }

  return (
    <div style={{ maxWidth: "640px", margin: "0 auto", padding: "20px 14px 0" }}>
      <SetupHeader title="Manage Players">Tap a player to edit, move or replace them. Subs are on the Subs tab.</SetupHeader>
      <SeasonHint changeSeason={changeSeason} />
      {!ready && <Note>Loading the roster…</Note>}
      {league.locked && <Note tone="warn">This season is archived, so the roster can't be changed.</Note>}
      {inSeason && !league.locked && (
        <Note tone="warn">
          This season has scores, so players can't be moved or replaced: their rounds belong to the team slot. You can still
          fix names and contact details. If these are only test scores, clear them with Admin → Reset Season.
        </Note>
      )}
      {status && <Note tone={status.tone}>{status.text}</Note>}

      {Object.keys(draft).map(Number).map((tid) => (
        <section key={tid} style={{ ...card, padding: "12px 14px" }}>
          <h2 style={{ fontSize: "13px", fontWeight: 700, color: GOLD, margin: "0 0 4px" }}>Team {tid} · {draft[tid].name}</h2>
          {draft[tid].players.map((p, pi) => {
            const key = slotKey(tid, pi), isOpen = open === key, id = `pl-${key}`;
            const missing = ["phone", "email"].filter((k) => !shown(p, k));
            return (
              <div key={pi} style={{ borderTop: pi ? "1px solid rgba(26,61,36,0.1)" : "none" }}>
                <button type="button" disabled={locked} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : key)} style={{
                  width: "100%", minHeight: "48px", display: "flex", alignItems: "center", gap: "10px", padding: "6px 0",
                  background: "none", border: "none", fontFamily: "inherit", textAlign: "left", cursor: locked ? "default" : "pointer", color: CREAM,
                }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: "16px", fontWeight: 600 }}>{p.name || "New player"}</span>
                    {changed(tid, pi) && <span style={{ fontSize: "12px", color: G, fontWeight: 700, marginLeft: "8px" }}>edited</span>}
                    <span style={{ display: "block", fontSize: "13px", color: missing.length ? GO : M }}>
                      {p.isNew ? "New member · " : ""}{missing.length ? `No ${missing.join(" or ")}` : shown(p, "phone")}
                    </span>
                  </span>
                  <span style={{ fontSize: "14px", color: M }}>HCP {Number.isFinite(p.hcp) ? p.hcp : "–"}</span>
                  <span aria-hidden="true" style={{ color: M }}>{isOpen ? "▴" : "▾"}</span>
                </button>
                {isOpen && !locked && (
                  <div style={{ display: "grid", gap: "11px", padding: "4px 0 14px" }}>
                    <div><label style={label} htmlFor={id + "n"}>Name</label>
                      <input id={id + "n"} style={field} value={p.name} autoComplete="off" onChange={(e) => edit(tid, pi, { name: e.target.value })} /></div>
                    <div><label style={label} htmlFor={id + "p"}>Phone</label>
                      <input id={id + "p"} style={field} type="tel" autoComplete="off" value={shown(p, "phone")} onChange={(e) => edit(tid, pi, { phone: e.target.value })} /></div>
                    <div><label style={label} htmlFor={id + "e"}>Email</label>
                      <input id={id + "e"} style={field} type="email" autoComplete="off" autoCapitalize="none" value={shown(p, "email")} onChange={(e) => edit(tid, pi, { email: e.target.value })} /></div>
                    {!inSeason && <>
                      <div style={{ display: "flex", gap: "14px", alignItems: "flex-end" }}>
                        <div style={{ width: "130px" }}><label style={label} htmlFor={id + "h"}>Starting handicap</label>
                          <input id={id + "h"} style={field} type="text" inputMode="text" value={p.hcpText ?? (Number.isFinite(p.hcp) ? p.hcp : "")}
                            onChange={(e) => { const v = e.target.value.trim(); edit(tid, pi, { hcpText: v, hcp: /^-?\d{1,2}$/.test(v) ? parseInt(v, 10) : null }); }} /></div>
                        <label style={{ display: "flex", alignItems: "center", gap: "8px", minHeight: "44px", fontSize: "15px" }}>
                          <input type="checkbox" checked={p.isNew} style={{ width: "20px", height: "20px", accentColor: G }}
                            onChange={(e) => edit(tid, pi, { isNew: e.target.checked })} /> New member
                        </label>
                      </div>
                      {p.isNew && <div style={{ fontSize: "13px", color: M, lineHeight: 1.45 }}>New members play week 1 off 0, then 60% of their average with no cap.</div>}
                      <div><label style={label} htmlFor={id + "s"}>Swap places with</label>
                        <select id={id + "s"} style={field} value="" onChange={(e) => swap(tid, pi, e.target.value)}>
                          <option value="">Choose a player…</option>
                          {slots.filter((s) => s.tid !== tid).map((s) => <option key={slotKey(s.tid, s.pi)} value={slotKey(s.tid, s.pi)}>{s.p.name || "New player"} (Team {s.tid})</option>)}
                        </select></div>
                      <Btn kind="danger" onClick={() => edit(tid, pi, { name: "", phone: "", email: "", hcp: 0, hcpText: undefined, isNew: true, from: null })}>
                        Replace with a new player
                      </Btn>
                    </>}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ))}

      {changes > 0 && !locked && (
        <SaveBar>
          <div style={{ flex: "1 1 100%", fontSize: "14px", color: problem ? "#9a4a00" : CREAM }}>
            {problem || `${changes} player${changes === 1 ? "" : "s"} changed`}
          </div>
          {newEmails.length > 0 && (
            <label style={{ flex: "1 1 100%", display: "flex", gap: "8px", alignItems: "center", fontSize: "14px", minHeight: "36px" }}>
              <input type="checkbox" checked={grantAccess} onChange={(e) => setGrantAccess(e.target.checked)} style={{ width: "20px", height: "20px", accentColor: G, flexShrink: 0 }} />
              <span style={{ overflowWrap: "anywhere" }}>Let {newEmails.join(", ")} sign in to the app</span>
            </label>
          )}
          <Btn kind="solid" disabled={!!problem || saving} onClick={save} style={{ flex: 1 }}>{saving ? "Saving…" : "Save roster"}</Btn>
          <Btn kind="quiet" disabled={saving} onClick={() => { setDraft(draftFrom(league)); setOpen(null); }}>Discard</Btn>
        </SaveBar>
      )}
    </div>
  );
}
