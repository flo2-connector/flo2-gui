/* The page: the drawing on the left, its details on the right, undo, and keeping it. Names and rules come from designs.js. */
import { createDrawing } from "./drawing.js";
import { KINDS, ABOUT, FLOWS, UNSAID, MOST, newId, partsIn, kindsAt, systemOf, oneWhole, newDrawing, asAnother, isUntouched, newBox, newWire, inDesign, newFunction, nameOf as named, wireName, whyNotJoin, mayOffer } from "./designs.js";
import { changesBetween, howMany, putOnto, renamed, takeOut, setText, textIn, holdersOf, isIn, inWords, rootOf, wayOf } from "./changes.js";
import { inBrowser, draftOf } from "./keep-in-browser.js";
import { saveToFlo2, pressedBeforeSignIn, designInFlo2, recordsInFlo2, shapesInFlo2, fileInFlo2, whoIsIt } from "./flo2.js";
import { needsOf } from "./needs.js";
import { $, el, button, list, say, toSay, trouble, viewOnly, asked, addressOf, openOther, wayHere, wayOnFrom, goTo, linkTo, pathTo, showTrail, showViews, choose, sizeWords } from "./common.js";

/* What the page is on: the drawing in this browser, or the design in flo2 its address names. */
const wanted = asked.get("design");
const place = wanted ? designInFlo2(wanted) : inBrowser;

const nothing = { id: "", top: { boxes: [], wires: [] } }; // until a design is there, and on a phone when there is no drawing
let design = viewOnly || wanted ? nothing : newDrawing();
let sending = false;
/* On a phone, while it is being saved, and a new drawing once it is a design: from then on that design is the one that is changed. */
const locked = () => viewOnly || sending || (wanted ? !design.opened?.mayChange : !!design.saved);
/* Why nothing can be changed here, for a person who looks for how; nothing while it can be. Whatever takes the changing away has its words here. */
const whyNot = () => (wanted && design.opened && !design.opened.mayChange ? "It is shared with you to view, so it can't be changed here." : !viewOnly || (wanted && !design.opened) ? ""
  : wanted ? "To change this design, open it on a computer." : design.top.boxes.length ? "A phone can show this drawing but not change it." : "");
/* A drawing that is not in flo2 yet has two more views: the requirements it starts with (needs.js), which a phone can fill in too, and the
   shapes of its parts (making.js), fetched when they are first asked for, on a computer only. */
let seen = "drawing", making = null;
const shut = () => sending || !!wanted || !!design.saved;
const needs = needsOf({
  design: () => { if (!design.top.boxes.length) design = newDrawing(); return design; }, system: () => systemOf(design), shut,
  typed: () => { keep(); buttons(); trail(); }, step: () => step(), save: () => save(),
});
function views() {
  if (wanted) return;
  if (!needs.box.isConnected) $("records").append(needs.box);
  const to = (words, which) => (which === seen ? el("span", { ariaCurrent: "page", textContent: words }) : button(words, () => show(which)));
  $("views").replaceChildren(to("Drawing", "drawing"), to("Requirements", "needs"), ...(viewOnly ? [] : [to("Shapes", "shapes")]));
  $("views").hidden = false;
  const listing = seen === "needs";
  $("records").hidden = !listing; $("stage").hidden = seen !== "drawing"; $("making").hidden = seen !== "shapes";
  $("panel").hidden = listing;
  $("palette").hidden = listing || viewOnly;
  for (const id of ["arrange", "fit"]) $(id).hidden = seen !== "drawing" || (viewOnly && id === "arrange");
  $("clear").hidden = viewOnly && !listing;
  $({ needs: "records", shapes: "making", drawing: "stage" }[seen]).append($("message"));
}
function show(which) { step(); seen = which; go(); }
/* The view of its shapes. `at`: the part to begin with. */
async function shapesView(at) {
  if (!making) {
    const bench = $("making").querySelector(".bench"), said = el("p", { textContent: "Opening…" }); bench.replaceChildren(said); $("panel").replaceChildren(); $("palette").replaceChildren();
    try {
      const { shapesOf } = await import("./making.js");
      making ??= shapesOf({ box: bench, design: () => design, system: () => systemOf(design), shut, typed: () => { keep(); buttons(); }, step, save: () => save(), toPart: (id) => { step(); seen = "drawing"; path = pathTo(id, design.top).slice(0, -1); go(); pick({ boxes: [id] }); } });
    } catch (e) { console.warn(e); said.textContent = "The part of this page that makes shapes did not load. Check your connection, then press Shapes again."; return; }
  }
  if (seen === "shapes") making.show({ at });
}
const system = () => (wanted ? base && oneWhole(base) && design.top.boxes.find((b) => b.id === oneWhole(base).id) : systemOf(design)); // the one box that stays

/* A design in flo2 is changed here first, and flo2 has it all when the person says so. `base` is the design as flo2 has it, as far as is
   known, and what is not saved yet is the difference. `sent` is a save nobody knows the end of: { save, shown }, shown being the design
   as it was then. It is sent again as it was, before anything changed since. `asking` is what was changed elsewhere meanwhile, until the
   person has said which stands. A visit is this page from its opening to its closing, with what it left unsaved the last time. */
let base = null, visit = newId("visit"), sent = null, asking = null, keptAs = "";
const unsaved = () => (base ? howMany(changesBetween(base, design)) : 0);
const waits = () => !!(sent || asking || unsaved());
const nameOf = (box) => (box === system() && !box.name.trim() ? "The whole system" : named(box));
let path = []; // the ids of the boxes looked into, outermost first
const boxesOnPath = () => { let l = design.top; return path.map((id) => { const b = l.boxes.find((x) => x.id === id); l = b.inside; return b; }); };
const level = () => (path.length ? boxesOnPath().at(-1).inside : design.top);
const boxOf = (id) => level().boxes.find((b) => b.id === id);
const wireOf = (id) => level().wires.find((w) => w.id === id);

/* ---- keeping it, and undo ---- */
let kept = design, last = JSON.stringify(design);
const past = [], future = [];
const MOST_UNDO = 200;

