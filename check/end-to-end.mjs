// A drawing made by hand in the real page, saved through flo2's real gateway, read back out of the design through its chat door, and
// opened on the page again, where a box a chat added stands beside the others and a moved one stays moved. Then it is changed on the page:
// a chat reads each change in the design, is owed it, and one made in both places is asked about. Last, a hub that holds it is opened, and the
// design from there. In between, a design is begun with a part built up from shapes, which is a file of its own there, with numbers to change.
// Once with new designs starting on each engine. Needs, beside what check.mjs needs:
//   FLO2           a checkout of flo2 with its packages installed
//   DATABASE_URL   an empty Postgres 17 with flo2's migrations run
//   REFLOW2_BIN, CORE_BIN   the two engines' programs
//   CORE_ASKS      set where flo2-core is 0.8.0 or later, which has a person asked what undoing a decision would cost
//   CALC_BIN       flo2-calc's command; without it changing a number that calculations take is not checked
//   LARGE          if set, the exported file of a large design, opened too
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start, sleep } from "./browser.mjs";
import { glb } from "./shape-files.mjs";

const { FLO2, DATABASE_URL, REFLOW2_BIN, CORE_BIN, CALC_BIN, LARGE } = process.env, PAGE = 18790, GATEWAY = 18791;
const home = mkdtempSync(join(tmpdir(), "flo2-gui-e2e-")), roots = { reflow2: join(home, "reflow2"), core: join(home, "core") };
for (const d of Object.values(roots)) mkdirSync(d);
let failed = 0;
const check = (what, ok, detail = "") => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"}  end to end: ${what}${ok ? "" : "  [" + detail + "]"}`); };
const running = [];
/* Start a program and wait for it to print what says it is ready. */
function run(command, args, env, ready, cwd) {
  const p = spawn(command, args, { env: { ...process.env, HOME: home, ...env }, cwd });
  running.push(p);
  return new Promise((done, stopped) => {
    let said = "";
    for (const s of [p.stdout, p.stderr]) s.on("data", (d) => { said += d; const m = said.match(ready); if (m) done({ p, m }); });
    p.on("exit", (code) => stopped(new Error(`${command} stopped with ${code}: ${said.slice(-1500)}`)));
  });
}
/* Alike whatever order their fields come in. */
const plain = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [c]) => (a < c ? -1 : 1))) : x));
const token = (more) => Buffer.from(JSON.stringify({ sub: "user_e2e", exp: Math.floor(Date.now() / 1000) + 600, ...more })).toString("base64url");
const RESOURCE = `http://localhost:${PAGE}/mcp`; // where the page is, as on flo2.io

