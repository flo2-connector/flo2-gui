/* The page of a design's records: the second view of an open design, beside the drawing. The list by kind, what waits for the person, and one
   record opened. A person enters there what was built and tested, what they decide, ask for and answer (entering.js), and which boxes carry a requirement (allocating.js). Words come from record-words.js, and flo2's answers from flo2.js. */
import { recordsInFlo2 } from "./flo2.js";
import { $, el, button, list, say, trouble, asked, addressOf, wayHere, showTrail, showViews, choose } from "./common.js";
import { LEFT, carriedInWords, carriedPart, shownAbove } from "./allocating.js";
import { numberPart } from "./design-numbers.js";
import { entering } from "./entering.js";
import { LISTED, manyOf, oneOf, isDrawn, statusOf, textsOf, personOf, linksInWords, COVERAGE, didWhat, appOf, referenceTo, resultOf } from "./record-words.js";

const wanted = asked.get("design"), flo2 = recordsInFlo2(wanted);
const MOST_ROWS = 200, LONG = 700, MANY_LINKS = 6, FRESH = 24 * 3600 * 1000;
let all = { design: { name: "", id: wanted }, rows: [], more: [], waiting: [] };
const others = new Map(); // the rows of the kinds that are not in the list, once read
let kind = LISTED[0], status = "", found = null /* the ids whose text has the words typed */, withdrawn = false, left = false /* only what stands on no box, or the boxes that carry nothing */, whole = false, opened = asked.get("record");
const ticked = new Set();

const day = (at) => new Date(at).toLocaleDateString(undefined, { dateStyle: "medium" }), minute = (at) => new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const enters = entering({ design: wanted, flo2, day, saved, redraw, gone, boxes: () => all.rows.filter((r) => r.kind === "Component" && !r.withdrawn) });
const known = (id) => [all.rows, ...others.values()].flat().find((r) => r.id === id);
const rowsOf = (k) => (LISTED.includes(k) ? all.rows.filter((r) => r.kind === k) : others.get(k) ?? []);
const named = (r) => r.name || `A ${oneOf(r.kind).toLowerCase()} without a name`;
const at = (more = {}) => addressOf({ design: wanted, view: "records", kind: kind === LISTED[0] ? undefined : kind, in: asked.get("in") ?? undefined, ...more });

/* ---- the list ---- */
const words = el("input", { type: "search", placeholder: "Find by words", ariaLabel: "Find by words" });
const box = { waiting: el("section", { id: "waiting" }), tabs: el("div", { id: "tabs", role: "group", ariaLabel: "Kinds of record" }), narrow: el("div", { id: "narrow" }), added: el("section", { id: "added", ariaLabel: "Add one" }), picked: el("div", { id: "ticked", className: "actions" }), rows: el("ul", { id: "rows" }), below: el("p", { className: "quiet" }) };
const statuses = el("select", { ariaLabel: "Status", onchange: () => { status = statuses.value; whole = false; rows(); } });
const setAside = el("input", { type: "checkbox", onchange: () => { withdrawn = setAside.checked; tabs(); narrow(); rows(); } }), setAsideWords = el("span");
const leftOver = el("input", { type: "checkbox", onchange: () => { left = leftOver.checked; whole = false; rows(); } }), leftOverWords = el("span");
$("records").replaceChildren(box.waiting, box.tabs, box.narrow, box.added, box.picked, box.rows, box.below);
box.narrow.replaceChildren(words, statuses, el("label", {}, leftOver, leftOverWords), el("label", {}, setAside, setAsideWords));

/* Names answer at once; what stands inside the texts is flo2's to find, and is added when it has. */
const asksFor = () => words.value.toLowerCase().split(/\s+/).filter(Boolean);
let soon, turn = 0;
words.oninput = () => {
  found = null; whole = false; tabs(); rows();
  clearTimeout(soon);
  const mine = ++turn, text = asksFor().join(" ");
  if (text.length > 1) soon = setTimeout(() => flo2.find(text).then((ids) => { if (mine === turn) { found = new Set(ids); tabs(); rows(); } }, () => { if (mine === turn) say("Only names could be searched just now.", { stay: true }); }), 300);
};
const matches = (r) => { const w = asksFor(), name = r.name.toLowerCase(); return !w.length || w.every((x) => name.includes(x)) || !!found?.has(r.id); };
const shownOf = (k) => rowsOf(k).filter((r) => (withdrawn || !r.withdrawn) && matches(r));