/* Every letter is kept as it is typed, so closing the tab loses nothing. Saves are made one after another. */
let saving = Promise.resolve();
function keep() { if (wanted) keepChanges(); else keepPlace(); }
function keepPlace() {
  const now = structuredClone(design);
  saving = saving.then(() => place.save(now, kept)).then(
    () => { kept = now; tellKept(); }, // only what was kept is what the next save is told apart from
    notKept);
}
function tellKept() {
  const n = unsaved();
  $("kept").textContent = (seen !== "needs" && whyNot()) || (!wanted ? (design.saved ? "Saved to flo2" : "Kept in this browser") : sent && !sending ? "Your last save may not be complete" : n ? `${n} ${n === 1 ? "change" : "changes"} not saved to flo2 yet` : keptAs);
  $("kept").className = "";
}
/* What is not in flo2 yet stays in this browser until it is. */
const draft = () => draftOf(wanted, whoIsIt());
function keepChanges() {
  try {
    const all = base && changesBetween(base, design);
    if (asking) all.words.push(...asking.filter((c) => !c.gone).map(({ id, field, was, yours }) => ({ id, field, was: was ?? "", now: yours })));
    draft().write(sent ? { visit, base, sent, design } : waits() ? { visit, changes: all } : null);
    tellKept();
  } catch (e) { notKept(e); }
}
const notKept = (e) => { $("kept").textContent = "Not kept: " + (e.name === "QuotaExceededError" ? "this browser has no room left for it." : e.message); $("kept").className = "bad"; };
/* Boxes were moved: their places are no change to the design, and flo2 has them at once. */
function moved() {
  if (wanted) {
    const at = new Map(); (function each(l) { for (const b of l.boxes) { at.set(b.id, b); if (b.inside) each(b.inside); } })(design.top);
    (function each(l) { for (const b of l.boxes) { const now = at.get(b.id); if (now) { b.x = now.x; b.y = now.y; } if (b.inside) each(b.inside); } })(base.top);
    keptAs = "Places kept in flo2";
    keepPlace();
  }
  changed();
}
/* One step for undo. A run of typing is one step: this is called when the field is left. */
function step() {
  const now = JSON.stringify(design);
  if (now === last) return;
  past.push(last); if (past.length > MOST_UNDO) past.shift();
  future.length = 0; last = now;
  buttons();
}
function changed() { keep(); step(); }
function travel(back) {
  if (sending) return;
  step(); // whatever is being typed now
  const [from, to] = back ? [past, future] : [future, past];
  if (!from.length) return;
  to.push(last); last = from.pop();
  const was = whereAll(design);
  design = JSON.parse(last);
  if (wanted && whereAll(design, was) !== whereAll(design)) moved(); else keep();
  go({ keepView: true });
}
/* Where its boxes sit, as one text; with `was`, the places those have there. */
function whereAll(drawing, was) {
  const old = was && new Map(JSON.parse(was)), at = [];
  (function each(l) { for (const b of l.boxes) { at.push([b.id, old?.get(b.id) ?? [b.x, b.y]]); if (b.inside) each(b.inside); } })(drawing.top);
  return JSON.stringify(at);
}
/* Only when the words are others: Safari sends no click for a button whose words are written again, even the same, while it is being
   pressed, and leaving a field to press one comes here. */
function words(id, text) { if ($(id).textContent !== text) $(id).textContent = text; }
function buttons() {
  $("undo").disabled = sending || !past.length; $("redo").disabled = sending || !future.length;
  $("fit").disabled = !level().boxes.length;
  $("arrange").disabled = locked() || !level().boxes.length;
  $("clear").disabled = sending || !design.top.boxes.length || isUntouched(design);
  words("clear", design.saved ? "Start another" : "Start over");
  $("save").disabled = locked() || (!!wanted && !waits());
  words("save", sending ? "Saving…" : wanted ? "Save changes" : design.saved ? "Saved" : "Save to flo2");
  $("empty").textContent = level().boxes.length ? "" : wanted && !design.opened ? "" : wanted && !path.length ? "This design has no parts yet, so there is nothing to draw." : viewOnly && !wanted ? "There is no drawing here yet.\nDraw one on a computer; a phone can show it but not change it. You can start with its requirements here: press Requirements above."
    : `Nothing inside "${nameOf(boxesOnPath().at(-1))}" yet.${locked() ? "" : "\nDouble-click anywhere to add a part."}`;
}

/* ---- the drawing ---- */
const drawing = createDrawing($("canvas"), {
  kinds: KINDS, nameOf, wireName, leadsOn, viewOnly,
  onMoved: moved,
  onPick: panel,
  onOpen: further,
  onBlank: (x, y) => (path.length || manyAtTop() ? add("part", x - 115, y) : say("Parts go inside the whole system: double-click its box to look inside.")),
  onDelete: remove,
  onJoin: join,
});

