// A drawing made by hand in the real page, saved through flo2's real gateway, and read back out of the design through its chat door.
// Once with new designs starting on each engine. Needs, beside what check.mjs needs:
//   FLO2           a checkout of flo2 with its packages installed
//   DATABASE_URL   an empty Postgres 17 with flo2's migrations run
//   REFLOW2_BIN, CORE_BIN   the two engines' programs
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start, sleep } from "./browser.mjs";

const { FLO2, DATABASE_URL, REFLOW2_BIN, CORE_BIN } = process.env, PAGE = 18790, GATEWAY = 18791;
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
const token = (more) => Buffer.from(JSON.stringify({ sub: "user_e2e", exp: Math.floor(Date.now() / 1000) + 600, ...more })).toString("base64url");
const RESOURCE = `http://localhost:${PAGE}/mcp`; // where the page is, as on flo2.io

try {
  const engine = async (bin, root) => (await run(bin, ["--registry-root", root, "--http", "127.0.0.1:0"], { REFLOW2_TRUSTED_GATEWAY: "flo2.io" }, /http:\/\/127\.0\.0\.1:(\d+)/)).m[0];
  const [reflow2, core] = await Promise.all([engine(REFLOW2_BIN, roots.reflow2), engine(CORE_BIN, roots.core)]);
  for (const on of ["reflow2", "flo2-core"]) {
    const { p: gateway } = await run("node", ["src/index.ts"], {
      FLO2_ENV: "development", FLO2_RESOURCE_URI: RESOURCE, FLO2_OAUTH_ISSUER: "https://issuer.example", FLO2_PORT: String(GATEWAY), DATABASE_URL, FLO2_DRAWING_PAGE: "on", FLO2_NEW_DESIGNS_ENGINE: on,
      FLO2_REFLOW2_URL: reflow2, FLO2_DESIGNS_ROOT: roots.reflow2, FLO2_REFLOW2_BIN: REFLOW2_BIN, FLO2_CORE_URL: core, FLO2_CORE_DESIGNS_ROOT: roots.core, FLO2_CORE_BIN: CORE_BIN,
    }, /drawings .*/, join(FLO2, "services/edge-gateway"));
    for (let i = 0; i < 100 && !(await fetch(`http://127.0.0.1:${GATEWAY}/healthz`).catch(() => 0)); i++) await sleep(100);
    const b = await start(PAGE, `http://127.0.0.1:${GATEWAY}`);
    try {
      const name = `Coffee ☕ on ${on}`;
      await b.open();
      await b.type(name); await b.press("#panel textarea"); await b.type("Makes coffee.");
      const sys = (await b.top()).boxes[0].id;
      await b.press("#palette button:nth-of-type(1)"); await b.type("Ann");
      await b.button("Join"); await b.type("asks for a cup");
      await b.into(sys);
      await b.press("#palette button"); await b.type("grinder"); await b.press("#panel textarea"); await b.type('Grinds "roasted" beans, 18 g.');
      await b.press("#palette button"); await b.type("cup");
      await b.button("Join"); await b.type("holds");
      await b.run(`window.Clerk={load:async()=>{},session:{getToken:async()=>${JSON.stringify(token({ sid: "s", azp: `http://localhost:${PAGE}` }))}}}`);
      const drawn = await b.run("page.design");
      const t0 = performance.now(); await b.button("Save to flo2");
      for (let i = 0; i < 200 && (await b.text("#save")) === "Saving…"; i++) await sleep(50);
      console.log(`      saved on ${on} in ${Math.round(performance.now() - t0)} ms, seen from the page`);
      const saved = await b.run("page.design.saved");
      check(`${on}: the page says it is saved`, saved && (await b.text("#panel h2")) === `Saved as "${name}"`, await b.text("#message"));
      await b.shot("5-end-to-end-" + on);

      const chat = async (tool, args) => {
        const r = await (await fetch(`http://127.0.0.1:${GATEWAY}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: "Bearer " + token({ aud: RESOURCE, scope: "design:read design:write" }) }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool, arguments: args } }) })).json();
        const text = r.result?.content?.map((c) => c.text).join("\n") ?? JSON.stringify(r);
        try { return r.result.structuredContent ?? JSON.parse(text); } catch { return text; }
      };
      const listed = JSON.stringify(await chat("list_my_designs", {}));
      check(`${on}: a chat lists it among the person's designs`, saved && listed.includes(saved.id) && listed.includes(name), listed.slice(0, 600));
      const words = async (type) => { const r = await chat("use_design_tool", { design: saved.id, tool: "scan_nodes", arguments: { node_type: type } }); const items = r.items ?? r.result?.items; if (!items) throw new Error(JSON.stringify(r).slice(0, 800)); return items.map((n) => n.properties); };
      const [parts, does, joins, people] = await Promise.all(["Component", "Capability", "Interface", "Actor"].map(words)), inside = drawn.top.boxes[0].inside;
      const same = (a, c) => JSON.stringify([...a].sort()) === JSON.stringify([...c].sort());
      check(`${on}: and reads every part`, same(parts.map((x) => x.name), [name, ...inside.boxes.map((x) => x.name)]), JSON.stringify(parts));
      check(`${on}: every word typed in a part, letter for letter`, same(does.map((x) => x.description), ["Makes coffee.", 'Grinds "roasted" beans, 18 g.']), JSON.stringify(does));
      check(`${on}: every wire, and the person`, same(joins.map((x) => x.name), ["asks for a cup", "holds"]) && same(people.map((x) => x.name), ["Ann"]), JSON.stringify([joins, people]));
      const back = await chat("read_my_design_back", { design: saved.id });
      check(`${on}: read back whole, it says how it began`, JSON.stringify(await words("ChangeEvent")).includes("drew this design on flo2.io") && JSON.stringify(back).length > 500, JSON.stringify(back).slice(0, 400));
      check(`${on}: no errors on the page`, !b.troubles.length, b.troubles.join(" | "));
    } finally { await b.stop(); gateway.removeAllListeners("exit"); gateway.kill(); await sleep(800); }
  }
} catch (e) { failed++; console.log("FAIL  end to end: the run stopped: " + e.stack); }
for (const p of running) { p.removeAllListeners("exit"); p.kill(); }
await sleep(300);
rmSync(home, { recursive: true, force: true, maxRetries: 5 });
console.log(`end to end: ${failed ? failed + " failed" : "all passed"}`);
process.exit(failed ? 1 : 0);
