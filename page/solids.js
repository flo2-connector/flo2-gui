/* The simple shapes a person builds a part from, before the design is in flo2: what a piece is, where a new one goes, and what pulling and
   moving do to it. It draws nothing and asks nothing. flo2 writes the file each part's shape becomes (docs/load-and-save.md).

   A part's shape is { pieces: [piece, ...] }, worked out in that order, and the first is never cut out:
     { id, kind: "box" | "round", does: "join" | "cut", name, along?, at: [x, y, z], size: [x, y, z] }
   `at` is the lowest corner of the room it takes up and `size` how far it goes from there, in millimetres, z being up. A round one lies `along`
   0, 1 or 2 (x, y or z), and is as wide as it is deep across that. */
import { newId } from "./designs.js";

export const MOST_PIECES = 100, FARTHEST = 1e6;
/* Kept to a thousandth of a millimetre, so that no place reads 19.999999999999996. */
export const kept = (n) => Math.round(n * 1000) / 1000 + 0;
/* The round number at or above this: 1, 2 or 5, with noughts. */
export function round(n) { const p = 10 ** Math.floor(Math.log10(n)); return kept([1, 2, 5, 10].find((k) => k * p >= n * 0.999) * p); }
export const across = (along) => [0, 1, 2].filter((k) => k !== along);
const NAMES = { "box join": "Box", "round join": "Cylinder", "round cut": "Hole", "box cut": "Square hole" };

/* The room some pieces take up, [[lowest x, y, z], [highest x, y, z]], or null for none. What is cut out takes up none. */
export function room(pieces) {
  const all = pieces.filter((p) => p.does === "join");
  return all.length ? [[0, 1, 2].map((k) => Math.min(...all.map((p) => p.at[k]))), [0, 1, 2].map((k) => Math.max(...all.map((p) => p.at[k] + p.size[k])))] : null;
}

/* A new piece. For a part that has a shape: on top of it, or cut out through the middle of it. Else beside whatever else there is. */
export function newPiece(kind, does, pieces, others) {
  const mine = room(pieces), all = room(others), along = kind === "round" ? { along: 2 } : {};
  let size, at;
  if (mine) {
    const wide = mine[1].map((n, k) => n - mine[0][k]), least = Math.min(wide[0], wide[1]), w = round(least / (does === "cut" ? 5 : 2.5));
    size = [w, w, does === "cut" ? wide[2] : w];
    at = [0, 1, 2].map((k) => (k < 2 ? mine[0][k] + (wide[k] - size[k]) / 2 : does === "cut" ? mine[0][2] : mine[1][2]));
  } else {
    const u = all ? round(Math.max(...all[1].map((n, k) => n - all[0][k])) / 5) : 20;
    size = kind === "box" ? [3 * u, 2 * u, u] : [2 * u, 2 * u, 2 * u];
    at = all ? [all[1][0] + u, all[0][1], 0] : [0, 0, 0];
  }
  return { id: newId("piece"), kind, does, name: freeName(NAMES[`${kind} ${does}`], pieces), ...along, at: at.map(kept), size: size.map(kept) };
}
function freeName(name, pieces) { const taken = new Set(pieces.map((p) => p.name)); for (let n = 1; ; n++) { const its = n > 1 ? `${name} ${n}` : name; if (!taken.has(its)) return its; } }
/* The same again, beside itself. */
export function another(piece, pieces) {
  return { ...structuredClone(piece), id: newId("piece"), name: freeName(piece.name.replace(/ \d+$/, "") || NAMES[`${piece.kind} ${piece.does}`], pieces), at: piece.at.map((n, k) => (k ? n : kept(n + piece.size[0] * 1.5))) };
}

/* One side of a piece pulled to a place: `k` which way (0, 1, 2), `far` whether it is the higher side. The other side stays, but a round one is
   pulled wider about its middle. `least` is as small as it gets. */
export function pull(piece, k, far, to, least = 0.001) {
  const at = [...piece.at], size = [...piece.size];
  if (piece.kind === "round" && k !== piece.along) {
    const middle = at[k] + size[k] / 2, wide = Math.max(least, kept(2 * (far ? to - middle : middle - to)));
    for (const i of across(piece.along)) { at[i] = kept(at[i] + (size[i] - wide) / 2); size[i] = wide; }
  } else if (far) size[k] = Math.max(least, kept(to - at[k]));
  else { const end = at[k] + size[k]; size[k] = Math.max(least, kept(end - to)); at[k] = kept(end - size[k]); }
  Object.assign(piece, { at, size });
}
/* A size typed: a box grows from its lowest corner, a round one about its middle. */
export function resize(piece, k, size) { if (piece.kind === "round" && k !== piece.along) { const m = piece.at[k] + piece.size[k] / 2; pull(piece, k, true, m + size / 2); } else pull(piece, k, true, piece.at[k] + size); }
/* Laid along another way, about the same middle. */
export function lay(piece, along) {
  const wide = piece.size[across(piece.along)[0]], long = piece.size[piece.along], size = [0, 1, 2].map((k) => (k === along ? long : wide));
  Object.assign(piece, { along, at: piece.at.map((n, k) => kept(n + (piece.size[k] - size[k]) / 2)), size });
}
/* Where a piece is said to be: its lowest corner, or for a round one the middle of the end it starts from. */
export const placeOf = (piece) => piece.at.map((n, k) => (piece.kind === "round" && k !== piece.along ? kept(n + piece.size[k] / 2) : n));
export function putAt(piece, k, to) { piece.at[k] = kept(piece.at[k] + to - placeOf(piece)[k]); }

/* A shape without one of its pieces, or undefined when nothing of it is left: a hole by itself is nothing. What was joined first after it
   takes its place at the start, since that is what the rest is joined to and cut from. */
export function without({ pieces }, id) {
  const rest = pieces.filter((p) => p.id !== id), first = rest.findIndex((p) => p.does === "join");
  return first < 0 ? undefined : { pieces: [rest[first], ...rest.filter((_, i) => i !== first)] };
}

/* The steps page/shape-engine.js works out, for parts [{ id, pieces }], and beside each which piece of which part it is. */
export function stepsOf(parts) {
  const steps = [], from = [];
  for (const { id, pieces } of parts) pieces.forEach((p, i) => {
    const does = i ? p.does : "new_body", is = { name: p.name, body: id, does };
    if (p.kind === "box") steps.push({ ...is, type: "box", sizes: { length: p.size[0], width: p.size[1], height: p.size[2] }, places: { corner: p.at } });
    else steps.push({ ...is, type: "cylinder", sizes: { radius: p.size[across(p.along)[0]] / 2, height: p.size[p.along] }, places: { base: placeOf(p), axis: [0, 1, 2].map((k) => (k === p.along ? 1 : 0)) } });
    from.push({ part: id, piece: p.id });
  });
  return { steps, from };
}