/* The design has no one box that is the whole system, so a part can stand at the top. */
const manyAtTop = () => !!base && !oneWhole(base);
const asHere = (thing) => (wanted ? inDesign(thing) : thing);
function add(kind, x, y) {
  if (locked()) return;
  const box = asHere(newBox(kind, ...(x === undefined ? drawing.freePlace() : [x, y])));
  level().boxes.push(box);
  drawing.show(); changed(); pick({ boxes: [box.id] }, true);
}
function join(fromId, toId) {
  if (locked()) return;
  const from = boxOf(fromId), to = boxOf(toId), why = whyNotJoin(from, to);
  if (why) { say(why); return; }
  const wire = asHere(newWire(from, to));
  level().wires.push(wire);
  drawing.show(); changed(); pick({ wire: wire.id }, true);
}
function remove() {
  const gone = drawing.picked;
  if (!gone || locked()) return;
  if (gone.boxes && gone.boxes.some((id) => boxOf(id) === system())) { say("This box is the whole system, so it stays." + (wanted ? "" : ' "Start over" empties the page.')); return; }
  for (const id of gone.boxes ?? [gone.wire]) takeOut(design, id);
  drawing.show(); changed(); pick(null); drawing.focus();
}
function lookInside(id) {
  if (!KINDS[boxOf(id).kind].holds) return;
  path.push(id); go();
}
/* ---- a part that has a design of its own ---- */
const designsOf = (b) => b.designs ?? [];
function leadsOn(b) { return designsOf(b).length > 0; } // the drawing asks while this file is still being read
/* Further in: what is drawn inside, and else the one design of its own there is. */
function further(id) {
  const b = boxOf(id), its = designsOf(b);
  if (!b.inside?.boxes.length && its.length === 1 && its[0].may_open) leaveFor(its[0]); else lookInside(id);
}
/* The names from here to another design, and this page's own address made the level it is left at, so that Back leads there. */
const here = (n = path.length) => addressOf({ design: wanted, in: path[n - 1] });
const wayOn = () => wayOnFrom([{ name: topName(), href: here(0) }, ...boxesOnPath().map((b, i) => ({ name: nameOf(b), href: here(i + 1) }))]);
function leaveFor(other) { step(); history.replaceState(history.state, "", here()); goTo(openOther(other), wayOn()); }
const toOther = (other, words) => (other.may_open ? linkTo(words, openOther(other), () => { step(); history.replaceState(history.state, "", here()); return wayOn(); }) : el("span", { className: "quiet", textContent: `${other.name} (you can't open it)` }));
/* Entered from the level of a hub that has the same name, this is the design itself. */
const topName = () => (design.opened ? design.opened.name + (wayHere.at(-1)?.name === design.opened.name ? " itself" : "") : "Overview");
function pick(what, type) {
  drawing.pick(what); panel(what);
  const name = type && $("panel").querySelector("input");
  if (name) name.focus();
}

/* Show the level the path leads to, as far as it still leads. */
function go(how) {
  if (shown) { closeShape(); history.replaceState({ ...history.state, shape: undefined }, "", here()); }
  let l = design.top;
  path = path.slice(0, path.findIndex((id) => { const b = l.boxes.find((x) => x.id === id); l = b && b.inside; return !l; }) >>> 0);
  drawing.allow({ change: !locked(), move: !locked() });
  $("message").textContent = "";
  if (wanted && design.opened && asked.has("in") && asked.get("in") !== path.at(-1)) { asked.delete("in"); history.replaceState(history.state, "", addressOf({ design: wanted })); } // no longer where it says
  views(); if (seen !== "shapes") making?.leave(); if (seen === "needs") needs.show(how);
  trail(); about(); buttons(); if (seen === "shapes") shapesView(how?.at); else { palette(); panel(null); }
  if (whyNot() || seen === "needs") tellKept();
  if (seen === "drawing") drawing.open(level(), how); // last: it is fitted to the room these leave it
}

function trail() {
  const up = (n) => () => { path = path.slice(0, n); go(); };
  showTrail([{ name: topName(), go: up(0) }, ...boxesOnPath().map((b, i) => ({ name: nameOf(b), go: up(i + 1) })), ...(shown ? [{ name: shown.file }] : [])]);
}
/* What the whole design is for, at every level. Where it can't be written and says nothing, there is no box. */
const purpose = $("about").querySelector("textarea");
purpose.oninput = () => { if (!design.top.boxes.length && !wanted) design = newDrawing(); design.about = purpose.value || undefined; keep(); buttons(); };
purpose.onchange = step;
function about() {
  const now = design.about ?? "", off = seen === "drawing" ? locked() : shut(), asks = sending || !off;
  $("about").hidden = !now && (!asks || (!!wanted && !design.opened));
  $("about").querySelector("span").textContent = asks && !wanted ? ABOUT.asks : ABOUT.says;
  purpose.readOnly = off; purpose.maxLength = Math.max(MOST.text, now.length);
  if (purpose.value !== now) purpose.value = now;
}
function palette() {
  if (wanted) $("palette").hidden = viewOnly || !design.opened?.mayChange;
  $("palette").replaceChildren(el("h2", { textContent: "Add" }), ...kindsAt(path.length, manyAtTop()).map((id) => {
    const b = button(KINDS[id].label, () => add(id), { disabled: locked() });
    b.style.setProperty("--kind", KINDS[id].color);
    return b;
  }));
}

/* ---- the details ---- */
function field(label, tag, of, key, after, more) {
  const input = el(tag, { value: of[key], readOnly: locked(), maxLength: Math.max(MOST[key] ?? MOST.text, of[key].length), ...more });
  input.oninput = () => { of[key] = input.value; after(); keep(); buttons(); };
  input.onchange = step;
  return el("label", {}, label, input);
}
function choice(label, options, value, set, more) {
  const s = el("select", { disabled: locked(), onchange: () => set(s.value), ...more }, options.map(([v, t]) => new Option(t, v, false, v === value)));
  return el("label", {}, label, s);
}
const toBox = (b) => button(`${nameOf(b)}`, () => pick({ boxes: [b.id] }), { title: KINDS[b.kind].label });
const wireWords = (w) => `${nameOf(boxOf(w.from))} ${{ forward: "→", back: "←", both: "↔" }[w.flow] ?? "–"} ${nameOf(boxOf(w.to))}: ${wireName(w)}`;
const toWire = (w) => button(wireWords(w), () => pick({ wire: w.id }));

