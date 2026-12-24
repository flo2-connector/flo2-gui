// The checks of drawing on a blank page. One part each, so they can run side by side; see all.sh.
import { start, sleep } from "./browser.mjs";

const wire = (id, from, to, more = {}) => ({ id, from, to, name: "", text: "", flow: "forward", offers: "from", ...more });
const box = (id, x, y, more = {}) => ({ id, kind: "part", name: id, text: "", x, y, inside: { boxes: [], wires: [] }, ...more });
const pumps = () => ({ id: "d", name: "Watering", top: {
  boxes: [box("tank", 0, 0), box("pump", 420, 0, { inside: { boxes: [box("motor", 0, 0)], wires: [] } }), box("bed", 840, 160), { id: "ann", kind: "person", name: "Ann", text: "", x: 0, y: 320 }, { id: "mains", kind: "outside", name: "Mains", text: "", x: 420, y: 320 }],
  wires: [wire("w1", "tank", "pump", { name: "water" })] } });

const parts = {
  /* A person starts with nothing and draws a design by hand. */
  async draw(b, check) {
    await b.open();
    check("a blank page says how to begin", /Double-click anywhere/.test(await b.text("#empty")));
    const c = await b.middle("#canvas");
    await b.click([c[0] - 250, c[1] - 60], { count: 2 });
    check("a double-click on an empty place adds a part, ready to be named", await b.run("page.design.top.boxes.length===1 && document.activeElement===document.querySelector('#panel input')"));
    await b.type("Soil sensor"); await b.press("#panel textarea"); await b.type("Says how wet the soil is.");
    await b.click([c[0] + 150, c[1] - 60], { count: 2 }); await b.type("Controller");
    await b.press("#palette button:nth-of-type(2)"); await b.type("Gardener");
    await b.press("#palette button:nth-of-type(3)"); await b.type("Weather service");
    let t = await b.top();
    check("four boxes are there, named, of the right kinds", t.boxes.map((x) => x.kind + ":" + x.name).join() === "part:Soil sensor,part:Controller,person:Gardener,outside:Weather service", t.boxes.map((x) => x.name).join());
    await b.button("Auto layout");
    const [sensor, controller, gardener, weather] = t.boxes.map((x) => x.id);
    await b.drag(await b.where(sensor, "out"), await b.where(controller));
    t = await b.top();
    check("a wire dragged to anywhere on another box joins them", t.wires.length === 1 && t.wires[0].from === sensor && t.wires[0].to === controller && t.wires[0].offers === "from");
    check("the new wire is picked, ready to be named", await b.run("document.querySelector('#panel h2').textContent==='Interface' && document.activeElement===document.querySelector('#panel input')"));
    await b.type("moisture");
    await b.drag(await b.where(controller, "in"), await b.where(weather));
    t = await b.top();
    check("a wire dragged from the left of a box runs into it", t.wires[1].from === weather && t.wires[1].to === controller);
    check("a wire from an outside system is offered by the part", t.wires[1].offers === "to" && await b.run("document.querySelectorAll('#panel select')[1].disabled"));
    await b.drag(await b.where(gardener, "out"), await b.where(weather));
    check("a person and an outside system are not joined, and the page says why", (await b.top()).wires.length === 2 && /can't be joined to each other/.test(await b.text("#message")), await b.text("#message"));
    await b.drag(await b.where(gardener, "out"), [c[0] + 330, c[1] + 330]);
    check("a wire let go of over nothing is no wire", (await b.top()).wires.length === 2);
    await b.shot("1-drawn");
    await sleep(400); await b.click(await b.where(controller), { count: 2 });
    check("a double-click looks inside a part", (await b.run("page.path.join()")) === controller && /Soil sensor/.test(await b.text("#empty")) === false);
    check("only parts can be added inside a part", (await b.run("document.querySelectorAll('#palette button').length")) === 1);
    await b.press("#palette button"); await b.type("Timer");
    await b.press("#trail button");
    check("the trail leads back up, and what was put inside is still there", (await b.run("page.path.length")) === 0 && (await b.top()).boxes[1].inside.boxes[0].name === "Timer");
    await sleep(400); await b.click(await b.where(gardener), { count: 2 });
    check("a person has no inside to look into", (await b.run("page.path.length")) === 0);
    await b.press("#trail input"); await b.type("Garden");
    check("the drawing is given a name", (await b.run("page.design.name")) === "Garden");
    await b.button("Auto layout"); await sleep(400); // so that no box covers the wire
    await b.click(await b.where((await b.top()).wires[0].id));
    check("a drawn wire is picked by a click on it", (await b.value("#panel input")) === "moisture");
    await b.run("(()=>{const s=document.querySelector('#panel select');s.value='both';s.dispatchEvent(new Event('change'))})()"); await b.press("#panel textarea"); await b.type("how wet, in percent");
    const left = await b.run("JSON.stringify(page.design)"), asked = [...b.requests], trouble = [...b.troubles];
    await b.close(); await b.open({ fresh: false });
    check("closed and opened again, the whole drawing is as it was left", (await b.run("JSON.stringify(page.design)")) === left);
    const w = JSON.parse(left).top.wires[0];
    check("and that drawing held a two-way wire with its words, and a box inside a box", w.flow === "both" && w.text === "how wet, in percent" && /Timer/.test(left));
    b.requests.push(...asked); b.troubles.push(...trouble);
    check("no request left the page but for its own files", b.requests.every((r) => r.startsWith(new URL(b.address).origin + "/")), b.requests.length + " requests");
    check("no errors, and nothing blocked by flo2.io's policy", !b.troubles.length, b.troubles.join(" | "));
  },

  /* Every field takes a whole word from one click, one key press per letter, and has it kept. */
  async fields(b, check) {
    const pick = (what) => `page.drawing.pick(null);[...document.querySelectorAll('#panel .list button')].find((x)=>x.textContent${what}).click()`;
    const tank = "design.top.boxes[0]", w = "design.top.wires[0]";
    for (const [name, first, field, at] of [
      ["a box's name", pick("==='tank'"), "#panel input", `${tank}.name`], ["a box's text", pick("==='tank'"), "#panel textarea", `${tank}.text`],
      ["a person's name", pick("==='Ann'"), "#panel input", "design.top.boxes[3].name"], ["an outside system's text", pick("==='Mains'"), "#panel textarea", "design.top.boxes[4].text"],
      ["a wire's name", pick(".includes('water')"), "#panel input", `${w}.name`], ["a wire's text", pick(".includes('water')"), "#panel textarea", `${w}.text`],
      ["a new box's name", "document.querySelector('#palette button').click()", "#panel input", "design.top.boxes.at(-1).name"], ["a new box's text", "document.querySelector('#palette button').click()", "#panel textarea", "design.top.boxes.at(-1).text"],
      ["the drawing's name", "0", "#trail input", "design.name"],
    ]) {
      await b.open({ drawing: pumps() }); await b.run(first);
      const before = await b.value(field);
      await b.press(field); await b.key("End", 35, 2); await b.type(" temperature");
      const shown = await b.value(field), held = await b.run("page." + at), kept = await b.run(`(()=>{const design=JSON.parse(localStorage.getItem('flo2-drawing')).drawing;return ${at}})()`);
      check(`${name} takes a whole word from one click, and it is kept`, [shown, held, kept].every((x) => x === before + " temperature"), [shown, held, kept].join(" | "));
    }
  },

  async typing(b, check) {
    const pick = (what) => `page.drawing.pick(null);[...document.querySelectorAll('#panel .list button')].find((x)=>x.textContent${what}).click()`;
    const tank = "design.top.boxes[0]";
    await b.open({ drawing: pumps() }); await b.run(pick("==='tank'")); await b.press("#panel textarea");
    for (const s of ["に", "にほ", "にほん"]) await b.send("Input.imeSetComposition", { text: s, selectionStart: s.length, selectionEnd: s.length });
    await b.send("Input.insertText", { text: "日本" });
    check("typing that builds characters up arrives whole", (await b.value("#panel textarea")) === "日本" && (await b.run(`page.${tank}.text`)) === "日本", await b.value("#panel textarea"));

    await b.open({ drawing: pumps() });
    await b.run("(()=>{const p=document.getElementById('panel'),r=p.replaceChildren.bind(p);window.told=0;p.replaceChildren=(...a)=>{told++;return r(...a)}})()");
    await b.click(await b.where("tank"));
    check("picking a box by hand is told once", (await b.run("told")) === 1, await b.run("told"));
    await b.run("told=0;page.drawing.show();page.drawing.redress(['tank']);page.drawing.arrange();page.drawing.fit();page.drawing.pick({boxes:['pump']})"); await sleep(100);
    check("what the program does itself is never told", (await b.run("told")) === 0, await b.run("told"));

    await b.open({ drawing: pumps() }); await b.click(await b.where("tank"));
    await b.press("#panel input"); await b.key("End", 35); await b.type(" two"); await b.key("Backspace", 8);
    check("Backspace while typing takes a letter and not the box", (await b.run(`page.${tank}.name`)) === "tank tw");
    await sleep(350); await b.click(await b.where("pump")); await b.press("#undo");
    check("a run of typing, then picking another box, is undone in one step", (await b.run(`page.${tank}.name`)) === "tank", await b.run(`page.${tank}.name`));
    await b.press("#redo");
    check("and done again by Redo", (await b.run(`page.${tank}.name`)) === "tank tw");
  },

  /* Moving, picking, flow, deleting and undo. */
  async change(b, check) {
    await b.open({ drawing: pumps() });
    const z = await b.run("page.drawing.zoom"), t = await b.where("tank");
    await b.drag(t, [t[0] + 60, t[1] + 30]);
    const at = await b.run("[page.design.top.boxes[0].x, page.design.top.boxes[0].y]");
    check("a box moves in the drawing by what the mouse moved", Math.abs(at[0] * z - 60) < 2 && Math.abs(at[1] * z - 30) < 2, at.join());
    await b.press("#undo"); check("a move is undone", (await b.run("page.design.top.boxes[0].x")) === 0);
    await sleep(400); await b.click(await b.where("w1"));
    check("a click anywhere on a wire picks it", (await b.text("#panel h2")) === "Interface");
    check("the flow is offered in the names of the two boxes", (await b.run("[...document.querySelectorAll('#panel select')[0].options].map(o=>o.text).join('|')")) === "From tank to pump|From pump to tank|Both ways");
    /* Read the arrows off the picture: how it changes along the wire when the flow does. */
    const picture = () => b.run("document.getElementById('canvas').toDataURL()");
    const seen = new Set();
    for (const flow of ["forward", "back", "both"]) {
      await b.run(`(()=>{const s=document.querySelector('#panel select');s.value='${flow}';s.dispatchEvent(new Event('change'))})()`); await sleep(150);
      check(`the flow is kept as ${flow}`, (await b.run("page.design.top.wires[0].flow")) === flow);
      seen.add(await picture()); await b.shot("2-flow-" + flow);
    }
    check("each flow is drawn in its own way", seen.size === 3);
    await b.run("(()=>{const s=document.querySelectorAll('#panel select')[1];s.value='to';s.dispatchEvent(new Event('change'))})()");
    check("the side that offers a wire can be changed", (await b.run("page.design.top.wires[0].offers")) === "to");
    await sleep(400); await b.click(await b.where("w1")); await b.key("Delete", 46);
    check("Delete takes away a picked wire and leaves its boxes", await b.run("page.design.top.wires.length===0 && page.design.top.boxes.length===5"));
    await b.key("z", 90, 2);
    check("Ctrl+Z brings it back as it was", await b.run("page.design.top.wires[0].flow==='both' && page.design.top.wires[0].offers==='to'"));
    await sleep(400); await b.click(await b.where("pump")); await b.key("Backspace", 8);
    check("deleting a box takes its wires, and all that was inside it", await b.run("page.design.top.boxes.length===4 && page.design.top.wires.length===0"));
    await b.key("z", 90, 2);
    check("undo brings back all three", await b.run("page.design.top.wires.length===1 && page.design.top.boxes.find(x=>x.id==='pump').inside.boxes[0].name==='motor'"));
    await b.key("z", 90, 10); check("Ctrl+Shift+Z does it again", (await b.run("page.design.top.boxes.length")) === 4);
    await b.key("z", 90, 2);
    await sleep(400); await b.click(await b.where("tank")); await sleep(350); await b.click(await b.where("bed"), { modifiers: 8 });
    check("Shift and a click pick a second box", (await b.text("#panel h2")) === "2 boxes", await b.text("#panel h2"));
    const p = await b.where("tank"); await b.drag(p, [p[0] + 40, p[1]]);
    const two = await b.run("[page.design.top.boxes[0].x, page.design.top.boxes[2].x]");
    check("both move together", two[0] > 10 && Math.abs(two[0] - (two[1] - 840)) <= 1, two.join());
    await b.press("#undo");
    check("and one undo puts both back", await b.run("page.design.top.boxes[0].x===0 && page.design.top.boxes[2].x===840"));
    await sleep(400); await b.click(await b.where("tank")); await sleep(350); await b.click(await b.where("bed"), { modifiers: 8 }); await sleep(350); await b.click(await b.where("tank"));
    check("a plain click on one of several picks it alone", (await b.value("#panel input")) === "tank");
    await b.button("Join");
    check("two boxes can be joined without the mouse on the drawing", (await b.run("page.design.top.wires.length")) === 2);
    const c = (await b.middle("#canvas")).map((v, i) => v + [140, -90][i]);
    const under = `(()=>{const r=document.getElementById('canvas').getBoundingClientRect(),z=page.drawing.zoom,o=page.drawing.offset;return [(${c[0]}-r.x)/z-o[0],(${c[1]}-r.y)/z-o[1]]})()`;
    const u1 = await b.run(under); await b.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: c[0], y: c[1], deltaX: 0, deltaY: -240 }); await sleep(150); const u2 = await b.run(under);
    check("the wheel zooms on the point under the mouse", Math.hypot(u1[0] - u2[0], u1[1] - u2[1]) < 1);
    await b.button("Start over"); check("Start over empties the page", (await b.run("page.design.top.boxes.length")) === 0);
    await b.press("#undo"); check("and Undo brings the drawing back", (await b.run("page.design.top.boxes.length")) === 5);
    check("no errors in the whole run", !b.troubles.length, b.troubles.join(" | "));
  },

  /* Closing the tab loses nothing. */
  async kept(b, check) {
    await b.open(); await b.press("#palette button"); await b.type("Half a na");
    const before = await b.run("JSON.stringify(page.design)");
    await b.close(); const one = await b.open({ fresh: false });
    check("a tab closed in the middle of a word opens again with every letter", (await b.run("JSON.stringify(page.design)")) === before && before.includes("Half a na"));
    check("the page says it is kept", (await b.text("#kept")) === "Kept in this browser");
    await b.open({ fresh: false }); await b.press("#palette button"); await b.type("From the other tab"); await sleep(200);
    await b.use(one);
    check("a second tab's change shows in the first", await b.run("page.design.top.boxes.some(x=>x.name==='From the other tab')"));

    await b.open({ drawing: '{"format":1,"drawing":{"half' });
    check("a drawing that cannot be read is put aside, and the page says so", (await b.run("localStorage.getItem('flo2-drawing-unreadable')")) === '{"format":1,"drawing":{"half' && /put aside/.test(await b.text("#message")), await b.text("#message"));
    await b.press("#palette button"); await b.type("Still works");
    check("and the page still works", (await b.run("page.design.top.boxes[0].name")) === "Still works");

    await b.open(); await b.run("Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')}");
    await b.press("#palette button"); await sleep(100);
    check("when it cannot be kept, the page says so plainly", /^Not kept: this browser has no room/.test(await b.text("#kept")), await b.text("#kept"));

    await b.open({ drawing: { ...pumps(), name: "<img src=x onerror=alert(1)>", top: { boxes: [box("<b>x</b>", 0, 0, { text: "<script>1</script>" })], wires: [] } } });
    await b.click(await b.where("<b>x</b>"));
    check("words that look like a page's code stay words", await b.run("!document.querySelector('#panel b,#panel script,#trail img') && document.querySelector('#panel input').value==='<b>x</b>'"));
  },

  /* A phone shows a drawing and changes nothing. */
  async phone(b, check) {
    await b.open({ width: 390, height: 780, scale: 3, phone: true, drawing: pumps() });
    const swipe = async (a, c) => { await b.touch("touchStart", [a]); for (let i = 1; i <= 6; i++) { await b.touch("touchMove", [[a[0] + (c[0] - a[0]) * i / 6, a[1] + (c[1] - a[1]) * i / 6]]); await sleep(20); } await b.touch("touchEnd", []); await sleep(120); };
    const tap = async (p) => { await b.touch("touchStart", [p]); await b.touch("touchEnd", []); await sleep(80); };
    check("zoomed out, every box still shows its name", await b.run("page.drawing.zoom < 0.5 && page.drawing.namesDrawn"));
    await tap(await b.where("tank")); await sleep(450);
    check("a tap shows a box's details, and they cannot be changed", await b.run("document.querySelector('#panel input').value==='tank' && document.querySelector('#panel input').readOnly"));
    await b.shot("3-phone");
    const p = await b.where("pump"); await tap(p); await tap(p); await sleep(150);
    check("two taps look inside", (await b.run("page.path.join()")) === "pump");
    await b.press("#trail button");
    const o1 = await b.run("page.drawing.offset"), z1 = await b.run("page.drawing.zoom");
    await swipe([200, 420], [260, 420]);
    check("one finger moves the picture", Math.abs((await b.run("page.drawing.offset"))[0] - o1[0]) > 20);
    await b.touch("touchStart", [[170, 250], [220, 250]]); for (let i = 1; i <= 6; i++) { await b.touch("touchMove", [[170 - i * 10, 250], [220 + i * 10, 250]]); await sleep(20); } await b.touch("touchEnd", []); await sleep(120);
    check("two fingers zoom", (await b.run("page.drawing.zoom")) > z1 * 1.5);
    check("nothing was changed", (await b.run("JSON.stringify(page.design)")) === JSON.stringify(pumps()));
    check("no errors", !b.troubles.length, b.troubles.join(" | "));
  },

  /* How long a letter takes in a big drawing. Run alone. */
  async size(b, check) {
    for (const count of [100, 300]) {
      const boxes = Array.from({ length: count }, (_, i) => box("b" + i, (i % 20) * 290, Math.floor(i / 20) * 190, { text: "Does one thing and says when it is done." }));
      await b.open({ drawing: { id: "d", name: "Big", top: { boxes, wires: boxes.slice(1).map((x, i) => wire("w" + i, "b" + i, x.id)) } } });
      await b.run("page.drawing.pick({boxes:['b0']});[...document.querySelectorAll('#panel .list button')][0].click()");
      const ms = await b.run(`(async()=>{const f=document.querySelector('#panel input'),t=[];for(let i=0;i<30;i++){const a=performance.now();f.value+='x';f.dispatchEvent(new Event('input'));await Promise.resolve();t.push(performance.now()-a);await new Promise(r=>setTimeout(r,5))}t.sort((a,b)=>a-b);return t[15]})()`);
      check(`${count} boxes: a letter is taken and kept in under 16 ms`, ms < 16, ms.toFixed(1) + " ms");
    }
  },
};

const name = process.argv[2];
if (!parts[name]) { console.log("parts: " + Object.keys(parts).join(", ")); process.exit(2); }
const b = await start(18770 + Object.keys(parts).indexOf(name));
let failed = 0;
const check = (what, ok, detail = "") => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${what}${detail !== "" && (!ok || typeof detail === "number" || name === "size") ? "  [" + detail + "]" : ""}`); };
try { await parts[name](b, check); } catch (e) { failed++; console.log(`FAIL  ${name}: the run stopped: ${e.stack}`); await b.shot("stopped-" + name).catch(() => {}); }
console.log(`${name}: ${failed ? failed + " failed" : "all passed"}`);
await b.stop();
process.exit(failed ? 1 : 0);
