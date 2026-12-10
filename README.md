# PCB Reorder Desk
[![Actual PCB Reorder Desk comparison](docs/media/cover.png)](https://master-626.github.io/pcb-reorder-desk/)

[中文](README.zh-CN.md) · [Recorded workflow](https://master-626.github.io/pcb-reorder-desk/) · [Offline download](https://github.com/Master-626/pcb-reorder-desk/releases/tag/v1.0.0) · [Public CI](https://github.com/Master-626/pcb-reorder-desk/actions/workflows/verify.yml)

**Compare an accepted PCB BOM and placement list with a candidate revision before placing a repeat order.** PCB Reorder Desk is an offline browser workbench and Node CLI that joins both revisions by designator and keeps the source rows behind every finding.

A part swap, a backside-view change and a rotated export frame require different checks. The desk compares part, footprint, side, position and rotation after you declare the coordinate conventions and registration markers. It never emits corrected machine coordinates or infers pin one.

- **Traceable evidence:** original CSV line numbers, table fingerprints and a ledger of same, changed, blocked, added and removed references.
- **Explicit registration:** two distinct anchors plus an independent checkpoint; rotation and translation only, with no inferred scaling.
- **Review handoff:** named browser dispositions, reloadable sessions, JSON evidence and spreadsheet CSV output from either the browser or CLI.
- **Local operation:** no runtime dependencies, accounts, API keys or network services. Node 22+ runs the CLI and local server; a modern browser runs the desk.

## Start with the Lantern Tile
Unzip the release, or open a source checkout, then run:

```sh
node cli.mjs serve
```

Open the printed 127.0.0.1 address in a modern browser. No npm installation or build is needed. Use `node cli.mjs serve --port 0` to select a free port. All analysis stays local.

1. In **Comparison**, inspect the accepted and candidate centers on both sides. On the fictional LED board, **D2** turns 90°, **R1** changes part, **U1** changes side, and **C9** lacks candidate placement evidence. The complete case produces **5 same, 4 changed, 1 blocked, 1 added, 1 removed**. An unchanged angle written as 360° is not a difference.
2. In **Revision inputs**, paste or load your two BOM/CPL pairs. Declare the units and bottom view for each export, the two distinct anchors and a separate off-line checkpoint. Confirm these with your source files; never select arbitrary moving components to force a pass.
3. Open a ledger row to inspect its identifiers, displacement, rotation and source lines. Save a named reviewer disposition for an eligible finding. Blocked evidence cannot be approved. A review of a previous part does not authorize its substitute.
4. **Handoff** exports evidence as JSON or CSV. Save a session before closing to preserve source tables, setup and decisions. Reloading re-computes the report before restoring matching decisions. Corrupt imports do not replace the active review. Sessions can contain private manufacturing information.

## Integrate without a browser

```sh
node cli.mjs demo lantern.json
node cli.mjs audit lantern.json --out evidence.json
node cli.mjs audit lantern.json --format csv --out ledger.csv
node cli.mjs audit lantern.json --fail-on-findings
```

The case can embed each revision's `bom` / `cpl` CSV text, or use `bomFile` / `cplFile` paths relative to the case JSON. Each table must choose one form. See the [bundled case](examples/case.json) for a complete input.

| Option | Behavior |
| --- | --- |
| `--format json` | Full JSON report; this remains the default when the option is omitted. |
| `--format csv` | The same complete reference ledger as the browser's CSV export. |
| `--out PATH` | Write a new file; refuse to overwrite any existing file. Without this option, write to stdout. The path is required and cannot be another recognized audit option. Option-like filenames such as `--ledger.csv` remain valid; use `./` if a filename exactly matches an option. |
| `--fail-on-findings` | Exit 3 if registration fails or any reference is changed, blocked, added or removed, after emitting the report. |

`demo` also refuses to overwrite an existing file. Output format is selected explicitly, not inferred from the filename. Invalid options, including a missing `--out` value, fail before a report is written.

| Exit code | Meaning |
| --- | --- |
| `0` | Analysis completed. Without `--fail-on-findings`, this includes reports containing findings; it is **not production acceptance**. |
| `2` | Invalid input, usage or file I/O failure. |
| `3` | `--fail-on-findings` was supplied and the report contains differences or insufficient registration/evidence. |

CSV contains every reference, including blocked rows, with a UTF-8 BOM, CRLF record separators and quoted cells. Display numbers are rounded to three decimal places, and formula-like cells receive an apostrophe prefix for spreadsheet use. The `evidence_json` column retains the underlying evidence precision. CLI exports have empty reviewer/decision/note columns; browser exports include the current review decisions. Use JSON for lossless fields and fingerprints.

## Prepare your inputs

Each revision declares `unit` (`mm` or `in`) and `bottomView` (`top` or `bottom`). The case declares `anchors`, `checkpoint` and `tolerance` in mm; optional `angleTolerance` is in degrees and defaults to 0.1.

| Table | Required canonical columns | Accepted examples |
| --- | --- | --- |
| BOM | `ref,part,footprint` | `Designator,LCSC,Footprint`; a quoted ref cell can group designators such as `"R1,R2"`. |
| CPL / placement | `ref,x,y,side,angle` | `Designator,Mid X,Mid Y,Layer,Rotation`; one designator per placement row. |

Files use UTF-8 CSV. Units, bottom view and `top`/`bottom` side values must be explicit. Missing or duplicate evidence blocks the affected reference. Failed registration blocks every reference and suppresses the candidate overlay. A placeholder designator containing `?` or `*` cannot establish correspondence as an anchor or checkpoint; an unrelated placeholder component blocks its own row.

[Case structure and geometry](docs/architecture.md) · [Original issue and alternative workflows](docs/research.md) · [Read-only check with a real KiCad export](docs/export-check.md). The sample demonstrates possible review outcomes, not verified physical orientation or a manufacturer's assembly specification.

## Check a source checkout

The core checks need only Node 22+; do not install npm dependencies to run them:

```sh
npm run lint
npm test
```

The equivalent direct commands are `node tools/lint.mjs` and `node --test tests/*.test.mjs`. Lint checks JavaScript syntax and parses JSON files across the repository. Tests cover comparison geometry, source evidence, CLI behavior, CSV exports, local asset serving and the lint failure path. They run offline using the bundled fixtures and temporary local files; the server check uses loopback only.

One existing test for an optional upstream export is skipped unless `PCB_DESK_TWOMES_DIR` points to the exact local fixtures described in [the export check](docs/export-check.md). Tests never fetch them.

CI runs lint, Node tests and the packaging smoke check on every push and pull request, using Node 22 on Ubuntu and Windows. Playwright is **not required** for those checks. Browser QA remains available through a manual workflow run with `run_browser` enabled, or locally with Chrome installed:

```sh
npm ci --ignore-scripts
npm run test:browser
```

That optional QA setup installs the existing development dependency; set `CHROME_PATH` to select a browser executable. It is separate from the dependency-free application and core checks.

## Reproduce a release

After the source checks pass, use Python 3.10+ for packaging only:

```sh
python tools/package_smoke.py
python tools/package.py
```

The smoke check builds two byte-identical kits, extracts one and audits the bundled case. The release ZIP has fixed timestamps, a checked-in member list and no runtime dependencies. Compare the ZIP's SHA-256 with the release manifest.

## 中文概要

PCB Reorder Desk 是离线 PCB 复单核对工具：按位号比较两版 BOM/CPL 的料号、封装、面别、位置与旋转，并保留来源行和指纹。使用 Node 22+ 执行 `node cli.mjs serve` 即可打开本地界面，无需安装运行时依赖。

批量导出支持 `node cli.mjs audit case.json --format csv --out ledger.csv`，默认仍为 JSON；`--fail-on-findings` 在存在差异或证据不足时返回 3。两个基准点和独立检查点必须具有明确位号，`?` / `*` 占位符不能用于配准。源码校验运行 `npm run lint`、`npm test`，打包校验运行 `python tools/package_smoke.py`；常规 CI 不要求 Playwright。详见[完整中文说明](README.zh-CN.md)。

MIT for the original application, exercises and recordings. External exports used for local checks are linked, not redistributed. AI-assisted development; illustrations of the desk are real captures using original demonstration data.
