import { useEffect, useMemo, useState } from "react";
import { TEAMS, SCHEDULE_RAW, BASE_TEE_TIMES } from "../constants/league";
import { G, GO, R, M, CREAM, GOLD } from "../constants/theme";
import { scoredWeeks } from "../lib/seasonSetup";
import { buildRandomSchedule, checkSchedule, isWednesday, leagueDates, pairKey, scheduleProblem, REGULAR_WEEKS } from "../lib/scheduleBuilder";
import { field, card, label, Btn, Note, SetupHeader, SeasonHint, SaveBar } from "./setupUi";

const ROUND = { 18: "Knockdown", 19: "Quarterfinals", 20: "Semifinals", 21: "Finals" };
const name = (t) => TEAMS[t]?.name || `Team ${t}`;
// The season is in the title, so dates here leave the year off.
const fmtDate = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
const plural = (n, word, many = word + "s") => `${n} ${n === 1 ? word : many}`;
const list = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);

const currentWeeks = () => SCHEDULE_RAW.map(([week, date, ...pairs]) => ({ week, date, pairs: pairs.filter(Array.isArray) }));

// The Wednesdays the current schedule steps over.
function skippedDates(weeks) {
  const have = new Set(weeks.map((w) => w.date)), out = [];
  const d = new Date(weeks[0].date + "T12:00:00Z"), end = weeks[weeks.length - 1].date;
  for (let iso; (iso = d.toISOString().slice(0, 10)) < end; d.setUTCDate(d.getUTCDate() + 7)) if (!have.has(iso)) out.push(iso);
  return out;
}

function ruleText(r) {
  const on = r.dates.length ? ` on ${list(r.dates.map(fmtDate))}` : " all season";
  if (r.type === "off") return `${name(r.team)} can't play${on}`;
  if (r.type === "apart") return `${name(r.team)} and ${name(r.other)} don't meet${on}`;
  return `${name(r.team)} tee off at ${BASE_TEE_TIMES[r.slot]} or ${r.dir === "before" ? "earlier" : "later"}${on}`;
}

const BLANK = { type: "tee", team: "", other: "", dir: "after", slot: 3, when: "season", dates: [] };

function RuleForm({ dates, onAdd, onCancel }) {
  const [r, setR] = useState(BLANK);
  const set = (patch) => setR((p) => ({ ...p, ...patch }));
  const pickNights = r.type !== "tee" || r.when === "nights";
  const ok = r.team && (r.type !== "apart" || (r.other && r.other !== r.team)) && (!pickNights || r.dates.length);
  const teams = Object.keys(TEAMS).map(Number);
  const teamSelect = (key, text, id) => (
    <div><label style={label} htmlFor={id}>{text}</label>
      <select id={id} style={field} value={r[key]} onChange={(e) => set({ [key]: Number(e.target.value) || "" })}>
        <option value="">Choose a team…</option>
        {teams.map((t) => <option key={t} value={t}>{name(t)}</option>)}
      </select></div>
  );
  return (
    <div style={{ display: "grid", gap: "12px", borderTop: `1px solid ${GOLD}33`, paddingTop: "12px", marginTop: "8px" }}>
      {teamSelect("team", "Team", "rule-team")}
      <div><label style={label} htmlFor="rule-type">Exception</label>
        <select id="rule-type" style={field} value={r.type} onChange={(e) => set({ type: e.target.value })}>
          <option value="tee">Needs a certain tee time</option>
          <option value="off">Can't play on certain nights</option>
          <option value="apart">Shouldn't meet another team on certain nights</option>
        </select></div>
      {r.type === "apart" && teamSelect("other", "Other team", "rule-other")}
      {r.type === "tee" && <>
        <div style={{ display: "flex", gap: "10px" }}>
          <div style={{ flex: 1 }}><label style={label} htmlFor="rule-slot">Tee time</label>
            <select id="rule-slot" style={field} value={r.slot} onChange={(e) => set({ slot: Number(e.target.value) })}>
              {BASE_TEE_TIMES.map((t, i) => <option key={t} value={i}>{t}</option>)}
            </select></div>
          <div style={{ flex: 1 }}><label style={label} htmlFor="rule-dir">or</label>
            <select id="rule-dir" style={field} value={r.dir} onChange={(e) => set({ dir: e.target.value })}>
              <option value="after">later</option><option value="before">earlier</option>
            </select></div>
        </div>
        <div><label style={label} htmlFor="rule-when">When</label>
          <select id="rule-when" style={field} value={r.when} onChange={(e) => set({ when: e.target.value })}>
            <option value="season">All season</option><option value="nights">Certain nights</option>
          </select></div>
      </>}
      {pickNights && (
        <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
          <legend style={label}>Nights</legend>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(88px, 1fr))", gap: "6px" }}>
            {dates.slice(0, REGULAR_WEEKS).map((d) => {
              const on = r.dates.includes(d);
              return <Btn key={d} kind={on ? "solid" : "outline"} aria-pressed={on} style={{ padding: "6px 4px" }}
                onClick={() => set({ dates: on ? r.dates.filter((x) => x !== d) : [...r.dates, d].sort() })}>{fmtDate(d)}</Btn>;
            })}
          </div>
        </fieldset>
      )}
      <div style={{ display: "flex", gap: "8px" }}>
        <Btn kind="solid" disabled={!ok} style={{ flex: 1 }} onClick={() => onAdd({
          id: Date.now().toString(36), type: r.type, team: r.team, dates: pickNights ? r.dates : [],
          ...(r.type === "apart" ? { other: r.other } : {}), ...(r.type === "tee" ? { dir: r.dir, slot: r.slot } : {}),
        })}>Add exception</Btn>
        <Btn kind="quiet" onClick={onCancel}>Cancel</Btn>
      </div>
    </div>
  );
}

