/* The page: the drawing on the left, its details on the right, undo, and keeping it. Names and rules come from designs.js. */
import { createDrawing } from "./drawing.js";
import { KINDS, ABOUT, FLOWS, UNSAID, MOST, kindsAt, systemOf, newDrawing, asAnother, isUntouched, newBox, newWire, nameOf as named, wireName, whyNotJoin, mayOffer } from "./designs.js";
import { inBrowser } from "./keep-in-browser.js";
import { saveToFlo2, pressedBeforeSignIn, designInFlo2, myDesigns, signIn } from "./flo2.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.flat().filter((k) => k != null)); return n; };
const button = (textContent, onclick, more) => el("button", { type: "button", textContent, onclick, ...more });
const viewOnly = matchMedia("(pointer: coarse) and (hover: none)").matches; // a design is edited on a computer and viewed on a phone

/* What the page is on: the drawing in this browser, or the design in flo2 its address names. */
const asked = new URLSearchParams(location.search), wanted = asked.get("design");
const place = wanted ? designInFlo2(wanted) : inBrowser;

const nothing = { id: "", top: { boxes: [], wires: [] } }; // until a design is there, and on a phone when there is no drawing
let design = viewOnly || wanted ? nothing : newDrawing();
let sending = false;
/* On a phone, while it is being saved, and once it is: from then on the design in flo2 is the one that is changed. A design opened from
   there is changed in a chat; here its boxes can be moved. */
const locked = () => viewOnly || sending || !!wanted || !!design.saved;
const mayMove = () => (wanted ? !viewOnly && !!design.opened?.mayMove : !locked());
const system = () => (wanted ? undefined : systemOf(design)); // the one box of a new drawing that stays
const nameOf = (box) => (box === system() && !box.name.trim() ? "The whole system" : named(box));
let path = []; // the ids of the boxes looked into, outermost first
const boxesOnPath = () => { let l = design.top; return path.map((id) => { const b = l.boxes.find((x) => x.id === id); l = b.inside; return b; }); };
const level = () => (path.length ? boxesOnPath().at(-1).inside : design.top);
const boxOf = (id) => level().boxes.find((b) => b.id === id);
const wireOf = (id) => level().wires.find((w) => w.id === id);

let quiet;
function say(text, { stay = false } = {}) { $("message").textContent = text; clearTimeout(quiet); if (!stay) quiet = setTimeout(() => ($("message").textContent = ""), 7000); }

/* ---- keeping it, and undo ---- */
let kept = design, last = JSON.stringify(design);
const past = [], future = [];
const MOST_UNDO = 200;

/* Every letter is kept as it is typed, so closing the tab loses nothing. Saves are made one after another. */
let saving = Promise.resolve();
function keep() {
  const now = structuredClone(design);
  saving = saving.then(() => place.save(now, kept)).then(
    () => { kept = now; tellKept(); }, // only what was kept is what the next save is told apart from
    (e) => { $("kept").textContent = "Not kept: " + (e.name === "QuotaExceededError" ? "this browser has no room left for it." : e.message); $("kept").className = "bad"; });
}
function tellKept() { $("kept").textContent = wanted ? "Places kept in flo2" : design.saved ? "Saved to flo2" : "Kept in this browser"; $("kept").className = ""; }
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
  design = JSON.parse(last);
  keep();
  go({ keepView: true });
}
/* Only when the words are others: Safari sends no click for a button whose words are written again, even the same, while it is being
   pressed, and leaving a field to press one comes here. */
function words(id, text) { if ($(id).textContent !== text) $(id).textContent = text; }
function buttons() {
  $("undo").disabled = sending || !past.length; $("redo").disabled = sending || !future.length;
  $("fit").disabled = !level().boxes.length;
  $("arrange").disabled = !mayMove() || !level().boxes.length;
  $("clear").disabled = sending || !design.top.boxes.length || isUntouched(design);
  words("clear", design.saved ? "Start another" : "Start over");
  $("save").disabled = locked();
  words("save", sending ? "Saving…" : design.saved ? "Saved" : "Save to flo2");
  $("empty").textContent = level().boxes.length ? "" : wanted ? emptyWords() : viewOnly ? "There is no drawing here yet.\nDraw one on a computer; a phone can show it but not change it."
    : `Nothing inside "${nameOf(boxesOnPath().at(-1))}" yet.${locked() ? "" : "\nDouble-click anywhere to add a part."}`;
}

