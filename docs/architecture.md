# Comparison model

The browser reads local files; the loopback process serves a fixed whitelist of static assets. The Node CLI uses the same synchronous, side-effect-free ESM analysis function as the browser. Files are never sent to a manufacturer. No firmware, pick-and-place instructions, G-code or corrected production tables are generated.

## Inputs
A case contains `title`, `baseline`, `candidate`, `anchors` (two designators), `checkpoint` (one other designator) and `tolerance` in mm. Optional `angleTolerance` is in degrees. Each revision has CSV text `bom` and `cpl`, explicit `unit` (mm/in) and `bottomView` (top/bottom). In the CLI you may instead use `bomFile` and `cplFile`. See the exact [working case](../examples/case.json).

Canonical BOM columns: ref, part, footprint. CPL: ref, x, y, side, angle. The CSV reader supports grouped designators and quoted fields; selected upstream aliases include Designator/LCSC/Footprint and Mid X/Mid Y/Layer/Rotation. Check the [export control](export-check.md) for exact evidence. Header ambiguity, duplicate entries or incomplete identities are not silently resolved by choosing a first match.

## Register and compare
1. Preserve CSV line numbers and table fingerprints. Convert selected units to mm. Model a Y-up right-handed 2D export plane with counterclockwise angles. A bottom-face view means reflection about the local Y axis on back-side rows only: x becomes −x and θ becomes 180°−θ. This single convention is not universal. A different origin, offset axis, unit or winding must be explicitly resolved before use.
2. Fit translation and rotation, **not scale or an arbitrary affine transform**, from two declared corresponding centers. Reject short spans and spacing differences above tolerance. A distinct non-collinear checkpoint must also pass. Bad registration blocks every row; raw source evidence remains visible.
3. Compare normalized part, footprint and face plus Euclidean displacement and shortest signed angular difference in the registered frame. Missing input rows are not evidence of a deliberate deletion. Distinguish missing source coverage, whole-reference additions/removals and actual property changes. The rendered marks represent centers/orientations, not verified copper/pad outlines.
4. An audit hash binds the two table pairs, units/views, title, tolerances and registration references. Each row has an ID bound to that audit. Signed-off means a named operator disposition inside this case, **not a cryptographic signature or production approval**. A source revision invalidates old decisions, including cosmetic source-table changes.
5. The handoff JSON contains structured evidence; CSV is for human spreadsheets. Sessions carry source inputs plus the audit-bound decisions. Reopening a session re-runs the comparison; a rejected restore leaves the in-memory case unchanged.

See [engine tests](../tests/engine.test.mjs) for convention, movement, ambiguity and recovery controls. Real exports are only read for software compatibility; an unchanged source file compared against itself cannot attest a board's physical assembly.
