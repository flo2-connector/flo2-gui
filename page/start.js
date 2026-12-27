/* The page is one of two, by its address: a hub, or a design and the drawing in this browser. */
import(new URLSearchParams(location.search).has("hub") ? "./hub.js" : "./page.js");