/* The record of the design a picked thing is, if it is in the design yet. */
function recordOf(what) {
  const id = what?.wire ? rootOf(what.wire) : what?.boxes?.length === 1 ? what.boxes[0] : undefined;
  return id && isIn(base, what.wire ?? id) ? id : undefined;
}
/* Where a record stands on the drawing: { path, pick }. A thing a part does is that part. */
function standsAt(id, l = design.top, path = []) {
  for (const b of l.boxes) if (b.id === id || b.does?.some((f) => f.id === id)) return { path, pick: { boxes: [b.id] } };
  const w = l.wires.find((x) => rootOf(x.id) === id);
  if (w) return { path, pick: { wire: w.id } };
  for (const b of l.boxes) { const further = b.inside && standsAt(id, b.inside, [...path, b.id]); if (further) return further; }
}
function panel(what) {
  step(); // the field being left may go before it can say it was changed
  if (wanted && design.opened) { const record = recordOf(what); showViews("drawing", { design: wanted, ...(record ? { record } : { in: path.at(-1) }) }); }
  const l = level();
  $("panel").replaceChildren(...(!what ? overview(l) : what.wire ? wirePanel(wireOf(what.wire)) : what.boxes.length > 1 ? several(what.boxes) : boxPanel(boxOf(what.boxes[0]), l)).flat().filter((n) => n != null));
}
function overview(l) {
  return [
    design.saved ? saved(design.saved) : el("h2", { textContent: design.opened && !path.length ? design.opened.name : "Details" }),
    design.opened ? notSavedYet() : null,
    el("p", { className: "quiet", textContent: wanted && !viewOnly ? (!design.opened ? "" : locked() && !sending ? "Pick a box or a wire to read it. Double-click a part to look inside."
        : "Pick a box or a wire to change it. Drag from a ＋ to another box to join them. Double-click a part to look inside" + (path.length ? ", or an empty place to add one." : ".") + " What you change goes into the design when you save. Where the boxes sit is kept by itself.") : viewOnly ? "Tap a box or a wire to read it. Tap a part twice to look inside."
      : design.saved ? "Pick a box or a wire to read it. Double-click a part to look inside."
      : !path.length ? "This is your whole system, and what is around it. Double-click its box to draw the parts inside. Add the people and outside systems it deals with here, and drag from a ＋ to another box to join them."
      : l.boxes.length ? "Pick a box or a wire. Drag from a ＋ to another box to join them. Double-click a part to look inside, or an empty place to add one." : "What you draw is listed here." }),
    design.opened && !path.length ? [waiting(), takenOut(), el("div", { className: "shapes" }, everyShape())] : null,
    l.boxes.length ? [el("h3", { textContent: "Boxes" }), list(l.boxes.map(toBox))] : null,
    l.wires.length ? [el("h3", { textContent: "Interfaces" }), list(l.wires.map(toWire))] : null,
    !path.length && design.opened ? notDrawn(design.opened) : null,
  ].flat(2);
}
function notDrawn({ notDrawn, partsElsewhere }) {
  const n = notDrawn.length + partsElsewhere.length;
  return n ? el("details", {}, el("summary", { textContent: `In the design and not drawn: ${n}` }), el("ul", {}, notDrawn.map((t) => el("li", { textContent: t })),
    partsElsewhere.map((d) => el("li", {}, "A design that is a part of this one, and no box says which: ", toOther(d, d.name))))) : null;
}
/* What is not in flo2 yet, and the way back from it. */
function notSavedYet() {
  if (!waits() || locked()) return null;
  const said = inWords(base, design);
  return [
    el("h3", { textContent: "Not saved yet" }),
    sent ? el("p", { textContent: "flo2 did not say how your last save ended. Save again to finish it: nothing is saved twice." }) : null,
    asking ? el("p", { textContent: "Something you changed was changed elsewhere too." }) : null,
    el("ul", { className: "said-so" }, said.map((t) => el("li", { textContent: t }))),
    el("div", { className: "actions" }, button("Save changes", () => saveChanges()), sent ? null : button("Drop these changes", drop)),
  ];
}
/* A step like any other, so undo brings them back. */
function drop() {
  asking = null; design = structuredClone(base); changed(); go({ keepView: true });
  say("Dropped. Undo brings your changes back, until you close this page.");
}
/* What was changed on this page waits in the design for a chat, whoever changed it. */
function waiting() {
  if (!design.opened.waiting) return null;
  return [
    el("h3", { textContent: "Waiting for a chat" }),
    el("p", { className: "quiet", textContent: "What was changed on this page is in the design. Its needs, files and checks may not fit it yet. To bring them into line, say this in a chat that has flo2 connected:" }),
    toSay(`Open my flo2 design "${design.opened.name}" and take up what was changed on flo2.io.`),
  ];
}
/* Taken out here, by anyone: it stays in the design's history and can come back. */
function takenOut() {
  const out = design.opened.takenOut;
  if (!out.length) return null;
  const back = (id, yes) => { design.back = [...(design.back ?? []).filter((x) => x !== id), ...(yes ? [id] : [])]; if (!design.back.length) delete design.back; changed(); panel(null); };
  return [el("h3", { textContent: "Taken out on this page" }), el("ul", { className: "said-so" }, out.map((t) => el("li", {},
    `"${t.name}"${t.with.length ? ` with ${t.with.map((n) => `"${n}"`).join(", ")}` : ""} `,
    locked() ? null : design.back?.includes(t.id) ? el("span", { className: "quiet" }, "comes back when you save. ", button("Leave it out", () => back(t.id, false))) : button("Put back", () => back(t.id, true)))))];
}
/* What a person does next with a design that began as a drawing. */
function saved({ name, id }) {
  const ask = `Open my flo2 design "${name}". I drew it on flo2.io. Read it back to me, then ask me what it still needs.`;
  return [
    el("h2", { textContent: `Saved as "${name}"` }),
    el("p", {}, "It is a new design of yours in flo2, with every box, wire and word" + (design.needs ? ", and every requirement" : "") + (partsIn(design.top).some((b) => b.shape) ? ", and each shape as a file of its own" : "") + ". To go on, say this in a chat that has flo2 connected:"),
    ...toSay(ask),
    el("p", { className: "quiet" }, el("a", { href: "/account/", textContent: "Your designs" }), " lists it. ", el("a", { href: "/connect/", textContent: "Connect a chat" }), " if you have not yet."),
    el("p", { className: "quiet", textContent: "This picture stays as it was saved. The design itself is changed in a chat, or here once you open it:" }),
    el("p", {}, el("a", { href: addressOf({ design: id }), textContent: "Open the design as it is now" })),
  ];
}
const several = (ids) => [el("h2", { textContent: `${ids.length} boxes` }), el("p", { className: "quiet", textContent: "Drag one to move them all." }),
  locked() ? null : el("div", { className: "actions" }, button("Delete them", remove))];

