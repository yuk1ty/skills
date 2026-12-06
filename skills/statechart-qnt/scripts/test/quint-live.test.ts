import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const skip =
  !process.env.QUINT || !process.env.TLA2TOOLS
    ? "set QUINT to Quint's cli.js and TLA2TOOLS to tla2tools.jar to run live"
    : false;

test(
  "the command checks a live Quint spec with Quint and TLC",
  { skip },
  () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "statechart-live-"));
    const dir = path.join(tmp, "CounterBug");
    fs.cpSync(path.join(here, "quint-corpus", "CounterBug"), dir, { recursive: true });
    const out = path.join(tmp, "out");
    const r = spawnSync(
      process.execPath,
      [path.join(here, "../statechart.ts"), path.join(dir, "CounterBug.qnt"), "--out", out],
      { encoding: "utf8", env: { ...process.env } },
    );
    assert.equal(r.stderr, "", `${r.stderr}`);
    assert.equal(r.status, 1);
    const report = fs.readFileSync(path.join(out, "report.md"), "utf8");
    assert.match(report, /^## notTwo breaks$/m);
    assert.match(report, /Increment/);
    assert.doesNotMatch(report, /@!@!@/);
    const chart = fs.readFileSync(path.join(out, "chart.mmd"), "utf8");
    assert.match(chart, /--> s2: Increment/);
  },
);

test(
  "the command reports Quint's parse errors on a live broken spec",
  { skip },
  () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "statechart-live-"));
    const spec = path.join(tmp, "Broken.qnt");
    fs.writeFileSync(spec, "module Broken {\n  var count: int\n");
    const r = spawnSync(
      process.execPath,
      [path.join(here, "../statechart.ts"), spec, "--out", path.join(tmp, "out")],
      { encoding: "utf8", env: { ...process.env } },
    );
    assert.equal(r.status, 2);
    assert.match(r.stderr, /Quint could not read/);
    assert.match(r.stderr, /Broken\.qnt/);
  },
);
