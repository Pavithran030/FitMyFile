---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: []
---

# Surface Brief: Main Desktop Workspace

- **Scope & Visitor Mode:** `Operate` — single-window Tauri 2 desktop application (`index.html`) for offline photo and signature preparation (`1 Input > 2 Customise > 3 Output > 4 Export`).
- **Audience & Task:** Users preparing identity photos and signatures for strict online application portals needing exact pixel/physical dimensions, KB byte range compliance, metadata stripping, and reusable saved profiles.
- **Note on Autonomy:** User invoked `/goal` for end-to-end unattended development; direction and stack choices follow `offline-file-prep-plan-v2.md` directly.

## Direction contract

THESIS: A deterministic optical print-inspection bench where the workspace frames the document over a live calibration canvas, refusing decorative SaaS cards, gradient chrome, and false-pass indicators in favor of exact hairline boundaries and verifiable byte/pixel readouts.

OWN-WORLD: Cool optical-bench paper ground (`#F4F6F8`), crisp white work surfaces (`#FFFFFF`), structural hairline dividers (`#D8DFE6`), deep slate ink (`#101823`), muted slate metadata (`#4A586B`), calibrated cobalt primary accent (`#1D4ED8`), emerald pass (`#157A55`), amber caution (`#B45309`), and crimson fail (`#B91C1C`); local system UI sans (`Segoe UI Variable`/`Segoe UI`) paired with tabular system monospace strictly for dimensions, DPI, and KB/byte figures; calibrated range gauge `[minKB--●--maxKB]` as the signature interactive readout.

STORY: Choose Photo or Signature -> drop or open a file -> crop/rotate/flip on the live canvas -> set target size (`px`/`cm`/`mm`/`inch` + `DPI`), KB range, format (`JPG`/`PNG`), appearance, and privacy stripping -> verify exact pass/fail compliance (or apply one-click conflict resolution) -> export safely without altering the original or save as a reusable profile.

FIRST VIEWPORT: Top stepper rail (`FitMyFile`, `1 Input > 2 Customise > 3 Output > 4 Export`, keyboard `?` help) spanning 100% width; three-pane workspace below (`Files` queue rail on left with `+ Add` and Photo/Signature mode selector; centered calibration canvas with `react-easy-crop` or live Rust preview and zoom/compare bar; right `Inspector` panel with Size, File size KB, Appearance, Privacy, and Compliance Check); anchored bottom status bar with `Back`, live pixel/KB/pass summary, and `Next` / `Export`.

FORM: Candidate 4 (Optical Print Inspection & Calibration Bench), position 4 of 7, raised by Challenger 2 (`rw-centre-rail-reference-setting`: strict 1px ruled hairlines and printed state marks with zero soft shadows), Challenger 3 (`wayfinding-cartography-signage-terminal-yellow-wayfinding`: unambiguous step-junction header showing active leg), and Challenger 5 (`crouwel-grid-specimen`: functional calibration checkerboard and pixel/mm border measurements on the canvas). seed:0cf4fb700edb6e73

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
