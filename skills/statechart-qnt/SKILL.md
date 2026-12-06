---
name: statechart-qnt
description: Check a Quint model with TLC — through the TLA+ module Quint compiles from it — and draw it as Mermaid. Report shortest bug paths. Use for /statechart-qnt.
disable-model-invocation: true
---

# Statechart

Draw how a Quint system moves between states, in the operator's words.

## Run

`scripts/statechart` runs `scripts/statechart.ts` with Node 22.18 to 22.x, Node 23.6 or later, Bun 1.1.5 or later, or Deno 2.0 or later. On native Windows, run `node --disable-warning=ExperimentalWarning <skill dir>/scripts/statechart.ts` with Node 22.18 to 22.x, or Node 23.6 or later. The first run installs Quint 0.35.0 and Java with mise and needs network access. TLC runs the TLA+ module that Quint compiles to; the first TLC run installs tla2tools with mise.

```
<skill dir>/scripts/statechart SPEC.qnt [--view FILE] [--const NAME=VALUE] [--out DIR]
```

`--out DIR` must be new or empty. Point it at a scratch folder outside the repo so charts stay out of your checkout. Without `--out`, output goes to `SPEC-chart` beside `SPEC.qnt`.

Set `QUINT` to Quint's `cli.js` (for example under `~/.local/share/mise/installs/npm-informalsystems-quint/0.35.0/node_modules/@informalsystems/quint/dist/src/cli.js`) to skip the mise lookup. Apalache, which Quint uses for the compilation, needs Java 21 or later; the skill runs it on the mise `java@temurin-25` install, and `QUINT_JAVA` overrides that binary.

## Workflow

### Write the spec

- The main module of `SPEC.qnt` is the module named after the file. It defines `action init` and `action step`, and every rule the operator agrees to as an `invariant` definition. A rule can check a screen, a result, a stored value, or a message. Never weaken a rule to make it hold.

