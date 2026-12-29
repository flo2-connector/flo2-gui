/* The page without flo2: a person hands it the exported files of a hub and its designs, or a page flo2-core wrote, and looks at them. It
   sends nothing anywhere and keeps nothing: a reload forgets the files (dec:how-the-page-reads-exported-files-by-itself-2026-12-29).
   one-file.py makes one file of this and what it needs. */
import { createDrawing } from "./drawing.js";
import { fromExports, fromPage, looksExported, isExport } from "./exports.js";
import { drawingOf, KINDS, nameOf, wireName, wireWords, marksOf } from "./tiers.js";
import { $, el, button, list, viewOnly, pathTo } from "./elements.js";

const NOT_LOOKED_IN = /(^|\/)(\.[^/]+|node_modules)\//; // .git, .venv and such, in a folder that is handed over
let hub = null, path = [], from = "", notUsed = [], apart = [];
let handed = new Map(); // the exports handed over so far, by the design's id: what is picked later is added to them
const boxesOnPath = () => { let l = hub.top; return path.map((id) => { const b = l.boxes.find((x) => x.id === id) ?? { id, name: hub.name, inside: hub.own }; l = b.inside; return b; }); };
const level = () => boxesOnPath().at(-1)?.inside ?? hub.top;
const boxOf = (id) => level().boxes.find((b) => b.id === id);
const OWN = "own"; // the hub's own parts, which are no box on it

const drawing = createDrawing($("canvas"), {
  kinds: KINDS, nameOf, wireName, viewOnly,
  onPick: panel, onOpen: (id) => { if (boxOf(id).inside) step(id); }, onMoved() {}, onBlank() {}, onDelete() {}, onJoin() {},
});
drawing.allow({ change: false, move: false });

/* ---- the files ---- */
const day = (time) => { const d = new Date(time); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
async function take(files) {
  $("message").textContent = "";
  const found = new Map(handed), bad = [], older = [];
  let any = false;
  try {
    for (const file of files) {
      const at = file.webkitRelativePath || file.name;
      if (NOT_LOOKED_IN.test(at) || !/\.(json|html?)$/i.test(at)) continue;
      const start = await file.slice(0, 300).text();
      if (/\.html?$/i.test(at)) {
        if (!/^<!doctype html>\s*<!-{2} flo2-core page /i.test(start)) continue;
        const data = fromPage(await file.text());
        handed = new Map(); apart = []; notUsed = [];
        return shown(drawingOf(data), `As written by ${data.made_by} on ${data.made_on}.`);
      }
      if (!looksExported(start)) continue;
      let x; try { x = JSON.parse(await file.text()); } catch { bad.push(at); continue; }
      if (!isExport(x)) { bad.push(at); continue; }
      any = true;
      const before = found.get(x.graph_id);
      if (!before) found.set(x.graph_id, { x, at, time: file.lastModified });
      else if (before.x.content_hash !== x.content_hash) {
        const newer = file.lastModified > before.time;
        older.push(`${newer ? before.at : at}: an older file of the same design.`);
        if (newer) found.set(x.graph_id, { x, at, time: file.lastModified });
      }
    }
    if (!any) throw new Error(bad.length ? `This could not be read as the export of a design: ${bad.join(", ")}.` : "There is no exported design in what you picked. An export is the file export_graph writes, such as design.json.");
    const read = fromExports([...found.values()].map((f) => f.x));
    handed = found; apart = read.apart; notUsed = [...older, ...bad.map((at) => `${at}: could not be read.`)];
    const times = [...found.values()].map((f) => day(f.time)).sort(), days = [...new Set([times[0], times.at(-1)])];
    shown(drawingOf(read.data), `Read from ${found.size} ${found.size === 1 ? "file" : "files"} last changed ${days.length === 1 ? "on" : "between"} ${days.join(" and ")}.`);
  } catch (e) { $("message").textContent = e.message; }
}
function shown(next, said) {
  hub = next; from = said;
  drawing.place(hub.top); if (hub.own) drawing.place(hub.own);
  if (location.hash) history.replaceState(null, "", "#");
  go();
}
const picker = (folder) => { const f = el("input", { type: "file", multiple: true, hidden: true, onchange: () => { take([...f.files]); f.value = ""; } }); if (folder) f.webkitdirectory = true; else f.accept = ".json,.html,.htm"; f.id = folder ? "a-folder" : "some-files"; document.body.append(f); return () => f.click(); };
const pickFolder = picker(true), pickFiles = picker(false);
const waysIn = () => el("div", { className: "actions" }, button("Pick a folder", pickFolder), button("Pick files", pickFiles));
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => { e.preventDefault(); if (e.dataTransfer.files.length) take([...e.dataTransfer.files]); });

