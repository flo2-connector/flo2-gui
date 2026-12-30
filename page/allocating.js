/* Which boxes carry a requirement: shown on the requirement and on the box, and the form where a person ticks others. What the old boxes did for
   it is named before it moves, and with two boxes or more it can be split into a piece for each. entering.js keeps the form and saves it; what
   flo2 does with it is in docs/load-and-save.md. */
import { el, list } from "./elements.js";

export const NO_CAPABILITY = "no capability named yet";
const MANY = 8; // boxes that are seen at a glance; with more there is a field to find one
const namesOf = (all, most = 6) => (all.length > most ? `${all.slice(0, most).join(", ")} and ${all.length - most} more` : all.join(", "));

/* ---- the two lists: what stands on no box, and which boxes stand empty ---- */
/* One that is split is carried by its pieces, each in the list by itself; a box with something inside that carries one is not empty. */
export const LEFT = {
  Requirement: { says: "Carried by no box", is: (r) => !r.withdrawn && !r.boxes?.length && !r.pieces },
  Component: { says: "Carries no requirement", is: (r) => !r.withdrawn && r.carries === 0 && !r.inside_carries },
};
/* What a row says of it. */
export function carriedInWords(r, few) {
  if (r.kind === "Requirement") return [r.boxes ? `carried by ${few(r.boxes.map((b) => ({ name: b.direct ? `${b.name} (${NO_CAPABILITY})` : b.name })))}` : "", r.pieces ? `split into ${r.pieces}` : "", LEFT.Requirement.is(r) ? "carried by no box" : ""].filter(Boolean).join(", ");
  if (r.kind === "Component" && r.carries !== undefined && !r.withdrawn) return r.carries ? `carries ${r.carries} requirement${r.carries === 1 ? "" : "s"}` : r.inside_carries ? "what is inside it carries requirements" : "carries no requirement";
  return r.boxes ? `done by ${few(r.boxes)}` : "";
}

/* ---- on a record ---- */
/* The links that carriedPart shows already: the pieces, and a box that was only given a requirement, which does not meet it yet and so is not listed among what does. */
export const shownAbove = (r) => (l) => (l.type === "DECOMPOSES" && !l.out && !!r.carried?.pieces.some((p) => p.id === l.id)) || (l.type === "SATISFIES" && !l.coverage && !l.note && ((r.carried && !l.out && l.kind === "Component") || (r.carries && l.out)));
/* `open(id)`: go to that record. */
export function carriedPart(r, open) {
  const one = ({ id, name, through }, none) => el("button", { type: "button", className: "record", onclick: () => open(id) }, el("span", { textContent: name }), el("span", { className: "quiet", textContent: through.length ? `through ${namesOf(through.map((f) => f.name ?? f))}` : none }));
  if (r.carried && !r.withdrawn) {
    const { boxes, pieces } = r.carried;
    const piece = ({ id, name, boxes: its }) => el("button", { type: "button", className: "record", onclick: () => open(id) }, el("span", { textContent: name }), el("span", { className: "quiet", textContent: its.length ? `carried by ${namesOf(its)}` : "carried by no box" }));
    return [boxes.length || !pieces.length ? [el("h3", { textContent: "Carried by" }), boxes.length ? list(boxes.map((b) => one(b, NO_CAPABILITY))) : el("p", { className: "quiet", textContent: "No box yet." })] : [],
      pieces.length ? [el("h3", { textContent: "Split into" }), list(pieces.map(piece))] : []].flat();
  }
  if (r.carries && !r.withdrawn) return [el("h3", { textContent: "Requirements it carries" }), r.carries.length ? list(r.carries.map((n) => one(n, NO_CAPABILITY))) : el("p", { className: "quiet", textContent: "None. A requirement is given to a box on the requirement's own record." })];
  return [];
}

/* ---- the form ---- */
/* `boxes`: the design's boxes as rows of the list; `words`: what the requirement says. Gives what entering.js makes a form of, and `state`: what is
   ticked, chosen and typed, to be kept and put back as one value. */
