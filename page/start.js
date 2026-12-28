/* The page is one of three, by its address: a story, a hub, or a design and the drawing in this browser. */
const asked = new URLSearchParams(location.search);
import(asked.has("story") ? "./story.js" : asked.has("hub") ? "./hub.js" : "./page.js");
