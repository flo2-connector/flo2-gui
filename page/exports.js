/* Exported files of designs, as flo2-core and reflow2 write them, read into one shape: the data flo2-core puts on the page of a hub it
   writes itself (its docs/interfaces/10, "What a page holds, for a program that draws it"). A page flo2-core wrote is read into it as it is.
   The rules are flo2-core's (crates/checks reports/drawn.rs and crates/hub picture.rs), written again; the part "files" of
   check/check.mjs holds the two together. Nothing here touches the page. */

const lessThan = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const words = (x) => (typeof x === "string" ? x.trim() : "");

/* 64 bits of FNV-1a, as flo2-core names an answer a person gave. */
function fnv1a(text) {
  let h = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(text)) h = BigInt.asUintN(64, (h ^ BigInt(byte)) * 0x100000001b3n);
  return h.toString(16).padStart(16, "0");
}

/* The records of a design by type, in the order of their ids: all of them, and those no accepted decision has withdrawn. */
export function recordsOf({ nodes, edges }) {
  const of = (type) => nodes.filter((n) => n.node_type === type).sort((a, b) => lessThan(a.node_id, b.node_id));
  const accepted = new Set(of("Decision").filter((n) => n.properties.status === "accepted").map((n) => n.node_id));
  const withdrawn = new Set(edges.filter((e) => e.edge_type === "OBSOLETES" && accepted.has(e.from_id)).map((e) => e.to_id));
  const live = (type) => of(type).filter((n) => !withdrawn.has(n.node_id));
  return { of, live, accepted };
}
export const pinsOf = (exported) => recordsOf(exported).of("Resource").filter((n) => n.properties.resource_type === "design-dependency");

/* What is drawn of one design, and what it pins. */
function read(exported) {
  const { graph_id, edges } = exported, { live, accepted } = recordsOf(exported);
  const holders = new Map();
  for (const e of edges) if (e.edge_type === "CONTAINS") holders.set(e.to_id, [...(holders.get(e.to_id) ?? []), e.from_id].sort(lessThan));

  const aboutOf = (p) => words(p.properties.description) || words(p.properties.objective);
  const projects = live("Project"), project = projects.find(aboutOf) ?? projects[0];

  const components = live("Component"), ids = new Set(components.map((c) => c.node_id)), within = new Map();
  const isUnder = (id, over) => { for (let at = id; at !== undefined; at = within.get(at)) if (at === over) return true; return false; };
  for (const id of ids) { const holder = (holders.get(id) ?? []).find((h) => h !== id && ids.has(h)); if (holder && !isUnder(holder, id)) within.set(id, holder); }

  const pins = pinsOf(exported), toldIn = new Map();
  for (const pin of pins) {
    const design = words(pin.properties.dependency_graph_id);
    if (design) for (const h of holders.get(pin.node_id) ?? []) toldIn.set(h, [...new Set([...(toldIn.get(h) ?? []), design])]);
  }
  const named = pins.map((pin) => {
    const said = String(pin.properties.member_relation ?? "").split(",").map((s) => s.trim());
    return { name: words(pin.properties.name) || pin.node_id, design: words(pin.properties.dependency_graph_id) || null, part_of: said.includes("part_of"), uses: said.includes("uses") };
  }).filter((n) => n.design !== graph_id);
  return {
    id: graph_id, own: project && words(project.properties.name), about: (project && aboutOf(project)) || null, names: named,
    parts: components.map((c) => ({ id: c.node_id, name: c.properties.name ?? c.node_id, purpose: words(c.properties.purpose), within: within.get(c.node_id) ?? null, told_in: toldIn.get(c.node_id) ?? [] }))
      .sort((a, b) => lessThan(a.name, b.name) || lessThan(a.id, b.id)),
    nothing: (id) => accepted.has("decision:ack:" + fnv1a("belongs_to_nothing|" + id)),
  };
}