export function allocateForm(r, { boxes, words, area }) {
  const { mark, pieces, boxes: now } = r.carried, before = new Map(now.map((b) => [b.id, b]));
  /* One that carries it and is not in the list yet, for the list was read before, is there all the same. */
  const all = [...boxes, ...now.filter((b) => !boxes.some((x) => x.id === b.id))].sort((a, b) => before.has(b.id) - before.has(a.id) || a.name.localeCompare(b.name));
  const ticked = new Set(before.keys()), goes = new Map(), typed = new Map();
  let split = false;
  const chosen = () => all.filter((b) => ticked.has(b.id));

  const find = el("input", { type: "search", placeholder: "Find a box", ariaLabel: "Find a box", hidden: all.length <= MANY, oninput: (e) => { e.stopPropagation(); narrow(); } });
  const ticks = new Map(all.map((b) => [b.id, el("input", { type: "checkbox", onchange: (e) => { if (e.target.checked) ticked.add(b.id); else ticked.delete(b.id); draw(); } })]));
  const lines = new Map(all.map((b) => [b.id, el("label", {}, ticks.get(b.id), el("span", {}, b.name, b.in ? el("span", { className: "quiet", textContent: ` in ${b.in}` }) : null))]));
  const narrow = () => { const w = find.value.toLowerCase().trim(); for (const b of all) lines.get(b.id).hidden = !(ticked.has(b.id) || b.name.toLowerCase().includes(w)); };
  const behind = el("div"), dividing = el("div"), whole = el("input", { type: "checkbox", onchange: () => { split = whole.checked; draw(); } });

  /* What a box that is unticked did for it. */
  function left({ id, name, through }) {
    const what = through.map((f) => el("li", {}, f.name, el("span", { className: "quiet", textContent: [f.made.length ? `made: ${namesOf(f.made)}` : "", f.tests.length ? `tests: ${namesOf(f.tests)}` : "", f.also.length ? `it also meets: ${namesOf(f.also)}` : ""].filter(Boolean).map((t) => ` · ${t}`).join("") })));
    const to = chosen(), pick = el("select", { onchange: () => goes.set(id, pick.value) }, new Option("Choose…", ""), to.map((b) => new Option(`It goes along to ${b.name}, with what is listed here`, b.id)), new Option(`It stays in ${name}, and no longer counts for this requirement`, "stays"));
    if (goes.has(id) && [...pick.options].some((o) => o.value === goes.get(id))) pick.value = goes.get(id); else goes.delete(id);
    return el("div", { className: "asks" }, el("p", {}, `This is what ${name} does for it:`), el("ul", { className: "said-so" }, what),
      to.length ? el("label", {}, "What becomes of it?", pick) : el("p", { className: "quiet", textContent: `It stays in ${name}, and no longer counts for this requirement.` }));
  }
  function draw() {
    for (const [id, tick] of ticks) tick.checked = ticked.has(id);
    behind.replaceChildren(...now.filter((b) => !ticked.has(b.id) && b.through.length).map(left));
    const may = ticked.size > 1 && !pieces.length;
    whole.checked = split;
    dividing.replaceChildren(...(may ? [el("label", { className: "tick" }, whole, "Split it: a piece for each box"),
      ...(split ? [el("p", { className: "quiet", textContent: "Say what each box is to do. The pieces are proposed until a chat has gone through them with you, and the whole requirement stays as it is." }),
        ...chosen().map((b) => { const what = area({ value: typed.get(b.id) ?? words, oninput: () => typed.set(b.id, what.value) }); return el("label", {}, b.name, what); })]
        : [el("p", { className: "quiet", textContent: "Left whole, each of these boxes carries all of it." })])] : []));
    narrow();
  }
  draw();
  const splits = () => split && ticked.size > 1 && !pieces.length;
  const state = {
    get value() { return JSON.stringify({ ticked: [...ticked], goes: [...goes], typed: [...typed], split }); },
    set value(v) {
      const was = JSON.parse(v), known = ([id]) => ticks.has(id);
      ticked.clear(); for (const id of was.ticked) if (ticks.has(id)) ticked.add(id);
      for (const [into, from] of [[goes, was.goes], [typed, was.typed]]) { into.clear(); for (const [id, x] of from.filter(known)) into.set(id, x); }
      split = was.split; draw();
    },
    dispatchEvent() {},
  };
  return {
    title: "Which boxes carry it", first: all.length > MANY ? find : ticks.get(all[0]?.id) ?? find, fields: { state },
    shown: [all.length ? null : el("p", { textContent: "This design has no box yet. Draw one first." }), find, el("div", { className: "ticks", role: "group", ariaLabel: "Boxes" }, [...lines.values()]), behind, dividing,
      el("p", { className: "quiet", textContent: "A box needs no capability for it yet: the next chat asks which one of that box does the work." })],
    as: () => (splits() ? "split" : "allocate"),
    body: () => ({ mark, boxes: chosen().map((b) => b.id),
      behind: now.filter((b) => !ticked.has(b.id) && goes.has(b.id) && goes.get(b.id)).map((b) => ({ box: b.id, to: goes.get(b.id) === "stays" ? "" : goes.get(b.id) })),
      ...(splits() ? { pieces: chosen().map((b) => ({ box: b.id, words: typed.get(b.id) ?? words })) } : {}) }),
    theirs: (is) => [`${is.name && is.name !== is.words ? `${is.name}\n` : ""}${is.words}`, is.boxes?.length ? `Carried by ${is.boxes.join(", ")}` : "Carried by no box"].join("\n"),
  };
}
