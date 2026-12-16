function normalizeScores(s) {
  if (Array.isArray(s)) return s;
  if (s && typeof s === "object" && s.p0 !== undefined) return [s.p0 || [], s.p1 || []];
  return [[], []];
}

function normalizeMatch(raw) {
  if (!raw) return raw;
  let rec = raw;
  if (typeof raw === "string") {
    try {
      rec = JSON.parse(raw);
    } catch {
      return raw;
    }
  }
  return {
    ...rec,
    t1scores: normalizeScores(rec.t1scores),
    t2scores: normalizeScores(rec.t2scores),
  };
}

function decodeResults(savedResults = {}) {
  const mergedResults = {};
  for (const w of Object.keys(savedResults || {})) {
    if (typeof savedResults[w] !== "object" || savedResults[w] === null) continue;
    mergedResults[w] = {};
    for (const mk of Object.keys(savedResults[w])) {
      mergedResults[w][mk] = normalizeMatch(savedResults[w][mk]);
    }
  }
  return mergedResults;
}

function encodeResults(results = {}) {
  const encodedResults = {};
  for (const w of Object.keys(results || {})) {
    encodedResults[w] = {};
    for (const mk of Object.keys(results[w] || {})) {
      encodedResults[w][mk] = JSON.stringify(results[w][mk]);
    }
  }
  return encodedResults;
}

// Apply a single weekScores subcollection doc into league state
// docId is optional — used as fallback when docData lacks week/matchKey (older saves)
function applyWeekScoreDoc(prevLeague, docData, docId) {
  let week = parseInt(docData.week);
  let mk = docData.matchKey;
  // Derive from doc ID (format: "${week}_${matchKey}") if fields are missing
  if (docId && (!week || !mk)) {
    const idx = docId.indexOf("_");
    if (idx > 0) {
      week = week || parseInt(docId.slice(0, idx));
      mk = mk || docId.slice(idx + 1);
    }
  }
  if (!week || !mk) return prevLeague;
  const normalized = normalizeMatch(docData);
  return {
    ...prevLeague,
    results: {
      ...prevLeague.results,
      [week]: { ...(prevLeague.results[week] || {}), [mk]: normalized },
    },
  };
}

// Remove a single match from league state (doc deleted)
function removeWeekScoreDoc(prevLeague, week, mk) {
  if (!week || !mk || !prevLeague.results[week]) return prevLeague;
  const weekResults = { ...prevLeague.results[week] };
  delete weekResults[mk];
  return { ...prevLeague, results: { ...prevLeague.results, [week]: weekResults } };
}

// Safely convert any value to a Set — handles Array, Set, plain object {}, null, undefined
function toSet(x) {
  if (x instanceof Set) return x;
  if (Array.isArray(x)) return new Set(x);
  return new Set(); // {} from JSON.stringify(Set), null, undefined — all become empty Set
}

function applySnapshotToLeague(prevLeague, payload, defaultHcp) {
  const p = payload || {};
  const decoded = decodeResults(p.results || {});
  decoded[1] = decoded[1] || {};

  return {
    ...prevLeague,
    handicaps: { ...(defaultHcp || {}), ...(p.handicaps || {}) },
    results: decoded,
    hcpOverrides: p.hcpOverrides || {},
    loHiOverrides: p.loHiOverrides || {},
    seedOverrides: p.seedOverrides || [],
    budget: p.budget || {},
    dues: p.dues || {},
    cancelledWeeks: toSet(p.cancelledWeeks),
    readOnlyWeeks: p.readOnlyWeeks || [],
    contacts: p.contacts || {},
    subs: p.subs || [],
    allowedEmails: p.allowedEmails || [],
    adminEmails: p.adminEmails || [],
    banner: p.banner !== undefined ? p.banner : (prevLeague.banner || {}),
    recaps: p.recaps || {},
    recapEnabled: !!p.recapEnabled,
    locked: !!p.locked,
  };
}

// Fields that describe the club rather than the season. Empty nearly always means
// "this client never loaded it", not "the user cleared it". Writing those empties
// once flattened the carried 2027 config, access control included.
const CLUB_FIELDS = ["contacts", "subs", "allowedEmails", "adminEmails", "budget"];
const isEmpty = (v) => !v || (Array.isArray(v) ? v.length === 0 : Object.keys(v).length === 0);

// The league doc as stored (scores live in weekScores), minus empty club fields.
function leaguePayload(next) {
  const payload = {
    handicaps: next.handicaps || {},
    hcpOverrides: next.hcpOverrides || {},
    loHiOverrides: next.loHiOverrides || {},
    seedOverrides: next.seedOverrides || [],
    budget: next.budget || {},
    dues: next.dues || {},
    cancelledWeeks: [...toSet(next.cancelledWeeks)],
    readOnlyWeeks: next.readOnlyWeeks || [],
    contacts: next.contacts || {},
    subs: next.subs || [],
    allowedEmails: next.allowedEmails || [],
    adminEmails: next.adminEmails || [],
    banner: next.banner || {},
    recaps: next.recaps || {},
    recapEnabled: !!next.recapEnabled,
    locked: !!next.locked,
  };
  for (const k of CLUB_FIELDS) if (isEmpty(payload[k])) delete payload[k];
  return payload;
}

// Only what this edit changed, so saving one thing can't put back an older copy of
// another. Write it with mergeFields: plain merge can't remove a key from a map,
// which is how cleared handicap and Low/High overrides used to come back.
function changedLeagueFields(prev, next) {
  const before = leaguePayload(prev), after = leaguePayload(next);
  return Object.fromEntries(Object.entries(after).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k])));
}

// What a snapshot restore writes to the league doc. Use with mergeFields, so fields
// snapshots don't hold (adminPin, rules) are left alone.
function restorePayload(snapshot, roster) {
  const payload = { ...leaguePayload(snapshot), results: {} };
  // These are keyed by team slot. If players have moved since, the old copies would
  // land on the wrong people; today's are right.
  if (snapshot._roster && JSON.stringify(snapshot._roster) !== JSON.stringify(roster)) {
    for (const k of ["contacts", "dues", "handicaps"]) delete payload[k];
  }
  return payload;
}

// Season lock policy. A locked (archived) season rejects every write except the
// one that explicitly unlocks it — otherwise the season could never be reopened.
// Fails closed on purpose: a `next` that dropped the flag entirely counts as a
// normal edit and stays blocked, rather than being mistaken for an unlock.
function isLeagueWriteBlocked(league, next) {
  if (!league?.locked) return false;
  return next?.locked !== false;
}

export {
  leaguePayload,
  changedLeagueFields,
  restorePayload,
  isLeagueWriteBlocked,
  toSet,
  normalizeMatch,
  decodeResults,
  encodeResults,
  applySnapshotToLeague,
  applyWeekScoreDoc,
  removeWeekScoreDoc,
};
