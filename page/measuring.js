/* How large a shape of named steps is with other numbers, worked out as where it is shown (numbers.js) and not drawn. Fetched when a number of
   the design is changed that such a shape has as its own (design-numbers.js). */
import { readSteps, typedNumber } from "./steps.js";
import { startEngine } from "./ask-engine.js";

const engine = startEngine();
/* `bytes`: the file; `moved`: [{ name, now }], sizes as they are written, "4 m". Gives [width, depth, height] in millimetres; null when this page
   can't draw such a shape, or is asked another before; and throws a sentence for the person when there is no shape with these numbers. */
export async function sizeWith(bytes, moved) {
  const text = new TextDecoder().decode(bytes);
  if (readSteps(text).unknown.length) return null;
  const made = await engine.make({ text, values: Object.fromEntries(moved.map((m) => [m.name, typedNumber(m.now, "mm")])) });
  if (!made) return null;
  const low = [Infinity, Infinity, Infinity], high = low.map((n) => -n);
  for (const { at } of made.bodies) for (let i = 0; i < at.length; i++) { const k = i % 3; if (at[i] < low[k]) low[k] = at[i]; if (at[i] > high[k]) high[k] = at[i]; }
  return high.map((n, k) => n - low[k]);
}