export default function BuildScheduleScreen({ league, setup, setupVersion, ready, saveSchedule, changeSeason, openSchedule }) {
  const saved = setup?.schedule;
  const fromSaved = () => {
    const weeks = currentWeeks();
    return { start: saved?.start || weeks[0].date, skip: saved?.skip || skippedDates(weeks), rules: saved?.rules || [], weeks };
  };
  const [s, setS] = useState(fromSaved); // {start, skip, rules, weeks}
  const [dirty, setDirty] = useState(false);
  const [rulesStale, setRulesStale] = useState(false); // exceptions edited since the last build
  const [adding, setAdding] = useState(false);
  const [skipInput, setSkipInput] = useState("");
  const [openWeek, setOpenWeek] = useState(1);
  const [picked, setPicked] = useState(null); // {week, i} first half of a tee-time swap
  const [busy, setBusy] = useState("");
  const [status, setStatus] = useState(null);
  useEffect(() => { setS(fromSaved()); setDirty(false); setRulesStale(false); setPicked(null); }, [setupVersion, ready]);

  const played = useMemo(() => scoredWeeks(league.results), [league.results]);
  const inSeason = played.size > 0;
  const locked = !ready || league.locked;
  const dates = useMemo(() => leagueDates(s.start, s.skip), [s.start, s.skip]);
  const { weeks, issues } = useMemo(() => checkSchedule(s.weeks, s.rules), [s.weeks, s.rules]);
  const datesMoved = dates.length > 0 && dates.some((d, i) => d !== weeks[i]?.date);
  const makeups = weeks.flatMap((w) => w.makeup.map((k) => ({ week: w.week, key: k })));
  const strayNights = [...new Set(s.rules.flatMap((r) => r.dates))].filter((d) => !dates.slice(0, REGULAR_WEEKS).includes(d));
  const invalid = scheduleProblem(weeks);

  const change = (patch) => { setS((p) => ({ ...p, ...patch })); setDirty(true); setStatus(null); if (patch.rules) setRulesStale(true); };

  function build() {
    setBusy("building"); setStatus(null); setPicked(null);
    // Let "Building…" paint first; a hard set of exceptions can take a second or two.
    setTimeout(() => {
      try {
        change({ weeks: buildRandomSchedule({ ...s, seed: Math.floor(Math.random() * 2 ** 32) }).weeks });
        setRulesStale(false);
        setStatus({ tone: "ok", text: "New schedule built. Check it below, then save it." });
      } catch (e) { setStatus({ tone: "error", text: e.message }); }
      setBusy("");
    }, 30);
  }

  function tap(week, i) {
    if (locked || played.has(week)) return;
    if (picked?.week !== week) return setPicked({ week, i });
    if (picked.i !== i) {
      change({ weeks: s.weeks.map((w) => {
        if (w.week !== week) return w;
        const pairs = [...w.pairs]; [pairs[i], pairs[picked.i]] = [pairs[picked.i], pairs[i]];
        return { ...w, pairs };
      }) });
    }
    setPicked(null);
  }

  async function save() {
    setBusy("saving");
    try {
      await saveSchedule({ weeks, rules: s.rules, start: s.start, skip: s.skip });
      setDirty(false);
      setStatus({ tone: "ok", text: "Saved to the Schedule tab." });
    } catch (e) {
      setStatus({ tone: "error", text: `Not saved: ${e.message || e.code}. Your schedule is still here.` });
    }
    setBusy("");
  }

  const issueText = (x) => x.type === "apart"
    ? `Week ${x.week}: ${name(x.team)} plays ${name(x.other)}`
    : `Week ${x.week}: ${name(x.team)} is at ${BASE_TEE_TIMES[x.slot]}`;
  const h2 = { fontSize: "16px", fontWeight: 700, color: CREAM, margin: "0 0 10px" };
  const canBuild = !locked && !inSeason;

  return (
    <div style={{ maxWidth: "640px", margin: "0 auto", padding: "20px 14px 0" }}>
      <SetupHeader title="Build Schedule">Every team plays every other team once. Add exceptions, build, then save.</SetupHeader>
      <SeasonHint changeSeason={changeSeason} />
      {!ready && <Note>Loading the schedule…</Note>}
      {league.locked && <Note tone="warn">This season is archived, so the schedule can't be changed.</Note>}
      {inSeason && !league.locked && (
        <Note tone="warn">
          This season has scores, so it can't be rebuilt: scores are tied to who played whom. You can still swap tee times in
          weeks without scores. If these are only test scores, clear them with Admin → Reset Season.
        </Note>
      )}

      {canBuild && <>
        <section style={card}>
          <h2 style={h2}>Dates</h2>
          <label style={label} htmlFor="start">Opening day</label>
          <input id="start" type="date" style={field} value={s.start} onChange={(e) => change({ start: e.target.value })} />
          {!isWednesday(s.start) && <div style={{ color: R, fontSize: "14px", marginTop: "6px" }}>Opening day needs to be a Wednesday.</div>}
          <div style={{ ...label, marginTop: "14px" }}>Nights off</div>
          {s.skip.map((d) => (
            <div key={d} style={{ display: "flex", alignItems: "center", fontSize: "15px" }}>
              <span style={{ flex: 1 }}>{fmtDate(d)}</span>
              <Btn kind="quiet" aria-label={`Remove ${fmtDate(d)}`} onClick={() => change({ skip: s.skip.filter((x) => x !== d) })}>Remove</Btn>
            </div>
          ))}
          <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
            <input type="date" aria-label="Add a night off" style={field} value={skipInput} onChange={(e) => setSkipInput(e.target.value)} />
            <Btn disabled={!isWednesday(skipInput) || s.skip.includes(skipInput)} onClick={() => { change({ skip: [...s.skip, skipInput].sort() }); setSkipInput(""); }}>Add</Btn>
          </div>
          {skipInput && !isWednesday(skipInput) && <div style={{ color: R, fontSize: "14px", marginTop: "6px" }}>Pick a Wednesday.</div>}
          {dates.length > 0 && <div style={{ fontSize: "14px", color: M, marginTop: "12px", lineHeight: 1.5 }}>
            Regular season {fmtDate(dates[0])} to {fmtDate(dates[16])}. Knockdown {fmtDate(dates[17])}, Finals {fmtDate(dates[20])}.
          </div>}
        </section>

        <section style={card}>
          <h2 style={h2}>Exceptions</h2>
          {!s.rules.length && !adding && <div style={{ fontSize: "14px", color: M, marginBottom: "10px" }}>None yet. The schedule will be fully random.</div>}
          {s.rules.map((r) => (
            <div key={r.id} style={{ display: "flex", alignItems: "center", gap: "8px", borderBottom: "1px solid rgba(26,61,36,0.1)", padding: "4px 0" }}>
              <span style={{ flex: 1, fontSize: "15px", lineHeight: 1.4 }}>{ruleText(r)}</span>
              <Btn kind="quiet" aria-label={`Remove: ${ruleText(r)}`} onClick={() => change({ rules: s.rules.filter((x) => x.id !== r.id) })}>Remove</Btn>
            </div>
          ))}
          {strayNights.length > 0 && <div style={{ fontSize: "14px", color: "#9a4a00", margin: "8px 0" }}>No regular-season match on {list(strayNights.map(fmtDate))}, so exceptions for that date do nothing.</div>}
          {adding
            ? <RuleForm dates={dates} onCancel={() => setAdding(false)} onAdd={(r) => { change({ rules: [...s.rules, r] }); setAdding(false); }} />
            : <Btn style={{ width: "100%", marginTop: "10px" }} disabled={!dates.length} onClick={() => setAdding(true)}>Add an exception</Btn>}
        </section>

        <Btn kind="solid" style={{ width: "100%", minHeight: "50px", fontSize: "16px", marginBottom: "14px" }} disabled={!dates.length || !!busy || adding} onClick={build}>
          {busy === "building" ? "Building…" : "Build a random schedule"}
        </Btn>
      </>}

      {status && <Note tone={status.tone}>{status.text}{!dirty && status.tone === "ok" && <Btn style={{ display: "block", marginTop: "8px" }} onClick={openSchedule}>Open Schedule</Btn>}</Note>}

      {datesMoved && canBuild && <Note tone="warn">You changed the dates. Build again to use them.</Note>}
      {rulesStale && !datesMoved && <Note tone="warn">You changed the exceptions. Build again to apply them.</Note>}
      {s.rules.length > 0 && !datesMoved && !rulesStale && (issues.length
        ? <Note tone="warn"><strong>{plural(issues.length, "exception")} not met</strong>
            <ul style={{ margin: "6px 0", paddingLeft: "18px" }}>{issues.slice(0, 8).map((x, i) => <li key={i}>{issueText(x)}</li>)}</ul>
            {issues.length > 8 && `And ${issues.length - 8} more. `}{canBuild && "Try building again. If some are still missed, they conflict with each other."}</Note>
        : <Note tone="ok">All exceptions are met.</Note>)}
      {makeups.length > 0 && !datesMoved && !rulesStale && (
        <Note><strong>{plural(makeups.length, "match", "matches")} to make up another day</strong>
          <ul style={{ margin: "6px 0 0", paddingLeft: "18px" }}>{makeups.map((m) => { const [a, b] = m.key.split("-"); return <li key={m.week + m.key}>Week {m.week}: {name(a)} vs {name(b)}</li>; })}</ul></Note>
      )}

      <section style={card}>
        <h2 style={h2}>{dirty ? "Preview" : "Current schedule"}</h2>
        {!locked && <div style={{ fontSize: "14px", color: M, marginBottom: "8px" }}>To swap two tee times, tap one match, then the other.</div>}
        {weeks.map((w) => {
          const isOpen = openWeek === w.week;
          const flagged = issues.some((x) => x.week === w.week);
          return (
            <div key={w.week} style={{ borderTop: "1px solid rgba(26,61,36,0.1)" }}>
              <button type="button" aria-expanded={isOpen} disabled={!w.pairs.length} onClick={() => { setOpenWeek(isOpen ? null : w.week); setPicked(null); }} style={{
                width: "100%", minHeight: "46px", display: "flex", alignItems: "center", gap: "8px", background: "none", border: "none",
                padding: 0, fontFamily: "inherit", fontSize: "15px", color: CREAM, cursor: w.pairs.length ? "pointer" : "default", textAlign: "left",
              }}>
                <strong>{ROUND[w.week] || `Week ${w.week}`}</strong>
                <span style={{ color: M, flex: 1 }}>{fmtDate(w.date)}</span>
                {flagged && <span style={{ color: "#9a4a00", fontSize: "13px", fontWeight: 600 }}>exception missed</span>}
                <span style={{ color: M, fontSize: "14px" }}>{w.pairs.length ? (isOpen ? "▴" : "▾") : "Set by seeds"}</span>
              </button>
              {isOpen && w.pairs.map((p, i) => {
                const on = picked?.week === w.week && picked.i === i;
                const makeup = w.makeup.includes(pairKey(p[0], p[1]));
                const bad = issues.some((x) => x.week === w.week && p.includes(x.team));
                return (
                  <button type="button" key={i} aria-pressed={on} disabled={locked || played.has(w.week)} onClick={() => tap(w.week, i)} style={{
                    width: "100%", minHeight: "48px", display: "flex", gap: "10px", alignItems: "center", textAlign: "left", fontFamily: "inherit",
                    padding: "5px 8px", borderRadius: "8px", border: `1px solid ${on ? G : "transparent"}`, background: on ? G + "1c" : "none", color: CREAM, cursor: "pointer",
                  }}>
                    <span style={{ width: "66px", flexShrink: 0, fontSize: "14px", fontWeight: 600, color: makeup ? GO : bad ? R : GOLD }}>{makeup ? "Make-up" : BASE_TEE_TIMES[i]}</span>
                    <span style={{ fontSize: "15px", lineHeight: 1.35 }}>{name(p[0])}<br /><span style={{ color: M }}>vs</span> {name(p[1])}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </section>

      {dirty && !locked && (
        <SaveBar>
          <Btn kind="solid" style={{ flex: 1 }} disabled={!!busy || !!invalid || (datesMoved && canBuild)} onClick={save}>{busy === "saving" ? "Saving…" : "Save to Schedule"}</Btn>
          <Btn kind="quiet" disabled={!!busy} onClick={() => { setS(fromSaved()); setDirty(false); setRulesStale(false); setStatus(null); }}>Discard</Btn>
        </SaveBar>
      )}
    </div>
  );
}
