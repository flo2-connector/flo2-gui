/* What a person changed in a design that is in flo2: the difference between two pictures of it, and that difference put onto a third.
   Nothing here draws or asks anything. What flo2 takes is in docs/load-and-save.md, and what each text is in the design is flo2's
   drawing-table.ts.

   A thing can stand in a picture more than once: a function two parts do, or an interface drawn as several wires ("ifc:x", "ifc:x#2").
   It is one thing of the design, so a change to one is a change to all of them. */
import { wordsOf } from "./designs.js";

export const rootOf = (id) => id.split("#")[0];
/* Which way things flow, told from the side that offers it, so that it is the same however a wire is drawn. */
export const wayOf = (w) => (w.flow === "both" || w.flow === "unsaid" ? w.flow : (w.flow === "forward") === (w.offers === "from") ? "from" : "to");
const flowOf = (way, w) => (way === "both" || way === "unsaid" ? way : (way === "from") === (w.offers === "from") ? "forward" : "back");

/* Every thing of a picture by its id: [{ is, of, level, holder }, ...], one for each place it stands in. */
function all(drawing) {
  const found = new Map(), put = (id, one) => { if (found.has(id)) found.get(id).push(one); else found.set(id, [one]); };
  (function each(level, holder) {
    for (const b of level.boxes) {
      put(b.id, { is: "box", of: b, level, holder });
      for (const f of b.does ?? []) put(f.id, { is: "function", of: f, level, holder: b });
      if (b.inside) each(b.inside, b);
    }
    for (const w of level.wires) put(rootOf(w.id), { is: "wire", of: w, level, holder });
  })(drawing.top);
  return found;
}

/* The texts of a thing that can be changed, by the names flo2 has for them. */
const fieldsOf = ({ is, of }) => (is === "wire" ? ["name", "about", "details", "way"] : is === "function" ? (of.name === undefined ? ["words"] : ["words", "name"]) : of.kind === "part" ? ["name", "purpose"] : ["name", "words"]);
const read = ({ is, of }, field) => (field === "way" ? wayOf(of) : is === "box" && field === "words" ? of.text : of[field]) ?? "";
function write({ is, of, holder }, field, now) {
  if (field === "way") of.flow = flowOf(now, of);
  else if (is === "box" && field === "words") of.text = now;
  else of[field] = now;
  const part = is === "function" ? holder : is === "box" && of.kind === "part" ? of : null;
  if (part) part.text = wordsOf(part);
}
/* Say it wherever the thing stands. The design's own text is the one called "design". */
export function setText(drawing, id, field, now) {
  if (id === "design") drawing.about = now || undefined;
  else for (const one of all(drawing).get(id) ?? []) write(one, field, now);
}
export const isIn = (drawing, id) => all(drawing).has(rootOf(id));
export const textIn = (drawing, id, field) => { const one = all(drawing).get(id)?.[0]; return id === "design" ? drawing.about ?? "" : one && read(one, field); };
/* The boxes that hold this function, for the page to say that it is shared. */
export const holdersOf = (drawing, id) => (all(drawing).get(id) ?? []).map((one) => one.holder);

/* Take a thing out of a picture, with the wires of a box. */
export function takeOut(drawing, id) {
  for (const { is, of, level, holder } of all(drawing).get(id) ?? all(drawing).get(rootOf(id)) ?? []) {
    if (is === "function") { holder.does = holder.does.filter((f) => f !== of); holder.text = wordsOf(holder); }
    else if (is === "wire") level.wires = level.wires.filter((w) => w !== of);
    else { level.boxes = level.boxes.filter((b) => b !== of); level.wires = level.wires.filter((w) => w.from !== of.id && w.to !== of.id); }
  }
}

