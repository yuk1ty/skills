import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const corpus = path.join(here, "quint-corpus");
const read = (file: string) => fs.readFileSync(file, "utf8");

const CASES = fs
  .readdirSync(corpus)
  .filter((name) => fs.existsSync(path.join(corpus, name, `${name}.qnt`)));

const exitOf = (name: string) => {
  const file = path.join(corpus, name, "verdict-1.exit");
  return fs.existsSync(file) ? Number(read(file)) : 0;
};

function run(
  dir: string,
  { args = [], env = {} }: { args?: string[]; env?: NodeJS.ProcessEnv } = {},
) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "statechart-qnt-"));
  const out = path.join(tmp, "out");
  const log = path.join(tmp, "configs.log");
  const name = path.basename(dir);
  const r = spawnSync(
    process.execPath,
    [
      path.join(here, "../statechart.ts"),
      path.join(dir, `${name}.qnt`),
      "--out",
      out,
      ...args,
    ],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        JAVA: path.join(here, "java.ts"),
        TLA2TOOLS: "tla2tools.jar",
        STATECHART_REPLAY: dir,
        STATECHART_QNT_REPLAY: dir,
        STATECHART_LOG: log,
        ...env,
      },
    },
  );
  const configs: { [name: string]: string } = {};
  if (fs.existsSync(log))
    for (const c of read(log).split(/^## /m)) if (c) configs[c.slice(0, c.indexOf("\n"))] = c;
  const files = fs.existsSync(out) ? fs.readdirSync(out).sort() : [];
  return {
    ...r,
    out,
    files,
    configs,
    report: files.includes("report.md") ? read(path.join(out, "report.md")) : "",
  };
}

for (const name of CASES.filter((name) => name !== "CounterBad")) {
  test(`${name} writes the committed chart and report from TLC's output`, () => {
    const dir = path.join(corpus, name);
    const args: string[] = [];
    if (fs.existsSync(path.join(dir, "view.mjs"))) args.push("--view", path.join(dir, "view.mjs"));
    if (name === "CounterConst") args.push("--const", "Limit=3");
    const r = run(dir, { args });
    assert.equal(r.stderr, "");
    const plain = exitOf(name);
    assert.equal(r.status, plain === 0 ? 0 : [11, 12, 13].includes(plain) ? 1 : 2);
    assert.equal(r.report, read(path.join(dir, "report.md")));
    assert.equal(read(path.join(r.out, "chart.mmd")), read(path.join(dir, "chart.mmd")));
    const named = [...r.report.matchAll(/\btlc-\w+\.out\b/g)].map(([file]) => file);
    assert.deepEqual(
      r.files,
      ["chart.mmd", "report.md", "tlc.out", ...new Set(named)].sort(),
    );
    for (const f of r.files) assert.doesNotMatch(read(path.join(r.out, f)), /@!@!@/, f);
    if (r.configs.ChartRun) {
      assert.match(r.configs.ChartRun, /^INVARIANT ChartMark$/m);
      assert.match(r.configs.ChartRun, /^CONSTRAINT ChartBudget$/m);
    } else assert.match(r.report, /chart budget/);
    if (name === "CounterConst")
      for (const config of Object.values(r.configs))
        assert.match(config, /^CONSTANT Limit = 3$/m);
    if (name === "CounterView") assert.match(r.report, /you count up/);
  });
}

test("a spec Quint cannot parse exits 2 and names the parse error", () => {
  const r = run(path.join(corpus, "CounterBad"));
  assert.equal(r.status, 2);
  assert.equal(r.report, "");
  assert.deepEqual(r.files, []);
  assert.match(r.stderr, /Quint could not read/);
  assert.match(r.stderr, /CounterBad\.qnt/);
  assert.match(r.stderr, /QNT000/);
});

test("a spec whose constants have no values exits 2 and names them", () => {
  const r = run(path.join(corpus, "CounterConst"));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /declares the constant Limit/);
  assert.match(r.stderr, /--const NAME=VALUE/);
});

test("a value for a constant the spec does not declare exits 2", () => {
  const r = run(path.join(corpus, "CounterStart"), { args: ["--const", "Other=1"] });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /does not declare the constant Other/);
});

test("a spec whose file does not end in .qnt exits 2", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "statechart-qnt-"));
  const r = spawnSync(
    process.execPath,
    [path.join(here, "../statechart.ts"), path.join(tmp, "spec.tla"), "--out", path.join(tmp, "o")],
    { encoding: "utf8" },
  );
  assert.equal(r.status, 2);
  assert.match(r.stderr, /give a \.qnt file/);
});

test("a spec that does not exist exits 2", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "statechart-qnt-"));
  const r = spawnSync(
    process.execPath,
    [path.join(here, "../statechart.ts"), path.join(tmp, "No.qnt"), "--out", path.join(tmp, "o")],
    { encoding: "utf8", env: { ...process.env, STATECHART_QNT_REPLAY: path.join(corpus, "CounterStart") } },
  );
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Cannot find the Quint spec/);
});