function boxPanel(b, l) {
  const whole = b === system(), kind = KINDS[b.kind], mine = l.wires.filter((w) => w.from === b.id || w.to === b.id);
  const others = l.boxes.filter((o) => !whyNotJoin(b, o));
  const target = el("select", {}, others.map((o) => new Option(nameOf(o), o.id)));
  const wires = mine.map((w) => [w, toWire(w)]), renamed = () => { drawing.redress([b.id]); for (const [w, shown] of wires) shown.textContent = wireWords(w); };
  return [
    el("h2", { textContent: whole ? "The whole system" : kind.label }),
    field(whole && !wanted ? "Name, also the design's" : "Name", "input", b, "name", renamed),
    whole && wanted && !locked() ? el("p", { className: "quiet", textContent: `This is the name of the box. In your list of designs it stays "${design.opened.name}".` }) : null,
    designsOf(b).length ? [el("h3", { textContent: designsOf(b).length > 1 ? "Has designs of its own" : "Has a design of its own" }), el("ul", { className: "said-so" }, designsOf(b).map((d) => el("li", {}, toOther(d, d.name))))] : null,
    el("div", { className: "shapes", box: b.id }, shapesOf(b.id)),
    wanted || whole || viewOnly || !kind.holds || (shut() && !b.shape) ? null : el("div", { className: "actions" }, button(b.shape ? "See its shape" : "Give it a shape", () => { step(); seen = "shapes"; go({ at: b.id }); })),
    b.does ? does(b) : field(wanted ? kind.says : kind.asks, "textarea", b, "text", () => drawing.redress([b.id])),
    el("div", { className: "actions" }, kind.holds ? button("Look inside", () => (locked() ? further : lookInside)(b.id)) : null, locked() || whole ? null : button("Delete", remove)),
    mine.length ? [el("h3", { textContent: "Interfaces" }), list(wires.map(([, shown]) => shown))] : null,
    locked() || !others.length ? null : el("div", { className: "row" }, el("label", {}, "Join to", target), button("Join", () => join(b.id, target.value))),
  ].flat();
}
/* What a part of a design is for, and each thing it does, each to be changed on its own. */
function does(b) {
  const here = (id, key, value) => { setText(design, id, key, value); drawing.redress([b, ...holdersOf(design, id)].map((x) => x.id).filter(boxOf)); };
  const one = (f) => {
    const others = holdersOf(design, f.id).filter((x) => x !== b).map((x) => `"${nameOf(x)}"`);
    return el("div", { className: "one" },
      f.name === undefined ? null : field("Name", "input", f, "name", () => here(f.id, "name", f.name)),
      field(f.name === undefined ? "It does this" : "In more words", "textarea", f, "words", () => here(f.id, "words", f.words), { rows: 2 }),
      others.length ? el("p", { className: "quiet", textContent: `${others.join(" and ")} ${others.length > 1 ? "do" : "does"} this too. A change here is a change there.` }) : null,
      locked() ? null : button("Take this out", () => { takeOut(design, f.id); drawing.show(); changed(); pick({ boxes: [b.id] }); }));
  };
  return [
    locked() && !b.purpose ? null : field("What it is for, in short", "textarea", b, "purpose", () => here(b.id, "purpose", b.purpose), { rows: 2 }),
    b.does.length || !locked() ? el("h3", { textContent: "What it does" }) : null,
    ...b.does.map(one),
    locked() ? null : button(b.does.length ? "Add another thing it does" : "Add something it does", () => {
      b.does.push(newFunction()); changed(); pick({ boxes: [b.id] });
      [...$("panel").querySelectorAll(".one textarea")].at(-1).focus();
    }),
  ];
}
function wirePanel(w) {
  const from = boxOf(w.from), to = boxOf(w.to), a = nameOf(from), b = nameOf(to);
  const set = (key) => (value) => { w[key] = value; setText(design, rootOf(w.id), "way", wayOf(w)); drawing.show(); changed(); };
  const settled = !!base && isIn(base, w.id), free = mayOffer(from) && mayOffer(to) && !settled;
  const text = (label, key, more) => field(label, "textarea", w, key, () => setText(design, rootOf(w.id), key, w[key]), more);
  return [
    el("h2", { textContent: "Interface" }),
    el("p", {}, `Between ${a} and ${b}`),
    field("Name", "input", w, "name", () => { setText(design, rootOf(w.id), "name", w.name); drawing.redress([w.from, w.to]); }),
    w.ends ? el("p", { className: "quiet", textContent: `Offered by ${w.ends.offered.join(", ")}. Used by ${w.ends.used.join(", ")}.` }) : null,
    wanted ? [text("What passes over it", "about", { rows: 2 }), text("Details", "details")] : field("What should it do?", "textarea", w, "text", () => {}),
    choice("Which way do things flow?", [...Object.entries(FLOWS).map(([v, words]) => [v, words(a, b)]), ...(w.flow === "unsaid" ? [["unsaid", UNSAID]] : [])], w.flow, set("flow")),
    choice("Which side offers it?", [["from", a], ["to", b]].filter((o) => free || o[0] === w.offers), w.offers, set("offers"), free ? {} : { disabled: true }),
    locked() || free ? null : el("p", { className: "quiet", textContent: settled ? "Which side offers it was settled when it was made. To turn it round, delete it and join the two again." : "Only a part can offer an interface." }),
    locked() ? null : el("div", { className: "actions" }, button("Delete", remove)),
  ].flat();
}