try {
  const engine = async (bin, root) => (await run(bin, ["--registry-root", root, "--http", "127.0.0.1:0"], { REFLOW2_TRUSTED_GATEWAY: "flo2.io" }, /http:\/\/127\.0\.0\.1:(\d+)/)).m[0];
  const [reflow2, core] = await Promise.all([engine(REFLOW2_BIN, roots.reflow2), engine(CORE_BIN, roots.core)]);
  for (const on of ["reflow2", "flo2-core"]) {
    const { p: gateway } = await run("node", ["src/index.ts"], {
      FLO2_ENV: "development", FLO2_RESOURCE_URI: RESOURCE, FLO2_OAUTH_ISSUER: "https://issuer.example", FLO2_PORT: String(GATEWAY), DATABASE_URL, FLO2_DRAWING_PAGE: "on", FLO2_PAGE_LINK_KEY: "e2".repeat(32) /* without one it serves no files */, FLO2_NEW_DESIGNS_ENGINE: on,
      FLO2_REFLOW2_URL: reflow2, FLO2_DESIGNS_ROOT: roots.reflow2, FLO2_REFLOW2_BIN: REFLOW2_BIN, FLO2_CORE_URL: core, FLO2_CORE_DESIGNS_ROOT: roots.core, FLO2_CORE_BIN: CORE_BIN, ...(CALC_BIN ? { FLO2_CALC_BIN: CALC_BIN } : {}),
    }, /drawings .*/, join(FLO2, "services/edge-gateway"));
    for (let i = 0; i < 100 && !(await fetch(`http://127.0.0.1:${GATEWAY}/healthz`).catch(() => 0)); i++) await sleep(100);
    const b = await start(PAGE, `http://127.0.0.1:${GATEWAY}`, "user_e2e");
    try {
      const name = `Coffee ☕ on ${on}`;
      await b.open();
      await b.type(name); await b.press("#panel textarea"); await b.type("Makes coffee.");
      const about = `So that a flat of "five" on ${on} has coffee at 7:00.\n\n  - no <b>waiting</b>\n  - quiet \n`;
      await b.press("#about textarea"); await b.type(about);
      const sys = (await b.top()).boxes[0].id;
      await b.press("#palette button:nth-of-type(1)"); await b.type("Ann");
      await b.button("Join"); await b.type("asks for a cup");
      await b.into(sys);
      await b.press("#palette button"); await b.type("grinder"); await b.press("#panel textarea"); await b.type('Grinds "roasted" beans, 18 g.');
      await b.press("#palette button"); await b.type("cup");
      await b.button("Join"); await b.type("holds");
      const drawn = await b.run("page.design");
      const t0 = performance.now(); await b.button("Save to flo2");
      for (let i = 0; i < 200 && (await b.text("#save")) === "Saving…"; i++) await sleep(50);
      console.log(`      saved on ${on} in ${Math.round(performance.now() - t0)} ms, seen from the page`);
      const saved0 = await b.run("page.design.saved");
      check(`${on}: the page says it is saved`, saved0 && (await b.text("#panel h2")) === `Saved as "${name}"`, await b.text("#message"));
      await b.shot("5-end-to-end-" + on);

      const chat = async (tool, args) => {
        const r = await (await fetch(`http://127.0.0.1:${GATEWAY}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: "Bearer " + token({ aud: RESOURCE, scope: "design:read design:write" }) }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool, arguments: args } }) })).json();
        const text = r.result?.content?.map((c) => c.text).join("\n") ?? JSON.stringify(r);
        try { return r.result.structuredContent ?? JSON.parse(text); } catch { return text; }
      };
      const use0 = (tool, args) => chat("use_design_tool", { design: saved0.id, tool, arguments: args });
      const listed = JSON.stringify(await chat("list_my_designs", {}));
      check(`${on}: a chat lists it among the person's designs`, saved0 && listed.includes(saved0.id) && listed.includes(name), listed.slice(0, 600));
      const words = async (type) => { const r = await chat("use_design_tool", { design: saved0.id, tool: "scan_nodes", arguments: { node_type: type } }); const items = r.items ?? r.result?.items; if (!items) throw new Error(JSON.stringify(r).slice(0, 800)); return items.map((n) => n.properties); };
      const [parts, does, joins, people] = await Promise.all(["Component", "Capability", "Interface", "Actor"].map(words)), inside = drawn.top.boxes[0].inside;
      const same = (a, c) => JSON.stringify([...a].sort()) === JSON.stringify([...c].sort());
      check(`${on}: and reads every part`, same(parts.map((x) => x.name), [name, ...inside.boxes.map((x) => x.name)]), JSON.stringify(parts));
      check(`${on}: every word typed in a part, letter for letter`, same(does.map((x) => x.description), ["Makes coffee.", 'Grinds "roasted" beans, 18 g.']), JSON.stringify(does));
      check(`${on}: every wire, and the person`, same(joins.map((x) => x.name), ["asks for a cup", "holds"]) && same(people.map((x) => x.name), ["Ann"]), JSON.stringify([joins, people]));
      const its = (await words("Project")).map((x) => x.description);
      check(`${on}: what the whole is for, letter for letter`, its.length === 1 && its[0] === about, JSON.stringify(its));
      const back = await chat("read_my_design_back", { design: saved0.id });
      check(`${on}: and a chat that reads the design back is told it`, back.what_it_is_for === about, JSON.stringify(back).slice(0, 600));
      check(`${on}: read back whole, it says how it began`, JSON.stringify(await words("ChangeEvent")).includes("drew this design on flo2.io") && JSON.stringify(back).length > 500, JSON.stringify(back).slice(0, 400));

      /* By level, whatever the ids are: what a person sees. */
      const seen = (l) => { const n = new Map(l.boxes.map((x) => [x.id, x.name])); return { boxes: l.boxes.map((x) => ({ name: x.name, kind: x.kind, text: x.text, x: x.x, y: x.y, inside: x.inside ? seen(x.inside) : 0 })).sort((a, c) => (a.name < c.name ? -1 : 1)), wires: l.wires.map((w) => ({ name: w.name, text: w.text, flow: w.flow, offers: w.offers, from: n.get(w.from), to: n.get(w.to) })) }; };
      const link = await b.run("[...document.querySelectorAll('#panel a')].find((a)=>a.textContent==='Open the design as it is now').getAttribute('href')");
      await b.open({ design: link.replace("?design=", ""), fresh: false });
      const opened = async () => { for (let i = 0; i < 100 && !(await b.run("!!window.page?.design.opened").catch(() => false)); i++) await sleep(50); await sleep(150); };
      await opened();
      check(`${on}: what it is for is shown`, (await b.value("#about textarea")) === about, await b.value("#about textarea"));
      check(`${on}: it opens as it was drawn`, plain(seen(await b.top())) === plain(seen(drawn.top)), JSON.stringify([seen(await b.top()), seen(drawn.top)]));
      await chat("use_design_tool", { design: saved0.id, tool: "add_component", arguments: { id: "cmp:kettle", name: "kettle", description: "Boils the water.", level: "subsystem" } });
      await chat("use_design_tool", { design: saved0.id, tool: "create_edge", arguments: { edge_type: "CONTAINS", from_type: "Component", from_id: (await b.top()).boxes.find((x) => x.kind === "part").id, to_type: "Component", to_id: "cmp:kettle" } });
      const history = async () => JSON.stringify([await words("ChangeEvent"), await words("Snapshot"), await words("Component")]), was = await b.top(), before = await history();
      await b.reload(); await opened();
      const whole = (t) => t.boxes.find((x) => x.kind === "part"), others = (t) => JSON.stringify(whole(t).inside.boxes.filter((x) => x.id !== "cmp:kettle"));
      check(`${on}: a part a chat added is there, and moved no other`, whole(await b.top()).inside.boxes.some((x) => x.id === "cmp:kettle" && x.text.includes("Boils the water.")) && others(await b.top()) === others(was), JSON.stringify(await b.top()));
      await b.into(whole(was).id); await b.shot("6-end-to-end-" + on);
      const at = await b.where("cmp:kettle"); await b.drag(at, [at[0] - 60, at[1] + 120]);
      const left = await b.top(); await b.reload(); await opened();
      check(`${on}: a box moved is there when the design is opened again`, (await b.text("#kept")) === "" && plain(await b.top()) === plain(left), plain([await b.top(), left]) + await b.text("#kept"));
      check(`${on}: and moving it changed nothing in the design`, (await history()) === before);

      /* Changed on the page. */
      const saved = async () => { if (!(await b.until("document.getElementById('save').textContent==='Save changes'&&document.getElementById('save').disabled", 60000))) throw new Error("a save did not end in a minute"); return true; }, says = () => b.text("#panel");
      const fill = async (selector, text) => { await b.press(selector); await b.run("document.activeElement.select()"); await b.type(text); };
      const within = async () => whole(await b.top()).inside, named = async (n) => (await within()).boxes.find((x) => x.name === n);
      await b.into(whole(was).id); await b.button("Fit");
      await b.click(await b.where("cmp:kettle")); await fill("#panel input", "water boiler"); await b.button("Add something it does"); await b.type("Boils 1 l in 3 min.");
      await b.press("#palette button"); await b.type("tap"); await b.press("#panel textarea"); await b.type("So that nobody lifts it.");
      await b.run("(()=>{const s=document.querySelector('#panel .row select');s.value='cmp:kettle'})()"); await b.button("Join"); await b.type("cold water"); await b.press("#panel textarea"); await b.type("1 l, 15 °C");
      const t2 = performance.now(); await b.press("#save"); const ok = await saved();
      console.log(`      five changes saved on ${on} in ${Math.round(performance.now() - t2)} ms, seen from the page`);
      check(`${on}: what is changed on the page is saved`, ok && (await b.text("#kept")) === "Saved to flo2" && !!(await named("tap"))?.id.startsWith("cmp:"), (await says()) + (await b.text("#kept")));
      const [parts2, does2, joins2] = await Promise.all(["Component", "Capability", "Interface"].map(words));
      check(`${on}: and a chat reads it in the design`, parts2.some((x) => x.name === "water boiler") && parts2.some((x) => x.name === "tap" && x.purpose === "So that nobody lifts it.") && does2.some((x) => x.description === "Boils 1 l in 3 min.") && joins2.some((x) => x.name === "cold water" && x.description === "1 l, 15 °C"), JSON.stringify([parts2, does2, joins2]));
      check(`${on}: which it is owed, in one entry`, JSON.stringify(await chat("use_design_tool", { design: saved0.id, tool: "loop_status", arguments: { budget_chars: 60000 } })).includes("fact:changed-on-flo2-io-") && JSON.stringify(await words("ChangeEvent")).split("changed this design on flo2.io's page").length === 2);
      await b.click(await b.where("cmp:kettle")); await fill("#panel input", "urn");
      await chat("use_design_tool", { design: saved0.id, tool: "add_component", arguments: { id: "cmp:kettle", name: "samovar" } });
      await b.press("#save"); const asks = await b.until("/Changed elsewhere/.test(document.querySelector('#panel').textContent)");
      check(`${on}: a name a chat changed meanwhile is asked about`, asks && /urn/.test(await says()) && /samovar/.test(await says()) && (await words("Component")).some((x) => x.name === "samovar"), await says());
      await b.press("#panel [type=radio]"); await b.press("#save"); await saved();
      check(`${on}: and theirs stands when they say so`, (await words("Component")).some((x) => x.name === "urn"), await says());
      const full = await within(), grinder = full.boxes.find((x) => x.name === "grinder");
      await chat("use_design_tool", { design: saved0.id, tool: "add_artifact", arguments: { id: "art:burr", name: "burr.step", location: "burr.step" } });
      await chat("use_design_tool", { design: saved0.id, tool: "create_edge", arguments: { edge_type: "REALIZES", from_type: "Artifact", from_id: "art:burr", to_type: "Component", to_id: grinder.id } });
      await b.click(await b.where(grinder.id)); await b.key("Delete"); await b.press("#save");
      check(`${on}: a file kept for a box is told of before it is taken out`, (await b.until("/More goes with it/.test(document.querySelector('#panel').textContent)")) && /burr.step/.test(await says()), await says());
      await b.button("Take it out and save"); await saved();
      check(`${on}: a box is taken out, with its wire`, !(await named("grinder")) && !(await within()).wires.some((x) => x.name === "holds"), await says());
      await b.press("#trail button"); await b.button("Put back"); await b.press("#save"); await saved();
      const again = await within(), bare = (l) => plain({ boxes: [...l.boxes].sort((a, c) => (a.id < c.id ? -1 : 1)), wires: [...l.wires].sort((a, c) => (a.id < c.id ? -1 : 1)) });
      check(`${on}: and put back as it was`, bare(again) === bare(full), bare(again) + bare(full));
      await b.shot("8-end-to-end-" + on);
      /* The shape of a part: its file put into the design, its record made for the part by a chat, and seen and turned on the page. */
      const put0 = await b.run(`(async () => { const r = await fetch("/api/files/${saved0.id}/urn.glb", { method: "PUT", headers: { authorization: "Bearer " + await window.Clerk.session.getToken(), "content-type": "application/octet-stream" }, body: Uint8Array.from(atob("${glb().toString("base64")}"), (c) => c.charCodeAt(0)) }); return r.status + " " + await r.text(); })()`);
      await use0("add_artifact", { id: "art:urn-shape", name: "The urn's shape", location: "urn.glb", artifact_type: "model" });
      await use0("create_edge", { edge_type: "REALIZES", from_type: "Artifact", from_id: "art:urn-shape", to_type: "Component", to_id: "cmp:kettle" });
      await b.open({ design: saved0.id, fresh: false }); await opened(); await b.into(whole(await b.top()).id); await b.click(await b.where("cmp:kettle"));
      check(`${on}: the shape a chat put with a part is at its box`, await b.until("/Its shape.*urn\\.glb/.test(document.querySelector('#panel').textContent)"), put0.slice(0, 300) + (await says()));
      await b.run("[...document.querySelectorAll('#panel button')].find((x) => x.textContent.startsWith('urn.glb'))?.click()");
      check(`${on}: and opens there, in its true size`, (await b.until("!!window.page.shape", 20000)) && /60 × 40 × 26 mm/.test(await says()), (await says()) + (await b.text("#shape")));
      await b.shot("9-end-to-end-shape-" + on);
      await b.button("Back to the drawing"); check(`${on}: and the drawing is as it was`, (await b.until("!window.page.shape")) && bare(await within()) === bare(again), await says());
      /* Its named numbers: the file put there by the page's own way for files, the record by a chat, and a number changed on the page. */
      const steps = readFileSync(new URL("files/steps/wing.steps.json", import.meta.url), "utf8");
      await b.run(`(async () => { const r = await fetch("/api/files/${saved0.id}/wing.steps.json", { method: "PUT", headers: { authorization: "Bearer " + await window.Clerk.session.getToken(), "content-type": "application/octet-stream" }, body: ${JSON.stringify(steps)} }); return r.status; })()`);
      await use0("add_artifact", { id: "art:urn-wing", name: "The urn's wing", location: "wing.steps.json", artifact_type: "model" });
      await use0("create_edge", { edge_type: "REALIZES", from_type: "Artifact", from_id: "art:urn-wing", to_type: "Component", to_id: "cmp:kettle" });
      await b.open({ design: saved0.id, fresh: false, more: "&shape=wing.steps.json" });
      check(`${on}: a wing kept as named steps opens, and says its numbers`, await b.until("/180 × 600 × .*Its numbers/.test(document.querySelector('#panel').textContent)", 20000), (await says()) + (await b.text("#shape")));
      const span = `[...document.querySelectorAll('#panel label.sized')].find((l) => l.firstChild.textContent === 'span').querySelector('input')`;
      await b.run(`(() => { const i = ${span}; i.setAttribute('data-n', ''); i.scrollIntoView(); })()`); await b.press("[data-n]"); await b.run(`${span}.select()`); await b.type("1500");
      check(`${on}: another number is followed by the shape`, await b.until("/180 × 750 × /.test(document.querySelector('#panel').textContent)", 20000), await says());
      await b.press("#panel textarea"); await b.type("More lift."); await b.button("Save");
      check(`${on}: and flo2 keeps it, with why`, await b.until("/Changed the number span from 1200 mm to 1500 mm in wing\\.steps\\.json, the shape of .*Why: More lift\\./.test(document.querySelector('#panel').textContent)", 20000), await says());
      await b.shot("9-end-to-end-numbers-" + on);
      await b.open({ design: saved0.id, fresh: false, more: "&shape=wing.steps.json" });
      check(`${on}: and it is there when the shape is opened anew`, await b.until("/180 × 750 × /.test(document.querySelector('#panel').textContent)", 20000), await says());
      const toldOf = JSON.stringify((await chat("read_my_design_back", { design: saved0.id })).changed_on_flo2_io ?? {});
      check(`${on}: the next chat is told what changed and why`, /span from 1200 mm to 1500 mm/.test(toldOf) && /More lift/.test(toldOf), toldOf.slice(0, 1500));
      await b.button("Back to the drawing"); await b.until("!window.page.shape");

      /* The same design as its records. */
      await use0("add_requirement", { id: "req:hot", name: "The coffee is hot", statement: "At least 80 °C in the cup.", status: "accepted" });
      await use0("create_edge", { edge_type: "SATISFIES", from_type: "Component", from_id: "cmp:kettle", to_type: "Requirement", to_id: "req:hot", properties: { coverage: "partial" } });
      await b.open({ design: saved0.id, more: "&view=records", fresh: false }); await b.until("document.querySelector('#rows li')");
      const row = (n) => b.run(`[...document.querySelectorAll('#rows li')].find((e)=>e.querySelector('.record span').textContent===${JSON.stringify(n)})?.innerText`), open = (n) => b.run(`[...document.querySelectorAll('#rows .record, #panel .record')].find((e)=>e.innerText.split('\\n')[0]===${JSON.stringify(n)}).click()`), at2 = (n) => b.until(`document.querySelector('#panel h2')?.textContent===${JSON.stringify(n)}`);
      check(`${on}: its records are listed, with when each was last touched`, /accepted/.test(await row("The coffee is hot")) && /Last touched/.test(await row("The coffee is hot")), await row("The coffee is hot"));
      await open("The coffee is hot"); await at2("The coffee is hot");
      check(`${on}: one opens in full, with what meets it`, /At least 80 °C/.test(await says()) && /urn/.test(await says()), await says());
      await b.run("[...document.querySelectorAll('#panel summary')].forEach((s)=>s.click())");
      check(`${on}: and its history out of flo2's own log`, await b.until("/Today|today|20\\d\\d|ago/.test(document.querySelector('#history')?.innerText ?? '')"), await b.text("#history"));
      await b.shot("10-end-to-end-records-" + on);
      await open("urn"); await at2("urn"); await b.led(() => b.link("Drawing")); await opened();
      check(`${on}: and a part of it is that box on the drawing`, (await b.run("page.drawing.picked.boxes.join()")) === "cmp:kettle", await b.run("page.path.join()"));
      /* What was built and tested, entered there, with a photo, read back as a chat reads it. */
      const cap0 = await use0("add_capability", { id: "cap:boils", name: "boils the water", description: "Brings a pot of water to the boil.", status: "planned", allocated_to: "cmp:kettle", satisfies: "req:hot" });
      const tab = await b.open({ design: saved0.id, more: "&view=records&record=cap:boils", fresh: false }), into = (words) => tab.locator("form.entering label", { hasText: words }).locator("input, textarea, select").first(), closed = () => b.until("!document.querySelector('form.entering')", 60000);
      await at2("boils the water"); await b.button("It was built"); await into("What was made").click(); await b.type("first urn");
      await into("A file or photo").setInputFiles({ name: "image.jpg", mimeType: "image/jpeg", buffer: Buffer.from("a picture of an urn") });
      await b.button("Save"); check(`${on}: what was built is entered, and the status follows`, (await closed()) && /Capability · built/.test(await says()) && /first urn/.test(await says()), (await says()) + JSON.stringify(cap0).slice(0, 300));
      await b.button("It was tested"); await into("What was done").click(); await b.type("Boiled a full pot."); await into("What came out").click(); await b.type("Only 70 °C."); await tab.locator(".came label", { hasText: "It failed" }).click(); await b.button("Save");
      check(`${on}: a failed test is said`, (await closed()) && /a test of it failed/.test(await says()) && /Only 70 °C/.test(await says()), await says());
      await b.button("Test again"); await tab.locator(".came label", { hasText: "It passed" }).click(); await b.button("Save"); check(`${on}: and once it passes, it is verified`, (await closed()) && /Capability · verified/.test(await says()), await says());
      await b.button("Yes, in full"); await b.until("!/Does it meet/.test(document.querySelector('#entering').innerText)");
      const told = await chat("read_my_design_back", { design: saved0.id }), toldAll = JSON.stringify(told);
      check(`${on}: a chat is told of it, the photo too`, /first urn/.test(toldAll) && /image\.jpg/.test(toldAll) && /meets the need/.test(toldAll), toldAll.slice(0, 1500));
      await b.button("Take back"); check(`${on}: the last is taken back`, await b.until("/Does it meet/.test(document.querySelector('#entering').innerText)"), await says());
      await b.shot("11-end-to-end-entered-" + on);
      /* What is decided, asked for and answered there, and what a chat is told of it. */
      await use0("add_decision", { id: "dec:pot", name: "Steel", kind: "choice", decision: "The pot is made of steel.", rationale: "It lasts.", status: "accepted" });
      await use0("add_decision", { id: "dec:milk", name: "Milk or no milk?", kind: "choice", decision: "Milk needs a cold place.", rationale: "Nobody has said.", status: "proposed" });
      const words2 = await b.open({ design: saved0.id, more: "&view=records&kind=Decision&record=dec:pot", fresh: false }), put = (words, text) => words2.locator("form.entering label", { hasText: words }).locator("input, textarea").first().fill(text), shut = () => b.until("![...document.querySelectorAll('form.entering h3')].length", 60000);
      const button = (words) => words2.locator("form.entering button, #entering button, #added button", { hasText: new RegExp(`^${words}$`) }).first().click();
      await at2("Steel"); await button("Change"); await put("What it says", "The pot is made of glass."); await put("Why it is changed", "So that one sees the coffee."); await button("Save");
      check(`${on}: a decision says something else, and why`, (await shut()) && /made of glass/.test(await says()) && (await words("Decision")).some((x) => x.decision === "The pot is made of glass." && x.status === "accepted" && x.rationale.includes("So that one sees the coffee.")), await says());
      await button("Withdraw"); await put("Why it is withdrawn", "It is bought."); await button("Withdraw"); check(`${on}: withdrawn, it no longer counts`, (await shut()) && /Decision · withdrawn/.test(await says()), await says());
      await button("Take back"); check(`${on}: and taken back, it does again`, await b.until("!/withdrawn/.test(document.querySelector('#panel h2 + *').innerText)"), await says());
      /* One that much rests on: where the engine has a person asked what undoing it would cost, the page asks, and what they say is kept with the new one. */
      const isAsked = on === "flo2-core" && !!process.env.CORE_ASKS;
      for (let i = 0; i < 5; i++) { await use0("add_decision", { id: `dec:on-steel-${i}`, name: `Rests on the pot, ${i}`, kind: "choice", decision: `The pot's part ${i} fits it.`, rationale: "It is that pot.", status: "accepted" }); await use0("create_edge", { edge_type: "DEPENDS_ON", from_type: "Decision", from_id: `dec:on-steel-${i}`, to_type: "Decision", to_id: "dec:pot" }); }
      await words2.reload(); await at2("Steel"); await button("Replace with a new one"); await put("What is decided instead", "The pot is made of copper."); await put("Why", "It heats evenly.");
      check(`${on}: ${isAsked ? "what undoing it would cost is asked" : "nothing more is asked"}`, /5 things rest on this decision/.test(await says()) === isAsked, await says());
      if (isAsked) { await button("Replace"); check(`${on}: and without an answer nothing is saved`, (await b.until("document.body.innerText.includes('Say what undoing this would cost')", 30000)) && !(await words("Decision")).some((x) => /copper/.test(x.decision)), await says()); await put("what would undoing it cost", "A new pot, 40 euros."); }
      await button("Replace"); const copper = (await shut()) && (await words("Decision")).find((x) => x.decision === "The pot is made of copper.");
      check(`${on}: replaced in one go${isAsked ? ", with their words kept" : ""}`, /Decision · withdrawn/.test(await says()) && copper?.status === "accepted" && (JSON.parse(copper.if_undone ?? "{}").undoing_costs === "A new pot, 40 euros.") === isAsked, JSON.stringify(copper) + await says());
      await b.shot("13-end-to-end-undoing-" + on); await button("Take back"); check(`${on}: and taken back, the old one counts again`, await b.until("!/withdrawn/.test(document.querySelector('#panel h2 + *').innerText)", 30000), await says());
      await button("Add a decision"); await put("What is decided", "It stands by the window."); await put("Why", "There is a socket."); await button("Save");
      check(`${on}: a new decision counts at once, as this person's`, (await shut()) && (await words("Decision")).some((x) => x.decision === "It stands by the window." && x.status === "accepted"), await b.text("#added"));
      await open("Milk or no milk?"); await at2("Milk or no milk?"); await put("Your answer", "No milk."); await button("Save my answer");
      check(`${on}: an open decision is answered, and stays open for a chat`, (await b.until("/No milk\\./.test(document.querySelector('#entering .said')?.textContent)")) && (await words("Decision")).some((x) => x.name === "Milk or no milk?" && x.status === "proposed"), await says());
      await b.run("[...document.querySelectorAll('#tabs button')].find((x)=>/^Requirements/.test(x.textContent)).click()"); await button("Add a requirement"); await put("What it must do", "Nobody burns their hand."); await button("Save");
      check(`${on}: a requirement is typed, and is proposed`, (await shut()) && (await words("Requirement")).some((x) => x.statement === "Nobody burns their hand." && x.status === "proposed"), await b.text("#added"));
      const heard = JSON.stringify(await chat("read_my_design_back", { design: saved0.id }));
      check(`${on}: a chat is told of all of it`, ["made of glass", "It stands by the window", "No milk.", "Nobody burns their hand"].every((x) => heard.includes(x)), heard.slice(0, 2500));
      await b.shot("13-end-to-end-decided-" + on);
      /* Which boxes carry a requirement: moved with what was done for it, taken back, split, and told to a chat. */
      const boxes3 = await b.open({ design: saved0.id, more: "&view=records&record=req:hot", fresh: false }), tick3 = (name) => boxes3.locator(".ticks label", { hasText: new RegExp(`^${name}`) }).locator("input"), press3 = (words) => boxes3.locator("#entering button", { hasText: new RegExp(`^${words}$`) }).first().click();
      const linked = async (id) => { const got = await chat("use_design_tool", { design: saved0.id, tool: "get_node", arguments: { id, include_edges: { edge_types: ["SATISFIES", "ALLOCATED_TO", "DECOMPOSES"], limit: 50 } } }), it = got.edges ?? got.result?.edges; return it.items.map((e) => `${e.from_id} ${e.edge_type} ${e.to_id}`).sort(); };
      await at2("The coffee is hot"); const tap3 = (await words("Component")).findIndex((x) => x.name === "tap"), was3 = await linked("req:hot"), its3 = await linked("cap:boils");
      check(`${on}: a requirement says which box carries it, and through what`, tap3 >= 0 && /Carried by\s*urn\s*through boils the water/.test(await says()), await says());
      await press3("Change its boxes"); await tick3("urn").uncheck(); await tick3("tap").check(); await boxes3.locator("form.entering select").selectOption({ index: 1 }); await press3("Save");
      check(`${on}: moved, what was done for it goes along`, (await shut()) && /Carried by\s*tap\s*through boils the water/.test(await says()) && plain(await linked("cap:boils")) !== plain(its3), (await says()) + plain(await linked("cap:boils")));
      await press3("Take back"); check(`${on}: and taken back, every link is as it was`, (await b.until("/Carried by\\s+urn/.test(document.querySelector('#panel').innerText)", 60000)) && plain([await linked("req:hot"), await linked("cap:boils")]) === plain([was3, its3]), plain([was3, its3, await linked("req:hot"), await linked("cap:boils")]));
      await press3("Change its boxes"); await tick3("tap").check(); await boxes3.locator(".tick", { hasText: "Split it" }).locator("input").check();
      const piece3 = (name) => boxes3.locator("form.entering label", { hasText: new RegExp(`^${name}$`) }).locator("textarea"); await piece3("urn").fill("The urn keeps it at 80 °C."); await piece3("tap").fill("The tap cools it by no more than 2 °C."); await press3("Save");
      check(`${on}: split, there is a proposed piece for each box`, (await shut()) && /Split into\s*The tap cools.*\s*carried by tap\s*The urn keeps.*\s*carried by urn/.test(await says()) && (await words("Requirement")).filter((x) => /80 °C\.|2 °C\./.test(x.statement) && x.status === "proposed").length === 2, await says());
      await b.shot("14-end-to-end-split-" + on);
      const heard3 = JSON.stringify(await chat("read_my_design_back", { design: saved0.id }));
      check(`${on}: and a chat is told of it, and what is left to ask`, /was split into/.test(heard3) && /was given to the part .{0,12}tap.{0,40} itself/.test(heard3), heard3.slice(0, 4000));
      /* A design begun with its requirements and no drawing. */
      const bare2 = await b.open(); await b.run("[...document.querySelectorAll('#views button')].find((x)=>x.textContent==='Requirements').click()");
      await bare2.locator("#needs input").fill(`Shed on ${on}`); await bare2.locator("#needs textarea").first().fill("It stays dry.\nIn winter too."); await bare2.locator("#needs .main").click(); await b.until("!!page.design.saved", 60000);
      const shed = await b.run("page.design.saved?.id"), wants = shed && await chat("use_design_tool", { design: shed, tool: "scan_nodes", arguments: { node_type: "Requirement" } }), list = wants?.items ?? wants?.result?.items ?? [];
      check(`${on}: a design begins with its requirements alone`, list.length === 1 && list[0].properties.statement === "It stays dry.\nIn winter too." && list[0].properties.status === "proposed", JSON.stringify(wants) + await b.text("#message"));
      /* A number of that design changed on its record: the real calculator works out what rests on it before it is saved, and a chat is told. */
      if (CALC_BIN) {
        const in4 = (tool, args) => chat("use_design_tool", { design: shed, tool, arguments: args }), has4 = async (id) => { const r = await in4("get_node", { id }); return (r.node ?? r.result?.node)?.properties; };
        const number4 = (id, name, statement, limit) => in4("add_constraint", { id, name, statement, quantity: name, limit, unit: "mm", direction: "setpoint", limit_basis: "asserted", limit_source: "who:user_e2e" });
        await number4("con:roof", "Roof: 4400 mm", "The roof is 4400 mm long.", 4400); await number4("con:plot", "Plot", "How wide the plot is.", 4800);
        const of4 = (id, value, design_quantity) => ({ id, value, source: { design_quantity } });
        const made4 = await chat("use_helper_tool", { design: shed, helper: "calc", tool: "record_computation", arguments: { name: "roof-on-the-plot", graph: { nodes: [of4("roof", "4400 mm", "con:roof"), of4("plot", "4800 mm", "con:plot"), { id: "room_left", op: "sub", args: ["plot", "roof"] }, { id: "fits_the_plot", op: "lt", args: ["roof", "plot"] }], result: ["room_left", "fits_the_plot"] } } });
        /* A shape that has the same number as its own, as a chat ties it. */
        const roof4 = readFileSync(new URL("files/steps/bracket.steps.json", import.meta.url), "utf8").replace('"60 mm"', '"4.4 m"'), file4 = async () => (await chat("read_a_design_file", { design: shed, file: "roof.steps.json" }));
        const kept4 = [await chat("save_a_design_file", { design: shed, name: "roof.steps.json", content: roof4, why: "The roof's first shape." })]; const art4 = /art:[\w.:-]*roof[\w-]*steps[\w-]*/.exec(JSON.stringify(kept4[0]))?.[0];
        kept4.push(await in4("add_artifact", { id: art4, inputs: [{ node_id: "con:roof", input: "width", value: 4400, unit: "mm" }] }));
        const tab4 = await b.open({ design: shed, more: "&view=records&kind=Constraint&record=con:roof", fresh: false }), field4 = (words) => tab4.locator("form.entering label", { hasText: words }).locator("input, textarea").first(), press4 = (words) => tab4.locator("#entering button", { hasText: new RegExp(`^${words}$`) }).first().click();
        const does4 = (words) => b.until(`document.querySelector('.does')?.innerText.includes(${JSON.stringify(words)})`, 60000), shut4 = () => b.until("!document.querySelector('form.entering')", 60000);
        await at2("Roof: 4400 mm"); await press4("Change the number");
        check(`${on}: a number says what takes it`, await does4("roof on the plot"), (await says()) + JSON.stringify(made4).slice(0, 1200));
        await field4("The number").fill("5000"); await does4("No longer holds");
        check(`${on}: what another would do is worked out before it is saved`, /No longer holds\s*fits the plot/.test(await says()) && /room left: 400 mm → -200 mm/.test(await says()) && (await has4("con:roof")).limit === 4400, await says());
        check(`${on}: the shape that has the number follows, and says how large it becomes`, await does4("5000 × 20 × 6 mm") && /width: 4\.4 m → 5 m/.test(await says()) && /4\.4 m/.test(JSON.stringify(await file4())), (await says()) + JSON.stringify(kept4).slice(0, 1500));
        await b.shot("15-end-to-end-number-" + on);
        await tab4.locator("form.entering summary").click(); await field4("Plot").fill("5600"); await does4("400 mm → 600 mm"); check(`${on}: with another changed along, it holds`, !/No longer holds/.test(await says()), await says());
        await field4("Why it changes").fill("Room for the bicycles."); await press4("Save");
        check(`${on}: saved, the record says it`, (await shut4()) && /Its number: 5000 mm/.test(await says()) && /The roof is 5000 mm long/.test(await says()), await says());
        const now4 = [await has4("con:roof"), await has4("con:plot")], heard4 = JSON.stringify(await chat("read_my_design_back", { design: shed }));
        check(`${on}: both are in the design, with the reason`, now4[0].limit === 5000 && now4[1].limit === 5600 && /Room for the bicycles/.test(now4[0].rationale), JSON.stringify(now4));
        const shape4 = JSON.stringify(await file4()); check(`${on}: and the shape has it, changed in the same save`, /\\"5 m\\"|"5 m"/.test(shape4) && !/4\.4 m/.test(shape4) && /was changed with it: width from 4\.4 m to 5 m/.test(heard4), shape4.slice(0, 900) + heard4.slice(0, 2000));
        check(`${on}: and a chat is told`, /5000 mm/.test(heard4) && /Room for the bicycles/.test(heard4), heard4.slice(0, 3000));
        await press4("Change the number"); await does4("roof on the plot"); await field4("The number").fill("5100"); check(`${on}: the calculation kept goes on from there`, await does4("room left: 600 mm → 500 mm"), await says());
      }
      /* A design begun with a part built up from shapes: each is a file of its own, seen again as it was drawn, whose numbers are changed. */
      await b.open(); await b.type(`Bracket on ${on}`); await b.run("[...document.querySelectorAll('#views button')].find((x)=>x.textContent==='Shapes').setAttribute('data-shapes','')"); await b.press("[data-shapes]");
      await b.until("!!document.querySelector('#palette button')"); await b.button("Box"); await b.type("Plate"); await b.until("!!page.making.view", 20000); await b.button("Round hole");
      const round = 60 * 40 * 20 - Math.PI * 25 * 20; check(`${on}: a plate with a hole is drawn`, await b.until(`Math.abs(page.making.told?.volumes[0] - ${round}) < 5`, 15000), JSON.stringify(await b.run("page.making.told")));
      const pieces = (await b.top()).boxes[0].inside.boxes[0].shape.pieces; await b.button("Save to flo2"); await b.until("!!page.design.saved", 60000);
      const bracket = await b.run("page.design.saved?.id"), begun = bracket && await chat("read_my_design_back", { design: bracket }), drew = begun?.began_as_a_drawing?.shapes_drawn ?? [];
      check(`${on}: the first chat is told what was drawn`, pieces.length === 2 && drew.length === 1 && /^plate\.steps\.json: .*60 x 40 x 20 mm; cut out: "Hole" 10 mm across and 20 mm long, upright/.test(drew[0]), JSON.stringify([pieces, drew, await b.text("#message")]));
      await b.open({ design: bracket, fresh: false, more: "&shape=plate.steps.json" });
      check(`${on}: the shape opens as it was drawn, with its numbers`, await b.until("/60 × 40 × 20 .*Its numbers/.test(document.querySelector('#panel').textContent)", 20000) && /box_width/.test(await says()) && /hole_diameter/.test(await says()), (await says()) + (await b.text("#shape")));
      const wide = `[...document.querySelectorAll('#panel label.sized')].find((l) => l.firstChild.textContent === 'box_width').querySelector('input')`;
      await b.run(`(() => { const i = ${wide}; i.setAttribute('data-n', ''); i.scrollIntoView(); })()`); await b.press("[data-n]"); await b.run(`${wide}.select()`); await b.type("80");
      check(`${on}: and another number is followed by it`, await b.until("/80 × 40 × 20 /.test(document.querySelector('#panel').textContent)", 20000), await says());
      await b.press("#panel textarea"); await b.type("Room for a second bolt."); await b.button("Save");
      check(`${on}: and is kept`, await b.until("/Changed the number box_width from 60 mm to 80 mm in plate\\.steps\\.json/.test(document.querySelector('#panel').textContent)", 20000), await says()); await b.shot("10-end-to-end-drawn-shape-" + on);
      /* In a hub, with another design that says it is a part of it, and that has a box for it. */
      await b.open(); await b.type(`Kitchen on ${on}`); await b.button("Save to flo2"); await b.until("!!page.design.saved");
      const kitchen = await b.run("page.design.saved.id"), hub = `River & "co" on ${on}`, use = (tool, args) => chat("use_design_tool", { design: kitchen, tool, arguments: args });
      const saved1 = await use("external_dependency", { id: "dep:coffee", name: "Coffee", source: "flo2.io", version: "as it is", graph_id: saved0.id, relation: ["part_of"] });
      const parts3 = await use("scan_nodes", { node_type: "Component" }), corner = (parts3.items ?? parts3.result?.items)[0];
      const tied = [await use("add_component", { id: "cmp:corner", name: "coffee corner", level: "subsystem", description: "Where the coffee is." }),
        await use("create_edge", { edge_type: "CONTAINS", from_type: "Component", from_id: corner.node_id, to_type: "Component", to_id: "cmp:corner" }),
        await use("create_edge", { edge_type: "CONTAINS", from_type: "Component", from_id: "cmp:corner", to_type: "Resource", to_id: "dep:coffee" })];
      await chat("make_or_change_a_hub", { hub, add: [saved0.id, kitchen] });
      await b.open({ hub: encodeURIComponent(hub), fresh: false });
      const trail = () => b.text("#trail");
      check(`${on}: a hub opens with one design inside the other`, JSON.stringify((await b.top()).boxes.map((x) => [x.name, x.inside?.boxes.map((y) => y.kind + " " + y.name)])) === JSON.stringify([[`Kitchen on ${on}`, [`itself Kitchen on ${on}`, `design ${name}`]]]), JSON.stringify([await b.run("page.design"), saved1]));
      await b.into(kitchen);
      await b.led(async () => b.click(await b.where(saved0.id), { count: 2 })); await opened();
      check(`${on}: and the design opens from it, with the way back`, (await trail()) === `${hub}›Kitchen on ${on}›${name}`, await trail());
      await b.back(); await b.led(async () => b.click(await b.where("itself:" + kitchen), { count: 2 })); await opened(); await b.into(corner.node_id);
      check(`${on}: a part a chat tied to a design of its own says so`, (await b.top()).boxes[0].inside.boxes[0]?.designs?.[0]?.id === saved0.id, JSON.stringify([tied, await b.top()]).slice(0, 3000));
      await b.led(async () => b.click(await b.where("cmp:corner"), { count: 2 })); await opened();
      check(`${on}: and from the part that is told in it`, (await trail()) === `${hub}›Kitchen on ${on}›Kitchen on ${on} itself›Kitchen on ${on}›${name}`, await trail());
      await b.shot("9-end-to-end-hub-" + on);
      if (LARGE) {
        /* Put in the store of a design saved from the page, whose id it keeps. */
        await b.open(); await b.type(`Large on ${on}`); await b.button("Save to flo2");
        for (let i = 0; i < 100 && !(await b.run("!!page.design.saved")); i++) await sleep(50);
        const id = await b.run("page.design.saved.id"), its = await chat("use_design_tool", { design: id, tool: "scan_nodes", arguments: { node_type: "Project" } });
        check(`${on}: a box left empty writes nothing`, (its.items ?? its.result?.items)?.length === 1 && !JSON.stringify(its).includes("description"), JSON.stringify(its).slice(0, 400));
        const all = JSON.parse(readFileSync(LARGE, "utf8"));
        const nodes = all.nodes.filter((n) => ["Component", "Actor", "Interface", "Capability"].includes(n.node_type)), there = new Set(nodes.map((n) => n.node_id));
        const doc = { nodes, edges: all.edges.filter((e) => there.has(e.from_id) && there.has(e.to_id)) };
        const mcp = (method, params, sid) => fetch(`${on === "reflow2" ? reflow2 : core}/g/${id}/`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(sid ? { "mcp-session-id": sid } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", ...(method.startsWith("notifications") ? {} : { id: 1 }), method, params }) });
        const sid = (await mcp("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "a-check", version: "0" } })).headers.get("mcp-session-id");
        await mcp("notifications/initialized", {}, sid);
        const said = await (await mcp("tools/call", { name: "import_graph", arguments: { document: doc } }, sid)).text();
        const t1 = performance.now(); await b.open({ design: id, fresh: false }); await opened();
        const count = await b.run("(function n(l){return l.boxes.reduce((s,x)=>s+1+(x.inside?n(x.inside):0),0)})(page.design.top)");
        const want = doc.nodes.filter((n) => n.node_type === "Component" || n.node_type === "Actor").length;
        console.log(`      a design of ${nodes.length} such records and ${count} boxes opened on ${on} in ${Math.round(performance.now() - t1)} ms, the page itself included`);
        check(`${on}: a large design nobody drew opens`, count >= want && count <= want + 1, `${count} of ${want}; ${said.slice(0, 400)}`);
        await b.shot("7-large-" + on);
        const holds = (await b.top()).boxes.filter((x) => x.inside?.boxes.length).sort((x, y) => y.inside.boxes.length - x.inside.boxes.length)[0];
        if (holds) { await b.into(holds.id); await b.shot("7-large-inside-" + on); }
      }
      check(`${on}: no errors on the page`, !b.troubles.length, b.troubles.join(" | "));
    } finally { await b.stop(); gateway.removeAllListeners("exit"); gateway.kill(); await sleep(800); }
  }
} catch (e) { failed++; console.log("FAIL  end to end: the run stopped: " + e.stack); }
for (const p of running) { p.removeAllListeners("exit"); p.kill(); }
await sleep(300);
rmSync(home, { recursive: true, force: true, maxRetries: 5 });
console.log(`end to end: ${failed ? failed + " failed" : "all passed"}`);
process.exit(failed ? 1 : 0);
