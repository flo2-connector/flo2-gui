/* Keeps the drawing in this browser until it is saved to flo2. One of the places a drawing can be opened from and saved to; what
   any such place must do is in docs/load-and-save.md. */
import { fromFirstFormat } from "./designs.js";
/* Changes to a design in flo2 that are not saved there yet, one for each design and person. What is kept is the page's to say. */
export function draftOf(design, person) {
  const key = `flo2-changes:${person}:${design}`;
  return {
    read() { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
    write(draft) { if (draft) localStorage.setItem(key, JSON.stringify(draft)); else localStorage.removeItem(key); },
  };
}

const KEY = "flo2-drawing", ASIDE = "flo2-drawing-before", UNREADABLE = "flo2-drawing-unreadable", FORMAT = 2;

function read(text) {
  const { format, drawing } = JSON.parse(text);
  if (![1, FORMAT].includes(format) || !Array.isArray(drawing.top.boxes) || !Array.isArray(drawing.top.wires)) throw new Error("not a drawing this page can read");
  return format === FORMAT ? { drawing } : { ...fromFirstFormat(drawing), old: true };
}

export const inBrowser = {
  /* The drawing left here, or null. One that cannot be read is put aside, never written over; so is one from before it was
     changed to how drawings are now. */
  async open() {
    const text = localStorage.getItem(KEY);
    if (!text) return null;
    try {
      const { drawing, said, old } = read(text);
      if (old) localStorage.setItem(ASIDE, text);
      return { drawing, said };
    } catch {
      localStorage.setItem(UNREADABLE, text);
      localStorage.removeItem(KEY);
      throw new Error("The drawing left in this browser could not be read, so it was put aside and this one starts empty.");
    }
  },
  async save(drawing) { localStorage.setItem(KEY, JSON.stringify({ format: FORMAT, drawing })); },
  /* The same drawing changed in another tab. */
  onChangedElsewhere(tell) {
    addEventListener("storage", (e) => { if (e.key === KEY && e.newValue) try { tell(read(e.newValue).drawing); } catch { /* the other tab says so itself */ } });
  },
};
