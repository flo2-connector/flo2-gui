// Drives Chrome with real mouse, key and touch events. No packages: node 22 and google-chrome.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), out = join(here, "out");
mkdirSync(out, { recursive: true });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function start(port, gateway) {
  const server = spawn("python3", [join(here, "..", "serve.py"), String(port), ...(gateway ? [gateway] : [])]);
  const profile = mkdtempSync(join(tmpdir(), "flo2-gui-check-"));
  const chrome = spawn("google-chrome", ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--user-data-dir=" + profile, "about:blank"]);
  const url = await new Promise((r) => { let s = ""; chrome.stderr.on("data", (d) => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) r(m[0]); }); });
  const ws = new WebSocket(url); await new Promise((r) => (ws.onopen = r));
  let n = 0, s, target;
  const waiting = new Map(), b = { troubles: [], requests: [], address: `http://localhost:${port}/?check` };
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); if (!w) return; m.error ? w[1](new Error(JSON.stringify(m.error))) : w[0](m.result); }
    else if (m.method === "Runtime.exceptionThrown") b.troubles.push("error: " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") b.troubles.push("log: " + m.params.entry.text);
    else if (m.method === "Network.requestWillBeSent") b.requests.push(m.params.request.url);
  };
  const send = b.send = (method, params = {}, sessionId = s) => new Promise((a, c) => {
    const id = ++n, late = setTimeout(() => { waiting.delete(id); c(new Error(`no answer in 15 s, the page hangs: ${method} ${params.expression || ""}`)); }, 15000);
    const done = (f) => (v) => { clearTimeout(late); f(v); };
    waiting.set(id, [done(a), done(c)]);
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const ready = async () => { for (let i = 0; i < 60; i++) { await sleep(50); if (await b.run("!!window.page").catch(() => false)) { await sleep(150); return; } } throw new Error("the page did not start: " + b.troubles.join(" | ")); };
  /* A new tab in the same browser, so with whatever the last one left behind; fresh: true empties it first. */
  b.open = async ({ width = 1280, height = 760, scale = 1, phone = false, fresh = true, drawing, into } = {}) => {
    target = (await send("Target.createTarget", { url: "about:blank" }, null)).targetId;
    s = (await send("Target.attachToTarget", { targetId: target, flatten: true }, null)).sessionId;
    for (const d of ["Page", "Runtime", "Log", "Network"]) await send(d + ".enable");
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: phone });
    if (phone) { await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }); await send("Emulation.setEmulatedMedia", { features: [{ name: "pointer", value: "coarse" }, { name: "hover", value: "none" }] }); }
    if (fresh) await send("Storage.clearDataForOrigin", { origin: new URL(b.address).origin, storageTypes: "local_storage" });
    b.troubles.length = b.requests.length = 0;
    await send("Page.navigate", { url: b.address }); await ready();
    if (drawing) { await b.keep(typeof drawing === "string" ? drawing : JSON.stringify({ format: 2, drawing })); await b.reload(); }
    if (into) await b.into(into);
    return { target, session: s };
  };
  /* Look inside, and wait until that has been drawn. */
  b.into = async (id) => { await b.run(`page.drawing.pick(null);page.look(${JSON.stringify(id)})`); await sleep(150); };
  b.use = (tab) => { ({ target, session: s } = tab); return send("Target.activateTarget", { targetId: target }, null); };
  b.reload = async () => { await send("Page.reload"); await sleep(200); await ready(); };
  b.keep = (text) => b.run(`localStorage.setItem("flo2-drawing", ${JSON.stringify(text)})`);
  b.close = () => send("Target.closeTarget", { targetId: target }, null).then(() => sleep(200));
  b.run = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(e + " -> " + r.exceptionDetails.exception?.description); return r.result.value; };
  const mouse = (type, [x, y], more = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, ...more });
  b.click = async (p, { count = 1, modifiers = 0 } = {}) => {
    await mouse("mouseMoved", p, { button: "none", buttons: 0 });
    for (let i = 1; i <= count; i++) { await mouse("mousePressed", p, { clickCount: i, modifiers }); await sleep(40); await mouse("mouseReleased", p, { clickCount: i, modifiers }); await sleep(60); }
    await sleep(120);
  };
  b.drag = async (a, c) => { await sleep(350); await mouse("mouseMoved", a, { button: "none", buttons: 0 }); await mouse("mousePressed", a); for (let i = 1; i <= 8; i++) { await mouse("mouseMoved", [a[0] + (c[0] - a[0]) * i / 8, a[1] + (c[1] - a[1]) * i / 8]); await sleep(15); } await mouse("mouseReleased", c); await sleep(200); };
  b.key = async (k, code, modifiers = 0) => { for (const type of ["rawKeyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: code, modifiers }); await sleep(100); };
  /* One real key press per letter, as a hand does: a whole sentence put in as one change once hid that a field was thrown away
     after its first letter. */
  b.type = async (text) => { for (const c of text) { for (const t of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type: t, key: c, ...(t === "keyDown" ? { text: c } : {}) }); await sleep(12); } await sleep(40); };
  b.touch = (type, pts) => send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  b.middle = (selector) => b.run(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:"nearest"});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  b.press = async (selector) => b.click(await b.middle(selector));
  b.button = async (words) => { const p = await b.run(`(()=>{const e=[...document.querySelectorAll("button")].find((x)=>x.textContent===${JSON.stringify(words)});if(!e)return null;e.scrollIntoView({block:"nearest"});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); if (!p) throw new Error("no button: " + words); await b.click(p); };
  b.value = (selector) => b.run(`document.querySelector(${JSON.stringify(selector)}).value`);
  b.text = (selector) => b.run(`document.querySelector(${JSON.stringify(selector)}).textContent`);
  b.where = (id, side) => b.run(`page.drawing.where(${JSON.stringify(id)}, ${JSON.stringify(side || null)})`);
  b.top = () => b.run("page.design.top");
  b.shot = async (name) => { await sleep(150); writeFileSync(join(out, name + ".png"), Buffer.from((await send("Page.captureScreenshot")).data, "base64")); };
  b.stop = async () => { chrome.kill("SIGKILL"); server.kill(); await sleep(500); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); };
  return b;
}
