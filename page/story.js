/* The page of a story at flo2.io, a first look: how it is told, to look at. Nothing is asked of flo2: the one story is made up and comes
   with the page. What is shown and said is story-view.js's. */
import { showStory } from "./story-view.js";
import { STORY } from "./made-up-story.js";
import { $, el, viewOnly, asked, showTrail } from "./common.js";

for (const id of ["palette", "open", "undo", "redo", "arrange", "clear", "save"]) $(id).hidden = true;
const which = el("select", { ariaLabel: "Which part of the story is shown" });
$("fit").before(which);
let view;
function show(story, part) {
  view?.close();
  $("canvas").replaceWith($("canvas").cloneNode()); // the library's listeners stay on the old one
  view = showStory(story, { canvas: $("canvas"), stage: $("stage"), panel: $("panel"), which, part, viewOnly });
  showTrail([{ name: story.name }]);
  document.title = `${story.name} · flo2`;
}
$("fit").onclick = () => view.drawing.fit();
$("kept").textContent = "A made-up story, only to look at";
show(STORY);
if (asked.has("check")) window.page = { get design() { return view.shown; }, get drawing() { return view.drawing; }, show, close() { view.close(); } };
