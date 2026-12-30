/* Everything on the page that is about designs: the kinds of box, the words, and what may be joined to what. The drawing part
   (drawing.js) knows none of it. A page for something else, such as a story's structure, brings its own file like this one.

   How each of these is kept in a design: dec:how-a-drawing-is-kept-in-a-design in the flo2-gui design. */

export const newId = (kind) => kind + "-" + Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => n.toString(16).padStart(2, "0")).join("");

export const KINDS = {
  part: { label: "Part", shape: "square", color: "#2f5d52", holds: true, asks: "What should it do?", says: "What it does" },
  person: { label: "Person", shape: "round", color: "#6a4b7c", asks: "Who is this, and what do they need?", says: "Who this is" },
  outside: { label: "Outside system", shape: "cut", color: "#5a5548", asks: "What is it, and what does it do here?", says: "What it is" },
};

/* What the box at the top is called: while a design is drawn, and once it is one. What is typed in it is the drawing's `about`. */
export const ABOUT = { asks: "What is this design for? (optional)", says: "What this design is for" };

/* The most a design takes (flo2's gateway, drawing-table.ts). */
export const MOST = { name: 80, text: 10000, needs: 200 };

/* At the top stands one part, the whole system, with the people and outside systems it deals with around it. Its parts go inside. Only a
   design that has no such part, or several, takes another part there. */
export const kindsAt = (depth, manyAtTop) => (depth ? ["part"] : manyAtTop ? ["part", "person", "outside"] : ["person", "outside"]);
/* Every part of a drawing, at any depth. */
export const partsIn = (l) => l.boxes.flatMap((b) => (b.inside ? [b, ...partsIn(b.inside)] : []));
export const oneWhole = (drawing) => { const parts = drawing.top.boxes.filter((b) => b.kind === "part"); return parts.length === 1 ? parts[0] : undefined; };
export const systemOf = (drawing) => drawing.top.boxes.find((b) => b.kind === "part");

export const FLOWS = {
  forward: (a, b) => `From ${a} to ${b}`,
  back: (a, b) => `From ${b} to ${a}`,
  both: () => "Both ways",
};
/* A wire of a design may not say, where nobody drew it: flow is then "unsaid". */
export const UNSAID = "The design does not say";

export const newBox = (kind, x, y) => ({
  id: newId("box"), kind, name: "", text: "", x: Math.round(x), y: Math.round(y),
  ...(KINDS[kind].holds ? { inside: { boxes: [], wires: [] } } : {}),
});

/* In a design that is in flo2 each text stands on its own: a part says what it is for and each thing it does, a wire what passes over it
   and its details. `text` is then all of a part's in one, as the box shows it and as flo2 gives it. */
export const inDesign = ({ text, ...x }) => (x.kind === "part" ? { ...x, text, purpose: "", does: [] } : x.kind ? { ...x, text } : { ...x, about: "", details: "" });
export const newFunction = () => ({ id: newId("does"), words: "" });
export function wordsOf({ purpose, does }) {
  const said = does.map((f) => f.name ?? f.words).filter((t) => t.trim());
  return !purpose && said.length === 1 ? said[0] : [purpose, said.map((t) => `- ${t}`).join("\n")].filter(Boolean).join("\n\n");
}

export const newDrawing = () => ({ id: newId("drawing"), top: { boxes: [newBox("part", 0, 0)], wires: [] } });
/* The same drawing under a new id, so that flo2 takes it for another design. */
export const asAnother = (drawing) => { const { saved, ...rest } = drawing; return { ...rest, id: newId("drawing") }; };
export const isUntouched = (drawing) => { const [b, ...more] = drawing.top.boxes; return !drawing.about && !drawing.needs?.some((t) => t.trim()) && !more.length && !b.name && !b.text && !b.inside.boxes.length; };

/* A drawing from when parts could stand side by side at the top and the drawing had the name. One part that has the drawing's
   name, or where only one of the two is named, is the system; otherwise the parts go inside a new one. */
export function fromFirstFormat({ id, name = "", top }) {
  const parts = top.boxes.filter((b) => b.kind === "part"), around = top.boxes.filter((b) => b.kind !== "part");
  const said = name.trim(), only = parts.length === 1 && parts[0], its = only && only.name.trim();
  if (only && (!said || !its || said.toLowerCase() === its.toLowerCase()))
    return { drawing: { id, top: { ...top, boxes: top.boxes.map((b) => (b === only && !its ? { ...b, name } : b)) } } };
  const inside = new Set(parts.map((b) => b.id)), within = (w) => inside.has(w.from) && inside.has(w.to);
  const middle = (key) => parts.reduce((sum, b) => sum + b[key], 0) / (parts.length || 1);
  const system = { ...newBox("part", middle("x"), middle("y")), name, inside: { boxes: parts, wires: top.wires.filter(within) } };
  while (around.some((b) => Math.abs(b.x - system.x) < 260 && Math.abs(b.y - system.y) < 170)) system.y += 60;
  const crossing = top.wires.filter((w) => !within(w)).map((w) => ({ ...w, from: inside.has(w.from) ? system.id : w.from, to: inside.has(w.to) ? system.id : w.to }));
  return {
    drawing: { id, top: { boxes: [system, ...around], wires: crossing } },
    said: parts.length ? `A drawing now starts with one box for the whole system, so your parts are inside "${said || "it"}".${crossing.length ? " People and outside systems are joined to the whole system now." : ""}` : "",
  };
}

export const nameOf = (box) => box.name.trim() || `Unnamed ${KINDS[box.kind].label.toLowerCase()}`;
export const wireName = (wire) => wire.name.trim() || "unnamed";

/* Why these two may not be joined, or nothing when they may. */
export function whyNotJoin(from, to) {
  if (from === to) return `"${nameOf(from)}" can't be joined to itself.`;
  if (from.kind !== "part" && to.kind !== "part") return "Two people or outside systems can't be joined to each other: that is outside your design. Join each of them to a part.";
}

/* Only a part can offer an interface, so a wire drawn from a person or an outside system is offered by the part it reaches. */
export const mayOffer = (box) => box.kind === "part";

export const newWire = (from, to) => ({ id: newId("wire"), from: from.id, to: to.id, name: "", text: "", flow: "forward", offers: mayOffer(from) ? "from" : "to" });
