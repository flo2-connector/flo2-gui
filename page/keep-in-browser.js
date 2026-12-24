/* Keeps the drawing in this browser until it is saved to flo2. One of the places a drawing can be opened from and saved to; what
   any such place must do is in docs/load-and-save.md. */
const KEY = "flo2-drawing", UNREADABLE = "flo2-drawing-unreadable", FORMAT = 1;

function read(text) {
  const kept = JSON.parse(text);
  if (kept.format !== FORMAT || !Array.isArray(kept.drawing.top.boxes) || !Array.isArray(kept.drawing.top.wires)) throw new Error("not a drawing this page can read");
  return kept.drawing;
}

export const inBrowser = {
  /* The drawing left here, or null. One that cannot be read is put aside, never written over. */
  async open() {
    const text = localStorage.getItem(KEY);
    if (!text) return null;
    try { return read(text); } catch {
      localStorage.setItem(UNREADABLE, text);
      localStorage.removeItem(KEY);
      throw new Error("The drawing left in this browser could not be read, so it was put aside and this one starts empty.");
    }
  },
  async save(drawing) { localStorage.setItem(KEY, JSON.stringify({ format: FORMAT, drawing })); },
  /* The same drawing changed in another tab. */
  onChangedElsewhere(tell) {
    addEventListener("storage", (e) => { if (e.key === KEY && e.newValue) try { tell(read(e.newValue)); } catch { /* the other tab says so itself */ } });
  },
};
