# Real export check · room-temperature monitor

This is a **same-source import control**, not a comparison of two manufactured board revisions. Read the same BOM and CPL as both baseline and candidate. The expected result is not “everything passed”: some references lack coordinates, and some deliberately require manual assembly.

## Where the files came from

Windesheim University of Applied Sciences' Research Group Energy Transition publishes the [Twomes Temperature Monitor hardware](https://github.com/energietransitie/twomes-temp-monitor-hardware/tree/9a43c58af2bf4ffefb2595d262ab5968f66f7525). Its [assembly instructions](https://github.com/energietransitie/twomes-temp-monitor-hardware/blob/9a43c58af2bf4ffefb2595d262ab5968f66f7525/README.md) name the following pair for the **room** monitor, distinguish it from the boiler monitor and describe the manual-placement marker. The authors license the hardware design under [CERN-OHL-P v2](https://github.com/energietransitie/twomes-temp-monitor-hardware/blob/9a43c58af2bf4ffefb2595d262ab5968f66f7525/LICENSE), copyright 2022 Research group Energy Transition. Other dependencies have separate notices upstream. No schematic, firmware, CAD library or third-party CSV is included in this project.

| Immutable source at commit 9a43c58 | Bytes | SHA-256 of original file bytes |
|---|---:|---|
| [BOM-TwomesRoomSensor.csv](https://raw.githubusercontent.com/energietransitie/twomes-temp-monitor-hardware/9a43c58af2bf4ffefb2595d262ab5968f66f7525/pcb/jlcpcb/assembly/room-monitor/BOM-TwomesRoomSensor.csv) | 1,346 | `246a46422863d66ecd645354e4284653dbbdfca28b0c31e012ef9bc30b254b3e` |
| [CPL-TwomesRoomSensor.csv](https://raw.githubusercontent.com/energietransitie/twomes-temp-monitor-hardware/9a43c58af2bf4ffefb2595d262ab5968f66f7525/pcb/jlcpcb/assembly/room-monitor/CPL-TwomesRoomSensor.csv) | 1,427 | `2d5f929900faff9f4a28644e368402928295b1b1b3ad8d7ce0a2bda65333b6be` |

No external project code was run. An independent Python CSV count yielded **22 grouped BOM records → 38 individual references** and **27 unique placement records**, all on the top side. The BOM begins with a UTF-8 byte-order mark. The native headers were not renamed: Designator/Footprint/LCSC and Designator/Mid X/Mid Y/Rotation/Layer map directly to the reviewer's fields.

## What the desk actually found

For this software control only, declare both frames in mm, with the same top-down view, anchors C1/C3 and independent off-line checkpoint D2. Use a positional tolerance of 0.02 mm. The two coordinate sets are identical, so the checkpoint residual was 0 mm. These components are not claimed to be fiducials, and the declaration does not establish a physical datum or prove an assembly tolerance.

| Classification | Count | Interpretation |
|---|---:|---|
| Same | 22 | Orderable identity and placement both present; same inputs compared to themselves. |
| Blocked | 16 | 12 distinct designators carry the manual-assembly marker in the part field. Four additional BOM references have no CPL row. Seven of the 12 manual references also have no CPL row; they are not double-counted. |
| Changed / added / removed | 0 / 0 / 0 | No alternate revision was substituted. |

In particular, five references with the **DO NOT PLACE** part marker *do* have coordinates. Their positions cannot turn that marker into a part number. Keep them for the operator to resolve against assembly scope. A blocked row in this control does not mean the upstream design is erroneous. This pair has no bottom placements; bottom-view normalization, frame changes and changed parts are exercised by the project's original two-sided fixture, not by this pair.

The CLI was independently run with the original file paths on both sides: it wrote the evidence JSON, and with `--fail-on-findings` exited **3** because 16 references need review. Both BOM and CPL fingerprints in the output matched the original file-byte SHA-256 values above, including the BOM file’s leading UTF-8 marker.

## Repeat without executing the upstream project

Save **only the two linked CSVs** in an empty directory, retaining original names and bytes. No account is needed. From this project's checkout:

```sh
PCB_DESK_TWOMES_DIR="/path/to/the/two/csvs" node --test tests/export-shape.test.mjs
```

PowerShell equivalent: set `$env:PCB_DESK_TWOMES_DIR` to that directory, then run `node --test tests/export-shape.test.mjs`. The test verifies the two SHA-256 values before and after the audit. Without that environment variable the external test is **skipped**, while an independently authored, always-on shape test still runs. These hashes are input receipts, not release-package hashes.
