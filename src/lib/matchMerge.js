/**
 * Three-way merge for a match being edited while someone else saves to it.
 *   base   what this screen last synced from the database
 *   mine   base plus this user's unsaved edits
 *   theirs what the database holds now
 * Anything this user changed stays; everything else follows the database. Scores
 * merge hole by hole, so two people scoring the same match don't undo each other.
 * All three must be the same way round (same team as t1).
 */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pick = (base, mine, theirs) => (same(mine, base) ? theirs : mine);

const mergeRow = (base = [], mine = [], theirs = []) =>
  Array.from({ length: Math.max(mine.length, theirs.length) }, (_, i) => pick(base[i] || 0, mine[i] || 0, theirs[i] || 0));

function mergeMatch(base, mine, theirs) {
  const out = {};
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    let v;
    if (k === "t1scores" || k === "t2scores") v = [0, 1].map((p) => mergeRow(base[k]?.[p], mine[k]?.[p], theirs[k]?.[p]));
    else if (k === "t1types" || k === "t2types") v = [0, 1].map((p) => pick(base[k]?.[p], mine[k]?.[p], theirs[k]?.[p]) || "normal");
    else v = pick(base[k], mine[k], theirs[k]);
    if (v !== undefined) out[k] = v;
  }
  return same(out, mine) ? mine : out; // same object = no re-render, so autosave isn't put off
}

export { mergeMatch, same };
