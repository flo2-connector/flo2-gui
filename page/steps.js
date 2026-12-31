/* A shape kept as a list of named steps with named numbers, in SolidCraft's text format ("solidcraft/107"): what its numbers are, and what
   each step's sizes come to when a number is another. It draws nothing, and knows nothing of designs. The page never writes such a file:
   flo2 changes a number in it (docs/load-and-save.md).

   A step counts as known only when every word of it is. One word more, from a newer version or a kind of step this page has not learned,
   may turn or move the shape, so such a file is shown with its numbers and is not changed here. */

const sorry = (words) => Object.assign(new Error(words), { forThePerson: true });
const NAME = /^[\p{L}_][\p{L}\p{N}_]*$/u;
/* What one of each unit is in the file's own: millimetres, and degrees. */
const UNITS = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8, deg: 1 };
const DEEPEST = 60;

/* ---- working out "(hole) / 2" ---- */
const TOKEN = /\s*(?:(\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)|([\p{L}_][\p{L}\p{N}_]*)|([-+*/()]))/uy;
function tokens(words) {
  const out = []; TOKEN.lastIndex = 0;
  for (let at = 0; words.slice(at).trim(); at = TOKEN.lastIndex) {
    const [, number, name, sign] = TOKEN.exec(words) ?? [];
    if (number === undefined && name === undefined && sign === undefined) throw new Error(`"${words}" can't be worked out`);
    out.push(number !== undefined ? { number: Number(number) } : name !== undefined ? { name } : { sign });
  }
  return out;
}
/* `of(name)` gives a named number. Only + - * / and brackets: anything else is not guessed at. */
export function workOut(words, of) {
  if (typeof words === "number") { if (Number.isFinite(words)) return words; throw new Error("not a number"); }
  if (typeof words !== "string") throw new Error("not a size");
  const all = tokens(words), cannot = () => new Error(`"${words}" can't be worked out`);
  let i = 0, deep = 0;
  const sum = () => { let v = product(); for (let s; (s = all[i]?.sign) === "+" || s === "-";) { i++; const w = product(); v = s === "+" ? v + w : v - w; } return v; };
  const product = () => { let v = one(); for (let s; (s = all[i]?.sign) === "*" || s === "/";) { i++; const w = one(); v = s === "*" ? v * w : v / w; } return v; };
  const one = () => {
    if (++deep > DEEPEST) throw cannot();
    const t = all[i++]; let v;
    if (t?.sign === "-") v = -one();
    else if (t?.sign === "(") { v = sum(); if (all[i++]?.sign !== ")") throw cannot(); }
    else if (t?.number !== undefined) { const u = all[i]?.name; v = t.number; if (u !== undefined) { if (!Object.hasOwn(UNITS, u)) throw cannot(); v *= UNITS[u]; i++; } }
    else if (t?.name !== undefined) v = of(t.name);
    else throw cannot();
    deep--;
    return v;
  };
  const v = sum();
  if (i !== all.length || !Number.isFinite(v)) throw cannot();
  return v;
}

/* ---- the file ---- */
/* The words a step may hold. `sizes` are worked out from the numbers, `places` are plain, and the rest says nothing of the shape. */
const SAYS_NOTHING = ["id", "name", "suppressed", "body_names", "requested_body_names", "param_names", "name_kept_by", "type", "operation"];
const KNOWN = {
  box: { sizes: ["length", "width", "height"], places: ["corner"] },
  cylinder: { sizes: ["radius", "height"], places: ["base", "axis"] },
};
const DOES = ["new_body", "join", "cut", "intersect"];
const place = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
function whyUnknown(step, sketches) {
  if (step.type === "loft") return whyUnknownLoft(step, sketches) || (DOES.includes(step.operation) ? "" : `does "${step.operation}"`);
  const kind = Object.hasOwn(KNOWN, step.type) && KNOWN[step.type];
  if (!kind) return `is a "${step.type}"`;
  const odd = Object.keys(step).find((k) => ![...SAYS_NOTHING, ...kind.sizes, ...kind.places].includes(k));
  if (odd) return `says "${odd}"`;
  if (!DOES.includes(step.operation)) return `does "${step.operation}"`;
  return kind.places.every((k) => place(step[k])) && (step.type !== "cylinder" || step.axis.some((n) => n)) ? "" : "stands somewhere this page can't read";
}