function waiting() {
  const why = { question: "A question for you", decision: "A decision that names you", received: "Sent by another design" };
  box.waiting.replaceChildren(...(all.waiting.length ? [el("h2", { textContent: "Waiting for you" }), list(all.waiting.map((w) => button("", () => open(w.id), { className: "record" })).map((b, i) => (b.append(el("span", { textContent: all.waiting[i].name }), el("span", { className: "quiet", textContent: why[all.waiting[i].why] })), b)))] : []));
}
function tabs() {
  const more = el("select", { ariaLabel: "More kinds of record", onchange: () => { if (more.value) show(more.value); } }, new Option("More", "", false, LISTED.includes(kind)), all.more.map((m) => new Option(`${manyOf(m.kind)} (${m.count})`, m.kind, false, m.kind === kind)));
  more.className = LISTED.includes(kind) ? "" : "here";
  box.tabs.replaceChildren(...LISTED.map((k) => button(`${manyOf(k)} ${shownOf(k).length}`, () => show(k), { ariaPressed: String(k === kind) })), ...(all.more.length ? [more] : []));
}
/* A new decision or requirement is typed above the list of its kind. */
const added = () => box.added.replaceChildren(...(all.may_change ? enters.added(kind) : []));
function narrow() {
  const its = rowsOf(kind).filter((r) => withdrawn || !r.withdrawn), there = [...new Set(its.map(statusOf).filter(Boolean))].sort(), gone = rowsOf(kind).filter((r) => r.withdrawn).length;
  if (!there.includes(status)) status = "";
  statuses.replaceChildren(new Option("Any status", ""), ...there.map((s) => new Option(s, s, false, s === status)));
  statuses.hidden = there.length < 2;
  const over = LEFT[kind], many = over ? rowsOf(kind).filter(over.is).length : 0;
  leftOverWords.textContent = `${over?.says} (${many})`;
  leftOver.parentElement.hidden = !many && !(left && over);
  if (!over) left = false;
  leftOver.checked = left;
  setAsideWords.textContent = `Show withdrawn (${gone})`;
  setAside.parentElement.hidden = !gone;
}
const carriers = (boxes) => (boxes.length < 4 ? boxes : [...boxes.slice(0, 2), { name: `${boxes.length - 2} more` }]).map((b) => b.name).join(", ");
const line = (r) => [r.withdrawn ? "withdrawn" : "", statusOf(r), carriedInWords(r, carriers)].filter(Boolean).join(" · ");
function rows() {
  const its = shownOf(kind).filter((r) => !status || statusOf(r) === status).filter((r) => !left || LEFT[kind].is(r)).sort((a, b) => (b.touched?.at ?? "").localeCompare(a.touched?.at ?? "") || a.name.localeCompare(b.name));
  box.rows.replaceChildren(...(whole ? its : its.slice(0, MOST_ROWS)).map((r) => {
    const fresh = r.touched && Date.now() - Date.parse(r.touched.at) < FRESH;
    return el("li", { className: opened === r.id ? "here" : "" },
      el("input", { type: "checkbox", checked: ticked.has(r.id), ariaLabel: `Tick "${named(r)}" to copy a reference to it`, onchange: (e) => { if (e.target.checked) ticked.add(r.id); else ticked.delete(r.id); tickedNow(); } }),
      el("button", { type: "button", className: "record", onclick: () => open(r.id) }, el("span", { textContent: named(r) }),
        el("span", { className: "quiet" }, line(r), r.failed ? el("b", { className: "bad", textContent: `${line(r) ? " · " : ""}a test of it failed` }) : null),
        r.touched ? el("span", { className: fresh ? "fresh" : "quiet", textContent: `Last touched ${fresh ? minute(r.touched.at) : day(r.touched.at)} by ${r.touched.by}` }) : null));
  }));
  box.below.replaceChildren(...(its.length > MOST_ROWS && !whole ? [button(`Show all ${its.length}`, () => { whole = true; rows(); })] : its.length ? [] : [rowsOf(kind).length ? "Nothing here fits that." : `This design has no ${manyOf(kind).toLowerCase()} yet.`]));
}
function tickedNow() {
  box.picked.replaceChildren(...(ticked.size ? [el("span", { textContent: `${ticked.size} ticked` }), copier("Copy a reference", () => referenceTo(all.design, [...ticked])), button("Untick", () => { ticked.clear(); tickedNow(); rows(); })] : []));
}
async function show(k) {
  kind = k; status = ""; left = whole = false;
  history.replaceState(history.state, "", at({ record: opened ?? undefined }));
  added();
  if (!LISTED.includes(k) && !others.has(k)) {
    box.rows.replaceChildren(); box.below.textContent = "Reading…"; tabs();
    try { others.set(k, await flo2.kind(k)); } catch (e) { if (kind === k) box.below.replaceChildren(...trouble(e)); return; }
    if (kind !== k) return;
  }
  tabs(); narrow(); rows();
}
const copier = (label, text, more) => button(label, (e) => navigator.clipboard.writeText(text()).then(() => { const b = e.target; b.textContent = "Copied"; setTimeout(() => (b.textContent = label), 2000); }, () => say("This browser did not allow copying.")), more);

