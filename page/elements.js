/* Making things on the page, for every page there is, the one that works without flo2 among them: nothing here talks to anything. */
export const $ = (id) => document.getElementById(id);
export const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.flat(Infinity).filter((k) => k != null)); return n; };
export const button = (textContent, onclick, more) => el("button", { type: "button", textContent, onclick, ...more });
export const list = (items) => el("ul", { className: "list" }, items.map((b) => el("li", {}, b)));
export const viewOnly = matchMedia("(pointer: coarse) and (hover: none)").matches; // a design is edited on a computer and viewed on a phone

/* The boxes looked into to be inside this one, outermost first; none when it is not there, or can't be looked into. */
export function pathTo(id, level) {
  for (const b of level.boxes) {
    if (!b.inside) continue;
    if (b.id === id) return [id];
    const further = pathTo(id, b.inside);
    if (further.length) return [b.id, ...further];
  }
  return [];
}