/* From one picture to another, as flo2 takes it. */
export function changesBetween(was, now) {
  const before = all(was), after = all(now), add = { boxes: [], functions: [], wires: [] }, words = [], take_out = [];
  if ((was.about ?? "") !== (now.about ?? "")) words.push({ id: "design", field: "about", was: was.about ?? "", now: now.about ?? "" });
  for (const [id, [one]] of after) {
    const { is, of, holder } = one, old = before.get(id)?.[0];
    if (old) {
      for (const field of fieldsOf(old)) {
        const [a, b] = [read(old, field), read(one, field)];
        if (a !== b && !(field === "name" && b.trim() === a)) words.push({ id, field, was: a, now: b });
      }
    } else if (is === "box") add.boxes.push({ id, kind: of.kind, ...(holder ? { in: holder.id } : {}), name: of.name, words: of.kind === "part" ? of.purpose : of.text, x: of.x, y: of.y });
    else if (is === "function") { if (of.words.trim()) add.functions.push({ id, of: holder.id, words: of.words }); }
    else add.wires.push({ id, from: of.from, to: of.to, name: of.name, about: of.about, details: of.details, flow: of.flow, offers: of.offers });
  }
  /* Only what the person took out by itself. What goes because its box went is flo2's to work out: it comes back with that box. */
  for (const [id, places] of before) {
    if (after.has(id)) continue;
    const alone = ({ is, of, holder }) => (is === "wire" ? after.has(of.from) && after.has(of.to) : !holder || after.has(holder.id));
    if (places.some(alone)) take_out.push(id);
  }
  return { add, words, take_out, put_back: (now.back ?? []).filter((id) => !was.back?.includes(id)) };
}
export const howMany = ({ add, words, take_out, put_back }) => [add.boxes, add.functions, add.wires, words, take_out, put_back].reduce((n, l) => n + l.length, 0);

/* The same changes, once flo2 has given the added things their ids in the design. */
export function renamed({ add, words, take_out, put_back }, made) {
  const its = (id) => made[id] ?? id, each = (l, ...keys) => l.map((x) => ({ ...x, ...Object.fromEntries(keys.filter((k) => x[k]).map((k) => [k, its(x[k])])) }));
  return { add: { boxes: each(add.boxes, "in"), functions: each(add.functions, "of"), wires: each(add.wires, "from", "to") }, words: each(words, "id"), take_out: take_out.map(its), put_back };
}

/* Put changes onto a picture that may have moved on since they were made. A text that is neither as it was nor as asked is left alone and
   given back, and so is what hangs on something that is gone: [{ id, name, field, was, yours, now } or { id, name, gone, yours }]. */
export function putOnto(drawing, { add, words, take_out, put_back }) {
  const clashes = [], there = (id) => all(drawing).get(id)?.[0], gone = (id, yours) => clashes.push({ id, name: "", gone: true, yours });
  for (const id of take_out) takeOut(drawing, id);
  for (const w of words) {
    const one = there(w.id), now = textIn(drawing, w.id, w.field);
    if (now === undefined) gone(w.id, w.now);
    else if (now === w.was) setText(drawing, w.id, w.field, w.now);
    else if (now !== w.now) clashes.push({ ...w, name: one ? one.of.name ?? one.of.words : "", yours: w.now, now });
  }
  /* A box comes after the one it is inside, since that is how a picture is read. */
  for (const { in: holder, words: said, ...b } of add.boxes) {
    const level = holder ? there(holder)?.of.inside : drawing.top;
    if (level) level.boxes.push({ ...b, ...(b.kind === "part" ? { text: said, purpose: said, does: [], inside: { boxes: [], wires: [] } } : { text: said }) });
    else gone(holder, b.name || said);
  }
  for (const f of add.functions) {
    const part = there(f.of)?.of;
    if (part) { part.does.push({ id: f.id, words: f.words }); part.text = wordsOf(part); } else gone(f.of, f.words);
  }
  for (const w of add.wires) {
    const [a, b] = [there(w.from), there(w.to)];
    if (a && b) a.level.wires.push({ ...w }); else gone(a ? w.to : w.from, w.name || w.about);
  }
  const back = put_back.filter((id) => drawing.opened.takenOut.some((t) => t.id === id));
  if (back.length) drawing.back = back;
  return clashes;
}

/* Each change in a line, for the person. */
const TEXT = { name: "the name", purpose: "what it is for", words: "the words", about: "what passes over it", details: "the details", way: "the direction" };
export function inWords(was, now) {
  const { add, words, take_out, put_back } = changesBetween(was, now), before = all(was), after = all(now);
  const cut = (t) => (t.length > 60 ? t.slice(0, 59).trimEnd() + "…" : t), named = (one) => { const { name, words } = one.of; return `"${cut((name ?? words).trim() || "unnamed")}"`; };
  return [
    ...[...add.boxes, ...add.wires].map((x) => `Added ${named({ of: x })}`),
    ...add.functions.map((f) => `Added to what ${named(after.get(f.of)[0])} does: ${named({ of: f })}`),
    ...words.map((w) => (w.id === "design" ? "Changed what the design is for" : `Changed ${TEXT[w.field]} of ${named(before.get(w.id)[0])}`)),
    ...take_out.map((id) => `Took out ${named(before.get(id)[0])}`),
    ...put_back.map((id) => `"${now.opened.takenOut.find((t) => t.id === id).name}" comes back`),
  ];
}
