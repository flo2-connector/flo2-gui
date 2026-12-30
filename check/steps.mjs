// What page/steps.js reads out of a shape kept as named steps, and what it refuses to guess at. Runs in node alone: no browser, no engine.
// The two files were written by SolidCraft 0.77.0 from numbers of ours: a bracket (a plate with a hole) and a glider's half wing (a loft).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { around, readSteps, typedNumber, workOut } from "../page/steps.js";

const text = (name) => readFileSync(new URL(`files/steps/${name}.steps.json`, import.meta.url), "utf8");
const bracket = (change) => { const file = JSON.parse(text("bracket")); change?.(file); return JSON.stringify(file); };
const says = (words) => (e) => { assert.ok(e.forThePerson, `not meant for the person: ${e.message}`); assert.match(e.message, words); return true; };
let n = 0; const check = (name, does) => { does(); n++; console.log(`PASS  ${name}`); };

check("a bracket's numbers are read by name, in their unit", () => {
  assert.deepEqual(readSteps(text("bracket")).numbers, [{ name: "width", words: "60 mm", value: 60, unit: "mm", typed: true }, { name: "hole", words: "5 mm", value: 5, unit: "mm", typed: true }]);
});
check("its steps come to their sizes, and follow another number", () => {
  const { stepsWith, unknown } = readSteps(text("bracket")); assert.deepEqual(unknown, []);
  assert.deepEqual(stepsWith().map((s) => [s.type, s.does, s.sizes]), [["box", "new_body", { length: 60, width: 20, height: 6 }], ["cylinder", "cut", { radius: 2.5, height: 6 }]]);
  assert.deepEqual(stepsWith({ width: 80, hole: 6 }).map((s) => s.sizes), [{ length: 80, width: 20, height: 6 }, { radius: 3, height: 6 }]);
  assert.equal(stepsWith()[0].sizes.length, 60, "asking with another number changes nothing of the file's own");
});
/* The room between two rings, where the wall between them is straight. */
const between = ([a, b]) => {
  const mid = a.flat.map(([x, y], i) => [(x + b.flat[i][0]) / 2, (y + b.flat[i][1]) / 2]), far = Math.hypot(...a.at[0].map((_, k) => (k === 1 ? b.at[0][k] - a.at[0][k] : 0)));
  return Math.abs((far * (around(a.flat) + 4 * around(mid) + around(b.flat))) / 12);
};
const wing = (change) => { const file = JSON.parse(text("wing")); change?.(file); return JSON.stringify(file); };
check("a wing between two outlines has the volume SolidCraft gives it, at two sizes", () => {
  const { numbers, unknown, stepsWith } = readSteps(text("wing")); assert.deepEqual(unknown, []);
  assert.deepEqual(numbers.map((x) => [x.name, x.value]), [["span", 1200], ["root_width", 180], ["tip_width", 110], ["sweep", 60]]);
  for (const [values, exact] of [[{}, 1060309.82], [{ span: 1500, tip_width: 90 }, 1168731.86]]) {
    const steps = stepsWith(values); assert.deepEqual(steps.map((s) => [s.name, s.type, s.does, s.rings.length]), [["Half wing", "loft", "new_body", 2]]);
    assert.equal(steps[0].rings[0].at.length, steps[0].rings[1].at.length);
    const off = between(steps[0].rings) / exact - 1; assert.ok(Math.abs(off) < 1e-4, `${off}`);
  }
});
check("a loft that goes over anything not known here is told, not guessed at", () => {
  for (const [change, why] of [[(f) => { f.features[2].twist = 5; }, /says more/], [(f) => { f.features[2].sections.push({ sketch: 1, profiles: { type: "all" } }); }, /two outlines/], [(f) => { f.features[2].sections[1].sketch = 9; }, /can't find/],
    [(f) => { f.features[1].sketch.constraints.push({ type: "equal" }); }, /held together/], [(f) => { f.features[0].sketch.curves[0].type = "arc"; }, /curves/], [(f) => { f.features[0].sketch.curves[2].construction = true; }, /different kinds/], [(f) => { f.features[1].plane.angle = 3; }, /stands somewhere/]]) {
    const { unknown } = readSteps(wing(change)); assert.equal(unknown.length, 1); assert.match(unknown[0].why, why);
  }
  assert.throws(() => readSteps(wing((f) => { for (const i of [0, 1]) f.features[i].sketch.curves[2].construction = true; })).stepsWith(), says(/outline is not closed/));
  assert.throws(() => readSteps(wing((f) => { f.features[1].sketch.points[4].exprs.x = "sweep + tip_width * 0.5"; })).stepsWith(), says(/different forms/));
  assert.throws(() => readSteps(text("wing")).stepsWith({ tip_width: 0 }), says(/fall together/));
});
check("an outline no step uses is no trouble", () => assert.deepEqual(readSteps(bracket((f) => { f.features.push({ id: 9, type: "sketch", name: "Notes" }); })).unknown, []));
check("a number worked out from others is told apart, and follows them", () => {
  const { numbers, stepsWith } = readSteps(bracket((f) => { f.params[1].expr = "width / 12"; }));
  assert.deepEqual([numbers[1].typed, numbers[1].value], [false, 5]); assert.equal(stepsWith({ width: 120 })[1].sizes.radius, 5);
});
check("inches, centimetres and metres are read as millimetres", () => {
  for (const [words, mm] of [["2 in", 50.8], ["1.5 cm", 15], ["0.06 m", 60], ["-(3 mm - 1cm) * 2", 14], ["1e1 mm", 10], ["2 + 3 * 4", 14], ["8 / 2 / 2", 2]]) assert.equal(workOut(words, () => 0), mm, words);
  for (const [words, unit, mm] of [["80", "mm", 80], ["80,5", "mm", 80.5], ["3 in", "mm", 76.19999999999999], ["2", "in", 50.8], ["", "mm", null], ["8o", "mm", null], ["80 mn", "mm", null], ["1 2", "mm", null]]) assert.equal(typedNumber(words, unit), mm, words);
});
check("what can't be worked out is said, never guessed", () => {
  for (const words of ["", "sin(3)", "3 +", "(3", "3 3", "width ^ 2", "4 yards", "1 / 0"]) assert.throws(() => workOut(words, () => 1), undefined, words);
  assert.throws(() => workOut("(".repeat(5000), () => 1), /can't be worked out/);
  assert.throws(() => readSteps(bracket((f) => { f.features[0].length = "breadth"; })).stepsWith(), says(/length of "Plate".*"breadth" is not one of its numbers/));
  const { numbers, stepsWith } = readSteps(bracket((f) => { f.params[0].expr = "hole * 2"; f.params[1].expr = "width / 2"; }));
  assert.deepEqual(numbers.map((x) => [x.value, x.typed]), [[null, false], [null, false]]); assert.throws(() => stepsWith(), says(/worked out from itself/));
});
check("a size of nothing or less is refused in words", () => { for (const v of [0, -5]) assert.throws(() => readSteps(text("bracket")).stepsWith({ width: v }), says(/length of "Plate" would be -?\d+ mm/)); });
check("one word more in a step, or another kind, makes it not known", () => {
  for (const [change, why] of [[(f) => { f.features[0].rotation = 30; }, 'says "rotation"'], [(f) => { f.features[1].type = "fillet"; }, 'is a "fillet"'], [(f) => { f.features[1].operation = "shave"; }, 'does "shave"'], [(f) => { f.features[1].base = [1, 2]; }, "stands somewhere"], [(f) => { f.features[1].type = "constructor"; }, 'is a "constructor"']]) {
    const { unknown } = readSteps(bracket(change)); assert.equal(unknown.length, 1); assert.ok(unknown[0].why.startsWith(why), unknown[0].why);
  }
});
check("a step that is turned off is left out", () => assert.equal(readSteps(bracket((f) => { f.features[1].suppressed = true; })).stepsWith().length, 1));
check("what is not such a file is said in words", () => {
  for (const [words, why] of [["{", /could not be read/], ["{}", /does not say its shape/], ["null", /does not say its shape/], [bracket((f) => { f.format = "other/1"; }), /does not say its shape/], [bracket((f) => { f.units = "in"; }), /sizes are in "in"/], [bracket((f) => { f.params[1].name = "width"; }), /same name/]]) assert.throws(() => readSteps(words), says(why));
});
console.log(`${n} checks of page/steps.js passed`);