/* ---- saving it to flo2 ---- */
/* ---- the shapes of its parts ---- */
/* What flo2 holds of them, asked once the drawing is there, and `shown`, the one that is open in the drawing's place: { file, stop, view? }. */
let shapes = [], noShapes = "", shown = null;
const largeness = (n) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`);
const toShape = (s) => button(`${s.file} (${largeness(s.bytes)})`, () => openShape(s.file));
function shapesOf(id) {
  const its = shapes.filter((s) => s.boxes.some((x) => x.id === id));
  return its.length ? [el("h3", { textContent: its.length > 1 ? "Its shapes" : "Its shape" }), list(its.map(toShape))] : [];
}
/* At the top, all of them; one that no box has is told apart, since a chat has to say whose shape it is. */
function everyShape() {
  if (noShapes) return [el("p", { className: "quiet", textContent: noShapes })];
  const has = (s) => s.boxes.some((x) => standsAt(x.id)), its = shapes.filter(has), nobodys = shapes.filter((s) => !has(s));
  return [
    its.length ? [el("h3", { textContent: "Shapes" }), list(its.map((s) => el("div", {}, toShape(s), el("p", { className: "quiet of", textContent: s.boxes.map((x) => x.name).join(", ") }))))] : [],
    nobodys.length ? [el("h3", { textContent: "Shapes of no box" }), list(nobodys.map(toShape)), el("p", { className: "quiet", textContent: "The design does not say which part has this shape. A chat can: name the file and the part." })] : [],
  ].flat();
}
/* Into the panel that is there, touching nothing else of it: someone may be typing in it. */
function tellShapes() { for (const at of $("panel").querySelectorAll(".shapes")) at.replaceChildren(...(at.box ? shapesOf(at.box) : everyShape()).flat()); }

const shapeFirst = asked.get("shape"); // in the address this page was opened with
const shapeAsked = () => new URLSearchParams(location.search).get("shape");
/* `step` is a step of the browser's own, so its Back closes the shape; not when the address already names it. */
async function openShape(file, { step: further = true } = {}) {
  step(); closeShape();
  const stop = new AbortController(), mine = shown = { file, stop }, s = shapes.find((x) => x.file === file), picked = drawing.picked;
  mine.back = picked;
  const at = addressOf({ design: wanted, in: path.at(-1), shape: file });
  if (further) history.pushState({ ...history.state, shape: true }, "", at); else if (shapeAsked() !== file) history.replaceState(history.state, "", at);
  $("shape").hidden = false; trail();
  const said = el("p", { role: "status", textContent: `Opening ${file}${s ? ` (${largeness(s.bytes)})` : ""}…` });
  $("shape").replaceChildren(said);
  $("panel").replaceChildren(...shapePanel(file, s));
  try {
    const label = `The shape in ${file}. Arrow keys turn it, + and - bring it closer and further away.`, steps = /\.steps\.json$/i.test(file), bringIt = () => fileInFlo2(wanted, file, stop.signal);
    const [{ showShape, openNumbers }, bytes] = await Promise.all([import(steps ? "./numbers.js" : "./shape.js"), bringIt()]);
    if (shown !== mine) return;
    if (steps) {
      const numbers = await openNumbers({ box: $("shape"), file, bytes, label, may: !!design.opened?.mayChange, enter: (body) => recordsInFlo2(wanted).enter("numbers", { visit, ...body }), again: bringIt, changed: () => { if (shown === mine) $("panel").replaceChildren(...shapePanel(file, s, mine.view, mine.numbers)); } });
      if (shown !== mine) { numbers.close(); return; }
      mine.numbers = numbers; Object.defineProperty(mine, "view", { get: () => numbers.view });
      if (numbers.unknown) $("shape").replaceChildren(el("p", { textContent: "This page can't draw this shape yet. Its numbers are beside it." }));
      $("panel").replaceChildren(...shapePanel(file, s, numbers.view, numbers));
      return;
    }
    const view = await showShape($("shape"), bytes, file, label);
    if (shown !== mine) { view.close(); return; }
    mine.view = view;
    $("panel").replaceChildren(...shapePanel(file, s, view));
    $("shape").querySelector("canvas").focus({ preventScroll: true });
  } catch (e) {
    if (shown !== mine) return;
    console.warn(e);
    $("shape").replaceChildren(said); // a try that failed late may have left something there
    said.textContent = e instanceof TypeError ? "The part of this page that shows shapes did not load. Check your connection, then open it again." : e.message;
  }
}
function closeShape() {
  if (!shown) return;
  shown.stop.abort(); (shown.numbers ?? shown.view)?.close(); shown = null;
  $("shape").hidden = true; $("shape").replaceChildren();
}
/* The drawing as it was left, with the same box picked. */
function backToDrawing() { const { back } = shown; closeShape(); trail(); panel(back); drawing.focus(); }
function leaveShape() { if (history.state?.shape) history.back(); else { history.replaceState(history.state, "", here()); backToDrawing(); } }
addEventListener("popstate", () => { if (!wanted) return; const file = shapeAsked(); if (file && file !== shown?.file) openShape(file, { step: false }); else if (!file && shown) backToDrawing(); });
function shapePanel(file, s, view, numbers) {
  const whose = s?.boxes.map((x) => x.name).join(", ");
  const from = (words, side) => button(words, () => view.look(side));
  const ticks = view && view.pieces.length > 1 ? view.pieces.map((p, i) => [p, el("input", { type: "checkbox", checked: true, onchange: (e) => p.show(e.target.checked) }), p.name || `Piece ${i + 1}`]) : [];
  const all = (yes) => { for (const [p, tick] of ticks) { tick.checked = yes; p.show(yes); } };
  return [
    el("h2", { textContent: file }),
    whose ? el("p", { textContent: `The shape of ${whose}` }) : null,
    numbers ? numbers.told() : null,
    view ? [
      numbers ? null : el("p", {}, "Width, depth and height: ", el("strong", { textContent: sizeWords(view.size, view.unit) }), view.unit === null ? el("span", { className: "quiet", textContent: " in the file's own units, which this kind of file does not name. Millimetres are usual." }) : null),
      el("div", { className: "actions" }, from("Front", "front"), from("Side", "side"), from("Top", "top"), from("From a corner", "corner")),
      ticks.length ? [el("h3", { textContent: `Its ${ticks.length} pieces` }), el("div", { className: "ticks" }, ticks.map(([, tick, name]) => el("label", {}, tick, name))), el("div", { className: "actions" }, button("Show all", () => all(true)), button("Hide all", () => all(false)))] : null,
      el("p", { className: "quiet", textContent: viewOnly ? "Drag to turn it. Pinch to come closer, and move it with two fingers." : "Drag to turn it, scroll to come closer, and drag with the right button to move it. The arrow keys turn it too." }),
    ] : null,
    el("div", { className: "actions" }, button("Back to the drawing", leaveShape)),
  ].flat(3).filter((n) => n != null);
}

async function save(how) {
  if (shut()) return;
  step();
  const system = systemOf(design);
  if (!/[\p{L}\p{N}]/u.test(system.name)) { nameIt("Give the whole system a name first: it becomes the name of the design."); return; }
  sending = true; // it stays as it is until flo2 has answered, so what is saved is what is seen
  go({ keepView: true });
  const { design: made, asked, why, savedAs } = await saveToFlo2(design, how).catch((e) => ({ why: `Not saved: ${e.message}` }));
  if (asked) return; // on the way to signing in; the drawing is kept here
  sending = false;
  if (made) {
    design.saved = made;
    past.length = future.length = 0; last = JSON.stringify(design); // undo leads into what is now a design
    keep();
  }
  if (made || savedAs) seen = "drawing"; // what comes next is said beside the drawing
  go({ keepView: true });
  if (made) return;
  if (!savedAs) { say(why, { stay: true }); return; }
  $("panel").prepend(el("h2", { textContent: "Not saved" }), el("p", { textContent: why }),
    el("div", { className: "actions" }, button("Make this another design", () => { design = asAnother(design); changed(); nameIt("Give it another name, then save."); })));
}
/* ---- saving what was changed in a design that is there ---- */
async function saveChanges(confirmed) {
  if (locked()) return;
  step();
  if (!waits()) return;
  if (asking) { if (asking.every((c) => c.gone || c.mine !== undefined)) settle(); else ask(); return; }
  const empty = emptied(design);
  if (empty) { path = empty.path; go(); pick({ boxes: [empty.box.id] }); say(`Say what "${nameOf(empty.box)}" does, or take that line out.`, { stay: true }); return; }
  sent ??= { save: newId("save"), shown: structuredClone(design) };
  sending = true;
  keepChanges(); // if this page is closed before flo2 answers, the next one knows
  go({ keepView: true });
  let out, trouble_;
  try {
    await saving; // the places moved just before
    out = await place.change({ visit, save: sent.save, ...changesBetween(base, sent.shown), ...(confirmed ? { confirmed } : {}) });
    if (out.written) out = { ...out, drawing: (await place.open()).drawing }; // all but the clashes is in the design
  } catch (e) { trouble_ = e; }
  sending = false;
  if (trouble_) {
    if (!trouble_.unknown && !out) sent = null; // flo2 said no, and nothing was written
    keepChanges(); go({ keepView: true });
    $("panel").prepend(el("h2", { textContent: trouble_.unknown || out ? "Not known to be saved" : "Not saved" }), ...trouble(trouble_));
    return;
  }
  if (!out.drawing) {
    const { shown } = sent;
    sent = null;
    keepChanges(); go({ keepView: true });
    if (out.behind) confirmIt(out); else clashed(out.clashes, out.made, shown);
    return;
  }
  /* In the design. What was changed while nobody knew, is put onto the design as it is now. */
  const later = renamed(changesBetween(sent.shown, design), out.made);
  sent = null; path = path.map((id) => out.made[id] ?? id);
  take(out.drawing, { keepView: true, later, places: whereNow(design, out.made) });
  keptAs = "Saved to flo2"; keepChanges();
  if (out.clashes) clashed([...out.clashes, ...(asking ?? [])]);
  else if (asking) ask();
  else if (waits()) saveChanges();
}
/* Where each box was, under the ids flo2 gave: a box nobody placed stays where the page had put it. */
const whereNow = (drawing, made) => new Map(JSON.parse(whereAll(drawing)).map(([id, at]) => [made[id] ?? id, at]));
/* A thing a part did that was there and is now empty: flo2 keeps no such thing. */
function emptied(drawing) {
  const known = new Set(); (function each(l) { for (const b of l.boxes) { for (const f of b.does ?? []) known.add(f.id); if (b.inside) each(b.inside); } })(base.top);
  return (function find(l, path) {
    for (const box of l.boxes) {
      if (box.does?.some((f) => known.has(f.id) && (!f.words.trim() || f.name === "") && !same(f))) return { box, path };
      const inner = box.inside && find(box.inside, [...path, box.id]);
      if (inner) return inner;
    }
  })(drawing.top, []);
}
const same = (f) => !changesBetween(base, design).words.some((w) => w.id === f.id);
function confirmIt({ behind, confirm }) {
  $("panel").replaceChildren(el("h2", { textContent: "More goes with it" }), el("p", { textContent: "Nothing is saved yet. What you took out has more to it than the picture shows:" }),
    el("ul", { className: "said-so" }, behind.map((t) => el("li", { textContent: t }))),
    el("p", { className: "quiet", textContent: "It all stays in the design's history, and you can put it back here." }),
    el("div", { className: "actions" }, button("Take it out and save", () => saveChanges(confirm)), button("Go back", () => panel(null))));
}
/* Changed elsewhere: from here on `base` says what is there now, and the person says which of the two stands. A thing this page made in a
   save that was cut off, and somebody changed since, is known to flo2 by another id: that save is finished with their words, and the
   person's, where they stand, follow. */
function clashed(clashes, made = {}, shown) {
  const ours = Object.fromEntries(Object.entries(made).map(([page, id]) => [id, page]));
  const added = shown && new Set(Object.values(changesBetween(base, shown).add).flat().map((x) => x.id));
  asking = clashes.map((c) => {
    const page = added?.has(ours[c.id]) ? ours[c.id] : undefined, id = page ?? c.id;
    if (c.gone) { for (const d of [base, design]) takeOut(d, id); return { ...c, id }; }
    const yours = shown ? textIn(design, id, c.field) ?? c.yours : c.yours; // they may have gone on typing since that save
    if (page) sent ??= { save: newId("save"), shown };
    for (const d of page ? [sent.shown, design] : [base, design]) setText(d, id, c.field, c.now);
    return { ...c, id, yours };
  });
  past.length = future.length = 0; last = JSON.stringify(design); // undo would lead back to what is no longer there
  keepChanges(); go({ keepView: true }); ask();
}
const FIELD = { name: "Name", purpose: "What it is for", words: "Words", about: "What passes over it", details: "Details", way: "Direction" };
const WAY = { from: "From the side that offers it", to: "To the side that offers it", both: "Both ways", unsaid: UNSAID };
function ask() {
  const open = () => asking.some((c) => !c.gone && c.mine === undefined), go_on = button("Save changes", settle, { disabled: open() });
  const shown = (c, t) => (c.field === "way" ? WAY[t] : t.trim() ? t : "(nothing)");
  const which = (c, mine, label, t) => el("label", { className: "stands" }, el("input", { type: "radio", name: `clash-${asking.indexOf(c)}`, checked: c.mine === mine, onchange: () => { c.mine = mine; go_on.disabled = open(); } }), label, el("p", { className: "said", textContent: shown(c, t) }));
  $("panel").replaceChildren(el("h2", { textContent: "Changed elsewhere meanwhile" }),
    el("p", { textContent: "Somebody, or a chat, changed the same thing since you opened this design. Say which stands." }),
    ...asking.map((c) => (c.gone
      ? el("div", { className: "one" }, el("p", {}, c.name ? `"${c.name}" was taken out of the design. What you changed in it can't be saved.` : "Something you changed was taken out of the design."), c.yours ? [el("p", { className: "quiet", textContent: "You had written:" }), el("p", { className: "said", textContent: c.yours })] : "")
      : el("div", { className: "one" }, el("h3", { textContent: c.id === "design" ? ABOUT.says : `${FIELD[c.field]} of "${c.name}"` }), which(c, true, "Yours", c.yours), which(c, false, "In the design now", c.now)))).flat(),
    el("div", { className: "actions" }, go_on));
}
function settle() {
  for (const c of asking) if (c.mine) setText(design, c.id, c.field, c.yours);
  asking = null; step(); keepChanges(); go({ keepView: true });
  saveChanges();
}

