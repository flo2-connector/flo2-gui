/* The page of a story, a first look: how it is told, to look at. Nothing is changed or moved here, and nothing is asked of flo2: the one
   story is made up and comes with the page. Names and rules come from stories.js. */
import { createDrawing } from "./drawing.js";
import { KINDS, MARKS, HAPPENED, TOLD, drawingOf } from "./stories.js";
import { STORY } from "./made-up-story.js";
import { $, el, button, list, viewOnly, asked, showTrail } from "./common.js";

const story = drawingOf(STORY), { boxes, wires } = story.top;
const boxOf = (id) => boxes.find((b) => b.id === id);
const events = boxes.filter((b) => b.kind !== "chapter"), chapters = boxes.filter((b) => b.kind === "chapter");

const drawing = createDrawing($("canvas"), {
  kinds: KINDS, nameOf: (b) => b.name, wireName: () => "", viewOnly,
  onPick: panel, onOpen() {}, onMoved() {}, onBlank() {}, onDelete() {}, onJoin() {},
});
drawing.allow({ change: false, move: false });

function pick(what) { drawing.pick(what); panel(what); }
const toBox = (b, more = "") => button(b.name + more, () => pick({ boxes: [b.id] }));
const back = (w) => (w.back ? " (goes back)" : "");

function panel(what) {
  const wire = what?.wire && wires.find((w) => w.id === what.wire), box = what?.boxes?.length === 1 && boxOf(what.boxes[0]);
  $("panel").replaceChildren(...(wire ? wirePanel(wire) : !box ? overview() : box.kind === "chapter" ? chapterPanel(box) : eventPanel(box)).flat().filter(Boolean));
}
function overview() {
  return [
    el("h2", { textContent: story.name }),
    el("p", { className: "words", textContent: story.about }),
    el("p", { className: "quiet", textContent: `A wire goes from each event to the chapter that tells it. Where wires cross, the story is not told in the order it happened. An orange wire goes back in time. ${viewOnly ? "Tap" : "Pick"} an event or a chapter to see only its wires.` }),
    el("h3", { textContent: HAPPENED }), list(events.map((b) => toBox(b, b.kind === "untold" ? " (not told yet)" : ""))),
    el("h3", { textContent: TOLD }), list(chapters.map((b) => toBox(b))),
  ];
}
function eventPanel(b) {
  const told = wires.filter((w) => w.from === b.id);
  return [
    el("h2", { textContent: b.name }),
    el("p", { className: "quiet", textContent: b.when }),
    el("p", { className: "words", textContent: b.what }),
    told.length ? [el("h3", { textContent: told.length > 1 ? `Told ${told.length} times` : "Told in" }), list(told.map((w) => button(boxOf(w.to).name + back(w), () => pick({ wire: w.id }))))]
      : el("p", { textContent: "No chapter tells this yet." }),
    whole(),
  ];
}
function chapterPanel(b) {
  const tells = wires.filter((w) => w.to === b.id);
  return [
    el("h2", { textContent: b.name }),
    el("h3", { textContent: "Tells, in this order" }),
    list(tells.map((w) => button(boxOf(w.from).name + back(w), () => pick({ wire: w.id })))),
    whole(),
  ];
}
function wirePanel(w) {
  const event = boxOf(w.from), chapter = boxOf(w.to);
  return [
    el("h2", { textContent: `${event.name}, told in ${chapter.name}` }),
    w.back ? el("p", { textContent: "Goes back: something that happened later has been told already." }) : null,
    w.mark ? [el("h3", { textContent: w.mark[0].toUpperCase() + w.mark.slice(1) }), el("p", { textContent: MARKS[w.mark] })] : null,
    list([toBox(event), toBox(chapter)]),
    whole(),
  ];
}
const whole = () => el("div", { className: "actions" }, button("The whole story", () => pick(null)));

/* ---- start ---- */
for (const id of ["palette", "open", "undo", "redo", "arrange", "clear", "save"]) $(id).hidden = true;
$("fit").onclick = () => drawing.fit();
showTrail([{ name: story.name }]);
document.title = `${story.name} · flo2`;
$("kept").textContent = "A made-up story, only to look at";
/* Two rows where there is the width for them, or else two columns, as on a phone held upright. */
function lay() {
  const down = $("stage").clientWidth >= 700;
  if (down === story.top.down) return;
  story.top.down = down;
  const { picked } = drawing;
  drawing.lineUp(story.top);
  drawing.open(story.top);
  drawing.pick(picked);
}
lay();
panel(null);
new ResizeObserver(lay).observe($("stage"));
if (asked.has("check")) window.page = { get design() { return story; }, drawing };
