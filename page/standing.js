/* How each design of a hub stands, as its exported file says it (dec:how-the-page-shows-how-every-design-stands-2026-12-29): what waits for a
   person's word, and whether it changed since the hub last looked. Each is a plain reading of a record. What a design owes is worked out by
   flo2-core's checks and is not guessed at here. */
import { recordsOf, pinsOf } from "./exports.js";

/* What waits: the kinds, in the order they are shown, each with its words for one and for more. */
export const WAITS = [
  ["questions", "Questions asked", "question"],
  ["decisions", "Decisions to settle", "decision"],
  ["requirements", "Requirements to accept", "requirement"],
];
const text = (x) => (typeof x === "string" ? x.trim() : "");

function waitsIn(exported) {
  const { live } = recordsOf(exported), called = new Map(exported.nodes.filter((n) => n.node_type === "Contributor").map((n) => [n.node_id, text(n.properties.name) || n.node_id]));
  const putTo = new Map(exported.edges.filter((e) => e.edge_type === "AUTHORED_BY" && e.properties?.role === "approver").map((e) => [e.from_id, e.to_id]));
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

/* A row for each design of the hub, its own first, then those with the most waiting. `moved` is null where nobody can say. */
export function standingOf(exports, data) {
  const byId = new Map(exports.map((x) => [x.graph_id, x])), pins = pinsOf(byId.get(data.of)), rows = data.designs.map((d) => {
    const x = byId.get(d.id), pin = pins.find((p) => text(p.properties.dependency_graph_id) === d.id)?.properties, seen = text(pin?.design_export_hash);
    return { id: d.id, name: d.name, isHub: d.id === data.of, isPinned: !!pin, seenOn: text(pin?.design_export_seen_at) || null,
      moved: x && seen ? seen !== x.content_hash : null, waits: x ? waitsIn(x) : null };
  });
  const [own, ...rest] = rows;
  return [own, ...rest.sort((a, b) => waiting(b) - waiting(a) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))];
}
export const waiting = (row) => (row.waits ? WAITS.reduce((n, [kind]) => n + row.waits[kind].length, 0) : 0);
