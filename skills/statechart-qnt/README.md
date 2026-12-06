# statechart-qnt

`statechart-qnt` checks a [Quint](https://quint-lang.org/) state machine with TLC and turns its reachable states and shortest invariant-violation paths into a Mermaid state chart.

## Inspiration and implementation

This skill is **inspired by [pstack](https://github.com/cursor/plugins/blob/main/pstack/README.md)**, Cursor's collection of agent skills, and its [`/statechart` skill](https://github.com/cursor/plugins/blob/main/pstack/skills/statechart/SKILL.md). It reuses the statechart engine and TLC graph-processing pipeline from Cursor's pstack plugin, including its frontends, passes, chart generation, and reporting. The Quint compiler adapter, Quint-specific CLI and instructions are written for this skill. Unlike pstack's `/statechart`, this skill is Quint-only; it does not provide TLA+ or Lean 4 input modes.

Quint compiles the specification to TLA+ through Apalache, then this skill runs TLC on that generated module. The chart therefore represents the compiled TLA+ model. The adapter rewrites Apalache's `:=` assignment notation to its equivalent prime-equality form so TLC can label transitions with the original Quint action names.

## Install with APM

Install [APM](https://microsoft.github.io/apm/getting-started/installation/) if you haven't already, then run this in the project where you want the skill:

```sh
apm install yuk1ty/skills --skill statechart-qnt
```

This adds the `yuk1ty/skills` package to the project's APM dependencies and installs only `statechart-qnt` from the collection. APM deploys it to the agent harnesses selected by the package and detected in your project; see the [APM installation guide](https://microsoft.github.io/apm/consumer/install-packages/) for target selection and version pinning.

## Requirements

- Node.js 22.18–22.x or 23.6+, Bun 1.1.5+, or Deno 2.0+
- `mise` for the default toolchain installation
- Network access on first use to install Quint 0.35.0, Java, and TLC
- Java 21 or later for Quint's Apalache compilation; the skill pins Java 25

Set `QUINT` to the path of Quint's `cli.js` to bypass the Quint mise lookup. Set `QUINT_JAVA` to a Java 21+ executable to override the Java used by Apalache. `JAVA` can select the Java executable used by TLC.

## Usage

```sh
<skill-dir>/scripts/statechart SPEC.qnt [--view FILE] [--const NAME=VALUE] [--out DIR]
```

The spec's main module defines `action init`, `action step`, and any invariants to check. Each action included in `step` should have its own named action definition so TLC can label chart arrows meaningfully.

```sh
<skill-dir>/scripts/statechart payment.qnt \
  --const MaxRetries=3 \
  --view payment-view.mjs \
  --out /tmp/payment-chart
```

`--const` can be repeated for each declared Quint constant. `--view` customizes the state labels, transition labels, groups, colors, and chart title. The output directory must be new or empty. Without `--out`, output is written to `SPEC-chart` beside the spec.

The command writes `chart.mmd`, `report.md`, `tlc.out`, and any rule-specific TLC logs. Exit code `0` means all checked invariants and deadlock checks hold; `1` means a rule breaks; `2` means an input, compilation, tool, or check error.

See [SKILL.md](SKILL.md) for the full modeling workflow, view API, chart interpretation, and trust-boundary details.

## Scope and limitations

- Checks invariant definitions in the main Quint module and deadlock.
- Does not check Quint temporal properties or search `observation` definitions.
- Requires finite reachable state spaces for exhaustive TLC exploration. Keep unbounded values guarded or otherwise bounded.
- Quint constants must be supplied with `--const NAME=VALUE`.
- Above 500 reachable states, draws bug paths only; if no rule breaks, no chart is written.

## Tests

Install the test dependency from `scripts/`, then run the offline suite:

```sh
cd <skill-dir>/scripts
npm install
npm test
```

The default suite replays committed Quint compilation and TLC output, so it doesn't need Quint, Java, or TLC installed. Live integration tests run when `QUINT` points to Quint's `cli.js` and `TLA2TOOLS` points to `tla2tools.jar`.

## License and attribution

The reused statechart engine is from [Cursor's pstack plugin](https://github.com/cursor/plugins/tree/main/pstack), which is licensed under MIT. The pstack copyright and license terms are preserved in [LICENSE](LICENSE); the new Quint-specific adapter and documentation are provided under the same license.
