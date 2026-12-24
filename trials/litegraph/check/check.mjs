// Drives Chrome through the trial, with real mouse, key and touch events. No packages: node 22 and google-chrome.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), out = join(here, "out");
mkdirSync(out, { recursive: true });
// One part each, so they can run side by side: policy, desktop, typing, phone, size. No argument runs them all.
const PARTS = ["policy", "desktop", "phone", "size", "typing"], asked = process.argv[2];
if (asked && !PARTS.includes(asked)) { console.log("parts: " + PARTS.join(", ")); process.exit(2); }
const part = (name) => !asked || asked === name;
const A = 18765 + 10 * (PARTS.indexOf(asked) + 1), B = A + 1;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const servers = [["", A], ["--strict", B]].map(([f, p]) => spawn("python3", [join(here, "..", "serve.py"), String(p), ...(f ? [f] : [])]));
const profile = mkdtempSync(join(tmpdir(), "flo2-gui-trial-"));
const chrome = spawn("google-chrome", ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--user-data-dir=" + profile, "about:blank"]);
const url = await new Promise((r) => { let s = ""; chrome.stderr.on("data", (d) => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) r(m[0]); }); });
const ws = new WebSocket(url); await new Promise((r) => (ws.onopen = r));
let n = 0; const waiting = new Map(); let troubles = [];
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w[1](new Error(JSON.stringify(m.error))) : w[0](m.result); }
  else if (m.method === "Runtime.exceptionThrown") troubles.push("error: " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") troubles.push("log: " + m.params.entry.text);
};
const send = (method, params = {}, sessionId) => new Promise((a, b) => { waiting.set(++n, [a, b]); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });
let s;
async function page(address, { width = 1280, height = 760, scale = 1, phone = false } = {}) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  s = (await send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  for (const d of ["Page", "Runtime", "Log"]) await send(d + ".enable", {}, s);
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: phone }, s);
  if (phone) { await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, s); await send("Emulation.setEmulatedMedia", { features: [{ name: "pointer", value: "coarse" }, { name: "hover", value: "none" }] }, s); }
  troubles = [];
  await send("Page.navigate", { url: address }, s); await sleep(900);
}
const run = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true }, s); if (r.exceptionDetails) throw new Error(e + " -> " + (r.exceptionDetails.exception?.description)); return r.result.value; };
const mouse = (type, [x, y], more = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, ...more }, s);
const click = async (p, clickCount = 1) => { await mouse("mouseMoved", p, { button: "none", buttons: 0 }); await mouse("mousePressed", p, { clickCount }); await mouse("mouseReleased", p, { clickCount }); await sleep(60); };
const drag = async (a, b) => { await sleep(350); await mouse("mouseMoved", a, { button: "none", buttons: 0 }); await mouse("mousePressed", a); for (let i = 1; i <= 8; i++) { await mouse("mouseMoved", [a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8]); await sleep(15); } await mouse("mouseReleased", b); await sleep(150); };
const key = async (k, code, modifiers = 0) => { for (const type of ["rawKeyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: code, modifiers }, s); await sleep(120); };
/* One real key press per letter, as a hand does. Input.insertText puts a whole sentence in as one change, and so hid that a field
   was thrown away after its first letter (found by hand on 2026-12-24). */
const type = async (text) => { for (const c of text) { for (const t of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type: t, key: c, ...(t === "keyDown" ? { text: c } : {}) }, s); await sleep(25); } };
const middle = (selector) => run(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
const where = (b, p) => run(`trial.drawing.where(${JSON.stringify(b)}, ${JSON.stringify(p || null)})`);
const shot = async (name) => { await sleep(150); writeFileSync(join(out, name + ".png"), Buffer.from((await send("Page.captureScreenshot", {}, s)).data, "base64")); };
let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log((ok ? "PASS  " : "FAIL  ") + name + (detail !== "" ? "  [" + detail + "]" : "")); };
const wires = () => run("trial.design.top.wires.length");

try {
  for (const [name, port] of part("policy") ? [["account policy", A], ["strict policy", B]] : []) {
    await page(`http://localhost:${port}/`);
    await drag(await where("tank"), (await where("tank")).map((v, i) => v + [20, 30][i]));
    check(`page loads and a box is dragged under flo2.io's ${name}, nothing blocked`, !troubles.length, troubles.join(" | "));
  }
  if (part("typing")) {
    /* The cause was the drawing telling the page "the person picked this box" when it had only redrawn it. So: every field takes a
       whole word from one click, and a redraw alone never says that anything was picked. */
    const fields = [
      ["a new box's name", () => run("document.querySelector('#palette button').click()"), "#panel label input"],
      ["what a new box should do", () => run("document.querySelector('#palette button').click()"), "#panel label textarea"],
      ["an existing box's name", () => run("trial.drawing.select({box:'tank'})"), "#panel label input"],
      ["what a wire should do", () => run("trial.drawing.select({wire:'w2'})"), "#panel label textarea"],
      ["a new port's name", () => run("document.querySelector('#palette button').click()"), "#port-name"],
    ];
    for (const [name, pick, field] of fields) {
      await page("http://localhost:" + A + "/"); await pick(); await sleep(60);
      await run(`document.querySelector(${JSON.stringify(field)}).value=''`);
      await click(await middle(field)); await type("temperature");
      const shown = await run(`document.querySelector(${JSON.stringify(field)}).value`);
      check(`${name} takes a whole word from one click`, shown === "temperature", shown);
    }
    await page("http://localhost:" + A + "/");
    await run("(()=>{const p=document.getElementById('panel'),r=p.replaceChildren.bind(p);window.told=0;p.replaceChildren=(...a)=>{told++;return r(...a)}})()");
    await run("trial.drawing.select({box:'tank'})");
    check("picking a box tells the page once", (await run("told")) === 1, await run("told"));
    await run("told=0;for(let i=0;i<3;i++)trial.drawing.refresh()");
    check("redrawing tells the page nothing was picked", (await run("told")) === 0, await run("told"));
    await page("http://localhost:" + A + "/"); await run("trial.drawing.select({box:'tank'})");
    await click(await middle("#panel label input")); await key("End", 35); await type(" two");
    await sleep(350); await click(await where("pump")); await click(await middle("#undo"));
    const back = await run("trial.design.top.boxes.find(b=>b.id==='tank').name");
    check("typing, then picking another box, can be undone", back === "Water tank", back);
  }
  if (part("desktop")) {
  await page("http://localhost:" + A + "/");
  await shot("1-start");
  const x0 = await run("trial.design.top.boxes.find(b=>b.id==='tank').x"), z = await run("trial.drawing.zoom"), t = await where("tank");
  await drag(t, [t[0] + 60, t[1]]);
  const dx = (await run("trial.design.top.boxes.find(b=>b.id==='tank').x")) - x0;
  check("dragging a box moves it in the design by what the mouse moved", Math.abs(dx * z - 60) < 2, Math.round(dx * z) + " px");
  let w = await wires();
  await drag(await where("pump", "p3"), await where("heater", "h3"));
  check("a wire between two water points is made", (await wires()) === w + 1);
  check("the new wire is picked and shown in the side panel", (await run("document.querySelector('#panel h2').textContent")) === "Connection");
  w = await wires();
  await drag(await where("tank", "t1"), await where("control", "c3"));
  check("water into a signal point is refused, and the page says why", (await wires()) === w && /refused: water/.test(await run("document.getElementById('message').textContent")), await run("document.getElementById('message').textContent"));
  await shot("2-refused");
  await drag(await where("tank", "t1"), await where("heater", "h3"));
  check("a second wire into the same point keeps the first", (await run("trial.design.top.wires.filter(w=>w.to.port==='h3').length")) === 2);
  await drag(await where("tank", "t1"), await where("user"));
  check("dropping on a box with no such point is refused with a reason", /no point for water/.test(await run("document.getElementById('message').textContent")));
  await sleep(400); await click(await where("tank"));
  await click(await run("(()=>{const r=document.querySelector('#panel textarea').getBoundingClientRect();return [r.x+40,r.bottom-20]})()"));
  await key("End", 35, 2);
  await type(" It warns before it runs dry."); await sleep(100);
  check("typing in the side panel reaches the design", (await run("trial.design.top.boxes.find(b=>b.id==='tank').text")).endsWith("runs dry."));
  await key("Backspace", 8);
  check("Backspace while typing takes away a letter and not the box", await run("trial.design.top.boxes.some(b=>b.id==='tank'&&b.text.endsWith('runs dry'))"));
  await shot("3-typing");
  await sleep(400); await click(await where("tank")); let b0 = await run("trial.design.top.boxes.length"); w = await wires();
  await key("Delete", 46);
  check("Delete removes the box and its wires", (await run("trial.design.top.boxes.length")) === b0 - 1 && (await wires()) < w, `${w} wires, then ${await wires()}`);
  await key("z", 90, 2);
  check("Ctrl+Z brings both back", (await run("trial.design.top.boxes.length")) === b0 && (await wires()) === w);
  await sleep(400); const h = await where("heater"); await click(h); await click(h, 2); await sleep(150);
  check("a double-click looks inside a box", (await run("trial.path.join()")) === "heater", await run("document.getElementById('trail').textContent"));
  await shot("4-inside");
  await run("document.querySelector('#trail button').click()"); await sleep(100);
  check("the trail goes back up", (await run("trial.path.length")) === 0);
  await run("document.querySelector('#palette button').click()"); await sleep(100);
  await run("(()=>{document.getElementById('port-name').value='hot water';document.getElementById('port-carries').value='water';document.getElementById('port-add').click()})()"); await sleep(100);
  const added = await run("(()=>{const b=trial.design.top.boxes.at(-1);return [b.id,b.ports[0].id]})()");
  await run("document.getElementById('arrange').click()"); await sleep(300);
  await drag(await where("heater", "h4"), await where(...added));
  check("a new box with a new port can be joined", await run(`trial.design.top.wires.some(w=>w.to.box==='${added[0]}')`));
  await shot("5-auto-layout");
  const c = await run("(()=>{const r=document.getElementById('canvas').getBoundingClientRect();return [r.x+r.width*0.7,r.y+r.height*0.3]})()");
  const under = `(()=>{const r=document.getElementById('canvas').getBoundingClientRect(),z=trial.drawing.zoom,o=trial.drawing.offset;return [(${c[0]}-r.x)/z-o[0],(${c[1]}-r.y)/z-o[1]]})()`;
  const u1 = await run(under); await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: c[0], y: c[1], deltaX: 0, deltaY: -240 }, s); await sleep(150); const u2 = await run(under);
  check("the wheel zooms on the point under the mouse", Math.hypot(u1[0] - u2[0], u1[1] - u2[1]) < 1);
  check("no errors and nothing blocked in the whole run", !troubles.length, troubles.join(" | "));

  await page("http://localhost:" + A + "/?pointer");
  const hp = await where("heater"); await click(hp); await click(hp, 2); await sleep(150);
  console.log("INFO  the library's pointer mode: a double-click opens a box: " + ((await run("trial.path.join()")) === "heater"));

  await page("http://localhost:" + A + "/", { scale: 2 });
  check("on a sharp screen the canvas has two pixels for one", await run("document.getElementById('canvas').width === 2 * document.getElementById('canvas').clientWidth"));

  }
  if (part("phone")) {
  const touch = (type, pts) => send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }, s);
  const swipe = async (a, b) => { await touch("touchStart", [a]); for (let i = 1; i <= 6; i++) { await touch("touchMove", [[a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6]]); await sleep(20); } await touch("touchEnd", []); await sleep(120); };
  const pinch = async () => { await touch("touchStart", [[170, 250], [220, 250]]); for (let i = 1; i <= 6; i++) { await touch("touchMove", [[170 - i * 10, 250], [220 + i * 10, 250]]); await sleep(20); } await touch("touchEnd", []); await sleep(120); };
  const phone = { width: 390, height: 780, scale: 3, phone: true };
  for (const [name, address, own] of [["our own touch code", "/", true], ["the library alone", "/?library-touch", false]]) {
    await page("http://localhost:" + A + address, phone);
    const o1 = await run("trial.drawing.offset"); await swipe([200, 420], [260, 420]); const o2 = await run("trial.drawing.offset");
    const z1 = await run("trial.drawing.zoom"); await pinch(); const z2 = await run("trial.drawing.zoom");
    const panned = Math.abs(o2[0] - o1[0]) > 20, zoomed = z2 > z1 * 1.5;
    if (own) { check("phone, " + name + ": one finger moves the picture", panned); check("phone, " + name + ": two fingers zoom", zoomed, `${z1.toFixed(2)} to ${z2.toFixed(2)}`);
      await run("document.getElementById('fit').click()"); await sleep(100);
      const p = await where("heater"); await touch("touchStart", [p]); await touch("touchEnd", []); await sleep(200);
      check("phone: a tap shows a box's details", (await run("document.querySelector('#panel input').value")) === "Heater");
      check("phone: zoomed out, every box still shows its name", await run("trial.drawing.zoom < 0.5 && trial.drawing.namesDrawn"));
      await shot("6-phone");
      await touch("touchStart", [p]); await touch("touchEnd", []); await sleep(80); await run("document.getElementById('fit').click()");
      check("phone: nothing can be edited", await run("document.querySelector('#panel input')?.readOnly !== false"));
    } else console.log(`INFO  phone, ${name}: one finger moves the picture: ${panned}; two fingers zoom: ${zoomed}`);
  }

  }
  if (part("size")) {
  await page("http://localhost:" + A + "/");
  for (const count of [100, 300, 900]) {
    const ms = await run(`(async()=>{const boxes=[],wires=[];for(let i=0;i<${count};i++){boxes.push({id:'b'+i,kind:'part',name:'Box '+i,text:'Does one thing and says when it is done.',x:(i%30)*290,y:Math.floor(i/30)*190,ports:[{id:'i'+i,name:'in',side:'in',carries:'signal'},{id:'o'+i,name:'out',side:'out',carries:'signal'}],inside:{boxes:[],wires:[]}});if(i)wires.push({id:'x'+i,carries:'signal',text:'',from:{box:'b'+(i-1),port:'o'+(i-1)},to:{box:'b'+i,port:'i'+i}})}
      const t0=performance.now();trial.drawing.open({boxes,wires});const load=performance.now()-t0;const g=LGraphCanvas.active_canvas||null;const times=[];for(let k=0;k<20;k++){const a=performance.now();trial.drawing.fit();times.push(performance.now()-a)}times.sort((a,b)=>a-b);return [load,times[10]]})()`);
    console.log(`INFO  ${count} boxes: opened in ${ms[0].toFixed(0)} ms, one redraw of all of them ${ms[1].toFixed(1)} ms (headless Chrome, software drawing)`);
  }
  }
} catch (e) { failed++; console.log("FAIL  the run stopped: " + e.stack); await shot("stopped").catch(() => {}); }
console.log((asked || "all") + ": " + (failed ? failed + " failed" : "all passed"));
chrome.kill(); servers.forEach((p) => p.kill()); await sleep(500);
rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
process.exit(failed ? 1 : 0);