const emptyWords = () => (path.length ? `Nothing inside "${nameOf(boxesOnPath().at(-1))}".` : design.opened ? "This design has no parts yet, so there is nothing to draw.\nA chat about it can add them." : "");

/* ---- the drawing ---- */
const drawing = createDrawing($("canvas"), {
  kinds: KINDS, nameOf, wireName, viewOnly,
  onMoved: changed,
  onPick: panel,
  onOpen: lookInside,
  onBlank: (x, y) => (path.length ? add("part", x - 115, y) : say("Parts go inside the whole system: double-click its box to look inside.")),
  onDelete: remove,
  onJoin: join,
});

function add(kind, x, y) {
  if (locked()) return;
  const box = newBox(kind, ...(x === undefined ? drawing.freePlace() : [x, y]));
  level().boxes.push(box);
  drawing.show(); changed(); pick({ boxes: [box.id] }, true);
}
function join(fromId, toId) {
  if (locked()) return;
  const from = boxOf(fromId), to = boxOf(toId), why = whyNotJoin(from, to);
  if (why) { say(why); return; }
  const wire = newWire(from, to);
  level().wires.push(wire);
  drawing.show(); changed(); pick({ wire: wire.id }, true);
}
function remove() {
  const gone = drawing.picked, l = level();
  if (!gone || locked()) return;
  if (gone.boxes && gone.boxes.some((id) => boxOf(id) === system())) { say('This box is the whole system, so it stays. "Start over" empties the page.'); return; }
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
  drawing.allow({ change: !locked(), move: mayMove() });
  drawing.open(level(), how);
  $("message").textContent = "";
  trail(); about(); palette(); buttons(); panel(null);
}

function trail() {
  const up = (n, name) => button(name, () => { path = path.slice(0, n); go(); });
  const inside = boxesOnPath();
  const top = design.opened?.name ?? "Overview";
  const here = (textContent) => el("span", { ariaCurrent: "page", textContent });
  $("trail").replaceChildren(...(inside.length ? [up(0, top), ...inside.flatMap((b, i) => ["›", i === inside.length - 1 ? here(nameOf(b)) : up(i + 1, nameOf(b))])] : [here(top)]));
}
/* What the whole design is for, at every level. Where it can't be written and says nothing, there is no box. */
const purpose = $("about").querySelector("textarea");
purpose.oninput = () => { design.about = purpose.value || undefined; keep(); buttons(); };
purpose.onchange = step;
function about() {
  const now = design.about ?? "", isDesign = !!wanted || !!design.saved;
  $("about").hidden = !now && (viewOnly || isDesign);
  $("about").querySelector("span").textContent = isDesign || viewOnly ? ABOUT.says : ABOUT.asks;
  purpose.readOnly = locked(); purpose.maxLength = Math.max(MOST.text, now.length);
  if (purpose.value !== now) purpose.value = now;
}
function palette() {
  $("palette").replaceChildren(el("h2", { textContent: "Add" }), ...kindsAt(path.length).map((id) => {
    const b = button(KINDS[id].label, () => add(id), { disabled: locked() });
    b.style.setProperty("--kind", KINDS[id].color);
    return b;
  }));
}

/* ---- the details ---- */
function field(label, tag, of, key, after) {
  const input = el(tag, { value: of[key], readOnly: locked(), maxLength: Math.max(MOST[key], of[key].length) });
  input.oninput = () => { of[key] = input.value; after(); keep(); buttons(); };
  input.onchange = step;
  return el("label", {}, label, input);
}
function choice(label, options, value, set, more) {
  const s = el("select", { disabled: locked(), onchange: () => set(s.value), ...more }, options.map(([v, t]) => new Option(t, v, false, v === value)));
  return el("label", {}, label, s);
}
const list = (items) => el("ul", { className: "list" }, items.map((b) => el("li", {}, b)));
const toBox = (b) => button(`${nameOf(b)}`, () => pick({ boxes: [b.id] }), { title: KINDS[b.kind].label });
const wireWords = (w) => `${nameOf(boxOf(w.from))} ${{ forward: "→", back: "←", both: "↔" }[w.flow] ?? "–"} ${nameOf(boxOf(w.to))}: ${wireName(w)}`;
const toWire = (w) => button(wireWords(w), () => pick({ wire: w.id }));