/* ---- an outline drawn on a plane, and a loft between two ----
   The curves of an outline join end to end. A smooth one runs through its points as SolidCraft draws it: a cubic spline with no bend at its
   ends, spaced by how far its points are from one another. Held against the volumes SolidCraft gives, of two sizes of one wing: within 0.03
   of 1,060,310 cubic millimetres when drawn finely, and with this many pieces between two points within 1 part in 10,000. */
const PIECES = 16;
const only = (thing, ...words) => thing && typeof thing === "object" && Object.keys(thing).every((k) => words.includes(k));
const apart = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const spacing = (pts) => { const t = [0]; for (let i = 1; i < pts.length; i++) t.push(t[i - 1] + apart(pts[i - 1], pts[i])); return t; };
function smooth(pts) {
  const n = pts.length, t = spacing(pts), out = [];
  const bends = [0, 1].map((k) => { // how much it bends at each point, from the usual three-in-a-row equations
    const m = Array(n).fill(0), c = Array(n).fill(0), d = Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) {
      const a = t[i] - t[i - 1], b = t[i + 1] - t[i], p = 2 * (a + b) - a * c[i - 1];
      c[i] = b / p; d[i] = (6 * ((pts[i + 1][k] - pts[i][k]) / b - (pts[i][k] - pts[i - 1][k]) / a) - a * d[i - 1]) / p;
    }
    for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
    return m;
  });
  for (let i = 0; i < n - 1; i++) {
    const h = t[i + 1] - t[i];
    for (let j = 0; j < PIECES; j++) {
      const u = (j / PIECES) * h, v = h - u;
      out.push([0, 1].map((k) => (bends[k][i] * v ** 3 + bends[k][i + 1] * u ** 3) / (6 * h) + (pts[i][k] / h - (bends[k][i] * h) / 6) * v + (pts[i + 1][k] / h - (bends[k][i + 1] * h) / 6) * u));
    }
  }
  return [...out, pts[n - 1]];
}
const either = (v) => Number.isFinite(v) || typeof v === "string";
function whyUnknownSketch(s) {
  if (!only(s, ...SAYS_NOTHING, "plane", "sketch")) return "says more than this page can read";
  const plane = s.plane?.type === "custom" && only(s.plane, "type", "plane") ? s.plane.plane : s.plane?.type === "placed" && only(s.plane, "type", "origin", "x_dir", "y_dir") ? s.plane : null;
  if (!only(plane, "type", "origin", "x_dir", "y_dir") || !place(plane.x_dir) || !place(plane.y_dir) || !(Array.isArray(plane.origin) && plane.origin.length === 3 && plane.origin.every(either))) return "stands somewhere this page can't read";
  const { points, curves, constraints = [] } = s.sketch ?? {};
  if (!only(s.sketch, "points", "curves", "constraints", "counters") || constraints.length || !Array.isArray(points) || !Array.isArray(curves)) return "is held together in a way this page can't read";
  if (!points.every((p) => only(p, "id", "pos", "fixed", "exprs") && p.pos?.length === 2 && p.pos.every(Number.isFinite) && (p.exprs === undefined || (only(p.exprs, "x", "y") && Object.values(p.exprs).every(either))))) return "has points this page can't read";
  const at = (i) => Number.isInteger(i) && !!points[i], drawn = curves.filter((c) => !c?.construction);
  return drawn.length && drawn.every((c) => (c.type === "line" ? only(c, "id", "type", "a", "b", "construction") && at(c.a) && at(c.b) : c.type === "spline" && only(c, "id", "type", "pts", "degree", "construction") && c.degree === 3 && c.pts?.length > 2 && c.pts.every(at))) ? "" : "has curves this page can't read";
}
const drawnIn = (s) => s.sketch.curves.filter((c) => !c.construction);
function whyUnknownLoft(s, sketches) {
  if (!only(s, ...SAYS_NOTHING, "sections", "measured_spacing", "measured_ends") || s.measured_spacing !== true || s.measured_ends !== true) return "says more than this page can read";
  if (s.sections?.length !== 2) return "does not go between two outlines";
  const both = s.sections.map((x) => (only(x, "sketch", "profiles") && only(x.profiles, "type") && x.profiles.type === "all" ? sketches.get(x.sketch) : undefined));
  if (both.some((x) => !x)) return "goes between outlines this page can't find";
  const why = both.map(whyUnknownSketch).find(Boolean); if (why) return `goes over an outline that ${why}`;
  const [a, b] = both.map((x) => drawnIn(x).map((c) => `${c.type} ${c.pts?.length}`).join());
  return a === b ? "" : "goes between two outlines of different kinds";
}
/* The two outlines of a loft as rings of as many points each, [{ flat: [[x, y]], at: [[x, y, z]] }], in millimetres. */
function ringsOf(step, sketches, of) {
  const curves = step.sections.map(({ sketch }) => {
    const s = sketches.get(sketch), pts = s.sketch.points.map((p) => [0, 1].map((k) => (p.exprs?.["xy"[k]] === undefined ? p.pos[k] : workOut(p.exprs["xy"[k]], of))));
    return drawnIn(s).map((c) => (c.type === "line" ? [pts[c.a], pts[c.b]] : c.pts.map((i) => pts[i])));
  });
  const cannot = (why) => sorry(`"${step.name}" can't be drawn with these numbers: ${why}.`), [one, two] = curves;
  if (curves.flat().some((c) => c.some((p, i) => i && !(apart(p, c[i - 1]) > 1e-9)))) throw cannot("two points of an outline fall together");
  // Points that go with one another on the two are at the same share of the way along their curve; else how the surface runs between them is not known here.
  const shares = (c) => { const t = spacing(c); return t.map((x) => x / t.at(-1)); };
  if (one.some((c, i) => shares(c).some((x, k) => Math.abs(x - shares(two[i])[k]) > 1e-4))) throw cannot("its two outlines are of different forms, which this page can't join yet");
  /* Each curve after the one it joins, turned round where it has to be: worked out on the first outline, and the second has to join the same way. */
  const order = [[0, false]], left = one.map((_, i) => i).slice(1), end = (c, [i, back], last) => c[i].at(last !== back ? -1 : 0), near = (p, q) => apart(p, q) < 1e-6;
  while (left.length) {
    const from = end(one, order.at(-1), true), k = left.findIndex((i) => near(from, one[i][0]) || near(from, one[i].at(-1)));
    if (k < 0) throw cannot("an outline is not closed");
    const [i] = left.splice(k, 1); order.push([i, !near(from, one[i][0])]);
  }
  if (curves.some((c) => order.some((o, k) => !near(end(c, o, true), end(c, order[(k + 1) % order.length], false))))) throw cannot("an outline is not closed");
  const rings = step.sections.map(({ sketch }, n) => {
    const { plane: p } = sketches.get(sketch), { origin, x_dir: x, y_dir: y } = p.type === "custom" ? p.plane : p, o = origin.map((v) => workOut(v, of));
    const flat = order.flatMap(([i, back]) => { const c = curves[n][i], line = c.length === 2 ? c : smooth(c); return (back ? [...line].reverse() : line).slice(0, -1); });
    return { flat, at: flat.map(([u, v]) => o.map((c, k) => c + u * x[k] + v * y[k])) };
  });
  const [a, b] = rings.map(({ flat }) => around(flat));
  if (!(a * b > 0)) throw cannot("an outline has no inside");
  return rings;
}
/* Twice the room inside a ring, less than nothing when it goes round the other way. */
export const around = (flat) => flat.reduce((sum, [x, y], i) => { const [px, py] = flat.at(i - 1); return sum + px * y - x * py; }, 0);

