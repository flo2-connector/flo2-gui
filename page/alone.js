/* The page without flo2: a person hands it the exported files of a hub and its designs, or a page flo2-core wrote, looks at them, and gives
   their word on what waits, as a list for their agent. It sends nothing anywhere and keeps nothing: a reload forgets the files (dec:how-the-page-reads-exported-files-by-itself-2026-12-29).
   one-file.py makes one file of this and what it needs. */
import { createDrawing } from "./drawing.js";
import { fromExports, fromPage, saysStanding, looksExported, isExport } from "./exports.js";
import { drawingOf, KINDS, nameOf, wireName, wireWords, marksOf } from "./tiers.js";
import { standingOf, waiting, WAITS, OWES, FILES } from "./standing.js";
import { SAYS, namesIn, listOf } from "./word.js";
import { $, el, button, list, viewOnly, pathTo } from "./elements.js";

const NOT_LOOKED_IN = /(^|\/)(\.[^/]+|node_modules)\//; // .git, .venv and such, in a folder that is handed over
let hub = null, path = [], from = "", notUsed = [], apart = [];
let handed = new Map(); // the exports handed over so far, by the design's id: what is picked later is added to them
let written = null; // the data of the page flo2-core wrote, where it says how each design stands: it goes together with the exports
/* The person's word, by the design and the record: { design, kind, id, act, words, said }. `typed`: words not yet put in the list. */
const given = new Map(), typed = new Map(), LIST = "list"; // LIST: the list itself is open, in place of a design
let name = "", taken = true, left = []; // whose word it is; whether the list was copied or saved as it is now; what newer files took out of it
const boxesOnPath = () => { let l = hub.top; return path.map((id) => { const b = l.boxes.find((x) => x.id === id) ?? { id, name: hub.name, inside: hub.own }; l = b.inside; return b; }); };
const level = () => boxesOnPath().at(-1)?.inside ?? hub.top;
const boxOf = (id) => level().boxes.find((b) => b.id === id);
const OWN = "own"; // the hub's own parts, which are no box on it
const STANDING = "standing"; // the list of how every design stands
let table = false, stands = null, row = null; // whether that list is open, its rows where the files say them, and the one picked

const drawing = createDrawing($("canvas"), {
  kinds: KINDS, nameOf, wireName, viewOnly,
  onPick: panel, onOpen: (id) => { if (boxOf(id).inside) step(id); }, onMoved() {}, onBlank() {}, onDelete() {}, onJoin() {},
});
drawing.allow({ change: false, move: false });