function nameIt(words) { path = []; if (seen === "needs" || viewOnly) { seen = "needs"; go({ focus: "name" }); say(words); return; } seen = "drawing"; go(); pick({ boxes: [systemOf(design).id] }, true); say(words); }
$("save").onclick = () => (wanted ? saveChanges() : save());
addEventListener("pageshow", (e) => { if (e.persisted && sending) location.reload(); }); // back from signing in by the Back button

/* ---- the person's hubs and designs ---- */
$("open").onclick = () => { step(); choose(addressOf({ design: wanted ?? undefined }), wanted ? el("p", {}, el("a", { href: location.pathname, textContent: viewOnly ? "The drawing in this browser" : "Draw a new design" })) : null); };

/* ---- the buttons ---- */
if (wanted) for (const id of ["palette", "clear"]) $(id).hidden = true;
if (viewOnly) for (const id of ["palette", "undo", "redo", "arrange", "clear", "save"]) $(id).hidden = true;
$("undo").onclick = () => travel(true);
$("redo").onclick = () => travel(false);
$("arrange").onclick = () => drawing.arrange();
$("fit").onclick = () => drawing.fit();
$("clear").onclick = () => {
  const was = design.saved;
  step(); design = newDrawing(); path = []; changed(); go({ focus: "name" }); if (seen === "drawing") pick({ boxes: [systemOf(design).id] }, true);
  if (!was) say("Started over. Undo brings your drawing back, until you close this page.");
};
document.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (!(e.ctrlKey || e.metaKey) || viewOnly || shown || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !["z", "y"].includes(key)) return;
  e.preventDefault();
  travel(key === "z" && !e.shiftKey);
});

