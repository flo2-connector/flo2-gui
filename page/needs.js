/* The requirements a new design starts with, typed one by one beside its drawing: the second view of a drawing that is not in flo2 yet. They
   stand in the drawing (`needs`, a list of texts) and are saved with it. A list and a name are enough for a design, so a phone can start one too.
   Once the design is in flo2 its requirements are records like any other (records.js). */
import { el, button } from "./common.js";
import { MOST } from "./designs.js";

/* `design()`: the drawing, made when there is none yet; `system()`: its one box; `shut()`: nothing can be typed now; `typed()`: keep it;
   `step()`: one step for undo; `save()`: into flo2. */
export function needsOf({ design, system, shut, typed, step, save }) {
  const field = (label, input) => el("label", {}, label, input);
  const box = el("div", { id: "needs" });
  function show({ focus } = {}) {
    const now = design(), its = now.needs?.length ? now.needs : [""], off = shut();
    const name = el("input", { value: system().name, readOnly: off, maxLength: MOST.name, oninput: () => { system().name = name.value; typed(); }, onchange: step });
    const areas = its.map((words, i) => el("textarea", { value: words, rows: 2, readOnly: off, maxLength: MOST.text, ariaLabel: `Requirement ${i + 1}`, oninput: keep, onchange: step }));
    function keep() { const all = areas.map((a) => a.value); if (all.some((t) => t.trim())) now.needs = all; else delete now.needs; typed(); }
    const without = (i) => { areas.splice(i, 1); keep(); step(); show(); };
    box.replaceChildren(
      el("h2", { textContent: "Requirements" }),
      el("p", { className: "quiet", textContent: "What must it do, or keep to? One in each box, in your own words. They wait as proposed until a chat has gone through them with you. This list alone can be saved as a design, and drawn later." }),
      field("Name of the whole system, also the design's", name),
      ...areas.map((a, i) => el("div", { className: "need" }, a, off || areas.length < 2 ? null : el("div", { className: "actions" }, button("Remove", () => without(i), { ariaLabel: `Remove requirement ${i + 1}` })))),
      ...(off ? [] : [el("div", { className: "actions" }, areas.length < MOST.needs ? button("Add another", () => { now.needs = [...areas.map((a) => a.value), ""]; typed(); show({ focus: "last" }); }) : null, button("Save to flo2", save, { className: "main" }))]));
    if (focus === "name") name.focus();
    if (focus === "last") { const a = box.querySelectorAll("textarea"); a[a.length - 1].focus(); }
  }
  return { box, show };
}