/* ---- one record ---- */
/* Opening one is a step in the browser's history, so on a phone its Back button leads to the list again. */
function open(id) { if (id === opened) return; history.pushState({ way: wayHere }, "", at({ record: id })); go(); }
addEventListener("popstate", go);
async function go() {
  const id = new URLSearchParams(location.search).get("record"), was = opened;
  opened = id; shown = null;
  document.body.classList.toggle("one-open", !!id);
  views(id && known(id));
  for (const li of box.rows.children) li.classList.remove("here");
  if (!id) { panel(el("h2", { textContent: "Details" }), el("p", { className: "quiet", textContent: "Pick a record to read it, what it is joined to and who touched it." })); if (was) rows(); return; }
  rows();
  panel(back(), el("p", { className: "quiet", textContent: "Reading…" }));
  try {
    const record = await flo2.record(id);
    if (opened !== id) return;
    shown = record;
    panel(...recordPanel(record));
    views(record);
    $("panel").scrollTop = 0;
  } catch (e) { if (opened === id) panel(back(), el("h2", { textContent: "Not opened" }), ...trouble(e)); }
}
let shown = null; // the record in the panel, as flo2 gave it
/* The same record again: what the person began to type is still in its form, and where they were in it stays. */
function redraw() { added(); if (!shown) return; const at = $("panel").scrollTop; panel(...recordPanel(shown)); $("panel").scrollTop = at; }
/* Something was entered. The record is shown as it is now, at once; the list, whose rows and counts can all have moved, when flo2 has given it again. */
async function saved(record) {
  if (record && record.id === opened) { shown = record; redraw(); } else if (shown?.links.some((l) => l.id === record?.id)) flo2.record(opened).then((r) => { if (r.id === opened) { shown = r; redraw(); } }, () => {});
  enters.forget();
  for (const k of ["Verification", "Artifact", "Question"]) others.delete(k);
  try {
    all = await flo2.list();
    if (!LISTED.includes(kind)) { const k = kind, its = await flo2.kind(k); others.set(k, its); }
    waiting(); tabs(); narrow(); tickedNow(); rows(); // never the panel: somebody may be typing in it by now
  } catch { say("Saved. The list beside it could not be read again just now: reload the page to see it."); }
}
/* A record that was new is taken back: there is nothing left to show of it. */
function gone(id) { ticked.delete(id); if (opened === id) { history.replaceState(history.state, "", at()); go(); } }
addEventListener("beforeunload", (e) => { if (enters.begun) e.preventDefault(); });
const views = (r) => showViews("records", { design: wanted, ...(r && isDrawn(r.kind) ? { record: r.id } : { in: asked.get("in") ?? undefined }) });
const panel = (...what) => $("panel").replaceChildren(...what.flat(3).filter((n) => n != null));
const back = () => button("‹ The list", () => { history.pushState({ way: wayHere }, "", at()); go(); }, { id: "to-list" });