function panel(what) {
  step(); // the field being left may go before it can say it was changed
  const l = level();
  $("panel").replaceChildren(...(!what ? overview(l) : what.wire ? wirePanel(wireOf(what.wire)) : what.boxes.length > 1 ? several(what.boxes) : boxPanel(boxOf(what.boxes[0]), l)).flat().filter((n) => n != null));
}
function overview(l) {
  return [
    design.saved ? saved(design.saved) : el("h2", { textContent: design.opened && !path.length ? design.opened.name : "Details" }),
    el("p", { className: "quiet", textContent: wanted && !viewOnly ? (!design.opened ? "" : "Pick a box or a wire to read it. Double-click a part to look inside. " + (mayMove() ? "Drag a box to move it: everyone who opens this design finds it there. " : "It is shared with you to view, so its boxes stay where they are. ") + "What it says is changed in a chat.") : viewOnly ? "Tap a box or a wire to read it. Tap a part twice to look inside."
      : design.saved ? "Pick a box or a wire to read it. Double-click a part to look inside."
      : !path.length ? "This is your whole system, and what is around it. Double-click its box to draw the parts inside. Add the people and outside systems it deals with here, and drag from a ＋ to another box to join them."
      : l.boxes.length ? "Pick a box or a wire. Drag from a ＋ to another box to join them. Double-click a part to look inside, or an empty place to add one." : "What you draw is listed here." }),
    l.boxes.length ? [el("h3", { textContent: "Boxes" }), list(l.boxes.map(toBox))] : null,
    l.wires.length ? [el("h3", { textContent: "Interfaces" }), list(l.wires.map(toWire))] : null,
    !path.length && design.opened?.notDrawn.length ? el("details", {}, el("summary", { textContent: `In the design and not drawn: ${design.opened.notDrawn.length}` }), el("ul", {}, design.opened.notDrawn.map((t) => el("li", { textContent: t })))) : null,
  ].flat();
}
/* What a person does next with a design that began as a drawing. */
function saved({ name, id }) {
  const ask = `Open my flo2 design "${name}". I drew it on flo2.io. Read it back to me, then ask me what it still needs.`;
  return [
    el("h2", { textContent: `Saved as "${name}"` }),
    el("p", {}, "It is a new design of yours in flo2, with every box, wire and word. To go on, say this in a chat that has flo2 connected:"),
    el("p", { className: "said", textContent: ask }),
    el("div", { className: "actions" }, button("Copy", (e) => navigator.clipboard.writeText(ask).then(() => (e.target.textContent = "Copied"), () => say("This browser did not allow copying. Select the words instead.")))),
    el("p", { className: "quiet" }, el("a", { href: "/account/", textContent: "Your designs" }), " lists it. ", el("a", { href: "/connect/", textContent: "Connect a chat" }), " if you have not yet."),
    el("p", { className: "quiet", textContent: "This picture stays as it was saved. From here the design is changed in the chat." }),
    el("p", {}, el("a", { href: `?design=${encodeURIComponent(id)}`, textContent: "Open the design as it is now" })),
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
    field(whole ? "Name, also the design's" : "Name", "input", b, "name", renamed),
    field(wanted ? kind.says : kind.asks, "textarea", b, "text", () => drawing.redress([b.id])),
    el("div", { className: "actions" }, kind.holds ? button("Look inside", () => lookInside(b.id)) : null, locked() || whole ? null : button("Delete", remove)),
    mine.length ? [el("h3", { textContent: "Interfaces" }), list(wires.map(([, shown]) => shown))] : null,
    locked() || !others.length ? null : el("div", { className: "row" }, el("label", {}, "Join to", target), button("Join", () => join(b.id, target.value))),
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
    w.ends ? el("p", { className: "quiet", textContent: `Offered by ${w.ends.offered.join(", ")}. Used by ${w.ends.used.join(", ")}.` }) : null,
    field(wanted ? "What it does" : "What should it do?", "textarea", w, "text", () => {}),
    choice("Which way do things flow?", [...Object.entries(FLOWS).map(([v, words]) => [v, words(a, b)]), ...(w.flow === "unsaid" ? [["unsaid", UNSAID]] : [])], w.flow, set("flow")),
    choice("Which side offers it?", [["from", a], ["to", b]].filter((o) => free || o[0] === w.offers), w.offers, set("offers"), free ? {} : { disabled: true }),
    free || wanted ? null : el("p", { className: "quiet", textContent: "Only a part can offer an interface." }),
    locked() ? null : el("div", { className: "actions" }, button("Delete", remove)),
  ];
}