/* ---- where a person is ---- */
/* The place is kept after the # of the address: a file opened from a disk may change nothing else of it. */
function step(id) { location.hash = id === undefined ? "" : encodeURIComponent(id); }
function go() {
  if (!hub) return welcome();
  let id = ""; try { id = decodeURIComponent(location.hash.slice(1)); } catch { /* not one of ours */ }
  const own = hub.own && (id === OWN ? [] : pathTo(id, hub.own));
  path = own && (id === OWN || own.length) ? [OWN, ...own] : pathTo(id, hub.top);
  $("trail").replaceChildren(...[{ id: undefined, name: hub.name }, ...boxesOnPath().map((b) => ({ id: b.id, name: b.id === OWN ? "Its own parts" : nameOf(b) }))]
    .flatMap((s, i, all) => [...(i ? ["›"] : []), i === all.length - 1 ? el("span", { ariaCurrent: "page", textContent: s.name }) : button(s.name, () => step(s.id))]));
  document.title = `${boxesOnPath().at(-1)?.name ?? hub.name} · flo2`;
  $("empty").textContent = level().boxes.length ? "" : "Nothing to draw: this design names no part and no other design.";
  $("fit").disabled = !level().boxes.length;
  panel(null);
  drawing.open(level());
}
addEventListener("hashchange", go);
/* The box a design is, wherever it stands. */
function placeOf(design) {
  const find = (l) => { for (const b of l.boxes) { if (b.kind === "part") continue; if (b.id === design) return b; const f = b.inside && find(b.inside); if (f) return f; } };
  return find(hub.top);
}

