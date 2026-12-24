/* Everything on the page that is about designs: the kinds of box, the words, and what may be joined to what. The drawing part
   (drawing.js) knows none of it. A page for something else, such as a story's structure, brings its own file like this one.

   How each of these is kept in a design: dec:how-a-drawing-is-kept-in-a-design in the flo2-gui design. */

const newId = (kind) => kind + "-" + Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => n.toString(16).padStart(2, "0")).join("");

export const KINDS = {
  part: { label: "Part", shape: "square", color: "#2f5d52", holds: true, asks: "What should it do?" },
  person: { label: "Person", shape: "round", color: "#6a4b7c", asks: "Who is this, and what do they need?" },
  outside: { label: "Outside system", shape: "cut", color: "#5a5548", asks: "What is it, and what does it do here?" },
};

/* People and outside systems stand around the design, so they are drawn at the top and nowhere inside a part. */
export const kindsAt = (depth) => (depth ? ["part"] : Object.keys(KINDS));

export const FLOWS = {
  forward: (a, b) => `From ${a} to ${b}`,
  back: (a, b) => `From ${b} to ${a}`,
  both: () => "Both ways",
};

export const newDrawing = () => ({ id: newId("drawing"), name: "", top: { boxes: [], wires: [] } });

export const newBox = (kind, x, y) => ({
  id: newId("box"), kind, name: "", text: "", x: Math.round(x), y: Math.round(y),
  ...(KINDS[kind].holds ? { inside: { boxes: [], wires: [] } } : {}),
});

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