/* ---- the files ---- */
const day = (time) => { const d = new Date(time); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
async function take(files) {
  $("message").textContent = "";
  const found = new Map(handed), bad = [], older = [], pages = [];
  let any = false;
  try {
    for (const file of files) {
      const at = file.webkitRelativePath || file.name;
      if (NOT_LOOKED_IN.test(at) || !/\.(json|html?)$/i.test(at)) continue;
      const start = await file.slice(0, 300).text();
      if (/\.html?$/i.test(at)) {
        if (!/^<!doctype html>\s*<!-{2} flo2-core page /i.test(start)) continue;
        pages.push({ data: fromPage(await file.text()), at, time: file.lastModified });
        continue;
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
    if (!any && !pages.length) throw new Error(bad.length ? `This could not be read as the export of a design: ${bad.join(", ")}.` : "There is no exported design in what you picked. An export is the file export_graph writes, such as design.json.");
    /* Of several pages the last written. One that says how each design stands goes with the exports of those designs; any other is shown alone. */
    const [last, ...rest] = pages.sort((a, b) => (a.data.made_on < b.data.made_on ? 1 : a.data.made_on > b.data.made_on ? -1 : b.time - a.time)), page = last?.data ?? written;
    const together = page && saysStanding(page) && page.designs.some((d) => found.has(d.id));
    older.push(...rest.map((p) => `${p.at}: another page flo2-core wrote.`), ...bad.map((at) => `${at}: could not be read.`));
    if (last && !together) {
      if (given.size) throw new Error("That page would take the place of the files your list is about. Hand the list over first, or empty it.");
      handed = new Map(); written = saysStanding(page) ? page : null; apart = []; notUsed = [...older, ...(any ? ["The exported files: they are not of the page that is shown."] : [])];
      stands = written && standingOf([], page, page);
      return shown(drawingOf(page), `As written by ${page.made_by} on ${page.made_on}.`);
    }
    const all = [...found.values()].map((f) => f.x), read = together && !found.has(page.of) ? { data: page, apart: [] } : fromExports(all);
    handed = found; written = together ? page : null; apart = read.apart; notUsed = older;
    stands = standingOf(all, read.data, written).map((r) => ({ ...r, file: found.get(r.id) }));
    stillWaits();
    const times = [...found.values()].map((f) => day(f.time)).sort(), days = [...new Set([times[0], times.at(-1)])];
    shown(drawingOf(read.data), `Read from ${found.size} ${found.size === 1 ? "file" : "files"} last changed ${days.length === 1 ? "on" : "between"} ${days.join(" and ")}${written ? `, and from the page ${written.made_by} wrote on ${written.made_on}` : ""}.`);
  } catch (e) { $("message").textContent = e.message; }
}
function shown(next, said) {
  hub = next; from = said; row = null;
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
const trail = (further) => $("trail").replaceChildren(...[{ id: undefined, name: hub.name }, ...further]
  .flatMap((s, i, all) => [...(i ? ["›"] : []), i === all.length - 1 ? el("span", { ariaCurrent: "page", textContent: s.name }) : button(s.name, () => step(s.id))]));
/* The place is kept after the # of the address: a file opened from a disk may change nothing else of it. */
function step(id) { location.hash = id === undefined ? "" : encodeURIComponent(id); }
function go() {
  if (!hub) return welcome();
  let id = ""; try { id = decodeURIComponent(location.hash.slice(1)); } catch { /* not one of ours */ }
  table = id === STANDING && !!stands;
  for (const [part, isShown] of [["stage", !table], ["records", table], ["fit", !table]]) $(part).hidden = !isShown;
  (table ? $("records") : $("stage")).append($("message"));
  if (table) return listAll();
  const own = hub.own && (id === OWN ? [] : pathTo(id, hub.own));
  path = own && (id === OWN || own.length) ? [OWN, ...own] : pathTo(id, hub.top);
  trail(boxesOnPath().map((b) => ({ id: b.id, name: b.id === OWN ? "Its own parts" : nameOf(b) })));
  document.title = `${boxesOnPath().at(-1)?.name ?? hub.name} · flo2`;
  $("empty").textContent = level().boxes.length ? "" : "Nothing to draw: this design names no part and no other design.";
  $("fit").disabled = !level().boxes.length;
  document.body.classList.remove("one-open");
  panel(null);
  drawing.open(level());
  if (toPick && boxOf(toPick)) pick({ boxes: [toPick] });
  toPick = null;
}
addEventListener("hashchange", go);
/* The box a design is, wherever it stands. */
function placeOf(design) {
  const find = (l) => { for (const b of l.boxes) { if (b.kind === "part") continue; if (b.id === design) return b; const f = b.inside && find(b.inside); if (f) return f; } };
  return find(hub.top);
}

/* ---- how every design stands ---- */
const many = (n, one, more = one + "s") => `${n} ${n === 1 ? one : more}`;
const MOVED = "Changed since";
const lookedAt = (r) => (r.isHub ? "The hub itself" : !r.waits ? "File not handed over" : !r.hubRead ? "The hub's file not handed over" : r.moved ? MOVED : r.moved === false ? "The same" : r.isPinned ? "Never looked" : "Not named by the hub itself");
function listAll() {
  trail([{ id: STANDING, name: "How every design stands" }]);
  document.title = `How every design stands · ${hub.name} · flo2`;
  const read = stands.filter((r) => r.waits), all = (kind) => read.reduce((n, r) => n + r.waits[kind].length, 0), moved = stands.filter((r) => r.moved).length, unread = stands.length - read.length;
  const number = (n) => el("td", { className: n ? "number" : "number quiet", textContent: n === null ? "?" : n || "–" });
  const filed = read.length > 0, counted = stands.filter((r) => r.owes), broken = counted.filter((r) => r.owes.broken), notCounted = stands.length - counted.length;
  const waitsSaid = !filed ? `Waiting for a person: ${many(stands.reduce((n, r) => n + waiting(r), 0), "question or decision", "questions and decisions")}, in ${many(stands.filter(waiting).length, "design")} of ${stands.length}.`
    : `Waiting for a person's word: ${WAITS.map(([kind, , one]) => many(all(kind), one)).join(", ").replace(/, ([^,]*)$/, " and $1")}, in ${many(read.filter(waiting).length, "design")} of ${stands.length}. ${
      moved ? `${many(moved, "design")} changed since the hub last looked.` : "None is known to have changed since the hub last looked."}${unread ? ` ${many(unread, "file")} not handed over.` : ""}`;
  const owesSaid = written && [broken.length ? `Broken: ${many(broken.reduce((n, r) => n + r.owes.broken, 0), "thing")}, in ${many(broken.length, "design")}.` : counted.length ? "Nothing counted is broken." : "",
    notCounted ? `What is owed is not known of ${many(notCounted, "design")}.` : "", written.of === stands[0].id ? FILES[written.designs[0].exported_file] : ""].filter(Boolean).join(" ");
  const heads = ["Design", ...(filed ? [...WAITS.map(([, title]) => title), "Open ideas"] : ["Waits for a person"]), ...(written ? OWES.map(([, title]) => title) : []), ...(filed ? ["Since the hub last looked", "File of"] : [])];
  const isNumber = (title) => !["Design", "Since the hub last looked", "File of"].includes(title);
  $("records").replaceChildren(
    el("h2", { textContent: "How every design stands" }),
    el("p", { id: "sum", textContent: waitsSaid }),
    el("div", { className: "actions", id: "to-word" }),
    owesSaid ? el("p", { id: "owed", textContent: owesSaid }) : "",
    el("p", { className: "quiet", textContent: `${from} ${filed ? "A file does not say whether its design was changed after it was exported." : "What changed since is not on it."}` }),
    el("div", { className: "wide" }, el("table", {},
      el("thead", {}, el("tr", {}, heads.map((t) => el("th", { scope: "col", className: isNumber(t) ? "number" : "", textContent: t })))),
      el("tbody", {}, stands.map((r) => el("tr", { className: r.id === row ? "here" : "", onclick: () => pickRow(r.id) },
        el("th", { scope: "row" }, button(r.name, null, { ariaPressed: String(r.id === row) })),
        ...(!filed ? [r.owes ? r.owes.waits_for_a_person : null] : r.waits ? [...WAITS.map(([kind]) => r.waits[kind].length), r.waits.ideas.length] : [null, null, null, null]).map(number),
        ...(written ? OWES.map(([kind]) => number(r.owes?.[kind] ?? null)) : []),
        ...(filed ? [el("td", { className: r.moved || !r.waits ? "bad" : "quiet", textContent: lookedAt(r) }), el("td", { className: "quiet date", textContent: r.file ? day(r.file.time) : "" })] : [])))))),
    el("p", { className: "quiet", textContent: written ? `What each design owes was counted by ${written.made_by} on ${written.made_on}. A question mark is what is not known.`
      : "Not among these files: what each design owes, such as missing checks and open defects. flo2-core 0.4.0 or later counts it: ask your agent for its page of this hub with how each design stands (graph_report, with standing among the lists of page), and pick that page too." }),
    $("message"));
  toWord();
  rowPanel();
}
function pickRow(id) {
  const top = $("records").scrollTop, wide = document.querySelector(".wide")?.scrollLeft ?? 0;
  row = id; listAll(); $("records").scrollTop = top; document.querySelector(".wide").scrollLeft = wide;
  document.querySelector("#records tr.here button")?.focus({ preventScroll: true });
}
const words = (items, more) => items.map((i) => el("details", { className: "waits" }, el("summary", { textContent: i.name }), i.on ? el("p", { className: "quiet", textContent: `Put to ${i.on}.` }) : null, i.words && i.words !== i.name ? el("p", { className: "words", textContent: i.words }) : null, el("p", { className: "quiet", textContent: i.id }), more?.(i)));

/* ---- a person's word on what waits ---- */
const keyOf = (design, id) => `${design} ${id}`;
const doneSaid = { answer: "Your answer is in your list.", accept: "Accepted, in your list.", aside: "Set aside, in your list.", refuse: "Refused, in your list." };
/* Under the whole text of one thing: what can be said of it, or what was. */
function wordOn(r, kind, item) {
  const key = keyOf(r.id, item.id), its = el("div", { className: "word" });
  const put = (act, words) => { given.set(key, { design: r.id, kind, id: item.id, act, words, said: { name: item.name, words: item.words, on: item.on } }); typed.delete(key); changed(); };
  function changed() { taken = !given.size; show(); toWord(); its.querySelector("button")?.focus(); }
  function show() {
    const g = given.get(key);
    if (g) return its.replaceChildren(el("p", { textContent: doneSaid[g.act] }), g.words ? el("p", { className: "said", textContent: g.words }) : "", button("Take it out", () => { given.delete(key); typed.set(key, g.words); changed(); }));
    const says = el("textarea", { rows: 2, value: typed.get(key) ?? "", oninput: () => { typed.set(key, says.value); if (says.value.trim()) its.querySelector("[role=status]").textContent = ""; } });
    its.replaceChildren(el("label", {}, kind === "questions" ? "Your answer" : kind === "decisions" ? "In your own words: what you choose, and why (needed only where it leaves a choice open)" : "In your own words (not needed)", says),
      el("div", { className: "actions" }, Object.entries(SAYS[kind]).map(([act, [label]]) => button(label, () => {
        if (act === "answer" && !says.value.trim()) { its.querySelector("[role=status]").textContent = "Type your answer first."; says.focus(); return; }
        put(act, says.value.trim());
      }))), el("p", { role: "status" }));
  }
  show();
  return its;
}
/* The way to the list, above the table, once there is something in it. */
function toWord() {
  $("to-word")?.replaceChildren(...(given.size || left.length ? [button(`Your list: ${given.size}`, () => pickRow(LIST), { className: "main" })] : []));
}
/* After newer files: what no longer waits, or says something else than what the word was given on, is taken out and said. */
function stillWaits() {
  left = [];
  for (const [key, g] of given) {
    const r = stands.find((x) => x.id === g.design);
    if (!r?.waits) continue; // its file is not among them, so nothing newer is known
    const now = r.waits[g.kind].find((i) => i.id === g.id);
    if (now && now.name === g.said.name && now.words === g.said.words) continue;
    given.delete(key); taken = false;
    if (now) typed.set(key, g.words);
    left.push({ ...g, in: r.name, why: now ? "It says something else now. Read it again, and say it again if you still mean it." : "It no longer waits." });
  }
  if (!given.size) taken = true;
}
function listPanel() {
  const today = day(Date.now()), exports = [...handed.values()].map((f) => f.x), message = el("p", { role: "status" }), names = el("datalist", { id: "names" }, namesIn(exports).map((n) => new Option(n)));
  const whose = el("input", { value: name, autocomplete: "off", oninput: () => { name = whose.value.trim(); taken = !given.size; message.textContent = ""; seen(); } });
  whose.setAttribute("list", "names");
  const text = () => listOf([...given.values()], { name, on: today, from, hub: { name: hub.name, id: stands[0].id }, designs: stands.filter((r) => handed.has(r.id)).map((r) => ({ id: r.id, name: r.name, exported: handed.get(r.id).x })) });
  const all = el("textarea", { readOnly: true, rows: 12, ariaLabel: "The list as your agent gets it" }), shown = el("details", {}, el("summary", { textContent: "Read it as your agent gets it" }), all);
  function seen() { shown.hidden = !name; all.value = name ? text() : ""; }
  const hand = (doing) => () => { if (name) return doing(); message.textContent = "Say your name first: it is your word."; whose.focus(); };
  const isTaken = (said) => { taken = true; message.textContent = `${said} Nothing is in the designs until your agent has written it there.`; };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text()); isTaken("Copied. Paste it to your agent."); }
    catch { shown.open = true; all.focus(); all.select(); message.textContent = "This browser did not allow copying. The list is selected below: copy it from there, or save it as a file."; }
  };
  const save = () => { const at = URL.createObjectURL(new Blob([text()], { type: "text/markdown" })), a = el("a", { href: at, download: `my-word-${today}.md` }); a.click(); setTimeout(() => URL.revokeObjectURL(at), 60000); isTaken("Saved as a file. Give it to your agent."); };
  const of = stands.map((r) => [r, [...given].filter(([, g]) => g.design === r.id)]).filter(([, g]) => g.length);
  $("panel").replaceChildren(...[
    button("Back to the designs", () => pickRow(null), { id: "to-list" }),
    el("h2", { textContent: `Your list: ${given.size}` }),
    left.length ? el("section", { id: "left-out" }, el("h3", { textContent: "Taken out, since the files are newer" }), left.map((g) => el("div", { className: "waits" }, el("p", { textContent: `${SAYS[g.kind][g.act][1]} "${g.said.name}" in ${g.in}. ${g.why}` }), g.words ? el("p", { className: "said", textContent: g.words }) : null))) : null,
    ...(given.size ? [
      el("p", { textContent: "This is your word. Your agent writes it into the designs once you hand it over; this page writes nothing." }),
      el("label", {}, "Your name, as the designs have it", whose), names,
      el("div", { className: "actions" }, button("Copy it for your agent", hand(copy), { className: "main" }), button("Save it as a file", hand(save))), message,
      el("p", { className: "quiet", textContent: "It quotes your designs, so keep it where they may be read." }),
      ...of.flatMap(([r, its]) => [el("h3", {}, button(r.name, () => pickRow(r.id))), ...its.map(([key, g]) => el("div", { className: "waits" }, el("p", { textContent: `${SAYS[g.kind][g.act][1]}: ${g.said.name}` }), g.words ? el("p", { className: "said", textContent: g.words }) : null,
        button("Take it out", () => { given.delete(key); typed.set(key, g.words); taken = !given.size; pickRow(LIST); })))]),
      shown,
    ] : [el("p", { textContent: "Nothing is in it. Open what waits in a design, and say there what you decide." })]),
  ].filter(Boolean));
  seen(); $("panel").scrollTop = 0;
}
/* The list is nowhere else: leaving asks first, until it was copied or saved as it is. */
addEventListener("beforeunload", (e) => { if (!taken) e.preventDefault(); });
/* What a design owes, in words: the counts that are not nought. */
function owed(r) {
  const o = r.owes, said = o ? OWES.filter(([kind]) => o[kind]).map(([kind, , one, more]) => `${many(o[kind], one, more)}.`) : [];
  if (o && !r.waits && o.waits_for_a_person) said.unshift(`${many(o.waits_for_a_person, "question or decision waits for a person", "questions and decisions wait for a person")}. Its exported file says which: pick that too.`);
  if (o?.unsurfaced_gaps === null) said.push("Whether it has gaps was not worked out in time.");
  if (o?.structural_defects === null) said.push("Whether it is put together soundly was not worked out in time.");
  if (!said.length) said.push(o ? "Nothing." : o === null ? "It was not worked out in time." : "It was not read when flo2-core counted, so what it owes is not known.");
  return [el("h3", { textContent: "What it owes" }), el("ul", { id: "owes" }, said.map((t) => el("li", { textContent: t })))];
}
function rowPanel() {
  const r = stands.find((x) => x.id === row);
  document.body.classList.toggle("one-open", !!r || row === LIST);
  if (row === LIST) return listPanel();
  if (!r) return $("panel").replaceChildren(el("h2", { textContent: "How every design stands" }), el("p", { textContent: `Pick a design to read what waits for a person's word in it${written ? ", and what it owes" : ""}. Where something waits, open it to give your word.` }), el("p", { className: "quiet", textContent: "An open idea was written down to come back to. It waits for nobody." }));
  const place = r.isHub ? null : placeOf(r.id), pin = r.seenOn ? ` The hub last looked on ${r.seenOn}.` : "";
  $("panel").replaceChildren(...[
    button("Back to the list", () => pickRow(null), { id: "to-list" }),
    el("h2", { textContent: r.name }),
    r.isHub ? el("p", { className: "quiet", textContent: "This is the hub's own design." })
      : !r.waits ? el("p", { textContent: "Its file was not handed over, so what waits in it is not known." })
      : el("p", { className: r.moved ? "" : "quiet", textContent: (r.moved ? "It changed since the hub last looked, so what the hub says of it may be out of date." : r.moved === false ? "It is as the hub last saw it." : !r.hubRead ? "The hub's own file was not handed over, so nothing says whether this design changed." : r.isPinned ? "The hub never recorded what this design looked like, so nothing says whether it changed." : "Another design names it, and the hub itself does not.") + pin }),
    r.isHub || place ? el("div", { className: "actions" }, button("Show it on the drawing", () => showOnDrawing(r))) : null,
    ...(r.waits ? WAITS.flatMap(([kind, title]) => (r.waits[kind].length ? [el("h3", { textContent: `${title}: ${r.waits[kind].length}` }), ...words(r.waits[kind], (i) => wordOn(r, kind, i))] : [])) : []),
    r.waits && !waiting(r) ? el("p", { textContent: "Nothing in it waits for a person's word." }) : null,
    ...(written ? owed(r) : []),
    r.waits?.ideas.length ? el("details", {}, el("summary", { textContent: `Open ideas: ${r.waits.ideas.length}` }), words(r.waits.ideas)) : null,
  ].filter(Boolean));
  $("panel").scrollTop = 0;
}
let toPick = null; // the box to pick once its level is drawn
function showOnDrawing(r) {
  if (r.isHub) return step(undefined);
  const at = pathTo(r.id, hub.top); toPick = r.id;
  /* A design with nothing inside has no way in of its own: the level it stands on is found by the box. */
  const levelOf = (l, id) => { for (const b of l.boxes) { if (b.id === r.id) return id; const f = b.inside && b.kind !== "part" ? levelOf(b.inside, b.id) : null; if (f !== null && f !== undefined) return f; } return null; };
  step((at.length ? at.at(-2) : levelOf(hub.top, "")) || undefined);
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
    !here && stands ? el("div", { className: "actions" }, button("How every design stands", () => step(STANDING))) : null,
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
    el("p", { textContent: "See the designs of a hub as boxes, look inside each one, and read what waits for your word. What you decide goes into a list for your agent: this page changes no design." }),
    el("p", { textContent: "Hand over the exported files of the hub and of its designs: the folder they are in, or the files themselves. A page that flo2-core wrote does too." }),
    waysIn(), made());
}

/* ---- start ---- */
for (const id of ["palette", "undo", "redo", "arrange", "clear", "save", "open"]) $(id).hidden = true;
$("home").removeAttribute("href"); $("home").removeAttribute("title");
$("fit").onclick = () => drawing.fit();
welcome();
if (new URLSearchParams(location.search).has("check")) window.page = { get design() { return hub; }, get path() { return path; }, get stands() { return stands; }, get given() { return [...given.values()]; }, get taken() { return taken; }, drawing, look: step };