- Write `step` as a disjunction in Quint's own words: `action step = any { YouPressPlay, YouPressStop }`. Give each step its own named `action` definition — TLC names the chart arrows after those definitions. Do not inline the actions into `any { count' = count + 1, ... }`.

- A state with no step out breaks deadlock, even when it is a valid end state. The command always checks deadlock as a rule named `NoDeadlock`. Add a no-op end-state action to `step`, such as `action Done = all { phase in Set("paid", "failed"), vars' = vars }`, and label it in `step()`.

- `const` declarations need a value: pass `--const NAME=VALUE` once per constant, such as `--const Limit=3`. A value is a name, a number, a string, or a set in braces.

- Quint checks every `invariant` definition of the main module, including ones the main module imports unqualified. The command ignores `temporal` definitions and `observation` definitions.

### Pick the chart

Put the operator's state labels, arrow labels, phases, colors, and title in a `--view FILE` module. Its `state(vars)` export picks the chart shape:

- A string draws a flat chart: `export const state = (v) => (v.paid ? "Paid" : "Paying");`

- An array draws parent states: `export const state = (v) => v.main.split(".");`

- An object draws one parallel region per key: `export const state = (v) => ({ Playback: v.playback, Volume: v.volume });`

Label states with what the operator sees or cares about, such as "Paying" or "Lease held, write pending", without variable names. A Quint set is an array. A record is an object, so `v.pc[1]` reads a tuple and `v.user.name` reads a record field.

Export `step(action, from, to)` to label arrows from the TLC action name — the Quint action definition — and the before and after `vars`. Write what the operator sees happen, such as "you press play" or "the connect fails", without code or action names. Give two actions the same label when they produce the same chart transition so they share one arrow.

When a step requires a condition, append it in brackets in the operator's words, such as `you press play [while the file loads]`. In a regions chart, omit brackets for other regions. The command adds other-region conditions automatically, such as `[when Offline]`, and custom brackets overwrite them. When an unlabeled value decides the target state, name the outcome in the label, such as "the roster read fails".

The view can also export three optional properties:

- `group(vars)` returns a phase name. A chart state gets no color when its model states belong to different groups.

- `colors` maps each group name to `blue`, `orange`, `purple`, `yellow`, `teal`, `tan`, or `pink`.

- `title` sets the chart heading.

Make `state()`, `group()`, and `step()` depend only on their arguments. The command calls `state()` and `group()` at most once per model state, calls `step()` at most once per step, and reuses those answers for both the chart and `report.md`.

The chart omits steps that stay inside one state label. Split a label when the operator must see such a step.

Aim for 20 arrows or fewer. First coarsen `state()` labels. Merge values that behave alike, and drop details the operator does not need, such as an in-flight call whose return changes nothing. Keep every bug-path state and every mark. Never turn a `breaks` state into `mayBreak` or merge states that break different rules. If the chart is still too busy, return `null` from `step()` for unneeded steps, such as a universal reset or a duplicate arrow. When you hide steps, follow four rules:

- Keep every chart state reachable by arrows from a start state.

- Keep at least one outgoing arrow from every chart state that can step in the model.

- Hide all steps behind an arrow, or none of them, so you do not narrow its condition.

- List the hidden steps in the hand-off.

### Read the report

- A state gets `breaks` when every model state behind it breaks a rule, and `mayBreak` when only some do. The Legend lists broken rules per mark and merges multiple rules onto one mark, so state in the hand-off which state breaks which rule. In a regions chart, a state gets a mark when every combination of region states that includes it can break a rule. When a combination can break a rule and none of its states has a mark, every state in that combination gets a mark.

- TLC explores past broken states, so the chart includes post-bug states and an unbounded model can run forever. Keep the model small, or write the guards so the reachable states stay finite. A Quint spec with unbounded values, such as `count' = count + 1` with no guard, runs forever.

- The command runs TLC with one worker on a config it synthesizes from the spec. When a rule breaks, it drops that rule and reruns TLC until no rule breaks. Reruns after the first break stop at 100,000 distinct states. If a rerun hits that cap, `report.md` lists skipped rules under "Rules not checked" and the chart leaves them unmarked. Those rules may hold or break. Shrink the model to check them.

- `tlc.out` holds TLC's output on the config as written. When the chart omits a broken rule's bug path, `tlc-RULE.out` holds the output of the run that found it.

## Exit codes and trust boundary

- Exit `0` means every rule holds.

- Exit `1` means a rule breaks. The report lists each bug with the rule name and the shortest path.

- Exit `2` means invalid arguments, a spec Quint cannot parse or compile, an unresolved `const`, a bad `--view` export, or a tool error.

- Exit `130` or `143` means `SIGINT` or `SIGTERM` stopped the run, killed the worker process group, and wrote nothing.

The command checks the TLA+ module Quint compiles from the spec, so a chart explains the checked model and not Quint's own text alone. Quint compiles each `x' := e` assignment to the prime equality it abbreviates before TLC runs, which is why TLC names arrows after the action definitions. When a Quint spec describes code, replay each bug path against the real code as a test or live repro, one step per action. If a bug does not occur, treat the model as wrong until you prove otherwise.

## Show the chart

Show `chart.mmd` as a `mermaid` code block. The chart budget is 500 states counted by TLC. Above 500 states, the command draws only bug paths and writes no `chart.mmd` when no rule breaks. It still checks each rule, and `report.md` gives the state count and each bug path. Shrink the model to draw the whole graph.

Render charts with Pele per `references/render.md` when the operator asks for an image or a chart is too large to read as text. Do not use another renderer unless the operator asks for it.

## Hand off

Give the operator each chart, its Mermaid text, and the command to regenerate the files into a new `--out` folder. Add one line per bug with the rule, the operator's sentence for that rule, and the numbered path from `report.md`. State what the model leaves out and any steps hidden by `--view`.