/* A long text starts with its beginning, cut where a word ends. */
function text(t) {
  const p = el("p", { className: "words", textContent: t });
  if (t.length <= LONG * 1.3) return p;
  p.textContent = t.slice(0, LONG).replace(/\s+\S*$/, "") + " …";
  const more = button("Show all", () => { p.textContent = t; more.remove(); });
  return [p, more];
}
function recordPanel(r) {
  const { says, texts, others } = textsOf(r), deciders = r.people.filter((p) => p.as === "approver"), row = known(r.id), failed = r.proof ? r.proof.tests.some((t) => t.status === "failing") : row?.failed;
  const people = [...deciders, ...r.people.filter((p) => p.as !== "approver")];
  return [
    back(),
    el("h2", { textContent: named(r) }),
    el("p", { className: "quiet" }, [oneOf(r.kind), r.withdrawn ? "withdrawn" : "", statusOf({ ...r, idea: r.kind === "Decision" && r.status === "proposed" && r.props.kind === "exploratory" })].filter(Boolean).join(" · "), failed ? el("b", { className: "bad", textContent: " · a test of it failed" }) : null),
    says ? text(says) : null,
    numberPart(r, open),
    all.may_change && !(r.proof && r.withdrawn) ? enters.part(r) : null,
    carriedPart(r, open),
    !all.may_change && r.answered ? [el("h3", { textContent: "The answer to it" }), text(r.answered.words)] : null,
    texts.map(([heading, t]) => [el("h3", { textContent: heading }), text(t)]),
    people.length ? [el("h3", { textContent: "People" }), el("ul", { className: "said-so" }, people.map((p) => el("li", { textContent: `${personOf(p)} ${p.name || "someone"}${p.on ? `, ${/^\d{4}-\d\d-\d\d$/.test(p.on) ? day(`${p.on}T12:00`) : day(p.on)}` : ""}` })))] : null,
    linksInWords(r.links.filter((l) => !shownAbove(r)(l))).map(({ says, links }) => [el("h3", { textContent: says }), linkList(r, links)]),
    r.links_in_all > r.links.length ? el("p", { className: "quiet", textContent: `It has ${r.links_in_all} links in all. The first ${r.links.length} are shown.` }) : null,
    others.length ? el("details", {}, el("summary", { textContent: "More recorded about it" }), others.map(([heading, t]) => [el("h3", { textContent: heading }), text(t)]).flat(3)) : null,
    historyOf(r),
    el("div", { className: "actions" }, copier("Copy a reference", () => referenceTo(all.design, [r.id])), el("span", { className: "quiet", textContent: "for a chat that has flo2 connected" })),
  ];
}
function linkList(r, links) {
  const test = (l) => r.proof?.tests.find((t) => t.id === l.id), made = (l) => r.proof?.made.find((m) => m.id === l.id);
  const one = (l) => el("div", { className: "link" }, el("button", { type: "button", className: "record", onclick: () => open(l.id) }, el("span", { textContent: named(l) }),
    el("span", { className: "quiet", textContent: [oneOf(l.kind), known(l.id)?.withdrawn ? "withdrawn" : "", COVERAGE[l.coverage], made(l)?.on ? day(`${made(l).on.slice(0, 10)}T12:00`) : ""].filter(Boolean).join(" · ") }), test(l) ? el("span", { className: test(l).status === "failing" ? "bad" : "quiet", textContent: resultOf(test(l), day) }) : null, l.note ? el("span", { className: "quiet note", textContent: l.note, title: l.note }) : null),
    test(l) && all.may_change && !r.withdrawn ? button("Test again", () => enters.again(r, test(l))) : null,
    copier("⧉", () => referenceTo(all.design, [{ type: l.type, from: l.out ? r.id : l.id, to: l.out ? l.id : r.id }]), { ariaLabel: "Copy a reference to this link", title: "Copy a reference to this link" }));
  const box = list(links.slice(0, MANY_LINKS).map(one));
  if (links.length <= MANY_LINKS) return box;
  const more = button(`Show all ${links.length}`, () => { box.append(...links.slice(MANY_LINKS).map((l) => el("li", {}, one(l)))); more.remove(); });
  return [box, more];
}
/* Read when it is asked for. */
function historyOf(r) {
  const its = el("div", {}, el("p", { className: "quiet", textContent: "Reading…" }));
  let read = false;
  return el("details", { id: "history", ontoggle: async () => {
    if (read) return;
    read = true;
    try {
      const { since, touches, touches_in_all } = await flo2.history(r.id);
      its.replaceChildren(
        ...(touches.length ? [el("ul", { className: "said-so" }, touches.map((t) => el("li", { textContent: `${minute(t.at)}, ${t.by}${t.app ? ` with ${appOf(t.app)}` : ""}: ${didWhat(t)}` })))] : [el("p", { textContent: "flo2 has no write of it." })]),
        ...(touches_in_all > touches.length ? [el("p", { className: "quiet", textContent: `The newest ${touches.length} of ${touches_in_all}.` })] : []),
        el("p", { className: "quiet", textContent: `flo2 keeps this since ${day(`${since}T12:00`)}. It says who wrote and when, not what each write changed.` }));
    } catch (e) { read = false; its.replaceChildren(...trouble(e)); }
  } }, el("summary", { textContent: "History" }), its);
}

/* ---- start ---- */
for (const id of ["palette", "stage", "undo", "redo", "arrange", "fit", "clear", "save"]) $(id).hidden = true;
$("records").hidden = false;
$("records").append($("message")); // what the page says stands over this view too
$("open").onclick = () => { document.body.classList.add("one-open"); choose(addressOf({ design: wanted })); $("panel").prepend(back()); };
box.below.textContent = "Reading the design…";
views(null);
try {
  all = await flo2.list();
  showTrail([{ name: all.design.name, go() {} }]);
  document.title = `Records of ${all.design.name} · flo2`;
  const asks = asked.get("kind");
  waiting(); tickedNow();
  await show(all.more.some((m) => m.kind === asks) || LISTED.includes(asks) ? asks : known(asked.get("record"))?.kind ?? LISTED[0]);
  go();
} catch (e) {
  box.tabs.hidden = box.narrow.hidden = true;
  box.below.textContent = "";
  document.body.classList.add("one-open");
  $("panel").replaceChildren(el("h2", { textContent: "Not opened" }), ...trouble(e));
}
if (asked.has("check")) window.page = { get list() { return all; }, get opened() { return opened; } };