/* ---- start ---- */
/* `places`: where boxes that come without one had been put. `later`: changes to put onto it, and `asking` is then what they clash with. */
function take(next, { keepView, later, places } = {}) {
  design = next; kept = structuredClone(next);
  if (places) (function each(l) { for (const b of l.boxes) { if (b.x === undefined && places.has(b.id)) [b.x, b.y] = places.get(b.id); if (b.inside) each(b.inside); } })(design.top);
  drawing.place(design.top);
  asking = null;
  if (wanted) {
    base = structuredClone(design);
    const clashes = later ? putOnto(design, later) : [];
    if (clashes.length) asking = clashes;
  }
  last = JSON.stringify(design); past.length = future.length = 0;
  if (wanted && design.opened) $("save").hidden = viewOnly || !design.opened.mayChange;
  go({ keepView });
}
/* What was not saved when this design was last open here. */
function takeUp() {
  const left = locked() ? null : draft().read();
  if (!left) return;
  visit = left.visit;
  if (left.sent) { ({ base, sent, design } = left); last = JSON.stringify(design); }
  else take(design, { later: left.changes });
  keepChanges(); go();
  if (asking) ask(); else if (waits()) say("What you had not saved is here again.");
}
let failed = null;
if (wanted) { go(); $("empty").textContent = "Opening the design…"; }
const left = await place.open().catch((e) => { failed = e; return null; });
if (left && asked.has("in")) path = pathTo(asked.get("in"), left.drawing.top);
take(left ? left.drawing : design);
if (wanted && left) takeUp();
if (left && asked.has("record")) { // picked in the other view
  const at = standsAt(asked.get("record"));
  if (at && !asking) { path = at.path; go(); pick(at.pick); } else if (!at) say("That one is not on the drawing.");
  if (path.length) asked.set("in", path.at(-1));
  history.replaceState(history.state, "", here());
}
if (wanted && left) {
  shapesInFlo2(wanted).then((them) => { shapes = them; }, (e) => { noShapes = e.message; }).then(() => { if (shown) return; tellShapes(); if (shapeFirst) openShape(shapeFirst, { step: false }); });
}
if (wanted) { if (left) document.title = `${design.opened.name} · flo2`; else $("panel").replaceChildren(el("h2", { textContent: "Not opened" }), ...trouble(failed)); }
else if (left) tellKept();
else if (!viewOnly) pick({ boxes: [systemOf(design).id] }, true);
if (!wanted && (failed || (left && left.said))) say(failed ? failed.message : left.said, { stay: true });
if (!wanted && pressedBeforeSignIn() && left) save({ back: true });
place.onChangedElsewhere((next) => { if (sending) return; take(next); tellKept(); say("This drawing was changed in another tab. This is how it is now."); });
if (asked.has("check")) window.page = { get shape() { return shown?.view; }, get design() { return design; }, get path() { return path; }, drawing, look: lookInside, get making() { return making; } };