/* What a file's text holds, or a sentence for the person:
     numbers: [{ name, words, value, unit, typed }]   `typed`: a plain size, which a person can change; one worked out from others is not
     unknown: [{ name, why }]                         the steps this page can't work out; the shape is only told of when there are none
     worth(name, values) -> what a number comes to with those values, in millimetres, or null
     stepsWith(values) -> [{ name, body, type, does, sizes, places, rings }]   each step with its sizes in millimetres, for { name: value } in place of the file's */
export function readSteps(text) {
  let file;
  try { file = JSON.parse(text); } catch { throw sorry("This file could not be read. It may be damaged, or not what its name says."); }
  if (!/^solidcraft\/\d+$/.test(file?.format) || !Array.isArray(file.features)) throw sorry("This file does not say its shape as named steps, so this page can't open it.");
  if (file.units !== "mm") throw sorry(`Its sizes are in "${file.units}". This page reads files whose sizes are in millimetres.`);
  const params = file.params ?? [], byName = new Map(params.map((p) => [p?.name, p]));
  if (!params.every((p) => typeof p?.name === "string" && NAME.test(p.name)) || byName.size !== params.length) throw sorry("Two of its numbers have the same name, or one has none, so it can't be told which is which.");

  const lookUp = (values) => {
    const on = new Set(), known = new Map(Object.entries(values ?? {}));
    return function of(name) {
      if (known.has(name)) return known.get(name);
      if (!byName.has(name)) throw new Error(`"${name}" is not one of its numbers`);
      if (on.has(name)) throw new Error(`"${name}" is worked out from itself`);
      on.add(name); const v = workOut(byName.get(name).expr, of); on.delete(name);
      known.set(name, v); return v;
    };
  };
  const PLAIN = /^\s*-?\s*(?:\d+(?:\.\d*)?|\.\d+)\s*([a-z]*)\s*$/;
  const numbers = params.map((p) => {
    let value = null; try { value = lookUp()(p.name); } catch { /* told as its own words, and not to be changed */ }
    const plain = value !== null && PLAIN.exec(String(p.expr));
    return { name: p.name, words: String(p.expr), value, unit: (plain && plain[1]) || p.unit || "mm", typed: !!plain };
  });
  const all = file.features.filter((s) => !s?.suppressed); let bodies = 0;
  /* An outline by itself is nothing yet: it is looked at when a step uses it. */
  const steps = all.filter((s) => s?.type !== "sketch"), sketches = new Map(all.filter((s) => s?.type === "sketch").map((s) => [s.id, s]));
  /* A join or a cut does not say which body it is for, so it is only sure while there is one. */
  const unknown = steps.map((s) => {
    const why = whyUnknown(s ?? {}, sketches); if (s?.operation === "new_body") bodies++; // also one not known here: what is joined to it is not one trouble more
    return { name: String(s?.name ?? s?.type), why: why || (s.operation === "new_body" || bodies === 1 ? "" : bodies ? "changes one of several bodies" : "changes a body that is not there yet") };
  }).filter((s) => s.why);
  return {
    numbers, unknown,
    worth(name, values) { try { return lookUp(values)(name); } catch { return null; } },
    stepsWith(values) {
      const of = lookUp(values);
      return steps.map((s) => {
        const is = { name: String(s.name), body: String(s.body_names?.[0] ?? ""), type: s.type, does: s.operation };
        if (s.type === "loft") { try { return { ...is, rings: ringsOf(s, sketches, of) }; } catch (e) { throw e.forThePerson ? e : sorry(`"${s.name}" can't be worked out: ${e.message}.`); } }
        const { sizes, places } = KNOWN[s.type], got = {};
        for (const k of sizes) {
          try { got[k] = workOut(s[k], of); } catch (e) { throw sorry(`The ${k} of "${s.name}" can't be worked out: ${e.message}.`); }
          if (!(got[k] > 0)) throw sorry(`The ${k} of "${s.name}" would be ${Number(got[k].toPrecision(4))} mm. It has to be more than nothing.`);
        }
        return { ...is, sizes: got, places: Object.fromEntries(places.map((k) => [k, s[k]])) };
      });
    },
  };
}
/* What a person typed for a number whose unit is `unit`, in millimetres, or null when it is not a size. */
export function typedNumber(words, unit) {
  const m = /^\s*(-?(?:\d+(?:[.,]\d*)?|[.,]\d+))\s*([a-z]*)\s*$/i.exec(words), u = m && (m[2].toLowerCase() || unit);
  return m && Object.hasOwn(UNITS, u) ? Number(m[1].replace(",", ".")) * UNITS[u] : null;
}
