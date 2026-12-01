# PCB Reorder Desk
[![Actual PCB Reorder Desk comparison](docs/media/cover.png)](https://master-626.github.io/pcb-reorder-desk/)

[中文](README.zh-CN.md) · [Recorded workflow](https://master-626.github.io/pcb-reorder-desk/) · [Offline download](https://github.com/Master-626/pcb-reorder-desk/releases/tag/v1.0.0) · [Public CI](https://github.com/Master-626/pcb-reorder-desk/actions/workflows/verify.yml)

**Before placing a repeat order, compare the accepted BOM and placement list with the candidate pair.** A part swap, backside-view change and rotated export frame are different problems. This desk joins both revisions by designator, registers only when you supply and check the frame, and keeps the source rows behind each finding. It never emits corrected machine coordinates or infers pin one.

## Start with the Lantern Tile
Unzip the release, then run `node cli.mjs serve` in the extracted folder with **Node 22+**. Open the printed 127.0.0.1 address in a modern browser. All analysis stays local. No npm installation is needed. `--port 0` selects a free port.

1. In **Comparison**, inspect the accepted and candidate centers on both sides. On the fictional LED board, **D2** turns 90°, **R1** changes part, **U1** changes side, and **C9** lacks candidate placement evidence. The complete case produces **5 same, 4 changed, 1 blocked, 1 added, 1 removed**. An unchanged angle written as 360° is not a difference.
2. In **Revision inputs**, paste or load your two BOM/CPL pairs. Declare the units and bottom view for each export, the two distinct anchors and a separate off-line checkpoint. Confirm these with your source files; never select arbitrary moving components to force a pass.
3. Open a ledger row to inspect its identifiers, displacement, rotation and source lines. Save a named reviewer disposition for an eligible finding. Blocked evidence cannot be approved. A review of a previous part does not authorize its substitute.
4. **Handoff** exports evidence as JSON or CSV. Save a session before closing to preserve source tables, setup and decisions. Reloading re-computes the report before restoring matching decisions. Corrupt imports do not replace the active review. Sessions can contain private manufacturing information.

## Integrate without a browser
```sh
node cli.mjs demo lantern.json
node cli.mjs audit lantern.json --out evidence.json
node cli.mjs audit lantern.json --fail-on-findings
```
The case can embed each revision's `bom` / `cpl` CSV text, or use `bomFile` / `cplFile` paths relative to the case JSON. `--out` only writes new files. Exit 0 means analysis completed, **not production acceptance**; 2 means invalid input/usage/IO; with `--fail-on-findings`, 3 indicates changes or insufficient registration/evidence. Use JSON for lossless fields and fingerprints.

[Case structure and geometry](docs/architecture.md) · [Original issue and alternative workflows](docs/research.md) · [Read-only check with a real KiCad export](docs/export-check.md). The sample demonstrates possible review outcomes, not verified physical orientation or a manufacturer's assembly specification.

## Reproduce a release
In the source checkout run `npm test`, `python tools/package_smoke.py`, then `python tools/package.py` (Python 3.10+ for packaging only). The ZIP has fixed timestamps, a checked-in member list and no runtime dependencies. Compare the ZIP's SHA-256 with the release manifest. Browser QA: `npm ci --ignore-scripts`, then `npm run test:browser` with Chrome installed; set `CHROME_PATH` to select a browser executable.

MIT for the original application, exercises and recordings. External exports used for local checks are linked, not redistributed. AI-assisted development; illustrations of the desk are real captures using original demonstration data.
