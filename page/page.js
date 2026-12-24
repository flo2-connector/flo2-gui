/* The page: the drawing on the left, its details on the right, undo, and keeping it. Names and rules come from designs.js. */
import { createDrawing } from "./drawing.js";
import { KINDS, FLOWS, kindsAt, newDrawing, newBox, newWire, nameOf, wireName, whyNotJoin, mayOffer } from "./designs.js";
import { inBrowser as place } from "./keep-in-browser.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.flat().filter((k) => k != null)); return n; };
const button = (textContent, onclick, more) => el("button", { type: "button", textContent, onclick, ...more });
const viewOnly = matchMedia("(pointer: coarse) and (hover: none)").matches; // a design is edited on a computer and viewed on a phone

let design = newDrawing();
let path = []; // the ids of the boxes looked into, outermost first
const boxesOnPath = () => { let l = design.top; return path.map((id) => { const b = l.boxes.find((x) => x.id === id); l = b.inside; return b; }); };
const level = () => (path.length ? boxesOnPath().at(-1).inside : design.top);
const boxOf = (id) => level().boxes.find((b) => b.id === id);
const wireOf = (id) => level().wires.find((w) => w.id === id);

let quiet;
function say(text) { $("message").textContent = text; clearTimeout(quiet); quiet = setTimeout(() => ($("message").textContent = ""), 7000); }

/* ---- keeping it, and undo ---- */
let kept = design, last = JSON.stringify(design);
const past = [], future = [];
const MOST_UNDO = 200;

/* Every letter is kept as it is typed, so closing the tab loses nothing. Saves are made one after another. */
let saving = Promise.resolve();
function keep() {
  const now = structuredClone(design), before = kept;
  kept = now;
  saving = saving.then(() => place.save(now, before)).then(
    () => { $("kept").textContent = "Kept in this browser"; $("kept").className = ""; },
    (e) => { $("kept").textContent = "Not kept: " + (e.name === "QuotaExceededError" ? "this browser has no room left for it." : e.message); $("kept").className = "bad"; });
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
  step(); // whatever is being typed now
  const [from, to] = back ? [past, future] : [future, past];
  if (!from.length) return;
  to.push(last); last = from.pop();
  design = JSON.parse(last);
  keep();
  go({ keepView: true });
}
function buttons() {
  $("undo").disabled = !past.length; $("redo").disabled = !future.length;
  $("arrange").disabled = $("fit").disabled = !level().boxes.length;
  $("clear").disabled = !design.name && !design.top.boxes.length;
  $("empty").textContent = level().boxes.length ? "" : viewOnly ? "There is no drawing here yet.\nDraw one on a computer; a phone can show it but not change it."
    : path.length ? `Nothing inside "${nameOf(boxesOnPath().at(-1))}" yet.\nDouble-click anywhere to add a part.`
    : "Double-click anywhere to add your first part.\nThen type what it should do.";
}

/* ---- the drawing ---- */
const drawing = createDrawing($("canvas"), {
  kinds: KINDS, nameOf, wireName, viewOnly,
  onMoved: changed,
  onPick: panel,
  onOpen: lookInside,
  onBlank: (x, y) => add("part", x - 115, y),
  onDelete: remove,
  onJoin: join,
});

function add(kind, x, y) {
  const box = newBox(kind, ...(x === undefined ? drawing.freePlace() : [x, y]));
  level().boxes.push(box);
  drawing.show(); changed(); pick({ boxes: [box.id] }, true);
}
function join(fromId, toId) {
  const from = boxOf(fromId), to = boxOf(toId), why = whyNotJoin(from, to);
  if (why) { say(why); return; }
  const wire = newWire(from, to);
  level().wires.push(wire);
  drawing.show(); changed(); pick({ wire: wire.id }, true);
}
function remove() {
  const gone = drawing.picked, l = level();
  if (!gone) return;
  if (gone.wire) l.wires = l.wires.filter((w) => w.id !== gone.wire);
  else {
    l.boxes = l.boxes.filter((b) => !gone.boxes.includes(b.id));
    l.wires = l.wires.filter((w) => !gone.boxes.includes(w.from) && !gone.boxes.includes(w.to));
  }
  drawing.show(); changed(); pick(null); drawing.focus();
}
function lookInside(id) {
  if (!KINDS[boxOf(id).kind].holds) return;
  path.push(id); go();
}
function pick(what, type) {
  drawing.pick(what); panel(what);
  const name = type && $("panel").querySelector("input");
  if (name) name.focus();
}

/* Show the level the path leads to, as far as it still leads. */
function go(how) {
  let l = design.top;
  path = path.slice(0, path.findIndex((id) => { const b = l.boxes.find((x) => x.id === id); l = b && b.inside; return !l; }) >>> 0);
  drawing.open(level(), how);
  $("message").textContent = "";
  trail(); palette(); buttons(); panel(null);
}

function trail() {
  const up = (n, name) => button(name, () => { path = path.slice(0, n); go(); });
  const inside = boxesOnPath();
  $("trail").replaceChildren(...(inside.length
    ? [up(0, design.name.trim() || "Untitled drawing"), ...inside.flatMap((b, i) => ["›", i === inside.length - 1 ? el("span", { ariaCurrent: "page", textContent: nameOf(b) }) : up(i + 1, nameOf(b))])]
    : [el("input", { value: design.name, placeholder: "Untitled drawing", ariaLabel: "The drawing's name", maxLength: 80, readOnly: viewOnly,
        oninput() { design.name = this.value; keep(); buttons(); }, onchange: step })]));
}
function palette() {
  $("palette").replaceChildren(el("h2", { textContent: "Add" }), ...kindsAt(path.length).map((id) => {
    const b = button(KINDS[id].label, () => add(id));
    b.style.setProperty("--kind", KINDS[id].color);
    return b;
  }));
}

