/* How each design of a hub stands. Its exported file says what waits for a person's word, and whether it changed since the hub last looked
   (dec:how-the-page-shows-how-every-design-stands-2026-12-29): each is a plain reading of a record. What it owes is worked out by flo2-core's
   checks and never here: it is taken from a page flo2-core wrote (dec:how-the-status-screen-shows-what-each-design-owes-2026-12-29). */
import { recordsOf, pinsOf } from "./exports.js";

/* What waits: the kinds, in the order they are shown, each with its words for one and for more. */
export const WAITS = [
  ["questions", "Questions asked", "question"],
  ["decisions", "Decisions to settle", "decision"],
  ["requirements", "Requirements to accept", "requirement"],
];
/* What is owed: flo2-core's counts by their names on its page, in the order they are shown, each with its title and its words for one and for
   more. The words are those of flo2-core's own page. */
export const OWES = [
  ["broken", "Broken", "thing is broken", "things are broken"],
  ["fix_not_confirmed", "Fix not confirmed", "fault may be mended, and nobody has confirmed it", "faults may be mended, and nobody has confirmed it"],
  ["cause_not_looked_for", "Cause not looked for", "fault has a cause nobody has looked for", "faults have a cause nobody has looked for"],
  ["unproven_capabilities", "Built, no check passed", "function is said to be built, with no passing check", "functions are said to be built, with no passing check"],
  ["to_close", "Ready to close", "increment has every step done and waits to be closed", "increments have every step done and wait to be closed"],
  ["not_moved", "Not moved in four weeks", "piece of open work has not moved for four weeks", "pieces of open work have not moved for four weeks"],
  ["unsurfaced_gaps", "Gaps not raised", "gap has not been put to anybody", "gaps have not been put to anybody"],
  ["structural_defects", "Faults in its structure", "fault is in how the design is put together", "faults are in how the design is put together"],
];
/* How the hub's own exported file stands to its design, by flo2-core's word for it. */
export const FILES = {
  current: "The hub's exported file held all that was in its design.",
  behind: "The hub's exported file was behind its design.",
  changed: "The hub's exported file held changes its design did not.",
  changed_and_behind: "The hub's exported file and its design each held changes the other did not.",
  missing: "The hub's exported file was not where it was written.",
  unreadable: "The hub's exported file did not read as an export.",
};
const text = (x) => (typeof x === "string" ? x.trim() : "");

function waitsIn(exported) {
  const { live } = recordsOf(exported), called = new Map(exported.nodes.filter((n) => n.node_type === "Contributor").map((n) => [n.node_id, text(n.properties.name) || n.node_id]));
  const putTo = new Map(exported.edges.filter((e) => e.edge_type === "AUTHORED_BY" && e.properties?.roles?.includes("approver")).map((e) => [e.from_id, e.to_id]));
  const item = (n, name, words, on) => ({ id: n.node_id, name: text(name) || n.node_id, words: text(words), on: on ? called.get(on) ?? on : null });
  const proposed = (type) => live(type).filter((n) => n.properties.status === "proposed");
  const decision = (n) => item(n, n.properties.name, n.properties.decision, putTo.get(n.node_id));
  /* An idea kept open waits for nobody, unless it was put to somebody. */
  const isIdea = (n) => n.properties.kind === "exploratory" && !putTo.has(n.node_id);
  return {
    questions: live("Question").filter((n) => n.properties.status === "asked").map((n) => item(n, n.properties.question, n.properties.context_setter, text(n.properties.asked_of))),
    decisions: proposed("Decision").filter((n) => !isIdea(n)).map(decision),
    requirements: proposed("Requirement").map((n) => item(n, n.properties.name, n.properties.statement, putTo.get(n.node_id))),
    ideas: proposed("Decision").filter(isIdea).map(decision),
  };
}

/* A row for each design of the hub, its own first, then those with the most waiting. `data` is what is drawn, `page` the data of a page flo2-core
   wrote, where there is one. `moved` is null where nobody can say. `owes` holds the counts; it is null where they were not worked out in time, and
   undefined where the page says nothing of the design. */
export function standingOf(exports, data, page = null) {
  const byId = new Map(exports.map((x) => [x.graph_id, x])), hubs = byId.get(data.of), pins = hubs ? pinsOf(hubs) : [], counted = new Map((page?.designs ?? []).map((d) => [d.id, d.standing]));
  const drawn = new Set(data.designs.map((d) => d.id)), rows = [...data.designs, ...(page?.designs ?? []).filter((d) => !drawn.has(d.id))].map((d) => {
    const x = byId.get(d.id), pin = pins.find((p) => text(p.properties.dependency_graph_id) === d.id)?.properties, seen = text(pin?.design_export_hash);
    return { id: d.id, name: d.name, isHub: d.id === data.of, hubRead: !!hubs, isPinned: !!pin, seenOn: text(pin?.design_export_seen_at) || null,
      moved: x && seen ? seen !== x.content_hash : null, waits: x ? waitsIn(x) : null, owes: counted.get(d.id) };
  });
  const [own, ...rest] = rows;
  return [own, ...rest.sort((a, b) => waiting(b) - waiting(a) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))];
}
/* How many wait for a person: read from its file, or else as flo2-core counted them. */
export const waiting = (row) => (row.waits ? WAITS.reduce((n, [kind]) => n + row.waits[kind].length, 0) : row.owes?.waits_for_a_person ?? 0);
