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
function whyUnknown(step) {
  const kind = Object.hasOwn(KNOWN, step.type) && KNOWN[step.type];
  if (!kind) return `is a "${step.type}"`;
  const odd = Object.keys(step).find((k) => ![...SAYS_NOTHING, ...kind.sizes, ...kind.places].includes(k));
  if (odd) return `says "${odd}"`;
  if (!DOES.includes(step.operation)) return `does "${step.operation}"`;
  return kind.places.every((k) => place(step[k])) ? "" : "stands somewhere this page can't read";
}

/* What a file's text holds, or a sentence for the person:
     numbers: [{ name, words, value, unit, typed }]   `typed`: a plain size, which a person can change; one worked out from others is not
     unknown: [{ name, why }]                         the steps this page can't work out; the shape is only told of when there are none
     stepsWith(values) -> [{ name, type, does, sizes, places }]   each step with its sizes in millimetres, for { name: value } in place of the file's */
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
  const steps = file.features.filter((s) => !s.suppressed), unknown = steps.map((s) => ({ name: String(s.name ?? s.type), why: whyUnknown(s) })).filter((s) => s.why);
  return {
    numbers, unknown,
    stepsWith(values) {
      const of = lookUp(values);
      return steps.map((s) => {
        const { sizes, places } = KNOWN[s.type], got = {};
        for (const k of sizes) {
          try { got[k] = workOut(s[k], of); } catch (e) { throw sorry(`The ${k} of "${s.name}" can't be worked out: ${e.message}.`); }
          if (!(got[k] > 0)) throw sorry(`The ${k} of "${s.name}" would be ${Number(got[k].toPrecision(4))} mm. It has to be more than nothing.`);
        }
        return { name: String(s.name), type: s.type, does: s.operation, sizes: got, places: Object.fromEntries(places.map((k) => [k, s[k]])) };
      });
    },
  };
}
/* What a person typed for a number whose unit is `unit`, in millimetres, or null when it is not a size. */
export function typedNumber(words, unit) {
  const m = /^\s*(-?(?:\d+(?:[.,]\d*)?|[.,]\d+))\s*([a-z]*)\s*$/i.exec(words), u = m && (m[2].toLowerCase() || unit);
  return m && Object.hasOwn(UNITS, u) ? Number(m[1].replace(",", ".")) * UNITS[u] : null;
}
