/* The way to page/shape-engine.js, which works out shapes in a worker. One question at a time goes to it, and only the last one asked is
   answered: a person types and pulls faster than a large shape is made. */
const LONGEST = 30000, sorry = (words) => Object.assign(new Error(words), { forThePerson: true });

export function startEngine() {
  let worker, asked = 0, next = null, waiting = null, late;
  const stop = () => { clearTimeout(late); worker?.terminate(); worker = undefined; };
  const failed = (why) => { stop(); const w = waiting; waiting = null; w?.no(sorry(why)); if (next) go(); };
  function go() {
    if (waiting || !next) return;
    [waiting, next] = [next, null];
    if (!worker) {
      worker = new Worker(new URL("./shape-engine.js", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }) => { if (data.ask !== waiting?.ask) return; clearTimeout(late); const w = waiting; waiting = null; if (data.sorry) w.no(sorry(data.sorry)); else w.yes(data); go(); };
      worker.onerror = (e) => { e.preventDefault?.(); console.warn(e.message); failed("The part of this page that works out shapes did not start. Check your connection, then open the shape again."); };
    }
    late = setTimeout(() => failed("This shape takes too long to work out here."), LONGEST);
    worker.postMessage({ ask: waiting.ask, ...waiting.what });
  }
  return {
    /* `what`: { text, values }, a file of named steps, or { steps }. Gives the bodies, or null when something else was asked meanwhile. */
    make: (what) => new Promise((yes, no) => { next?.yes(null); next = { ask: ++asked, what, yes, no }; go(); }),
    stop() { stop(); next?.yes(null); waiting?.yes(null); next = waiting = null; },
  };
}
