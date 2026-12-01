# Why compare the exports?

A known-good board design is not the same thing as a known-good placement export. A repeat order can change the selected part, local coordinate origin, bottom-view convention, or assembly population without the board drawing looking substantially different. The question here is *what changed in the two order packets the reviewer selected?*

## Evidence of the workflow

- In [a reported bottom-side case](https://github.com/Bouni/kicad-jlcpcb-tools/issues/636), a KiCad user compared the export angle, footprint correction and assembler preview and got different results depending on which side they viewed. This is one user's report, not a universal rule for bottom-side rotation.
- A [project maintainer’s manufacturing notes](https://pd.takazudomodular.com/docs/project/kicad-jlcpcb-tools/) describe comparing a generated CPL against a previously working order while checking library corrections. The author explicitly labels the procedure historical. It is evidence that teams retain order snapshots, not calibration data for other boards.
- [KiCad's CLI manual](https://docs.kicad.org/9.0/en/cli/cli.html#pcb_export_pos) documents selectable units, coordinate origin and bottom X negation in position export. [JLCPCB's export guide](https://jlcpcb.com/help/article/how-to-generate-the-bom-and-centroid-file-from-kicad) shows how native and assembler-facing headers are related. A column title is not a unit declaration.

**Design inference:** ask the operator for units, view and reference markers instead of guessing the coordinate frame. Compare orderable identity and placement independently. Keep the original source line and the comparison result together. A mismatch authorizes investigation, not an automatic correction.

| Use case | Appropriate tool | Boundary of this desk |
|---|---|---|
| Choose catalog parts, generate an assembly package, manage footprint rotation corrections | [KiCad JLCPCB Tools](https://github.com/Bouni/kicad-jlcpcb-tools) | The desk receives already exported tables. It neither generates a CPL nor applies a library correction. |
| Review a schematic or PCB layout across commits | [KiRi](https://github.com/leoheck/kiri) visually compares Git-versioned KiCad projects | Here the two revisions may be CSVs delivered by different teams. Part/supplier identity and the two declared frames are reviewed per designator. |
| Identify changed fields from an accepted packet to a candidate | PCB Reorder Desk | Human review of evidence only. It cannot see pad 1, verify electrical equivalence, validate solderability, prove board tolerances, or decide that an order is ready. |

The [real-export receipt](export-check.md) uses an environmental sensor to demonstrate the difference between an explicit manual-assembly marker and an orderable part. The built-in demonstration is original and separate from that upstream design.