/* The row of each design: 0 for the first, and for every other one more than the lowest that says it is a part of it or used by it. A link
   that closes a circle moves nothing. */
function rows(designs) {
  const at = new Map(designs.map((d, n) => [d.id, n]));
  const below = designs.map((d) => (d.names ?? []).filter((n) => n.part_of || n.uses).map((n) => at.get(n.design)).filter((n) => n !== undefined));
  const named = new Set(below.flat()), state = designs.map(() => "new"), finished = [], kept = [];
  const walk = (here) => {
    state[here] = "open";
    for (const to of below[here]) {
      if (state[to] === "open" || to === 0) continue;
      kept.push([here, to]);
      if (state[to] === "new") walk(to);
    }
    state[here] = "done"; finished.push(here);
  };
  const all = designs.map((_, n) => n);
  for (const n of [...all.filter((n) => n === 0 || !named.has(n)), ...all]) if (state[n] === "new") walk(n);
  const row = all.map((n) => (n !== 0 && named.has(n) ? 1 : 0));
  for (const here of finished.reverse()) for (const [from, to] of kept) if (from === here) row[to] = Math.max(row[to], row[here] + 1);
  return all.map((n) => (n === 0 || named.has(n) ? row[n] : null));
}

/* The data of a hub from the exports of its designs. The hub is the one that pins the most of the others. `apart` names those that were handed
   over and that no design of it names. */
export function fromExports(exports) {
  const read_ = new Map(exports.map((x) => [x.graph_id, read(x)])), all = [...read_.values()];
  const others = (d) => new Set(d.names.map((n) => n.design).filter((id) => read_.has(id))).size;
  const isNamed = (d) => all.some((x) => x !== d && x.names.some((n) => n.design === d.id));
  const [first] = [...all].sort((a, b) => others(b) - others(a) || isNamed(a) - isNamed(b) || lessThan(a.id, b.id));
  const shown = (d, pin) => ({ id: d.id, name: d.own || pin, about: d.about, parts: d.parts, names: d.names });
  const designs = [shown(first, first.id)], known = new Set([first.id]);
  const unread = (n) => ({ id: n.design, name: n.name, not_read: true });
  /* First those the hub pins, then those only they name, and so on. flo2-core looks for no file of the later ones; here a person handed it over. */
  for (let from = [designs[0]]; from.length; ) {
    const next = [];
    for (const n of from.flatMap((d) => d.names ?? [])) if (n.design && !known.has(n.design)) { known.add(n.design); next.push(read_.has(n.design) ? shown(read_.get(n.design), n.name) : unread(n)); }
    designs.push(...next); from = next;
  }
  const row = rows(designs);
  designs.forEach((d, n) => { d.row = row[n]; d.belongs_to_nothing = row[n] === null && first.nothing(d.id); });
  return { data: { version: 1, of: first.id, lists: [], left_out: 0, designs }, apart: all.filter((d) => !known.has(d.id)).map((d) => d.own || d.id) };
}

/* The data on a page flo2-core wrote, or null when the text is no such page. */
export function fromPage(text) {
  const version = /^<!doctype html>\s*<!-{2} flo2-core page (\d+) -->/i.exec(text)?.[1];
  if (!version) return null;
  if (version !== "1") throw new Error("This page was written by a newer flo2-core than this one knows. Use a newer copy of this page.");
  return JSON.parse(/<script type="application\/json" id="designs">([\s\S]*?)<\/script>/.exec(text)[1]);
}
/* Whether such a page says how each design stands: only where that was asked for (`standing`, since flo2-core 0.4.0). */
export const saysStanding = (data) => data.designs.some((d) => d.standing !== undefined);
/* Whether a file can be the export of a design, by how it starts: a folder holds many other files, some of them large. */
export const looksExported = (start) => /^\s*\{\s*"content_hash"\s*:/.test(start);
export const isExport = (x) => typeof x?.graph_id === "string" && Array.isArray(x.nodes) && Array.isArray(x.edges);