/* ---- the details ---- */
function field(label, tag, of, key, after) {
  const input = el(tag, { value: of[key], readOnly: viewOnly });
  input.oninput = () => { of[key] = input.value; after(); keep(); };
  input.onchange = step;
  return el("label", {}, label, input);
}
function choice(label, options, value, set, more) {
  const s = el("select", { disabled: viewOnly, onchange: () => set(s.value), ...more }, options.map(([v, t]) => new Option(t, v, false, v === value)));
  return el("label", {}, label, s);
}
const list = (items) => el("ul", { className: "list" }, items.map((b) => el("li", {}, b)));
const toBox = (b) => button(`${nameOf(b)}`, () => pick({ boxes: [b.id] }), { title: KINDS[b.kind].label });
const toWire = (w) => button(`${nameOf(boxOf(w.from))} ${{ forward: "→", back: "←", both: "↔" }[w.flow]} ${nameOf(boxOf(w.to))}: ${wireName(w)}`, () => pick({ wire: w.id }));

function panel(what) {
  step(); // the field being left may go before it can say it was changed
  const l = level();
  $("panel").replaceChildren(...(!what ? overview(l) : what.wire ? wirePanel(wireOf(what.wire)) : what.boxes.length > 1 ? several(what.boxes) : boxPanel(boxOf(what.boxes[0]), l)).flat().filter((n) => n != null));
}
function overview(l) {
  return [
    el("h2", { textContent: "Details" }),
    el("p", { className: "quiet", textContent: viewOnly ? "Tap a box or a wire to read it. Tap a part twice to look inside."
      : l.boxes.length ? "Pick a box or a wire. Drag from a ＋ to another box to join them. Double-click a part to look inside, or an empty place to add one." : "What you draw is listed here." }),
    l.boxes.length ? [el("h3", { textContent: "Boxes" }), list(l.boxes.map(toBox))] : null,
    l.wires.length ? [el("h3", { textContent: "Interfaces" }), list(l.wires.map(toWire))] : null,
  ].flat();
}
const several = (ids) => [el("h2", { textContent: `${ids.length} boxes` }), el("p", { className: "quiet", textContent: "Drag one to move them all." }),
  viewOnly ? null : el("div", { className: "actions" }, button("Delete them", remove))];

function boxPanel(b, l) {
  const kind = KINDS[b.kind], mine = l.wires.filter((w) => w.from === b.id || w.to === b.id);
  const others = l.boxes.filter((o) => !whyNotJoin(b, o));
  const target = el("select", {}, others.map((o) => new Option(nameOf(o), o.id)));
  return [
    el("h2", { textContent: kind.label }),
    field("Name", "input", b, "name", () => drawing.redress([b.id])),
    field(kind.asks, "textarea", b, "text", () => drawing.redress([b.id])),
    el("div", { className: "actions" }, kind.holds ? button("Look inside", () => lookInside(b.id)) : null, viewOnly ? null : button("Delete", remove)),
    mine.length ? [el("h3", { textContent: "Interfaces" }), list(mine.map(toWire))] : null,
    viewOnly || !others.length ? null : el("div", { className: "row" }, el("label", {}, "Join to", target), button("Join", () => join(b.id, target.value))),
  ].flat();
}
function wirePanel(w) {
  const from = boxOf(w.from), to = boxOf(w.to), a = nameOf(from), b = nameOf(to);
  const set = (key) => (value) => { w[key] = value; drawing.show(); changed(); };
  const free = mayOffer(from) && mayOffer(to);
  return [
    el("h2", { textContent: "Interface" }),
    el("p", {}, `Between ${a} and ${b}`),
    field("Name", "input", w, "name", () => drawing.redress([w.from, w.to])),
    field("What should it do?", "textarea", w, "text", () => {}),
    choice("Which way do things flow?", Object.entries(FLOWS).map(([v, words]) => [v, words(a, b)]), w.flow, set("flow")),
    choice("Which side offers it?", [["from", a], ["to", b]].filter((o) => free || o[0] === w.offers), w.offers, set("offers"), free ? {} : { disabled: true }),
    free ? null : el("p", { className: "quiet", textContent: "Only a part can offer an interface." }),
    viewOnly ? null : el("div", { className: "actions" }, button("Delete", remove)),
  ];
}

/* ---- the buttons ---- */
if (viewOnly) for (const id of ["palette", "undo", "redo", "arrange", "clear"]) $(id).hidden = true;
$("undo").onclick = () => travel(true);
$("redo").onclick = () => travel(false);
$("arrange").onclick = () => drawing.arrange();
$("fit").onclick = () => drawing.fit();
$("clear").onclick = () => { step(); design = newDrawing(); path = []; changed(); go(); say("Started over. Undo brings your drawing back, until you close this page."); };
document.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (!(e.ctrlKey || e.metaKey) || viewOnly || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !["z", "y"].includes(key)) return;
  e.preventDefault();
  travel(key === "z" && !e.shiftKey);
});

/* ---- start ---- */
function take(next) { design = next; kept = structuredClone(next); last = JSON.stringify(next); past.length = future.length = 0; go(); }
let trouble = null;
const left = await place.open().catch((e) => { trouble = e.message; return null; });
take(left || design);
if (left) $("kept").textContent = "Kept in this browser";
if (trouble) say(trouble);
place.onChangedElsewhere((next) => { take(next); say("This drawing was changed in another tab. This is how it is now."); });
if (new URLSearchParams(location.search).has("check")) window.page = { get design() { return design; }, get path() { return path; }, drawing };
