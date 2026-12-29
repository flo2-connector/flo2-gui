/* A hub read from files (exports.js) as a drawing: where each design stands and what the wires say, as dec:how-a-hub-is-drawn-on-the-page
   has it, with the parts of each design inside it. On flo2.io the gateway works this out. */
import { KINDS as OF_HUBS, nameOf, wireName, wireWords } from "./hubs.js";
import { KINDS as OF_DESIGNS } from "./designs.js";
export { nameOf, wireName, wireWords };
export const KINDS = { ...OF_HUBS, part: OF_DESIGNS.part };

const counted = (n, one) => `${n} ${n === 1 ? one : one + "s"}`;
export const marksOf = (box) => {
  const inside = (box.inside?.boxes ?? []).filter((b) => b.kind !== "itself"), designs = inside.filter((b) => b.kind !== "part").length;
  return [
    box.kind === "part" && box.toldIn.length ? "Has a design of its own" : null,
    box.kind === "part" && inside.length ? counted(inside.length, "part") + " inside" : null,
    box.unread ? "Its file was not handed over" : null,
    box.kind === "used" ? "Only used here" : null,
    box.no_place ? "No place recorded yet" : null,
    designs ? counted(designs, "design") + " inside" : null,
    box.parts ? counted(box.parts, "part") : null,
  ].filter(Boolean);
};

export function drawingOf(data) {
  const [hub, ...rest] = data.designs, byId = new Map(data.designs.map((d) => [d.id, d])), notDrawn = [];
  const says = (how) => data.designs.flatMap((d) => (d.names ?? []).filter((n) => n[how] && n.design !== d.id && byId.has(n.design)).map((n) => ({ by: d.id, of: n.design })));
  const name = (id) => byId.get(id).name;

  /* What each design is a part of: the first by id. A ring, and a second one, are said and not drawn. */
  const holder = new Map();
  const isUnder = (id, over) => { for (let at = id; at !== undefined; at = holder.get(at)) if (at === over) return true; return false; };
  for (const { by, of } of says("part_of").sort((a, b) => (a.by < b.by ? -1 : a.by > b.by ? 1 : 0))) {
    if (of === hub.id || isUnder(by, of)) notDrawn.push(`"${name(of)}" is recorded as a part of "${name(by)}", which is itself inside it.`);
    else if (!holder.has(of)) holder.set(of, by);
    else if (holder.get(of) !== by) notDrawn.push(`"${name(of)}" is also a part of "${name(by)}".`);
  }
  const uses = [...new Map(says("uses").map((u) => [u.by + " " + u.of, u])).values()], users = new Map();
  for (const u of uses) users.set(u.of, [...(users.get(u.of) ?? []), u.by]);

  /* The designs a design stands in, outermost first; the hub itself is no box. One others only use stands where all its users do. */
  const above = new Map([[hub.id, []]]);
  function chain(id, seen = new Set()) {
    if (above.has(id)) return above.get(id);
    if (seen.has(id)) return null; // a ring of designs that use one another
    seen.add(id);
    let out = [];
    if (holder.has(id)) { const h = holder.get(id); out = [...(chain(h, seen) ?? []), ...(h === hub.id ? [] : [h])]; }
    else if (users.has(id)) {
      const theirs = users.get(id).map((u) => chain(u, seen)).filter(Boolean);
      if (theirs.length) { out = theirs[0]; for (const t of theirs) { let i = 0; while (i < out.length && out[i] === t[i]) i++; out = out.slice(0, i); } }
    }
    seen.delete(id); above.set(id, out); return out;
  }
  for (const d of rest) chain(d.id);

  function partsOf(d) {
    const level = (within) => ({ boxes: d.parts.filter((p) => p.within === within).map((p) => {
      const inside = level(p.id), box = { id: d.id + "/" + p.id, kind: "part", name: p.name, about: p.purpose, toldIn: p.told_in.filter((id) => byId.has(id)), ...(inside.boxes.length ? { inside } : {}) };
      return { ...box, text: [...marksOf(box).map((m) => m + "."), p.purpose].join(" ").trim() };
    }), wires: [] });
    return d.parts?.length ? level(null) : undefined;
  }
  const levels = new Map([["", { boxes: [], wires: [] }]]), last = (c) => c.at(-1) ?? "";
  for (const d of rest) if (above.get(d.id).length) for (const h of above.get(d.id)) levels.set(h, { boxes: [], wires: [] });
  for (const h of levels.keys()) if (h) levels.get(h).boxes.push({ id: "itself:" + h, kind: "itself", design: h, name: name(h), parts: byId.get(h).parts?.length ?? 0, inside: partsOf(byId.get(h)) });
  for (const d of rest) levels.get(last(above.get(d.id))).boxes.push({
    id: d.id, kind: !holder.has(d.id) && users.has(d.id) ? "used" : "design", design: d.id, name: d.name, about: d.about ?? "", parts: d.parts?.length ?? 0,
    ...(d.not_read ? { unread: true } : {}), ...(d.row === null && !d.belongs_to_nothing ? { no_place: true } : {}), inside: levels.get(d.id) ?? partsOf(d) });

  /* One wire for two boxes, on the level where the ways to the two designs part. */
  for (const { by, of } of uses) {
    if (by === hub.id || of === hub.id) continue;
    const a = [...above.get(by), by], b = [...above.get(of), of];
    let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
    const from = a[i] ?? "itself:" + by, to = b[i] ?? "itself:" + of, wires = levels.get(i ? a[i - 1] : "").wires, id = from + ">" + to;
    let w = wires.find((x) => x.id === id);
    if (!w) wires.push((w = { id, from, to, name: "", flow: "forward", offers: "to", uses: [] }));
    w.uses.push({ by: name(by), of: name(of) });
  }
  const marked = (level) => { for (const b of level.boxes) if (b.kind !== "part") { b.text = [...marksOf(b).map((m) => m + "."), b.about].filter(Boolean).join(" "); if (levels.get(b.id)) marked(b.inside); } };
  marked(levels.get(""));
  /* A hub of one design is that design: its parts at once. */
  const own = partsOf(hub);
  return { name: hub.name, about: hub.about, id: hub.id, top: rest.length ? levels.get("") : own ?? levels.get(""), alone: !rest.length, own: rest.length ? own : undefined, notDrawn, notRead: rest.filter((d) => d.not_read).map((d) => d.name),
    others: data.designs.flatMap((d) => (d.names ?? []).filter((n) => !n.design).map((n) => `${n.name} (named by ${d.name})`)) };
}
