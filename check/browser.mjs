// Drives a real browser as a person would, with Playwright: BROWSER=chromium (the default), firefox, or webkit, which is Safari's.
import * as playwright from "playwright";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), out = join(here, "out");
mkdirSync(out, { recursive: true });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const BROWSER = process.env.BROWSER || "chromium";
const HELD = [[2, "Control"], [8, "Shift"]];

export async function start(port, gateway, who) {
  const server = spawn("python3", [join(here, "..", "serve.py"), String(port), ...(gateway ? [gateway] : []), ...(who ? [who] : [])]);
  const browser = await playwright[BROWSER].launch({ headless: !process.env.ON_A_SCREEN });
  let context, page;
  /* phones: whether it can pass for a phone; Playwright's Firefox can't. fingers: whether swipes and pinches can be made in it, and
     characters built up from several keys; Playwright itself only taps and types, and Chromium takes the rest. */
  const b = { troubles: [], requests: [], address: `http://localhost:${port}/?check`, phones: BROWSER !== "firefox", fingers: BROWSER === "chromium" };
  const inTime = (what, doing) => { let late; return Promise.race([doing, new Promise((_, c) => { late = setTimeout(() => c(new Error("no answer in 15 s, the page hangs: " + what)), 15000); })]).finally(() => clearTimeout(late)); };
  const ready = async () => { for (let i = 0; i < 60; i++) { await sleep(50); if (await b.run("!!window.page").catch(() => false)) { await sleep(150); await drawn(page); return; } } throw new Error("the page did not start: " + b.troubles.join(" | ")); };
  /* Wait until the browser has drawn twice more. A busy or freshly started machine can take a second for it, where a fixed wait is over
     before the page has had its turn. */
  const drawn = (tab) => inTime("a new picture", tab.evaluate("document.hidden ? 0 : new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(0))))"))
    .catch((e) => { if (!/context was destroyed|navigat|has been closed/i.test(e.message)) throw e; }); // the press led to another page
  /* Whether this comes to be true, within 5 s or the time given: for what another tab, or an answer from flo2, brings about. */
  b.until = async (e, within = 5000) => { for (const t = Date.now(); Date.now() - t < within; await sleep(20)) if (await b.run(e)) return true; return false; };
  /* A new tab. fresh: false opens it in the same browser as the last one, so with whatever that left behind. */
  b.open = async ({ width = 1280, height = 760, scale = 1, phone = false, fresh = true, drawing, into, design, hub, story, more = "", before, file } = {}) => {
    if (fresh) { await context?.close(); context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: phone, hasTouch: phone }); }
    b.troubles.length = b.requests.length = 0;
    page = await context.newPage();
    page.on("pageerror", (e) => b.troubles.push("error: " + (e.stack || e)));
    page.on("console", (m) => { if (m.type() === "error") b.troubles.push("log: " + m.text()); });
    page.on("request", (r) => b.requests.push(r.url()));
    if (before) await b.before(before);
    for (let i = 0; ; i++) try { await page.goto(file ?? b.address + (design ? "&design=" + design : hub ? "&hub=" + hub : story ? "&story" : "") + more); break; } catch (e) { if (i === 40) throw e; await sleep(50); } // until serve.py is there
    await ready();
    if (drawing) { await b.keep(typeof drawing === "string" ? drawing : JSON.stringify({ format: 2, drawing })); await b.reload(); }
    if (into) await b.into(into);
    return page;
  };
  /* Run in this tab ahead of the page's own code, each time it is loaded. */
  b.before = (script) => page.addInitScript(script);
  /* Look inside, and wait until that has been drawn. */
  b.into = async (id) => { await b.run(`page.drawing.pick(null);page.look(${JSON.stringify(id)})`); await sleep(150); await drawn(page); };
  /* Hand files over in the field with this id, as the browser's own window for picking them does. */
  b.hand = async (id, files) => { await page.setInputFiles("#" + id, files); await sleep(150); await drawn(page); };
  b.use = (tab) => { page = tab; return page.bringToFront(); };
  b.reload = async () => { await page.reload(); await ready(); };
  /* After something that leads to another address, or the browser's own Back: until that page is there. */
  b.led = async (doing) => { const was = page.url(); await doing(); await page.waitForURL((u) => u.href !== was, { timeout: 15000 }); await ready(); };
  b.stepBack = async () => { await page.goBack(); await sleep(150); await drawn(page); }; // a step within one page
  b.back = () => b.led(() => page.goBack({ waitUntil: "commit" }));
  b.keep = (text) => b.run(`localStorage.setItem("flo2-drawing", ${JSON.stringify(text)})`);
  b.close = () => page.close();
  b.run = (e) => inTime(e, page.evaluate(e));
  b.click = async ([x, y], { count = 1, modifiers = 0, gap = 60 } = {}) => {
    const held = HELD.filter(([bit]) => modifiers & bit).map(([, key]) => key);
    await page.mouse.move(x, y);
    for (const k of held) await page.keyboard.down(k);
    for (let i = 1; i <= count; i++) { await page.mouse.down({ clickCount: i }); await sleep(40); await page.mouse.up({ clickCount: i }); await sleep(gap); }
    for (const k of held) await page.keyboard.up(k);
    await sleep(120); await drawn(page);
  };
  b.drag = async (a, c, { wait = 350, count = 1 } = {}) => { await sleep(wait); await page.mouse.move(...a); await page.mouse.down({ clickCount: count }); for (let i = 1; i <= 8; i++) { await page.mouse.move(a[0] + (c[0] - a[0]) * i / 8, a[1] + (c[1] - a[1]) * i / 8); await sleep(15); } await page.mouse.up({ clickCount: count }); await sleep(200); await drawn(page); };
  b.wheel = async ([x, y], by) => { await page.mouse.move(x, y); await page.mouse.wheel(0, by); await sleep(150); await drawn(page); };
  b.key = async (k, modifiers = 0) => { await page.keyboard.press([...HELD.filter(([bit]) => modifiers & bit).map(([, key]) => key), k].join("+")); await sleep(100); await drawn(page); };
  /* One real key press per letter, as a hand does: a whole sentence put in as one change once hid that a field was thrown away
     after its first letter. */
  b.type = async (text) => { await page.keyboard.type(text, { delay: 12 }); await sleep(40); await drawn(page); };
  b.tap = async ([x, y]) => { await page.touchscreen.tap(x, y); await sleep(80); await drawn(page); };
  /* Both sent before the page has drawn for the first: waiting for that, a busy machine makes two slow taps of them. */
  b.twice = async ([x, y]) => { await Promise.all([page.touchscreen.tap(x, y), page.touchscreen.tap(x, y)]); await sleep(150); await drawn(page); };
  /* Chromium only: fingers that move, and characters built up from several keys. */
  const sessions = new Map(); // one for each tab, since a touch that has started is known only to the session it started in
  const send = async (method, params) => { if (!sessions.has(page)) sessions.set(page, await context.newCDPSession(page)); return sessions.get(page).send(method, params); };
  b.touch = (type, pts) => send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  b.compose = async (steps, final) => { for (const text of steps) await send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length }); await send("Input.insertText", { text: final }); };
  b.middle = (selector) => b.run(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:"nearest"});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  b.press = async (selector) => b.click(await b.middle(selector));
  b.button = async (words) => { const p = await b.run(`(()=>{const e=[...document.querySelectorAll("button")].find((x)=>x.textContent===${JSON.stringify(words)});if(!e)return null;e.scrollIntoView({block:"nearest"});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); if (!p) throw new Error("no button: " + words); await b.click(p); };
  b.link = async (words) => { const p = await b.run(`(()=>{const e=[...document.querySelectorAll("a")].find((x)=>x.textContent===${JSON.stringify(words)});if(!e)return null;e.scrollIntoView({block:"nearest"});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); if (!p) throw new Error("no link: " + words); await b.click(p); };
  b.value = (selector) => b.run(`document.querySelector(${JSON.stringify(selector)}).value`);
  b.text = (selector) => b.run(`document.querySelector(${JSON.stringify(selector)}).textContent`);
  b.where = (id, side) => b.run(`page.drawing.where(${JSON.stringify(id)}, ${JSON.stringify(side || null)})`);
  /* How light a part of the page looks, from 0 to 255, read off a picture of it. */
  b.lightness = async (selector) => {
    const png = (await page.locator(selector).first().screenshot()).toString("base64"), other = await context.newPage();
    const light = await other.evaluate(async (data) => { const i = new Image(); i.src = "data:image/png;base64," + data; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d"); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let sum = 0; for (let k = 0; k < d.length; k += 4) sum += (d[k] + d[k + 1] + d[k + 2]) / 3; return Math.round(sum / (d.length / 4)); }, png);
    await other.close(); return light;
  };
  /* How many clearly different tones, brighter than what is behind them, take up a part of the page: a block that is lit has three. */
  b.tones = async (selector) => {
    const png = (await page.locator(selector).first().screenshot()).toString("base64"), other = await context.newPage();
    const tones = await other.evaluate(async (data) => { const i = new Image(); i.src = "data:image/png;base64," + data; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d"); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, n = {}; for (let k = 0; k < d.length; k += 4) { const t = Math.round((d[k] + d[k + 1] + d[k + 2]) / 3); if (t > 80) n[t] = (n[t] ?? 0) + 1; } const large = Object.keys(n).map(Number).filter((t) => n[t] > d.length / 4 / 200); return large.filter((t, k) => !k || t - large[k - 1] > 4).length; }, png);
    await other.close(); return tones;
  };
  b.top = () => b.run("page.design.top");
  b.shot = async (name) => { await sleep(150); await page.screenshot({ path: join(out, `${name}-${BROWSER}.png`) }); };
  b.stop = async () => { await browser.close(); server.kill(); };
  /* The first picture of a browser just started takes far longer than any after it: not something to measure the page by. */
  await b.open();
  return b;
}
