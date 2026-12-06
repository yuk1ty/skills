import assert from "node:assert/strict";
import { test } from "node:test";
import { constantSections, moduleText, rewriteAssignments } from "../quint/run.ts";

test("rewriteAssignments replaces := with = outside strings", () => {
  assert.equal(rewriteAssignments("x' := x + 1"), "x' = x + 1");
  assert.equal(
    rewriteAssignments("Increment == count < 10 /\\ count' := count + 1"),
    "Increment == count < 10 /\\ count' = count + 1",
  );
  assert.equal(rewriteAssignments('mode := "a:=b"'), 'mode = "a:=b"');
  assert.equal(rewriteAssignments('note == "say \\":=\""'), 'note == "say \\":=\""');
  assert.equal(rewriteAssignments("no assignments here"), "no assignments here");
});

test("moduleText strips what Quint prints before the module", () => {
  const noise = "# Usage statistics is OFF.\nPASS #0: SanyParser\n";
  const module = [
    "------------------------------- MODULE c -------------------------------",
    "count",
    "================================================================================",
  ].join("\n");
  assert.equal(moduleText(`${noise}${module}\n`), module);
  assert.throws(() => moduleText(""), /Quint compiled no TLA\+ module/);
  assert.throws(() => moduleText("no module here"), /Quint compiled no TLA\+ module/);
});

const section = (name: string, value: string) => ({ name, value });

test("constantSections gives every declared constant a section", () => {
  const sections = constantSections(["Limit", "Mode"], [section("Limit", "3"), section("Mode", '"on"')]);
  assert.deepEqual(sections, [
    { key: "CONSTANT", line: 1, tokens: ["Limit", "=", "3"] },
    { key: "CONSTANT", line: 1, tokens: ["Mode", "=", '"on"'] },
  ]);
  assert.deepEqual(constantSections([], []), []);
});

test("constantSections refuses missing and unknown constants", () => {
  assert.throws(
    () => constantSections(["Limit"], []),
    /declares the constant Limit/,
  );
  assert.throws(
    () => constantSections(["A", "B"], [section("A", "1")]),
    /declares the constant B/,
  );
  assert.throws(
    () => constantSections(["A", "B"], []),
    /declares the constants A, B/,
  );
  assert.throws(
    () => constantSections(["Limit"], [section("Limit", "3"), section("Other", "1")]),
    /does not declare the constant Other/,
  );
});
