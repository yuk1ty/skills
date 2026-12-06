import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Quint compiles to TLA+ through Apalache, whose launcher runs `java` from PATH.
// Apalache 0.62.4 needs Java 21 or later, so the skill pins the same Java that TLC runs on.
// QUINT_JAVA overrides it; JAVA stays reserved for the TLC runs and their test double.
export const JAVA_TOOL = "java@temurin-25";
export const QUINT_TOOL = `npm:@informalsystems/quint@0.35.0`;
export const QUINT_MAIN = "node_modules/@informalsystems/quint/dist/src/cli.js";

export type Tool = { file: string; args: string[] };

const runChild = (file: string, args: string[], cwd: string) =>
  new Promise<{ status: number | null; stdout: string; stderr: string }>((resolve) => {
    execFile(
      file,
      args,
      { encoding: "utf8", maxBuffer: 1 << 30, windowsHide: true, cwd },
      (error, stdout, stderr) =>
        resolve({
          status: error ? (typeof error.code === "number" ? error.code : null) : 0,
          stdout,
          stderr,
        }),
    );
  });

const mise = (cwd: string) => (...args: string[]) =>
  runChild("mise", args, cwd).then((r) => ({
    ok: r.status === 0,
    out: `${r.stdout}${r.stderr}`,
  }));

// When the harness runs the scripts with Deno, child node scripts need the flags again.
export const runtimeArgs = () =>
  process.versions.deno
    ? [
        "run",
        "--quiet",
        "--no-prompt",
        "--allow-read",
        "--allow-write",
        "--allow-run",
        "--allow-env",
      ]
    : [];

export async function findQuint(cwd: string): Promise<Tool> {
  const { QUINT } = process.env;
  if (QUINT) return { file: process.execPath, args: [...runtimeArgs(), QUINT] };
  const where = mise(cwd);
  let found = await where("where", QUINT_TOOL);
  if (!found.ok || !fs.existsSync(path.join(found.out.trim(), QUINT_MAIN))) {
    const installed = await where("install", QUINT_TOOL);
    if (!installed.ok)
      throw new Error(
        `Cannot find Quint: mise install failed: ${installed.out.trim()}\nOr set QUINT to the path of Quint's cli.js.`,
      );
    found = await where("where", QUINT_TOOL);
  }
  const dir = found.out.trim();
  const main = path.join(dir, QUINT_MAIN);
  if (!fs.existsSync(main))
    throw new Error(`Cannot find Quint's cli.js at ${main}. Or set QUINT to its path.`);
  return { file: process.execPath, args: [...runtimeArgs(), main] };
}

export async function findJavaBinDir(cwd: string): Promise<string> {
  const { QUINT_JAVA } = process.env;
  if (QUINT_JAVA) return path.dirname(path.resolve(QUINT_JAVA));
  const where = mise(cwd);
  let found = await where("where", JAVA_TOOL);
  if (!found.ok) {
    const installed = await where("install", JAVA_TOOL);
    if (!installed.ok)
      throw new Error(
        `Cannot find Java: mise install failed: ${installed.out.trim()}\nOr set QUINT_JAVA to a Java 21 or later binary.`,
      );
    found = await where("where", JAVA_TOOL);
  }
  return path.join(found.out.trim(), "bin");
}

export const javaOnPath = (binDir: string) => ({
  ...process.env,
  PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ""}`,
});
