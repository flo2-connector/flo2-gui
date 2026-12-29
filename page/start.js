/* What the page is, by its address: a story, files a person hands over, a hub, the records of a design, or a design and the drawing in this browser. */
const asked = new URLSearchParams(location.search);
import(asked.has("story") ? "./story.js" : asked.has("files") ? "./alone.js" : asked.has("hub") ? "./hub.js" : asked.has("design") && asked.get("view") === "records" ? "./records.js" : "./page.js");