/* ---- the panel ---- */
const pick = (what) => { drawing.pick(what); panel(what); };
const toBox = (b) => button(nameOf(b), () => pick({ boxes: [b.id] })), toWire = (w) => button(wireWords(w, boxOf), () => pick({ wire: w.id }));
const folded = (title, items) => (items.length ? el("details", {}, el("summary", { textContent: `${title}: ${items.length}` }), el("ul", {}, items.map((t) => el("li", { textContent: t })))) : null);
function panel(what) {
  if (!hub) return;
  const l = level(), wire = what?.wire && l.wires.find((w) => w.id === what.wire);
  $("panel").replaceChildren(...(wire ? wirePanel(wire) : what?.boxes?.length === 1 ? boxPanel(boxOf(what.boxes[0]), l) : overview(l)).flat(2).filter((n) => n != null));
}
function overview(l) {
  const here = boxesOnPath().at(-1), parts = l.boxes.some((b) => b.kind === "part"), about = here ? here.about : hub.about;
  return [
    el("h2", { textContent: here ? (here.id === OWN ? `${hub.name}: its own parts` : nameOf(here)) : hub.name }),
    about ? el("p", { className: "words", textContent: about }) : null,
    l.boxes.length ? el("p", { className: "quiet", textContent: `Each box is a ${parts ? "part" : "design"}. ${viewOnly ? "Tap one to read what it is for. Tap it twice to look inside." : "Pick one to read what it is for. Double-click it to look inside."}` }) : null,
    parts ? el("p", { className: "quiet", textContent: "What passes between the parts is not drawn on this page yet." }) : null,
    !here && apart.length ? [el("h3", { textContent: "Not of this hub" }), el("p", { textContent: `The designs in ${apart.length === 1 ? "one file" : `${apart.length} files`} are not named by "${hub.name}" or by any design in it, so they are not drawn. If they belong to another hub, its own file is missing: add it.` }),
      el("ul", {}, apart.map((t) => el("li", { textContent: t }))), waysIn()] : null,
    !here && hub.own ? el("div", { className: "actions" }, button("Look at the hub's own parts", () => step(OWN))) : null,
    l.boxes.length ? [el("h3", { textContent: parts ? "Parts" : "Designs" }), list(l.boxes.map(toBox))] : null,
    l.wires.length ? [el("h3", { textContent: "What uses what" }), list(l.wires.map(toWire))] : null,
    here ? null : [
      hub.notRead.length ? [el("h3", { textContent: "Not among the files" }), el("p", { className: "quiet", textContent: "The hub names these, and their files were not handed over, so what is in them is not shown." }), el("ul", {}, hub.notRead.map((t) => el("li", { textContent: t })))] : null,
      folded("Recorded and not drawn", hub.notDrawn), folded("Named, and no design", hub.others), folded("Files not used", notUsed),
      el("p", { className: "quiet", id: "from", textContent: `${from} What changed since is not on this page. Pick more to add them.` }), apart.length ? null : waysIn(), made(),
    ],
  ];
}
function boxPanel(b, l) {
  const mine = l.wires.filter((w) => w.from === b.id || w.to === b.id), marks = marksOf(b);
  return [
    el("h2", { textContent: nameOf(b) }),
    marks.length ? el("p", { className: "quiet", textContent: marks.join(". ") + "." }) : null,
    b.about ? el("p", { className: "words", textContent: b.about }) : b.unread || b.kind === "itself" ? null : el("p", { className: "quiet", textContent: `The design does not say what ${b.kind === "part" ? "this part" : "it"} is for.` }),
    b.inside ? el("div", { className: "actions" }, button(b.kind === "itself" ? "Look at its parts" : "Look inside", () => step(b.id))) : null,
    (b.toldIn ?? []).map(placeOf).filter(Boolean).map((d) => el("div", { className: "actions" }, button(`Its own design: ${d.name}`, () => (d.inside ? step(d.id) : step(pathTo(d.id, hub.top).at(-2)))))),
    b.no_place ? el("p", { className: "quiet", textContent: "No design of this hub says how this one belongs to it." }) : null,
    mine.length ? [el("h3", { textContent: "What uses what" }), list(mine.map(toWire))] : null,
  ];
}
function wirePanel(w) {
  const [a, b] = [boxOf(w.from), boxOf(w.to)], further = w.uses.filter((u) => u.by !== a.name || u.of !== b.name);
  return [
    el("h2", { textContent: wireWords(w, boxOf) }),
    further.length ? [el("p", { textContent: "Recorded between these designs:" }), el("ul", { className: "said-so" }, w.uses.map((u) => el("li", { textContent: `${u.by} uses ${u.of}` })))] : null,
    el("p", { className: "quiet", textContent: "The arrow goes from the design that uses to the one it uses." }),
    list([toBox(a), toBox(b)]),
  ];
}
const version = document.querySelector("meta[name=flo2-gui]")?.content;
const made = () => el("p", { className: "quiet", textContent: `${version ? `flo2-gui ${version}. ` : ""}This page sends nothing anywhere: the files stay in this browser, and are forgotten when it is closed or loaded again.` });
function welcome() {
  $("trail").replaceChildren(el("span", { ariaCurrent: "page", textContent: "Look at a hub" }));
  $("empty").textContent = "Pick the folder that holds the exported designs, or drop the files here.";
  $("fit").disabled = true;
  $("panel").replaceChildren(el("h2", { textContent: "Look at a hub" }),
    el("p", { textContent: "See the designs of a hub as boxes, and look inside each one. Nothing can be changed here." }),
    el("p", { textContent: "Hand over the exported files of the hub and of its designs: the folder they are in, or the files themselves. A page that flo2-core wrote does too." }),
    waysIn(), made());
}

/* ---- start ---- */
for (const id of ["palette", "undo", "redo", "arrange", "clear", "save", "open"]) $(id).hidden = true;
$("home").removeAttribute("href"); $("home").removeAttribute("title");
$("fit").onclick = () => drawing.fit();
welcome();
if (new URLSearchParams(location.search).has("check")) window.page = { get design() { return hub; }, get path() { return path; }, drawing, look: step };
