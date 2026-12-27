/* Everything on the page that is about hubs, as designs.js is for designs: the kinds of box, the words, and how what flo2 gives becomes a
   drawing. A box here is a whole design, and a wire says that one uses another (dec:how-a-hub-is-drawn-on-the-page in the flo2-gui design). */
export const KINDS = {
  design: { label: "Design", shape: "square", color: "#2f5d52" },
  itself: { label: "The design itself", shape: "square", color: "#3f5577" }, // opens the design's own drawing, from inside it
  used: { label: "Only used here", shape: "cut", color: "#5a5548" },
};
export const nameOf = (box) => (box.kind === "itself" ? `${box.name} itself` : box.name);
/* Beside the box that uses, and beside the one that is used. */
export const wireName = (wire, into) => (into ? "used" : "uses");
export const wireWords = (wire, boxOf) => `${nameOf(boxOf(wire.from))} uses ${nameOf(boxOf(wire.to))}`;

/* The designs inside a box, without the one that is the box itself. */
export const inside = (box) => (box.inside?.boxes ?? []).filter((b) => b.kind !== "itself").length;
const counted = (n) => `${n} ${n === 1 ? "design" : "designs"} inside`;
export const marksOf = (box) => [
  box.kind === "itself" ? "Opens its own drawing" : null,
  box.unread ? "Could not be read just now" : null,
  box.kind === "used" ? "Only used here" : null,
  box.no_place ? "No place recorded yet" : null,
  inside(box) ? counted(inside(box)) : null,
].filter(Boolean);

/* flo2's answer as a drawing: `about` is what the design is for, and `text` is that with the marks before it, as the box shows it. */
export function drawingOf({ hub, own_design, top, not_drawn, not_read, cannot_open }) {
  const level = ({ boxes, wires }) => ({
    boxes: boxes.map((b) => ({ ...b, about: b.text, text: [...marksOf(b).map((m) => m + "."), b.text].join(" ").trim(), ...(b.inside ? { inside: level(b.inside) } : {}) })),
    wires: wires.map((w) => ({ ...w, flow: "forward" })),
  });
  return { name: hub.name, id: hub.id, own: own_design, notDrawn: not_drawn, notRead: not_read, cannotOpen: cannot_open, top: level(top) };
}