/* ---- saving it to flo2 ---- */
async function save(how) {
  if (locked()) return;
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
  go({ keepView: true });
  if (made) return;
  if (!savedAs) { say(why, { stay: true }); return; }
  $("panel").prepend(el("h2", { textContent: "Not saved" }), el("p", { textContent: why }),
    el("div", { className: "actions" }, button("Make this another design", () => { design = asAnother(design); changed(); nameIt("Give it another name, then save."); })));
}
function nameIt(words) { path = []; go(); pick({ boxes: [systemOf(design).id] }, true); say(words); }
$("save").onclick = () => save();
addEventListener("pageshow", (e) => { if (e.persisted && sending) location.reload(); }); // back from signing in by the Back button

/* ---- the person's designs ---- */
/* What went wrong with flo2, in the side panel, with the way to sign in when that is what is missing. */
const trouble = (e) => [el("p", { textContent: e.message }), e.signIn ? el("div", { className: "actions" }, button("Sign in", () => signIn().catch((x) => say(x.message, { stay: true })))) : null].filter(Boolean);
async function choose() {
  const here = el("div", {}, el("p", { className: "quiet", textContent: "Looking for your designs…" }));
  const mine = wanted ? el("p", {}, el("a", { href: location.pathname, textContent: viewOnly ? "The drawing in this browser" : "Draw a new design" })) : null;
  step();
  $("panel").replaceChildren(el("h2", { textContent: "Open a design" }), ...[mine].filter(Boolean), here);
  try {
    const designs = await myDesigns();
    here.replaceChildren(designs.length ? el("ul", { className: "list" }, [...designs].sort((a, b) => a.name.localeCompare(b.name)).map((d) => el("li", {}, el("a", { href: `?design=${encodeURIComponent(d.graphId)}`, textContent: d.name, ...(d.graphId === wanted ? { ariaCurrent: "page" } : {}) }))))
      : el("p", { className: "quiet", textContent: "You have no designs in flo2 yet." }));
  } catch (e) { here.replaceChildren(...trouble(e)); }
}
$("open").onclick = choose;

/* ---- the buttons ---- */
if (wanted) for (const id of ["palette", "clear", "save"]) $(id).hidden = true;
if (viewOnly) for (const id of ["palette", "undo", "redo", "arrange", "clear", "save"]) $(id).hidden = true;
$("undo").onclick = () => travel(true);
$("redo").onclick = () => travel(false);
$("arrange").onclick = () => drawing.arrange();
$("fit").onclick = () => drawing.fit();
$("clear").onclick = () => {
  const was = design.saved;
  step(); design = newDrawing(); path = []; changed(); go(); pick({ boxes: [systemOf(design).id] }, true);
  if (!was) say("Started over. Undo brings your drawing back, until you close this page.");
};
document.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (!(e.ctrlKey || e.metaKey) || viewOnly || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !["z", "y"].includes(key)) return;
  e.preventDefault();
  travel(key === "z" && !e.shiftKey);
});

/* ---- start ---- */
function take(next) { design = next; kept = structuredClone(next); drawing.place(design.top); last = JSON.stringify(next); past.length = future.length = 0; go(); }
let failed = null;
if (wanted) { go(); $("empty").textContent = "Opening the design…"; }
const left = await place.open().catch((e) => { failed = e; return null; });
take(left ? left.drawing : design);
if (wanted) { if (left) document.title = `${design.opened.name} · flo2`; else $("panel").replaceChildren(el("h2", { textContent: "Not opened" }), ...trouble(failed)); }
else if (left) tellKept();
else if (!viewOnly) pick({ boxes: [systemOf(design).id] }, true);
if (!wanted && (failed || (left && left.said))) say(failed ? failed.message : left.said, { stay: true });
if (!wanted && pressedBeforeSignIn() && left && !viewOnly) save({ back: true });
place.onChangedElsewhere((next) => { if (sending) return; take(next); tellKept(); say("This drawing was changed in another tab. This is how it is now."); });
if (asked.has("check")) window.page = { get design() { return design; }, get path() { return path; }, drawing, look: lookInside };
