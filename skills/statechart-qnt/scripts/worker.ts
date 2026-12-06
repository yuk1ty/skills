import { Buffer } from "node:buffer";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { inspect } from "node:util";
import { checkView } from "./frontends/view.ts";
import { compile } from "./pipeline.ts";
import { type Const, checkQuint } from "./quint/run.ts";
import { messageOf } from "./run.ts";

const [mode, stage, ...rest] = process.argv.slice(2);

try {
  const draft = path.join(stage, "draft");
  let exit: number;

  if (mode === "quint") {
    const [specFile, viewFile = "", ...consts] = rest;
    const view = checkView(
      viewFile ? await import(pathToFileURL(path.resolve(viewFile)).href) : {},
      inspect,
    );
    const given: Const[] = consts.map((pair) => {
      const at = pair.indexOf("=");
      if (at <= 0) throw new Error(`A constant needs NAME=VALUE, but got ${pair}.`);
      return { name: pair.slice(0, at), value: pair.slice(at + 1) };
    });
    const compiled = compile(await checkQuint(specFile, given), view);
    exit = compiled.exit;
    fs.mkdirSync(draft);
    for (const [name, parts] of compiled.files) {
      const fd = fs.openSync(path.join(draft, name), "wx");
      try {
        for (const part of parts)
          fs.writeSync(fd, typeof part === "string" ? Buffer.from(part) : part);
        fs.writeSync(fd, "\n");
      } finally {
        fs.closeSync(fd);
      }
    }
  } else throw new Error(`Unknown mode ${mode}.`);

  fs.renameSync(draft, path.join(stage, "done"));
  process.exit(exit);
} catch (error) {
  console.error(messageOf(error));
  process.exit(2);
}
