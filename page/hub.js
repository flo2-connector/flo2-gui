/* The page of a hub: its designs as boxes, to look at. Nothing is changed or moved here. Names and rules come from hubs.js. */
import { createDrawing } from "./drawing.js";
import { KINDS, nameOf, wireName, wireWords, marksOf, drawingOf, inside } from "./hubs.js";
import { hubInFlo2 } from "./flo2.js";
import { $, el, button, list, viewOnly, asked, addressOf, openOther, wayHere, wayOnFrom, goTo, linkTo, pathTo, showTrail, choose, toSay, trouble } from "./common.js";

const wanted = asked.get("hub");
let hub = { name: "", top: { boxes: [], wires: [] }, notDrawn: [], notRead: [], cannotOpen: 0 }, path = []; // the designs looked into, outermost first
const boxesOnPath = () => { let l = hub.top; return path.map((id) => { const b = l.boxes.find((x) => x.id === id); l = b.inside; return b; }); };
const level = () => boxesOnPath().at(-1)?.inside ?? hub.top;
const boxOf = (id) => level().boxes.find((b) => b.id === id);
const at = (id) => addressOf({ hub: wanted, in: id });

const drawing = createDrawing($("canvas"), {
  kinds: KINDS, nameOf, wireName, viewOnly,
  onPick: panel, onOpen: lookInside, onMoved() {}, onBlank() {}, onDelete() {}, onJoin() {},
});
drawing.allow({ change: false, move: false });

/* A step inside the hub is a step in the browser's history too, so its Back button leads out again. */
function step(id) { history.pushState({ way: wayHere }, "", at(id)); go(); }
function lookInside(id) {
  const b = boxOf(id);
  if (b.inside) step(id); else open(b);
}
/* The names from here to a design: the hub, and each design looked into. */
const way = () => wayOnFrom([{ name: hub.name, href: at() }, ...boxesOnPath().map((b) => ({ name: b.name, href: at(b.id) }))]);
const open = (b) => goTo(to(b), way());
const to = (b) => openOther({ id: b.design, hub: b.hub && b.kind !== "itself" });

/* Show the level the address names. */
function go() {
  path = pathTo(new URLSearchParams(location.search).get("in"), hub.top);
  showTrail([{ name: hub.name, go: () => step() }, ...boxesOnPath().map((b) => ({ name: b.name, go: () => step(b.id) }))]);
  document.title = `${boxesOnPath().at(-1)?.name ?? hub.name} · flo2`;
  $("empty").textContent = level().boxes.length ? "" : "There are no designs in this hub yet.";
  $("fit").disabled = !level().boxes.length;
  panel(null);
  drawing.open(level());
}
addEventListener("popstate", go);

function pick(what) { drawing.pick(what); panel(what); }
const toBox = (b) => button(nameOf(b), () => pick({ boxes: [b.id] }));
const toWire = (w) => button(wireWords(w, boxOf), () => pick({ wire: w.id }));

function panel(what) {
  const l = level(), wire = what?.wire && l.wires.find((w) => w.id === what.wire);
  $("panel").replaceChildren(...(wire ? wirePanel(wire) : what?.boxes?.length === 1 ? boxPanel(boxOf(what.boxes[0]), l) : overview(l)).flat(2).filter((n) => n != null));
}
function overview(l) {
  const here = boxesOnPath().at(-1);
  return [
    el("h2", { textContent: here?.name ?? hub.name }),
    here?.about ? el("p", { className: "words", textContent: here.about }) : null,
    el("p", { className: "quiet", textContent: `Each box is a design. ${viewOnly ? "Tap one to read what it is for. Tap it twice to look inside." : "Pick one to read what it is for. Double-click it to look inside."}` }),
    hub.notRead.length ? [el("p", { textContent: `Not read just now: ${hub.notRead.map((n) => `"${n}"`).join(", ")}. What stands where may change once they are.` }), el("div", { className: "actions" }, button("Look again", () => location.reload()))] : null,
    !here && hub.cannotOpen ? el("p", { textContent: `${hub.cannotOpen} ${hub.cannotOpen === 1 ? "design" : "designs"} in this hub you can no longer open.` }) : null,
    l.boxes.length ? [el("h3", { textContent: "Designs" }), list(l.boxes.map(toBox))] : null,
    l.wires.length ? [el("h3", { textContent: "What uses what" }), list(l.wires.map(toWire))] : null,
    !here && hub.own ? el("p", {}, linkTo("Ideas and notes of this hub", addressOf({ design: hub.own.id }), way)) : null,
    !here && hub.notDrawn.length ? el("details", {}, el("summary", { textContent: `Recorded and not drawn: ${hub.notDrawn.length}` }), el("ul", {}, hub.notDrawn.map((t) => el("li", { textContent: t })))) : null,
  ];
}
function boxPanel(b, l) {
  const mine = l.wires.filter((w) => w.from === b.id || w.to === b.id), marks = marksOf(b);
  return [
    el("h2", { textContent: nameOf(b) }),
    marks.length ? el("p", { className: "quiet", textContent: marks.join(". ") + "." }) : null,
    b.about ? el("p", { className: "words", textContent: b.about }) : b.unread ? null : el("p", { className: "quiet", textContent: "The design does not say what it is for." }),
    el("div", { className: "actions" }, b.inside ? button("Look inside", () => step(b.id)) : null,
      linkTo(b.hub && b.kind !== "itself" ? "Open it as a hub" : inside(b) ? "Open its own drawing" : "Open its drawing", to(b), way)),
    b.no_place ? [el("p", { className: "quiet", textContent: "No design of this hub says how this one belongs to it. To settle it, say this in a chat that has flo2 connected:" }),
      toSay(`In my flo2 hub "${hub.name}", ask me what "${b.name}" is a part of, or whether it belongs to nothing, and record it.`)] : null,
    mine.length ? [el("h3", { textContent: "What uses what" }), list(mine.map(toWire))] : null,
  ];
}
function wirePanel(w) {
  const [from, to] = [boxOf(w.from), boxOf(w.to)], further = w.uses.filter((u) => u.by !== from.name || u.of !== to.name);
  return [
    el("h2", { textContent: wireWords(w, boxOf) }),
    further.length ? [el("p", { textContent: "Recorded between these designs:" }), el("ul", { className: "said-so" }, w.uses.map((u) => el("li", { textContent: `${u.by} uses ${u.of}` })))] : null,
    el("p", { className: "quiet", textContent: "The arrow goes from the design that uses to the one it uses." }),
    list([toBox(from), toBox(to)]),
  ];
}

/* ---- start ---- */
for (const id of ["palette", "undo", "redo", "arrange", "clear", "save"]) $(id).hidden = true;
$("open").onclick = () => choose(at());
$("fit").onclick = () => drawing.fit();
$("empty").textContent = "Opening the hub…";
try {
  hub = drawingOf(await hubInFlo2(wanted).open());
  drawing.place(hub.top);
  go();
} catch (e) {
  $("empty").textContent = "";
  $("panel").replaceChildren(el("h2", { textContent: "Not opened" }), ...trouble(e));
}
if (asked.has("check")) window.page = { get design() { return hub; }, get path() { return path; }, drawing, look: lookInside };
