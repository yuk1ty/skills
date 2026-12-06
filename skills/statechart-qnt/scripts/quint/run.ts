import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { type CheckResult, type ConfigSection } from "../ir.ts";
import { check } from "../run.ts";
import { findJavaBinDir, findQuint, javaOnPath } from "./toolchain.ts";

export type Const = { name: string; value: string };

type CompileError = {
  explanation: string;
  locs: { source: string; start?: { line?: number; col?: number } }[];
};

type CompileReport = {
  stage: string;
  modules: { name: string; declarations: { kind?: string; name?: string }[] }[];
  invariants?: string[];
  main?: string;
  errors: CompileError[];
};

const MODULE_LINE = /^-+ MODULE (\w[\w.]*) -+$/m;

// The generated module replaces Quint's assignment with the TLA+ prime equality it
// abbreviates (Apalache defines `__x := __e == __x = __e`). TLC then names each step
// after the Quint action instead of the `:=` operator. Strings never hold `:=` in
// printed code, but stay masked out anyway.
export const rewriteAssignments = (tla: string) => {
  let out = "";
  let inString = false;
  for (let i = 0; i < tla.length; i++) {
    const c = tla[i];
    if (c === '"' && !inString) {
      inString = true;
      out += c;
      continue;
    }
    if (inString) {
      let backslashes = 0;
      for (let j = out.length - 1; j >= 0 && out[j] === "\\"; j++) backslashes++;
      if (c === '"' && backslashes % 2 === 0) inString = false;
      out += c;
      continue;
    }
    if (c === ":" && tla[i + 1] === "=") {
      out += "=";
      i++;
      continue;
    }
    out += c;
  }
  return out;
};

// Quint prints the module after any Apalache server log lines that share stdout.
export const moduleText = (stdout: string) => {
  const at = stdout.search(MODULE_LINE);
  if (at === -1)
    throw new Error(
      `Quint compiled no TLA+ module:\n${stdout.trim().split("\n").slice(-30).join("\n")}`,
    );
  return stdout.slice(at).trimEnd();
};

const shapeErrors = (errors: CompileError[], qntFile: string) =>
  errors
    .map((error) => {
      const loc = error.locs[0];
      const at = loc
        ? ` at ${path.basename(loc.source) === path.basename(qntFile) ? qntFile : loc.source}:${loc.start?.line ?? 1}:${loc.start?.col ?? 1}`
        : "";
      return `${error.explanation}${at}`;
    })
    .join("\n");

export type Compile = {
  tla: string;
  module: string;
  invariants: string[];
  consts: string[];
};

const parsedReport = (text: string): CompileReport => {
  for (const line of text.split("\n"))
    if (line.startsWith('{"stage"')) return JSON.parse(line) as CompileReport;
  throw new Error(`Quint's compile report is missing:\n${text.trim().split("\n").slice(-5).join("\n")}`);
};

const constsOf = (report: CompileReport) => {
  const names: string[] = [];
  for (const module of report.modules)
    for (const declaration of module.declarations)
      if (declaration.kind === "const" && declaration.name && !names.includes(declaration.name))
        names.push(declaration.name);
  return names;
};

const fromReport = (report: CompileReport, qntFile: string, tla: string): Compile => {
  const base = path.basename(qntFile, ".qnt");
  const main = report.main ?? base;
  if (!report.modules.some((m) => m.name === main))
    throw new Error(`Quint compiled ${qntFile} without the main module ${main}.`);
  return { tla, module: main, invariants: report.invariants ?? [], consts: constsOf(report) };
};

export async function compileSpec(
  qntFile: string,
  dir: string,
  reportFile: string,
): Promise<Compile> {
  const replay = process.env.STATECHART_QNT_REPLAY;
  if (replay) {
    const base = path.basename(qntFile, ".qnt");
    const tla = fs.readFileSync(path.join(replay, `${base}.gen.tla`), "utf8");
    const report = parsedReport(fs.readFileSync(path.join(replay, `${base}.gen.json`), "utf8"));
    if (report.errors.length)
      throw new Error(`Quint could not read ${qntFile}:\n${shapeErrors(report.errors, qntFile)}`);
    return fromReport(report, qntFile, rewriteAssignments(moduleText(tla)));
  }
  const quint = await findQuint(dir);
  const javaBinDir = await findJavaBinDir(dir);
  const run = new Promise<{ status: number | null; stdout: string; stderr: string }>((resolve) => {
    execFile(
      quint.file,
      [...quint.args, "compile", "--target", "tlaplus", "--out", reportFile, path.resolve(qntFile)],
      {
        encoding: "utf8",
        maxBuffer: 1 << 30,
        windowsHide: true,
        cwd: dir,
        env: javaOnPath(javaBinDir),
      },
      (error, stdout, stderr) =>
        resolve({
          status: error ? (typeof error.code === "number" ? error.code : null) : 0,
          stdout,
          stderr,
        }),
    );
  });
  const r = await run;
  let report: CompileReport;
  try {
    report = parsedReport(fs.readFileSync(reportFile, "utf8"));
  } catch (error) {
    throw new Error(
      `Quint could not compile ${qntFile} (exit ${r.status}):\n${[r.stderr, r.stdout].join("").trim().split("\n").slice(-30).join("\n")}`,
      { cause: error },
    );
  }
  if (report.errors.length)
    throw new Error(`Quint could not read ${qntFile}:\n${shapeErrors(report.errors, qntFile)}`);
  return fromReport(report, qntFile, rewriteAssignments(moduleText(r.stdout)));
}

export function constantSections(consts: string[], given: Const[]): ConfigSection[] {
  const missing = consts.filter((name) => !given.some((c) => c.name === name));
  if (missing.length)
    throw new Error(
      `The spec declares the constant${missing.length > 1 ? "s" : ""} ${missing.join(", ")}. Give each a value with --const NAME=VALUE.`,
    );
  const known = new Set(consts);
  for (const c of given)
    if (!known.has(c.name))
      throw new Error(
        `The spec does not declare the constant ${c.name}. It declares: ${consts.join(", ") || "none"}.`,
      );
  return given.map((c) => ({ key: "CONSTANT", line: 1, tokens: [c.name, "=", c.value] }));
}

export async function checkQuint(qntFile: string, consts: Const[]): Promise<CheckResult> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "statechart-qnt-"));
  try {
    const reportFile = path.join(dir, "report.json");
    const compile = await compileSpec(qntFile, dir, reportFile);
    const specFile = path.join(dir, `${compile.module}.tla`);
    fs.writeFileSync(specFile, compile.tla);
    for (const module of ["Apalache", "Variants"])
      fs.copyFileSync(
        path.join(import.meta.dirname, "modules", `${module}.tla`),
        path.join(dir, `${module}.tla`),
      );
    const cfgFile = path.join(dir, `${compile.module}.cfg`);
    const sections: ConfigSection[] = [
      ...constantSections(compile.consts, consts),
      { key: "INIT", line: 1, tokens: ["q_init"] },
      { key: "NEXT", line: 1, tokens: ["q_step"] },
    ];
    for (const name of compile.invariants) sections.push({ key: "INVARIANT", line: 1, tokens: [name] });
    fs.writeFileSync(
      cfgFile,
      sections.map((s) => `${s.key} ${s.tokens.join(" ")}`).join("\n"),
    );
    return await check(specFile, cfgFile);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
